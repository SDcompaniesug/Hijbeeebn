import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { audioEngine } from './audio';
import {
  ArticulatedRunner,
  createArticulatedRunner,
  createGuardianBeast,
  GuardianBeast,
  RunnerAnimState,
} from './characters';
import { SwipeDirection, TempleInputController } from './input';
import {
  createAtmosphericSkyDome,
  createProceduralTextures,
  ProceduralTextureSet,
} from './textures';
import {
  BiomeType,
  getForwardVec,
  getRightVec,
  HALF_TRACK,
  LANE_POSITIONS,
  segmentLocalToWorld,
  SegmentKind,
  TempleTrackBuilder,
  TrackSegment,
} from './track';
import {
  ActivePowerUp,
  CharacterConfig,
  CHARACTERS,
  GamePhase,
  HudSnapshot,
  PowerUpType,
  SaveData,
} from './types';

// Pre-allocated math scratch objects for zero-GC render loop
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _fogColorTarget = new THREE.Color();

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onGameOver: (finalScore: number, distance: number, runCoins: number, reason: string) => void;
  onPhaseChange: (phase: GamePhase) => void;
}

export class TempleRunEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private saveData: SaveData;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: ProceduralTextureSet;
  private skyDome: ReturnType<typeof createAtmosphericSkyDome>;
  private trackBuilder: TempleTrackBuilder;
  private input: TempleInputController;

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private abyssPlane: THREE.Mesh;

  private runner: ArticulatedRunner;
  private guardians: GuardianBeast[] = [];
  private particles: Particle[] = [];
  private particleGeo: THREE.BufferGeometry;
  private particleMats: Record<'gold' | 'dust' | 'jade' | 'ember', THREE.MeshBasicMaterial>;

  private segments: TrackSegment[] = [];
  private activeSegIdx = 0;

  private phase: GamePhase = 'menu';
  private clock = new THREE.Clock();
  private elapsed = 0;
  private frameId = 0;
  private disposed = false;

  // Player kinematic state
  private segS = 4.0;
  private laneIdx = 1;
  private posX = 0;
  private targetX = 0;
  private posY = 0;
  private velY = 0;
  private isGrounded = true;
  private slideTimer = 0;
  private readonly slideDuration = 0.7;
  private queuedTurn: 'left' | 'right' | null = null;
  private queuedJump = false;
  private stumbleTimer = 0;
  private dangerTimer = 0;
  private crashTimer = 0;
  private fallingVoid = false;

  // Run progression & power-ups
  private baseSpeed = 14.5;
  private currentSpeed = 14.5;
  private distance = 0;
  private score = 0;
  private runCoins = 0;
  private powerUps: Map<PowerUpType, ActivePowerUp> = new Map();
  private deathReason = '';
  private hudEmitAccum = 0;

  // Camera state
  private camPos = new THREE.Vector3(0, 3.2, 6.5);
  private camLook = new THREE.Vector3(0, 1.4, -4);
  private camHeadingYaw = 0;
  private camShake = 0;

  constructor(container: HTMLElement, saveData: SaveData, callbacks: EngineCallbacks) {
    this.container = container;
    this.saveData = saveData;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Scene, Sky Dome, Fog & Studio Environment Reflection
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x524231, 0.0135);

    this.skyDome = createAtmosphericSkyDome();
    this.scene.add(this.skyDome.mesh);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(64, width / height, 0.1, 180);

    // Three-point outdoor lighting rig
    this.hemiLight = new THREE.HemisphereLight(0xb2d4ec, 0x3b2c1e, 0.9);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffe0b2, 2.2);
    this.keyLight.position.set(16, 28, 12);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 75;
    const d = 24;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0x88ccff, 0.6);
    this.rimLight.position.set(-14, 12, -18);
    this.scene.add(this.rimLight);

    // Deep canyon mist floor
    const abyssGeo = new THREE.PlaneGeometry(460, 460);
    abyssGeo.rotateX(-Math.PI / 2);
    const abyssMat = new THREE.MeshStandardMaterial({
      color: 0x1a1714,
      roughness: 1,
      metalness: 0,
    });
    this.abyssPlane = new THREE.Mesh(abyssGeo, abyssMat);
    this.abyssPlane.position.y = -22;
    this.scene.add(this.abyssPlane);

    // Procedural textures, Track Builder, Runner & Guardians
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.trackBuilder = new TempleTrackBuilder(this.textures);

    this.runner = createArticulatedRunner(
      this.getSelectedCharacterConfig(),
      this.textures.shadowBlobMap
    );
    this.scene.add(this.runner.root);

    for (let i = 0; i < 2; i++) {
      const beast = createGuardianBeast(this.textures.shadowBlobMap);
      beast.root.visible = false;
      this.scene.add(beast.root);
      this.guardians.push(beast);
    }

    // Pre-allocated particle pool
    this.particleGeo = new THREE.OctahedronGeometry(0.11, 0);
    this.particleMats = {
      gold: new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
      dust: new THREE.MeshBasicMaterial({ color: 0xc2b29b }),
      jade: new THREE.MeshBasicMaterial({ color: 0x10b981 }),
      ember: new THREE.MeshBasicMaterial({ color: 0xf97316 }),
    };
    for (let i = 0; i < 64; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, this.particleMats.gold);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.4,
        active: false,
      });
    }

    // Input controller (Touch Swipes + Mouse Drag Swipes + Keyboard + Mobile Motion Tilt)
    this.input = new TempleInputController(this.renderer.domElement, {
      onSwipe: (dir) => this.triggerSwipe(dir),
      onPauseToggle: () => {
        if (this.phase === 'playing') this.pauseRun();
        else if (this.phase === 'paused') this.resumeRun();
      },
      onUserGesture: () => audioEngine.unlock(),
    });
    this.input.setTiltEnabled(saveData.tiltEnabled);

    this.resetWorld();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.onResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
    this.startLoop();
  }

  private getSelectedCharacterConfig(): CharacterConfig {
    return (
      CHARACTERS.find((c) => c.id === this.saveData.selectedCharacter) || CHARACTERS[0]
    );
  }

  public updateSaveData(next: SaveData): void {
    this.saveData = next;
    audioEngine.setMuted(next.muted);
    this.input.setTiltEnabled(next.tiltEnabled);
    this.runner.setAppearance(this.getSelectedCharacterConfig());
  }

  public async enableMotionTilt(): Promise<boolean> {
    const granted = await this.input.requestMotionPermission();
    return granted;
  }

  public calibrateMotionTilt(): void {
    this.input.calibrateTilt();
  }

  private clearTrack(): void {
    for (const seg of this.segments) {
      this.scene.remove(seg.group);
    }
    this.segments = [];
    this.activeSegIdx = 0;
  }

  private pickNextKind(index: number, lastTurnIndex: number): SegmentKind {
    if (index < 2) return 'straight';
    const sinceTurn = index - lastTurnIndex;

    if (sinceTurn >= 4 && Math.random() < (sinceTurn >= 6 ? 0.72 : 0.36)) {
      const r = Math.random();
      if (r < 0.36) return 'turn_left';
      if (r < 0.72) return 'turn_right';
      return 'turn_t';
    }

    const r = Math.random();
    if (r < 0.18) return 'gap';
    if (r < 0.3) return 'half_left';
    if (r < 0.42) return 'half_right';
    return 'straight';
  }

  private getBiomeForDistance(dist: number): BiomeType {
    const cycle = Math.floor(dist / 260) % 3;
    if (cycle === 0) return 'jungle';
    if (cycle === 1) return 'viaduct';
    return 'sanctum';
  }

  private appendSegment(branchOverride?: 'left' | 'right'): void {
    const idx =
      this.segments.length === 0 ? 0 : this.segments[this.segments.length - 1].index + 1;
    let startPos = new THREE.Vector3(0, 0, 0);
    let dir: 0 | 1 | 2 | 3 = 0;

    if (this.segments.length > 0) {
      const prev = this.segments[this.segments.length - 1];
      const anchor = this.trackBuilder.getNextAnchor(prev, branchOverride ?? prev.chosenBranch);
      startPos = anchor.startPos;
      dir = anchor.dir;
    }

    let lastTurnIndex = -10;
    for (let i = this.segments.length - 1; i >= 0; i--) {
      const k = this.segments[i].kind;
      if (k === 'turn_left' || k === 'turn_right' || k === 'turn_t') {
        lastTurnIndex = this.segments[i].index;
        break;
      }
    }

    const projectedDist = idx * 16;
    const biome = this.getBiomeForDistance(projectedDist);
    const difficulty = Math.min(1, projectedDist / 1200);
    const kind = this.pickNextKind(idx, lastTurnIndex);

    const seg = this.trackBuilder.createSegment(idx, startPos, dir, kind, biome, difficulty);
    this.scene.add(seg.group);
    this.segments.push(seg);
  }

  public resetWorld(): void {
    this.clearTrack();
    this.powerUps.clear();
    this.queuedTurn = null;
    this.queuedJump = false;
    this.slideTimer = 0;
    this.stumbleTimer = 0;
    this.dangerTimer = 0;
    this.crashTimer = 0;
    this.fallingVoid = false;

    this.segS = 4.0;
    this.laneIdx = 1;
    this.posX = 0;
    this.targetX = 0;
    this.posY = 0;
    this.velY = 0;
    this.isGrounded = true;

    this.baseSpeed = 14.5;
    this.currentSpeed = 14.5;
    this.distance = 0;
    this.score = 0;
    this.runCoins = 0;
    this.deathReason = '';

    for (let i = 0; i < 10; i++) {
      this.appendSegment();
    }

    const firstSeg = this.segments[0];
    segmentLocalToWorld(firstSeg, this.segS, this.posX, this.posY, this.runner.root.position);
    this.runner.root.rotation.y = 0;
    this.camHeadingYaw = 0;
    this.camPos.set(0, 3.3, -this.segS + 6.5);
    this.camLook.set(0, 1.4, -this.segS - 6);
    this.emitHud();
  }

  public startRun(): void {
    audioEngine.unlock();
    this.input.calibrateTilt();
    this.resetWorld();
    this.phase = 'playing';
    this.dangerTimer = 3.2;
    this.callbacks.onPhaseChange('playing');
    this.emitHud();
  }

  public pauseRun(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.callbacks.onPhaseChange('paused');
  }

  public resumeRun(): void {
    if (this.phase !== 'paused') return;
    audioEngine.unlock();
    this.input.calibrateTilt();
    this.clock.getDelta();
    this.phase = 'playing';
    this.callbacks.onPhaseChange('playing');
  }

  public returnToMenu(): void {
    this.resetWorld();
    this.phase = 'menu';
    this.callbacks.onPhaseChange('menu');
  }

  public triggerSwipe(dir: SwipeDirection): void {
    if (this.phase !== 'playing' || this.crashTimer > 0 || this.fallingVoid) return;

    const seg = this.segments[this.activeSegIdx];
    const isTurnSeg =
      seg && (seg.kind === 'turn_left' || seg.kind === 'turn_right' || seg.kind === 'turn_t');

    if (dir === 'left' || dir === 'right') {
      if (isTurnSeg && this.segS >= seg.turnCenterS - 7.8) {
        this.queuedTurn = dir;
        if (this.segS >= seg.turnCenterS - 2.9) {
          this.tryExecuteTurn();
        }
        return;
      }

      // If motion tilt sensor isn't actively steering, swipe Left/Right shifts lanes cleanly
      if (!this.input.hasActiveMotionSensor()) {
        const deltaLane = dir === 'left' ? -1 : 1;
        const nextLane = THREE.MathUtils.clamp(this.laneIdx + deltaLane, 0, 2);
        if (nextLane !== this.laneIdx) {
          this.laneIdx = nextLane;
          this.targetX = LANE_POSITIONS[this.laneIdx];
          audioEngine.playTurn();
        }
      }
      return;
    }

    if (dir === 'up') {
      if (this.isGrounded) {
        this.performJump();
      } else if (this.velY < 2.5) {
        this.queuedJump = true;
      }
      return;
    }

    if (dir === 'down') {
      if (!this.isGrounded) {
        this.velY = Math.min(this.velY, -25);
        this.slideTimer = this.slideDuration;
        audioEngine.playSlide();
      } else if (this.slideTimer <= 0.14) {
        this.slideTimer = this.slideDuration;
        this.spawnParticles(this.runner.root.position, 'dust', 7);
        audioEngine.playSlide();
      }
    }
  }

  private performJump(): void {
    this.isGrounded = false;
    this.velY = 12.8;
    this.slideTimer = 0;
    this.queuedJump = false;
    this.spawnParticles(this.runner.root.position, 'dust', 8);
    audioEngine.playJump();
  }

  private tryExecuteTurn(): boolean {
    const seg = this.segments[this.activeSegIdx];
    if (!seg) return false;
    if (seg.kind !== 'turn_left' && seg.kind !== 'turn_right' && seg.kind !== 'turn_t') {
      return false;
    }

    let turnDir: 'left' | 'right' | null = this.queuedTurn;
    const hasBoost = this.powerUps.has('boost');

    if (!turnDir && hasBoost) {
      turnDir = seg.kind === 'turn_left' ? 'left' : 'right';
    }

    if (!turnDir) return false;

    const validTurn =
      seg.kind === 'turn_t' ||
      (seg.kind === 'turn_left' && turnDir === 'left') ||
      (seg.kind === 'turn_right' && turnDir === 'right');

    if (!validTurn) return false;

    if (seg.kind === 'turn_t' && seg.chosenBranch !== turnDir) {
      seg.chosenBranch = turnDir;
      while (this.segments.length > this.activeSegIdx + 1) {
        const removed = this.segments.pop()!;
        this.scene.remove(removed.group);
      }
      while (this.segments.length < this.activeSegIdx + 10) {
        this.appendSegment(this.segments.length === this.activeSegIdx + 1 ? turnDir : undefined);
      }
    }

    const worldPos = segmentLocalToWorld(seg, this.segS, this.posX, this.posY, _vecA);

    this.activeSegIdx += 1;
    const nextSeg = this.segments[this.activeSegIdx];
    const fwdNew = getForwardVec(nextSeg.dir);
    const rgtNew = getRightVec(nextSeg.dir);

    _vecB.copy(worldPos).sub(nextSeg.startPos);
    this.segS = _vecB.dot(fwdNew);
    this.posX = THREE.MathUtils.clamp(_vecB.dot(rgtNew), -HALF_TRACK + 0.5, HALF_TRACK - 0.5);

    let closest = 1;
    let bestD = Infinity;
    for (let i = 0; i < 3; i++) {
      const d = Math.abs(this.posX - LANE_POSITIONS[i]);
      if (d < bestD) {
        bestD = d;
        closest = i;
      }
    }
    this.laneIdx = closest;
    this.targetX = LANE_POSITIONS[closest];
    this.queuedTurn = null;
    audioEngine.playTurn();
    this.spawnParticles(worldPos, 'dust', 6);
    return true;
  }

  private spawnParticles(
    origin: THREE.Vector3,
    kind: 'gold' | 'dust' | 'jade' | 'ember',
    count: number
  ): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = kind === 'gold' ? 0.42 : 0.35;
      p.mesh.material = this.particleMats[kind];
      p.mesh.position.copy(origin);
      p.mesh.position.y += 0.45;
      p.mesh.scale.setScalar(kind === 'gold' ? 1.15 : 0.85);
      p.mesh.visible = true;
      p.vel.set(
        (Math.random() - 0.5) * 5.2,
        1.8 + Math.random() * 4.2,
        (Math.random() - 0.5) * 5.2
      );
      spawned++;
      if (spawned >= count) break;
    }
  }

  private activatePowerUp(type: PowerUpType): void {
    const level = this.saveData.upgrades[type] || 1;
    const baseDur = type === 'boost' ? 5.5 : 8.5;
    const duration = baseDur + (level - 1) * 1.8;
    this.powerUps.set(type, { type, remaining: duration, duration });
    audioEngine.playPowerUp();
    this.spawnParticles(this.runner.root.position, type === 'shield' ? 'jade' : 'gold', 14);
  }

  private handleObstacleHit(fatal: boolean, reason: string): void {
    if (this.powerUps.has('boost')) {
      this.spawnParticles(this.runner.root.position, 'ember', 14);
      this.camShake = 0.25;
      return;
    }

    if (this.powerUps.has('shield')) {
      this.powerUps.delete('shield');
      this.camShake = 0.4;
      this.spawnParticles(this.runner.root.position, 'jade', 20);
      audioEngine.playStumble();
      return;
    }

    if (!fatal && this.dangerTimer <= 0) {
      this.stumbleTimer = 0.48;
      this.dangerTimer = 4.8;
      this.camShake = 0.45;
      audioEngine.playStumble();
      return;
    }

    this.triggerCrash(reason);
  }

  private triggerCrash(reason: string): void {
    if (this.crashTimer > 0) return;
    this.crashTimer = 1.15;
    this.deathReason = reason;
    this.camShake = 0.7;
    this.dangerTimer = 3.0;
    audioEngine.playCrash();
    this.spawnParticles(this.runner.root.position, 'dust', 18);
  }

  private stepSimulation(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 14 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.setScalar(1 - p.life / p.maxLife);
    }

    const activeSeg = this.segments[this.activeSegIdx];
    if (!activeSeg) return;

    if (this.phase === 'menu') {
      this.runner.updateAnimation(dt, this.elapsed, 'idle', 0, 0, 0, 0, false, false);
      const orbitAngle = Math.sin(this.elapsed * 0.35) * 0.45;
      const rPos = this.runner.root.position;
      this.camera.position.set(
        rPos.x + Math.sin(orbitAngle) * 3.7,
        rPos.y + 2.0,
        rPos.z - 3.8 * Math.cos(orbitAngle)
      );
      this.camera.lookAt(rPos.x, rPos.y + 1.25, rPos.z + 0.4);
      this.skyDome.mesh.position.copy(this.camera.position);
      this.keyLight.position.set(rPos.x + 14, 26, rPos.z + 10);
      this.keyLight.target.position.copy(rPos);
      return;
    }

    if (this.phase === 'paused') return;

    if (this.crashTimer > 0) {
      this.crashTimer -= dt;
      if (this.fallingVoid) {
        this.velY -= 32 * dt;
        this.posY += this.velY * dt;
        segmentLocalToWorld(activeSeg, this.segS, this.posX, this.posY, this.runner.root.position);
      }
      this.runner.updateAnimation(dt, this.elapsed, 'crash', 0, 0, 0, 0, false, false);
      this.updateGuardians(activeSeg);
      this.updateChaseCamera(dt, activeSeg);

      if (this.crashTimer <= 0) {
        this.phase = 'gameover';
        this.callbacks.onPhaseChange('gameover');
        this.callbacks.onGameOver(
          Math.floor(this.score),
          Math.floor(this.distance),
          this.runCoins,
          this.deathReason
        );
      }
      return;
    }

    if (this.phase !== 'playing') return;

    for (const [key, p] of this.powerUps.entries()) {
      p.remaining -= dt;
      if (p.remaining <= 0) this.powerUps.delete(key);
    }

    if (this.dangerTimer > 0) this.dangerTimer = Math.max(0, this.dangerTimer - dt);
    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);

    // Speed progression
    this.baseSpeed = Math.min(27.5, 14.5 + this.distance * 0.011);
    const hasBoost = this.powerUps.has('boost');
    const targetSpeed = hasBoost ? this.baseSpeed * 1.55 : this.baseSpeed;
    this.currentSpeed = THREE.MathUtils.damp(this.currentSpeed, targetSpeed, 5, dt);

    const stepDist = this.currentSpeed * dt;
    this.segS += stepDist;
    this.distance += stepDist;

    const baseMult = this.saveData.upgrades.multiplier || 1;
    const mult = baseMult * (this.powerUps.has('multiplier') ? 2 : 1);
    this.score += stepDist * mult * (hasBoost ? 2 : 1);

    // Continuous lateral steering: Mobile Motion Tilt OR Keyboard Hold OR Lane Target
    const motionAxis = this.input.getMotionTiltAxis();
    const keyAxis = this.input.getKeyboardSteerAxis();
    const prevX = this.posX;

    if (this.input.hasActiveMotionSensor()) {
      this.targetX = motionAxis * 2.35;
      this.posX = THREE.MathUtils.damp(this.posX, this.targetX, 12, dt);
    } else if (keyAxis !== 0) {
      this.targetX = THREE.MathUtils.clamp(this.targetX + keyAxis * 7.5 * dt, -2.35, 2.35);
      this.posX = THREE.MathUtils.damp(this.posX, this.targetX, 14, dt);
      // Sync laneIdx to closest lane so tapping after holding stays predictable
      this.laneIdx = this.targetX < -0.9 ? 0 : this.targetX > 0.9 ? 2 : 1;
    } else {
      this.posX = THREE.MathUtils.damp(this.posX, this.targetX, 15, dt);
    }

    const lateralVel = (this.posX - prevX) / Math.max(dt, 0.001);
    const laneTilt = THREE.MathUtils.clamp(lateralVel * 0.045 + motionAxis * 0.16, -0.48, 0.48);

    // Jump / Slide kinematics
    if (this.slideTimer > 0) {
      this.slideTimer = Math.max(0, this.slideTimer - dt);
    }

    if (!this.isGrounded) {
      this.velY -= 34.0 * dt;
      this.posY += this.velY * dt;
      if (this.posY <= 0) {
        this.posY = 0;
        this.velY = 0;
        this.isGrounded = true;
        this.spawnParticles(this.runner.root.position, 'dust', 5);
        if (this.queuedJump) this.performJump();
      }
    }

    // Segment transitions & Turns
    let seg = this.segments[this.activeSegIdx];
    const isTurnSeg = seg.kind === 'turn_left' || seg.kind === 'turn_right' || seg.kind === 'turn_t';

    if (isTurnSeg && this.segS >= seg.turnCenterS - 2.8) {
      if (this.tryExecuteTurn()) {
        seg = this.segments[this.activeSegIdx];
      }
    }

    if (this.segS >= seg.length) {
      if (isTurnSeg) {
        if (this.powerUps.has('shield')) {
          this.powerUps.delete('shield');
          this.queuedTurn = seg.kind === 'turn_left' ? 'left' : 'right';
          this.tryExecuteTurn();
          seg = this.segments[this.activeSegIdx];
          this.spawnParticles(this.runner.root.position, 'jade', 16);
        } else {
          this.triggerCrash('Smashed into the temple wall');
          return;
        }
      } else {
        this.segS -= seg.length;
        this.activeSegIdx += 1;
        seg = this.segments[this.activeSegIdx];
      }
    }

    while (this.segments.length - this.activeSegIdx < 9) {
      this.appendSegment();
    }
    while (this.activeSegIdx > 2) {
      const old = this.segments.shift()!;
      this.scene.remove(old.group);
      this.activeSegIdx -= 1;
    }

    // Chasm & Half-bridge edge checks
    if (seg.kind === 'gap' && this.segS > seg.gapStartS + 0.35 && this.segS < seg.gapEndS - 0.35) {
      if (this.posY <= 0.15 && !hasBoost) {
        this.fallingVoid = true;
        this.velY = -4;
        this.triggerCrash('Fell into the temple chasm');
        return;
      }
    }

    if (
      (seg.kind === 'half_left' || seg.kind === 'half_right') &&
      this.segS > 1.7 &&
      this.segS < seg.length - 1.7
    ) {
      if ((this.posX < seg.validXMin || this.posX > seg.validXMax) && this.posY <= 0.2 && !hasBoost) {
        this.fallingVoid = true;
        this.velY = -4;
        this.triggerCrash('Slipped off the collapsed viaduct');
        return;
      }
    }

    // Obstacle collisions
    for (const obs of seg.obstacles) {
      if (obs.hit) continue;
      if (Math.abs(this.segS - obs.s) < 0.72) {
        if (this.posX >= obs.xMin - 0.28 && this.posX <= obs.xMax + 0.28) {
          if (obs.kind === 'jump_low') {
            if (this.posY < 0.82) {
              obs.hit = true;
              this.handleObstacleHit(this.posY <= 0.55, 'Tripped on a temple barrier');
            }
          } else if (obs.kind === 'slide_high') {
            if (this.slideTimer <= 0) {
              obs.hit = true;
              this.handleObstacleHit(true, 'Struck a carved stone lintel');
            }
          } else if (obs.kind === 'pillar') {
            obs.hit = true;
            const edgeDist = Math.min(
              Math.abs(this.posX - obs.xMin),
              Math.abs(this.posX - obs.xMax)
            );
            this.handleObstacleHit(edgeDist > 0.32, 'Collided with an ancient obelisk');
          }
          if (this.crashTimer > 0) return;
        }
      }
    }

    // Collectibles & Magnet
    const magnetLevel = this.saveData.upgrades.magnet || 1;
    const hasMagnet = this.powerUps.has('magnet');
    const magnetRadius = hasMagnet ? 4.5 + magnetLevel * 0.9 : 1.15;
    const runnerYCenter = this.posY + (this.slideTimer > 0 ? 0.55 : 1.0);

    for (const item of seg.collectibles) {
      if (item.collected) continue;
      item.mesh.rotation.y += dt * 3.2;

      const ds = item.s - this.segS;
      const dx = item.x - this.posX;
      const dy = item.y - runnerYCenter;
      const distSq = ds * ds + dx * dx + dy * dy;

      if (hasMagnet && item.kind !== 'powerup' && distSq < magnetRadius * magnetRadius) {
        item.s = THREE.MathUtils.damp(item.s, this.segS, 14, dt);
        item.x = THREE.MathUtils.damp(item.x, this.posX, 14, dt);
        item.y = THREE.MathUtils.damp(item.y, runnerYCenter, 14, dt);
        item.mesh.position.set(item.x, item.y, -item.s);
      }

      if (distSq < 1.35 * 1.35) {
        item.collected = true;
        item.mesh.visible = false;

        if (item.kind === 'coin') {
          const val = this.powerUps.has('multiplier') ? 2 : 1;
          this.runCoins += val;
          this.score += 10 * mult;
          audioEngine.playCoin(false);
          this.spawnParticles(this.runner.root.position, 'gold', 5);
        } else if (item.kind === 'gem') {
          const val = this.powerUps.has('multiplier') ? 10 : 5;
          this.runCoins += val;
          this.score += 50 * mult;
          audioEngine.playCoin(true);
          this.spawnParticles(this.runner.root.position, 'jade', 10);
        } else if (item.kind === 'powerup' && item.powerUpType) {
          this.activatePowerUp(item.powerUpType);
        }
      }
    }

    // Update Runner World Transform & State-Blended Skeletal Animation
    segmentLocalToWorld(seg, this.segS, this.posX, this.posY, this.runner.root.position);
    const targetYaw = (-seg.dir * Math.PI) / 2;
    this.camHeadingYaw = this.dampAngle(this.camHeadingYaw, targetYaw, 10, dt);
    this.runner.root.rotation.y = this.camHeadingYaw;

    let animState: RunnerAnimState = 'run';
    if (!this.isGrounded) animState = 'jump';
    else if (this.slideTimer > 0) animState = 'slide';
    else if (this.stumbleTimer > 0) animState = 'stumble';

    const speedRatio = THREE.MathUtils.clamp((this.currentSpeed - 14.5) / 16, 0, 1.3);
    const slideProgress = this.slideTimer > 0 ? 1 - this.slideTimer / this.slideDuration : 0;

    this.runner.updateAnimation(
      dt,
      this.elapsed,
      animState,
      speedRatio,
      laneTilt,
      this.velY,
      slideProgress,
      this.powerUps.has('shield'),
      hasBoost,
      () => {
        const surface =
          seg.kind === 'half_left' || seg.kind === 'half_right' ? 'wood' : 'stone';
        audioEngine.playFootstep(surface);
      }
    );

    this.updateGuardians(seg);
    this.updateAtmosphere(dt, seg.biome);
    this.updateChaseCamera(dt, seg);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.065) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private dampAngle(current: number, target: number, lambda: number, dt: number): number {
    let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * (1 - Math.exp(-lambda * dt));
  }

  private updateGuardians(seg: TrackSegment): void {
    const showBeasts = this.dangerTimer > 0 || this.crashTimer > 0;
    const chaseOffset = this.crashTimer > 0 ? 1.55 : 2.85;

    for (let i = 0; i < this.guardians.length; i++) {
      const beast = this.guardians[i];
      beast.root.visible = showBeasts;
      if (!showBeasts) continue;

      const lateral = i === 0 ? -0.95 : 0.95;
      segmentLocalToWorld(
        seg,
        this.segS - chaseOffset - i * 0.45,
        this.posX * 0.65 + lateral,
        0,
        beast.root.position
      );
      beast.root.rotation.y = this.camHeadingYaw;
      beast.update(this.elapsed, i);
    }
  }

  private updateAtmosphere(dt: number, biome: BiomeType): void {
    if (biome === 'jungle') {
      _fogColorTarget.setHex(0x524231);
      this.skyDome.setBiomeColors(0x284e68, 0xd1945a, 0xffe2a8);
    } else if (biome === 'viaduct') {
      _fogColorTarget.setHex(0x4c3428);
      this.skyDome.setBiomeColors(0x252d47, 0xb85e3a, 0xffb275);
    } else {
      _fogColorTarget.setHex(0x161412);
      this.skyDome.setBiomeColors(0x0d1016, 0x2a1f19, 0xff8a47);
    }

    (this.scene.fog as THREE.FogExp2).color.lerp(_fogColorTarget, 1 - Math.exp(-1.5 * dt));

    const rPos = this.runner.root.position;
    this.keyLight.position.set(rPos.x + 16, 28, rPos.z + 12);
    this.keyLight.target.position.copy(rPos);
    this.abyssPlane.position.set(rPos.x, -22, rPos.z);
  }

  private updateChaseCamera(dt: number, seg: TrackSegment): void {
    const fwd = getForwardVec(seg.dir);
    const rgt = getRightVec(seg.dir);
    const rPos = this.runner.root.position;

    const hasBoost = this.powerUps.has('boost');
    const targetFov = hasBoost
      ? 74
      : 64 + THREE.MathUtils.clamp((this.currentSpeed - 14.5) * 0.55, 0, 7);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
    this.camera.updateProjectionMatrix();

    _camTargetPos
      .copy(rPos)
      .addScaledVector(fwd, -5.6)
      .addScaledVector(rgt, -this.posX * 0.25);
    _camTargetPos.y = Math.max(2.6, rPos.y * 0.55 + 3.35);

    _camLookTarget.copy(rPos).addScaledVector(fwd, 9.5);
    _camLookTarget.y = rPos.y * 0.4 + 1.35;

    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _camTargetPos.x, 11, dt);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _camTargetPos.y, 11, dt);
    this.camPos.z = THREE.MathUtils.damp(this.camPos.z, _camTargetPos.z, 11, dt);

    this.camLook.x = THREE.MathUtils.damp(this.camLook.x, _camLookTarget.x, 12, dt);
    this.camLook.y = THREE.MathUtils.damp(this.camLook.y, _camLookTarget.y, 12, dt);
    this.camLook.z = THREE.MathUtils.damp(this.camLook.z, _camLookTarget.z, 12, dt);

    this.camera.position.copy(this.camPos);

    if (this.camShake > 0) {
      this.camShake = Math.max(0, this.camShake - dt * 1.8);
      this.camera.position.x += (Math.random() - 0.5) * this.camShake * 0.65;
      this.camera.position.y += (Math.random() - 0.5) * this.camShake * 0.65;
    }

    this.camera.lookAt(this.camLook);
    this.skyDome.mesh.position.copy(this.camera.position);
  }

  private emitHud(): void {
    const seg = this.segments[this.activeSegIdx];
    let turnHint: 'left' | 'right' | 'choice' | null = null;
    if (seg && (seg.kind === 'turn_left' || seg.kind === 'turn_right' || seg.kind === 'turn_t')) {
      if (this.segS >= seg.turnCenterS - 8.0) {
        turnHint =
          seg.kind === 'turn_left' ? 'left' : seg.kind === 'turn_right' ? 'right' : 'choice';
      }
    }

    const baseMult = this.saveData.upgrades.multiplier || 1;
    const mult = baseMult * (this.powerUps.has('multiplier') ? 2 : 1);
    const biomeLabel =
      seg?.biome === 'viaduct'
        ? 'Collapsed Viaduct'
        : seg?.biome === 'sanctum'
          ? 'Inner Sanctum'
          : 'Jungle Causeway';

    this.callbacks.onHudUpdate({
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      runCoins: this.runCoins,
      multiplier: mult,
      speedRatio: THREE.MathUtils.clamp((this.currentSpeed - 14.5) / 13, 0, 1),
      dangerTimer: this.dangerTimer,
      hasShield: this.powerUps.has('shield'),
      activePowerUps: Array.from(this.powerUps.values()).map((p) => ({ ...p })),
      turnHint,
      deathReason: this.deathReason,
      biomeName: biomeLabel,
    });
  }

  private onResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  };

  private onContextRestored = (): void => {
    this.startLoop();
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(this.clock.getDelta(), 0.05);
      this.elapsed += dt;

      this.stepSimulation(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    this.input.dispose();
    window.removeEventListener('resize', this.onResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.runner.dispose();
    this.guardians.forEach((g) => g.dispose());
    this.trackBuilder.dispose();
    this.skyDome.dispose();
    this.textures.dispose();
    this.particleGeo.dispose();
    Object.values(this.particleMats).forEach((m) => m.dispose());
    this.abyssPlane.geometry.dispose();
    (this.abyssPlane.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
