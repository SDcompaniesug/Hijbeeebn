import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';
import { PowerUpType } from './types';

export type CardinalDir = 0 | 1 | 2 | 3;

export type BiomeType = 'jungle' | 'viaduct' | 'sanctum';

export type SegmentKind =
  | 'straight'
  | 'gap'
  | 'half_left'
  | 'half_right'
  | 'turn_left'
  | 'turn_right'
  | 'turn_t';

export type ObstacleKind = 'jump_low' | 'slide_high' | 'pillar';

export interface TrackObstacle {
  id: number;
  kind: ObstacleKind;
  s: number;
  xMin: number;
  xMax: number;
  fatal: boolean;
  hit: boolean;
  mesh: THREE.Object3D;
}

export interface TrackCollectible {
  id: number;
  kind: 'coin' | 'gem' | 'powerup';
  powerUpType?: PowerUpType;
  s: number;
  x: number;
  y: number;
  collected: boolean;
  mesh: THREE.Object3D;
}

export interface TrackSegment {
  id: number;
  index: number;
  kind: SegmentKind;
  biome: BiomeType;
  dir: CardinalDir;
  startPos: THREE.Vector3;
  length: number;
  width: number;
  turnCenterS: number;
  gapStartS: number;
  gapEndS: number;
  validXMin: number;
  validXMax: number;
  obstacles: TrackObstacle[];
  collectibles: TrackCollectible[];
  group: THREE.Group;
  chosenBranch?: 'left' | 'right';
}

export const TRACK_WIDTH = 6.4;
export const HALF_TRACK = TRACK_WIDTH / 2;
export const LANE_POSITIONS = [-2.0, 0, 2.0] as const;

const DIR_FORWARD: Record<CardinalDir, THREE.Vector3> = {
  0: new THREE.Vector3(0, 0, -1),
  1: new THREE.Vector3(1, 0, 0),
  2: new THREE.Vector3(0, 0, 1),
  3: new THREE.Vector3(-1, 0, 0),
};

const DIR_RIGHT: Record<CardinalDir, THREE.Vector3> = {
  0: new THREE.Vector3(1, 0, 0),
  1: new THREE.Vector3(0, 0, 1),
  2: new THREE.Vector3(-1, 0, 0),
  3: new THREE.Vector3(0, 0, -1),
};

export function getForwardVec(dir: CardinalDir): THREE.Vector3 {
  return DIR_FORWARD[dir];
}

export function getRightVec(dir: CardinalDir): THREE.Vector3 {
  return DIR_RIGHT[dir];
}

export function turnDirLeft(dir: CardinalDir): CardinalDir {
  return ((dir + 3) % 4) as CardinalDir;
}

export function turnDirRight(dir: CardinalDir): CardinalDir {
  return ((dir + 1) % 4) as CardinalDir;
}

export function segmentLocalToWorld(
  seg: TrackSegment,
  s: number,
  x: number,
  y: number,
  out: THREE.Vector3
): THREE.Vector3 {
  const fwd = DIR_FORWARD[seg.dir];
  const rgt = DIR_RIGHT[seg.dir];
  out.set(
    seg.startPos.x + fwd.x * s + rgt.x * x,
    seg.startPos.y + y,
    seg.startPos.z + fwd.z * s + rgt.z * x
  );
  return out;
}

export class TempleTrackBuilder {
  private nextId = 1;
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  private sandstoneMat: THREE.MeshStandardMaterial;
  private sanctumFloorMat: THREE.MeshStandardMaterial;
  private woodMat: THREE.MeshStandardMaterial;
  private wallMat: THREE.MeshStandardMaterial;
  private darkStoneMat: THREE.MeshStandardMaterial;
  private cliffMat: THREE.MeshStandardMaterial;
  private goldMat: THREE.MeshStandardMaterial;
  private gemEmeraldMat: THREE.MeshStandardMaterial;
  private gemRubyMat: THREE.MeshStandardMaterial;
  private foliageMat: THREE.MeshStandardMaterial;
  private barkMat: THREE.MeshStandardMaterial;
  private emberMat: THREE.MeshStandardMaterial;
  private powerMats: Record<PowerUpType, THREE.MeshStandardMaterial>;

  private coinGeo: THREE.BufferGeometry;
  private gemGeo: THREE.BufferGeometry;
  private powerOrbGeo: THREE.BufferGeometry;
  private powerRingGeo: THREE.BufferGeometry;
  private slabFullGeo: THREE.BufferGeometry;
  private slabHalfGeo: THREE.BufferGeometry;
  private curbGeo: THREE.BufferGeometry;
  private pillarGeo: THREE.BufferGeometry;
  private pillarCapGeo: THREE.BufferGeometry;
  private palmTrunkGeo: THREE.BufferGeometry;
  private palmFrondGeo: THREE.BufferGeometry;
  private cliffCragGeo: THREE.BufferGeometry;
  private lintelBeamGeo: THREE.BufferGeometry;
  private lowBarrierGeo: THREE.BufferGeometry;
  private brazierBowlGeo: THREE.BufferGeometry;
  private archRoofGeo: THREE.BufferGeometry;

  constructor(textures: ProceduralTextureSet) {
    const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const regMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    this.sandstoneMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.sandstoneMap,
        bumpMap: textures.sandstoneBump,
        bumpScale: 0.08,
        roughness: 0.85,
        metalness: 0.04,
      })
    );
    this.sanctumFloorMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.sanctumMap,
        bumpMap: textures.sanctumBump,
        bumpScale: 0.07,
        roughness: 0.6,
        metalness: 0.16,
      })
    );
    this.woodMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.woodMap,
        bumpMap: textures.woodBump,
        bumpScale: 0.06,
        roughness: 0.84,
        metalness: 0.03,
      })
    );
    this.wallMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.mossWallMap,
        bumpMap: textures.mossWallBump,
        bumpScale: 0.06,
        roughness: 0.88,
        metalness: 0.04,
      })
    );
    this.darkStoneMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x352f29,
        roughness: 0.86,
        metalness: 0.08,
      })
    );
    this.cliffMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.cliffMap,
        roughness: 0.94,
        metalness: 0.02,
      })
    );
    this.goldMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xf6c445,
        emissive: 0x6b4504,
        emissiveIntensity: 0.35,
        roughness: 0.2,
        metalness: 0.92,
      })
    );
    this.gemEmeraldMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x047857,
        emissiveIntensity: 0.65,
        roughness: 0.15,
        metalness: 0.3,
      })
    );
    this.gemRubyMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0x991b1b,
        emissiveIntensity: 0.65,
        roughness: 0.15,
        metalness: 0.3,
      })
    );
    this.foliageMat = regMat(
      new THREE.MeshStandardMaterial({
        map: textures.foliageMap,
        roughness: 0.82,
        metalness: 0.0,
        side: THREE.DoubleSide,
      })
    );
    this.barkMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x4f3b28,
        roughness: 0.92,
        metalness: 0.0,
      })
    );
    this.emberMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xff8c29,
        emissive: 0xff4d00,
        emissiveIntensity: 2.1,
        roughness: 0.25,
      })
    );

    this.powerMats = {
      magnet: regMat(
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 0.9,
          roughness: 0.2,
          metalness: 0.5,
        })
      ),
      shield: regMat(
        new THREE.MeshStandardMaterial({
          color: 0x10b981,
          emissive: 0x059669,
          emissiveIntensity: 0.9,
          roughness: 0.2,
          metalness: 0.5,
        })
      ),
      boost: regMat(
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 1.0,
          roughness: 0.2,
          metalness: 0.6,
        })
      ),
      multiplier: regMat(
        new THREE.MeshStandardMaterial({
          color: 0xe879f9,
          emissive: 0xa21caf,
          emissiveIntensity: 0.9,
          roughness: 0.2,
          metalness: 0.5,
        })
      ),
    };

    // Sculpted collectible geometries
    this.coinGeo = regGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 18));
    this.coinGeo.rotateX(Math.PI / 2);

    this.gemGeo = regGeo(new THREE.OctahedronGeometry(0.34, 0));
    this.powerOrbGeo = regGeo(new THREE.OctahedronGeometry(0.42, 1));
    this.powerRingGeo = regGeo(new THREE.TorusGeometry(0.58, 0.05, 8, 20));

    // Architectural & terrain geometries
    this.slabFullGeo = regGeo(new THREE.BoxGeometry(TRACK_WIDTH, 1.5, 18));
    this.slabHalfGeo = regGeo(new THREE.BoxGeometry(TRACK_WIDTH * 0.48, 0.48, 18));
    this.curbGeo = regGeo(new THREE.BoxGeometry(0.58, 0.52, 18));
    this.pillarGeo = regGeo(new THREE.BoxGeometry(0.92, 4.8, 0.92));
    this.pillarCapGeo = regGeo(new THREE.BoxGeometry(1.24, 0.45, 1.24));

    // Curved organic palm trunk using TubeGeometry
    const palmCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -1.5, 0),
      new THREE.Vector3(0.35, 1.2, 0.1),
      new THREE.Vector3(0.95, 3.8, -0.1),
      new THREE.Vector3(1.1, 6.2, 0.15),
    ]);
    this.palmTrunkGeo = regGeo(new THREE.TubeGeometry(palmCurve, 12, 0.24, 7, false));

    // Curved palm frond blade using ExtrudeGeometry
    const frondShape = new THREE.Shape();
    frondShape.moveTo(0, 0);
    frondShape.quadraticCurveTo(0.42, 1.1, 0.25, 2.3);
    frondShape.quadraticCurveTo(0, 2.7, -0.05, 2.9);
    frondShape.quadraticCurveTo(-0.28, 1.8, 0, 0);
    this.palmFrondGeo = regGeo(
      new THREE.ExtrudeGeometry(frondShape, {
        depth: 0.03,
        bevelEnabled: false,
        curveSegments: 6,
      })
    );
    this.palmFrondGeo.rotateX(Math.PI / 2.6);

    // Jagged cliff crag rock
    this.cliffCragGeo = regGeo(new THREE.DodecahedronGeometry(4.2, 1));

    this.lintelBeamGeo = regGeo(new THREE.BoxGeometry(TRACK_WIDTH - 0.45, 0.95, 0.92));
    this.lowBarrierGeo = regGeo(new THREE.CylinderGeometry(0.34, 0.42, TRACK_WIDTH - 0.9, 12));
    this.lowBarrierGeo.rotateZ(Math.PI / 2);
    this.brazierBowlGeo = regGeo(new THREE.CylinderGeometry(0.48, 0.25, 0.36, 8));
    this.archRoofGeo = regGeo(new THREE.BoxGeometry(TRACK_WIDTH + 2.6, 0.9, 1.4));
  }

  private getFloorMat(biome: BiomeType): THREE.MeshStandardMaterial {
    if (biome === 'sanctum') return this.sanctumFloorMat;
    return this.sandstoneMat;
  }

  private buildPalmTree(side: -1 | 1): THREE.Group {
    const palm = new THREE.Group();
    const trunk = new THREE.Mesh(this.palmTrunkGeo, this.barkMat);
    trunk.scale.x = side * 0.9;
    palm.add(trunk);

    const crownX = side * 0.99;
    const crownY = 6.1;
    const fronds = 6;
    for (let f = 0; f < fronds; f++) {
      const frond = new THREE.Mesh(this.palmFrondGeo, this.foliageMat);
      frond.position.set(crownX, crownY, 0.15);
      frond.rotation.y = (f / fronds) * Math.PI * 2;
      frond.rotation.z = 0.12;
      palm.add(frond);
    }
    return palm;
  }

  private buildTempleArch(z: number, biome: BiomeType): THREE.Group {
    const arch = new THREE.Group();
    arch.position.set(0, 0, z);

    for (const side of [-1, 1] as const) {
      const col = new THREE.Mesh(this.pillarGeo, this.wallMat);
      col.scale.set(1.1, 1.15, 1.1);
      col.position.set(side * (HALF_TRACK + 0.72), 2.5, 0);
      col.castShadow = true;
      col.receiveShadow = true;
      arch.add(col);
    }

    const lintel = new THREE.Mesh(this.archRoofGeo, this.wallMat);
    lintel.position.set(0, 5.4, 0);
    lintel.castShadow = true;
    arch.add(lintel);

    const stepCap = new THREE.Mesh(this.archRoofGeo, this.darkStoneMat);
    stepCap.scale.set(0.84, 0.65, 0.85);
    stepCap.position.set(0, 6.05, 0);
    arch.add(stepCap);

    if (biome === 'sanctum') {
      const goldTrim = new THREE.Mesh(this.archRoofGeo, this.goldMat);
      goldTrim.scale.set(0.95, 0.15, 1.04);
      goldTrim.position.set(0, 4.95, 0);
      arch.add(goldTrim);
    }

    return arch;
  }

  private buildSideDecor(
    group: THREE.Group,
    length: number,
    biome: BiomeType,
    index: number,
    skipLeft = false,
    skipRight = false
  ): void {
    // Stepped stone foundation underneath the causeway so bridges look monumental
    const foundation = new THREE.Mesh(this.slabFullGeo, this.darkStoneMat);
    foundation.scale.set(0.75, 4.5, length / 18);
    foundation.position.set(0, -4.6, -length / 2);
    group.add(foundation);

    if (index % 2 === 1 && length >= 16) {
      group.add(this.buildTempleArch(-length * 0.5, biome));
    }

    for (const side of [-1, 1] as const) {
      if ((side === -1 && skipLeft) || (side === 1 && skipRight)) continue;

      const curb = new THREE.Mesh(this.curbGeo, this.wallMat);
      curb.scale.z = length / 18;
      curb.position.set(side * (HALF_TRACK + 0.15), 0.2, -length / 2);
      curb.receiveShadow = true;
      curb.castShadow = true;
      group.add(curb);

      const steps = Math.max(1, Math.floor(length / 9));
      for (let i = 0; i < steps; i++) {
        const z = -4.5 - i * 9;
        if (biome === 'sanctum' || i % 2 === 0) {
          const pillar = new THREE.Mesh(this.pillarGeo, this.wallMat);
          pillar.position.set(side * (HALF_TRACK + 0.78), 2.1, z);
          pillar.castShadow = true;
          pillar.receiveShadow = true;
          group.add(pillar);

          const cap = new THREE.Mesh(this.pillarCapGeo, this.darkStoneMat);
          cap.position.set(side * (HALF_TRACK + 0.78), 4.55, z);
          group.add(cap);

          if (i % 2 === 0) {
            const bowl = new THREE.Mesh(this.brazierBowlGeo, this.darkStoneMat);
            bowl.position.set(side * (HALF_TRACK + 0.12), 2.15, z);
            group.add(bowl);

            const flame = new THREE.Mesh(this.gemGeo, this.emberMat);
            flame.scale.set(0.65, 1.25, 0.65);
            flame.position.set(side * (HALF_TRACK + 0.12), 2.52, z);
            group.add(flame);
          }
        }

        // Flanking canyon cliffs & curved jungle palms
        if (biome !== 'sanctum') {
          const cliffX = side * (HALF_TRACK + 7.5 + (i % 2) * 2.5);
          const crag = new THREE.Mesh(this.cliffCragGeo, this.cliffMat);
          crag.scale.set(1.1, 2.2, 1.3);
          crag.position.set(cliffX, -7.5, z - 2);
          crag.rotation.y = (i + index) * 0.9;
          group.add(crag);

          if ((i + index) % 2 === 0) {
            const palm = this.buildPalmTree(side);
            palm.position.set(side * (HALF_TRACK + 3.2), -0.4, z - 1.2);
            palm.rotation.y = side === -1 ? 0.25 : -0.25;
            group.add(palm);
          }
        }
      }
    }
  }

  private spawnCoinArc(
    seg: TrackSegment,
    startS: number,
    endS: number,
    laneX: number,
    peakY: number,
    count: number
  ): void {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const s = THREE.MathUtils.lerp(startS, endS, t);
      const arcY = peakY > 0 ? Math.sin(t * Math.PI) * peakY : 0;
      const y = 0.85 + arcY;

      const isGem = i === Math.floor(count / 2) && count >= 5 && Math.random() < 0.26;
      const mesh = new THREE.Mesh(
        isGem ? this.gemGeo : this.coinGeo,
        isGem ? (Math.random() < 0.5 ? this.gemEmeraldMat : this.gemRubyMat) : this.goldMat
      );
      mesh.position.set(laneX, y, -s);
      seg.group.add(mesh);

      seg.collectibles.push({
        id: this.nextId++,
        kind: isGem ? 'gem' : 'coin',
        s,
        x: laneX,
        y,
        collected: false,
        mesh,
      });
    }
  }

  private spawnPowerUp(seg: TrackSegment, s: number, x: number): void {
    const types: PowerUpType[] = ['magnet', 'shield', 'boost', 'multiplier'];
    const pType = types[Math.floor(Math.random() * types.length)];

    const holder = new THREE.Group();
    const core = new THREE.Mesh(this.powerOrbGeo, this.powerMats[pType]);
    const ring = new THREE.Mesh(this.powerRingGeo, this.goldMat);
    holder.add(core);
    holder.add(ring);
    holder.position.set(x, 1.15, -s);
    seg.group.add(holder);

    seg.collectibles.push({
      id: this.nextId++,
      kind: 'powerup',
      powerUpType: pType,
      s,
      x,
      y: 1.15,
      collected: false,
      mesh: holder,
    });
  }

  private addObstacle(
    seg: TrackSegment,
    kind: ObstacleKind,
    s: number,
    laneIdx: number
  ): void {
    if (kind === 'jump_low') {
      const grp = new THREE.Group();
      const log = new THREE.Mesh(this.lowBarrierGeo, this.woodMat);
      log.position.y = 0.44;
      log.castShadow = true;
      grp.add(log);

      for (const lx of [-2.0, 0, 2.0]) {
        const band = new THREE.Mesh(this.brazierBowlGeo, this.darkStoneMat);
        band.scale.set(0.75, 0.9, 0.75);
        band.position.set(lx, 0.72, 0);
        grp.add(band);

        const ember = new THREE.Mesh(this.gemGeo, this.emberMat);
        ember.scale.set(0.55, 0.95, 0.55);
        ember.position.set(lx, 1.04, 0);
        grp.add(ember);
      }

      grp.position.set(0, 0, -s);
      seg.group.add(grp);

      seg.obstacles.push({
        id: this.nextId++,
        kind: 'jump_low',
        s,
        xMin: -HALF_TRACK,
        xMax: HALF_TRACK,
        fatal: true,
        hit: false,
        mesh: grp,
      });

      this.spawnCoinArc(seg, s - 2.6, s + 2.6, LANE_POSITIONS[laneIdx], 1.75, 5);
    } else if (kind === 'slide_high') {
      const grp = new THREE.Group();
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(this.pillarGeo, this.wallMat);
        post.scale.set(0.75, 0.78, 0.75);
        post.position.set(side * (HALF_TRACK - 0.15), 1.8, 0);
        post.castShadow = true;
        grp.add(post);
      }
      const beam = new THREE.Mesh(this.lintelBeamGeo, this.wallMat);
      beam.position.set(0, 1.85, 0);
      beam.castShadow = true;
      grp.add(beam);

      const trim = new THREE.Mesh(this.lintelBeamGeo, this.goldMat);
      trim.scale.set(1.01, 0.16, 1.06);
      trim.position.set(0, 1.42, 0);
      grp.add(trim);

      grp.position.set(0, 0, -s);
      seg.group.add(grp);

      seg.obstacles.push({
        id: this.nextId++,
        kind: 'slide_high',
        s,
        xMin: -HALF_TRACK,
        xMax: HALF_TRACK,
        fatal: true,
        hit: false,
        mesh: grp,
      });

      this.spawnCoinArc(seg, s - 2.4, s + 2.4, LANE_POSITIONS[laneIdx], 0, 4);
    } else {
      const laneX = LANE_POSITIONS[laneIdx];
      const grp = new THREE.Group();

      const plinth = new THREE.Mesh(this.pillarCapGeo, this.wallMat);
      plinth.scale.set(1.2, 1.1, 1.2);
      plinth.position.y = 0.22;
      grp.add(plinth);

      const obelisk = new THREE.Mesh(this.pillarGeo, this.darkStoneMat);
      obelisk.scale.set(1.22, 0.88, 1.22);
      obelisk.position.y = 2.15;
      obelisk.castShadow = true;
      grp.add(obelisk);

      const cap = new THREE.Mesh(this.pillarCapGeo, this.goldMat);
      cap.scale.set(1.15, 0.9, 1.15);
      cap.position.y = 4.15;
      grp.add(cap);

      grp.position.set(laneX, 0, -s);
      seg.group.add(grp);

      seg.obstacles.push({
        id: this.nextId++,
        kind: 'pillar',
        s,
        xMin: laneX - 0.75,
        xMax: laneX + 0.75,
        fatal: true,
        hit: false,
        mesh: grp,
      });
    }
  }

  public createSegment(
    index: number,
    startPos: THREE.Vector3,
    dir: CardinalDir,
    kind: SegmentKind,
    biome: BiomeType,
    difficulty: number
  ): TrackSegment {
    const group = new THREE.Group();
    group.position.copy(startPos);
    group.rotation.y = (-dir * Math.PI) / 2;

    const isTurn = kind === 'turn_left' || kind === 'turn_right' || kind === 'turn_t';
    const length = isTurn ? 12.2 : 18;

    const seg: TrackSegment = {
      id: this.nextId++,
      index,
      kind,
      biome,
      dir,
      startPos: startPos.clone(),
      length,
      width: TRACK_WIDTH,
      turnCenterS: 9.0,
      gapStartS: kind === 'gap' ? 6.6 : -1,
      gapEndS: kind === 'gap' ? 11.4 : -1,
      validXMin: kind === 'half_right' ? -0.15 : -HALF_TRACK,
      validXMax: kind === 'half_left' ? 0.15 : HALF_TRACK,
      obstacles: [],
      collectibles: [],
      group,
      chosenBranch: kind === 'turn_t' ? 'right' : undefined,
    };

    const floorMat = this.getFloorMat(biome);

    if (kind === 'gap') {
      const entryLen = 6.6;
      const exitLen = 6.6;
      const entrySlab = new THREE.Mesh(this.slabFullGeo, floorMat);
      entrySlab.scale.z = entryLen / 18;
      entrySlab.position.set(0, -0.75, -entryLen / 2);
      entrySlab.receiveShadow = true;
      group.add(entrySlab);

      const exitSlab = new THREE.Mesh(this.slabFullGeo, floorMat);
      exitSlab.scale.z = exitLen / 18;
      exitSlab.position.set(0, -0.75, -(11.4 + exitLen / 2));
      exitSlab.receiveShadow = true;
      group.add(exitSlab);

      for (const lipZ of [-6.5, -11.5]) {
        const warn = new THREE.Mesh(this.lintelBeamGeo, this.woodMat);
        warn.scale.set(1.0, 0.25, 0.55);
        warn.position.set(0, 0.04, lipZ);
        group.add(warn);
      }

      this.buildSideDecor(group, entryLen, biome, index);
      const coinLane = LANE_POSITIONS[Math.floor(Math.random() * 3)];
      this.spawnCoinArc(seg, 6.2, 11.8, coinLane, 1.9, 5);
    } else if (kind === 'half_left' || kind === 'half_right') {
      const sideSign = kind === 'half_left' ? -1 : 1;
      const halfSlab = new THREE.Mesh(this.slabHalfGeo, this.woodMat);
      halfSlab.position.set(sideSign * (TRACK_WIDTH * 0.25), -0.24, -length / 2);
      halfSlab.receiveShadow = true;
      halfSlab.castShadow = true;
      group.add(halfSlab);

      // Broken timber support beams underneath the intact half
      for (const bz of [-4, -9, -14]) {
        const strut = new THREE.Mesh(this.pillarGeo, this.barkMat);
        strut.scale.set(0.45, 1.4, 0.45);
        strut.position.set(sideSign * 1.6, -3.5, bz);
        group.add(strut);
      }

      for (const tz of [-0.75, -17.25]) {
        const cap = new THREE.Mesh(this.slabFullGeo, floorMat);
        cap.scale.z = 1.5 / 18;
        cap.position.set(0, -0.75, tz);
        cap.receiveShadow = true;
        group.add(cap);
      }

      this.buildSideDecor(
        group,
        length,
        biome,
        index,
        kind === 'half_right',
        kind === 'half_left'
      );
      this.spawnCoinArc(seg, 3.0, 15.0, sideSign * 1.65, 0, 6);
    } else if (isTurn) {
      const slab = new THREE.Mesh(this.slabFullGeo, floorMat);
      slab.scale.z = length / 18;
      slab.position.set(0, -0.75, -length / 2);
      slab.receiveShadow = true;
      group.add(slab);

      const endWall = new THREE.Mesh(this.slabFullGeo, this.wallMat);
      endWall.scale.set(1.06, 2.8, 0.14);
      endWall.position.set(0, 1.9, -12.6);
      endWall.castShadow = true;
      endWall.receiveShadow = true;
      group.add(endWall);

      if (kind === 'turn_left' || kind === 'turn_right') {
        const arrowDir = kind === 'turn_left' ? -1 : 1;
        const bar = new THREE.Mesh(this.lintelBeamGeo, this.goldMat);
        bar.scale.set(0.45, 0.08, 0.4);
        bar.position.set(arrowDir * 0.6, 0.02, -9.0);
        group.add(bar);
      }

      for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(this.curbGeo, this.wallMat);
        curb.scale.z = 5.9 / 18;
        curb.position.set(side * (HALF_TRACK + 0.15), 0.2, -2.95);
        group.add(curb);

        const openSide =
          kind === 'turn_t' ||
          (kind === 'turn_left' && side === -1) ||
          (kind === 'turn_right' && side === 1);

        if (!openSide) {
          const blockWall = new THREE.Mesh(this.curbGeo, this.wallMat);
          blockWall.scale.set(1.2, 7.0, 6.3 / 18);
          blockWall.position.set(side * (HALF_TRACK + 0.2), 1.6, -9.05);
          group.add(blockWall);
        } else {
          if (kind === 'turn_t') {
            const stub = new THREE.Mesh(this.slabFullGeo, floorMat);
            stub.scale.z = 16 / 18;
            stub.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
            stub.position.set(side * (HALF_TRACK + 8.0), -0.79, -9.0);
            stub.receiveShadow = true;
            group.add(stub);
          }

          for (const pz of [-6.0, -12.0]) {
            const p = new THREE.Mesh(this.pillarGeo, this.wallMat);
            p.position.set(side * (HALF_TRACK + 0.4), 2.1, pz);
            group.add(p);
          }
        }
      }

      this.spawnCoinArc(seg, 2.0, 7.0, 0, 0, 4);
    } else {
      const slab = new THREE.Mesh(this.slabFullGeo, floorMat);
      slab.position.set(0, -0.75, -length / 2);
      slab.receiveShadow = true;
      group.add(slab);

      this.buildSideDecor(group, length, biome, index);

      if (index >= 2) {
        const roll = Math.random();
        const safeLane = Math.floor(Math.random() * 3);

        if (roll < 0.34) {
          this.addObstacle(seg, 'jump_low', 9.0, safeLane);
        } else if (roll < 0.65) {
          this.addObstacle(seg, 'slide_high', 9.0, safeLane);
        } else {
          const blockLane = (safeLane + 1) % 3;
          this.addObstacle(seg, 'pillar', 7.5, blockLane);
          if (difficulty > 0.35 && Math.random() < 0.55) {
            const blockLane2 = (safeLane + 2) % 3;
            this.addObstacle(seg, 'pillar', 12.0, blockLane2);
          }
          this.spawnCoinArc(seg, 3.0, 14.5, LANE_POSITIONS[safeLane], 0, 6);
        }

        if (Math.random() < 0.16) {
          this.spawnPowerUp(seg, 15.2, LANE_POSITIONS[safeLane]);
        }
      } else if (index === 1) {
        this.spawnCoinArc(seg, 4.0, 14.0, 0, 0, 6);
      }
    }

    return seg;
  }

  public getNextAnchor(
    seg: TrackSegment,
    branch?: 'left' | 'right'
  ): {
    startPos: THREE.Vector3;
    dir: CardinalDir;
  } {
    if (seg.kind === 'turn_left' || seg.kind === 'turn_right' || seg.kind === 'turn_t') {
      const chosen =
        seg.kind === 'turn_left'
          ? 'left'
          : seg.kind === 'turn_right'
            ? 'right'
            : branch ?? 'right';
      const newDir = chosen === 'left' ? turnDirLeft(seg.dir) : turnDirRight(seg.dir);
      const fwdOld = DIR_FORWARD[seg.dir];
      const fwdNew = DIR_FORWARD[newDir];
      const center = seg.startPos.clone().addScaledVector(fwdOld, seg.turnCenterS);
      const nextStart = center.addScaledVector(fwdNew, HALF_TRACK);
      return { startPos: nextStart, dir: newDir };
    }

    const fwd = DIR_FORWARD[seg.dir];
    return {
      startPos: seg.startPos.clone().addScaledVector(fwd, seg.length),
      dir: seg.dir,
    };
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
