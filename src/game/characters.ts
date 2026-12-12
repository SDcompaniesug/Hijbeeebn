import * as THREE from 'three';
import { CharacterConfig } from './types';

export type RunnerAnimState = 'idle' | 'run' | 'jump' | 'slide' | 'stumble' | 'crash';

interface JointPose {
  hipY: number;
  hipRotX: number;
  hipRotY: number;
  hipRotZ: number;
  torsoRotX: number;
  torsoRotY: number;
  torsoRotZ: number;
  headRotX: number;
  headRotY: number;
  headRotZ: number;
  lShoulderX: number;
  lShoulderZ: number;
  lElbowX: number;
  rShoulderX: number;
  rShoulderZ: number;
  rElbowX: number;
  lHipX: number;
  lHipZ: number;
  lKneeX: number;
  lAnkleX: number;
  rHipX: number;
  rHipZ: number;
  rKneeX: number;
  rAnkleX: number;
}

function makeLatheLimb(
  profile: Array<[number, number]>,
  segments = 14
): THREE.LatheGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

function createOutfitTextures(): {
  pinstripeMap: THREE.CanvasTexture;
  pinkKnitMap: THREE.CanvasTexture;
  navyClothMap: THREE.CanvasTexture;
  ribbedWhiteMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  // 1. Charcoal pinstriped button-down fabric
  const pCan = document.createElement('canvas');
  pCan.width = 256;
  pCan.height = 256;
  const pCtx = pCan.getContext('2d')!;
  pCtx.fillStyle = '#33363d';
  pCtx.fillRect(0, 0, 256, 256);
  pCtx.fillStyle = 'rgba(215, 222, 232, 0.35)';
  for (let x = 0; x < 256; x += 10) {
    pCtx.fillRect(x, 0, 2, 256);
  }
  const pinstripeMap = new THREE.CanvasTexture(pCan);
  pinstripeMap.colorSpace = THREE.SRGBColorSpace;
  pinstripeMap.wrapS = THREE.RepeatWrapping;
  pinstripeMap.wrapT = THREE.RepeatWrapping;
  pinstripeMap.repeat.set(2, 2);

  // 2. Soft pastel pink knit sweater texture with subtle vertical knit weave
  const kCan = document.createElement('canvas');
  kCan.width = 256;
  kCan.height = 256;
  const kCtx = kCan.getContext('2d')!;
  kCtx.fillStyle = '#f5c7d1';
  kCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) {
    for (let x = 0; x < 256; x += 12) {
      kCtx.strokeStyle = 'rgba(224, 152, 170, 0.45)';
      kCtx.lineWidth = 1.5;
      kCtx.beginPath();
      kCtx.moveTo(x, y);
      kCtx.lineTo(x + 6, y + 6);
      kCtx.lineTo(x + 12, y);
      kCtx.stroke();
    }
  }
  const pinkKnitMap = new THREE.CanvasTexture(kCan);
  pinkKnitMap.colorSpace = THREE.SRGBColorSpace;
  pinkKnitMap.wrapS = THREE.RepeatWrapping;
  pinkKnitMap.wrapT = THREE.RepeatWrapping;
  pinkKnitMap.repeat.set(2, 2);

  // 3. Slate-navy textured cloth for Zayd's headwrap
  const nCan = document.createElement('canvas');
  nCan.width = 256;
  nCan.height = 256;
  const nCtx = nCan.getContext('2d')!;
  nCtx.fillStyle = '#2d415c';
  nCtx.fillRect(0, 0, 256, 256);
  nCtx.fillStyle = 'rgba(20, 30, 46, 0.25)';
  for (let y = 0; y < 256; y += 4) {
    nCtx.fillRect(0, y, 256, 1.5);
  }
  const navyClothMap = new THREE.CanvasTexture(nCan);
  navyClothMap.colorSpace = THREE.SRGBColorSpace;
  navyClothMap.wrapS = THREE.RepeatWrapping;
  navyClothMap.wrapT = THREE.RepeatWrapping;
  navyClothMap.repeat.set(3, 3);

  // 4. White ribbed tank top texture
  const wCan = document.createElement('canvas');
  wCan.width = 128;
  wCan.height = 128;
  const wCtx = wCan.getContext('2d')!;
  wCtx.fillStyle = '#f2f4f7';
  wCtx.fillRect(0, 0, 128, 128);
  wCtx.fillStyle = 'rgba(198, 204, 212, 0.4)';
  for (let x = 0; x < 128; x += 6) {
    wCtx.fillRect(x, 0, 2, 128);
  }
  const ribbedWhiteMap = new THREE.CanvasTexture(wCan);
  ribbedWhiteMap.colorSpace = THREE.SRGBColorSpace;
  ribbedWhiteMap.wrapS = THREE.RepeatWrapping;
  ribbedWhiteMap.wrapT = THREE.RepeatWrapping;
  ribbedWhiteMap.repeat.set(2, 1);

  return {
    pinstripeMap,
    pinkKnitMap,
    navyClothMap,
    ribbedWhiteMap,
    dispose: () => {
      pinstripeMap.dispose();
      pinkKnitMap.dispose();
      navyClothMap.dispose();
      ribbedWhiteMap.dispose();
    },
  };
}

export interface ArticulatedRunner {
  root: THREE.Group;
  shieldAura: THREE.Mesh;
  boostAura: THREE.Mesh;
  contactShadow: THREE.Mesh;
  updateAnimation: (
    dt: number,
    time: number,
    state: RunnerAnimState,
    speedRatio: number,
    laneTilt: number,
    jumpVel: number,
    slideProgress: number,
    hasShield: boolean,
    hasBoost: boolean,
    onFootstep?: () => void
  ) => void;
  setAppearance: (cfg: CharacterConfig) => void;
  dispose: () => void;
}

export function createArticulatedRunner(
  cfg: CharacterConfig,
  shadowBlobMap: THREE.Texture
): ArticulatedRunner {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const outfitTex = createOutfitTextures();

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Materials
  const pinstripeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: outfitTex.pinstripeMap,
      roughness: 0.78,
      metalness: 0.04,
    })
  );
  const pinkKnitMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: outfitTex.pinkKnitMap,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const whiteTankMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: outfitTex.ribbedWhiteMap,
      roughness: 0.84,
      metalness: 0.02,
    })
  );
  const navyClothMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: outfitTex.navyClothMap,
      roughness: 0.9,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );
  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({ color: cfg.pantsColor, roughness: 0.88, metalness: 0.02 })
  );
  const skirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a2b30,
      roughness: 0.86,
      metalness: 0.03,
      side: THREE.DoubleSide,
    })
  );
  const leatherMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x241d19, roughness: 0.48, metalness: 0.1 })
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: cfg.skinColor, roughness: 0.56, metalness: 0.02 })
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({ color: cfg.hairColor, roughness: 0.92, metalness: 0.02 })
  );
  const ruffleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfde9ef, roughness: 0.82, metalness: 0.02 })
  );
  const eyeWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.25 })
  );
  const eyeIrisMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1c120d, roughness: 0.2 })
  );
  const lipMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x563226, roughness: 0.55 })
  );

  // Contact shadow pinned to ground
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(1.25, 1.25));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowBlobMap,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    })
  );
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  // Hips / Pelvis
  const hips = new THREE.Group();
  hips.position.y = 0.95;
  root.add(hips);

  const pelvisGeo = trackGeo(
    makeLatheLimb(
      [
        [0.01, -0.09],
        [0.14, -0.06],
        [0.16, 0.02],
        [0.145, 0.1],
        [0.01, 0.12],
      ],
      14
    )
  );
  const pelvisMesh = new THREE.Mesh(pelvisGeo, pantsMat);
  pelvisMesh.scale.set(1.12, 1, 0.8);
  pelvisMesh.castShadow = true;
  hips.add(pelvisMesh);

  // Amara's flowing dark pleated skirt (attached to hips, flared so legs run smoothly inside)
  const skirtGroup = new THREE.Group();
  const skirtGeo = trackGeo(
    makeLatheLimb(
      [
        [0.29, -0.34],
        [0.24, -0.18],
        [0.185, -0.02],
        [0.16, 0.08],
      ],
      18
    )
  );
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.scale.set(1.12, 1, 0.88);
  skirtMesh.castShadow = true;
  skirtGroup.add(skirtMesh);
  hips.add(skirtGroup);

  // Torso
  const torso = new THREE.Group();
  torso.position.y = 0.09;
  hips.add(torso);

  const chestGeo = trackGeo(
    makeLatheLimb(
      [
        [0.01, 0.0],
        [0.148, 0.02],
        [0.145, 0.12],
        [0.185, 0.3],
        [0.2, 0.41],
        [0.12, 0.47],
        [0.01, 0.48],
      ],
      16
    )
  );
  const chestMesh = new THREE.Mesh(chestGeo, pinstripeMat);
  chestMesh.scale.set(1.14, 1, 0.72);
  chestMesh.castShadow = true;
  torso.add(chestMesh);

  // Malik's open V-neck chest skin + shirt lapels
  const openChestGroup = new THREE.Group();
  const openChestV = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.085, 0.34, 4)),
    skinMat
  );
  openChestV.rotation.x = Math.PI;
  openChestV.rotation.y = Math.PI / 4;
  openChestV.scale.set(0.95, 1, 0.32);
  openChestV.position.set(0, 0.31, -0.128);
  openChestGroup.add(openChestV);

  for (const s of [-1, 1]) {
    const lapel = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.052, 0.28, 0.025)),
      pinstripeMat
    );
    lapel.position.set(s * 0.068, 0.34, -0.135);
    lapel.rotation.z = -s * 0.22;
    openChestGroup.add(lapel);
  }
  torso.add(openChestGroup);

  // Amara's ruffled lacy collar
  const ruffleGroup = new THREE.Group();
  ruffleGroup.position.set(0, 0.43, -0.01);
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2;
    const petal = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.036, 8, 6)),
      ruffleMat
    );
    petal.scale.set(1.1, 0.6, 0.9);
    petal.position.set(Math.cos(ang) * 0.145, 0, Math.sin(ang) * 0.115);
    ruffleGroup.add(petal);
  }
  torso.add(ruffleGroup);

  // Zayd's draped navy cloth shoulder & neck folds + trailing cloth tail
  const navyShouldersGroup = new THREE.Group();
  const shoulderDrape = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.145, 0.055, 8, 16)),
    navyClothMat
  );
  shoulderDrape.rotation.x = Math.PI / 2;
  shoulderDrape.scale.set(1.2, 0.95, 1.1);
  shoulderDrape.position.set(0, 0.46, 0.01);
  navyShouldersGroup.add(shoulderDrape);

  const frontDrape = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.18, 0.24, 0.05)),
    navyClothMat
  );
  frontDrape.position.set(-0.07, 0.34, -0.13);
  frontDrape.rotation.z = 0.22;
  navyShouldersGroup.add(frontDrape);
  torso.add(navyShouldersGroup);

  // Secondary cloth tail on back (used for Zayd's trailing navy headwrap / Amara's collar ribbon)
  const scarfSeg1 = new THREE.Group();
  scarfSeg1.position.set(0.03, 0.44, 0.12);
  torso.add(scarfSeg1);
  const scarfMesh1 = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.14, 0.024, 0.24)),
    navyClothMat
  );
  scarfMesh1.position.set(0, 0, 0.12);
  scarfSeg1.add(scarfMesh1);

  const scarfSeg2 = new THREE.Group();
  scarfSeg2.position.set(0, 0, 0.24);
  scarfSeg1.add(scarfSeg2);
  const scarfMesh2 = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.11, 0.02, 0.22)),
    navyClothMat
  );
  scarfMesh2.position.set(0, 0, 0.1);
  scarfSeg2.add(scarfMesh2);

  // Sculpted Head with realistic facial anatomy
  const head = new THREE.Group();
  head.position.set(0, 0.48, -0.01);
  torso.add(head);

  const neckMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.058, 0.072, 0.1, 12)),
    skinMat
  );
  neckMesh.position.y = 0.04;
  head.add(neckMesh);

  const cranium = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.118, 18, 16)),
    skinMat
  );
  cranium.scale.set(0.9, 1.08, 1.0);
  cranium.position.y = 0.18;
  cranium.castShadow = true;
  head.add(cranium);

  const jaw = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.095, 0.065, 0.08, 12)),
    skinMat
  );
  jaw.scale.set(0.92, 1, 0.96);
  jaw.position.set(0, 0.115, -0.022);
  head.add(jaw);

  const nose = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.022, 0.046, 6)),
    skinMat
  );
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 0.168, -0.12);
  head.add(nose);

  const mouth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.044, 0.015, 0.02)),
    lipMat
  );
  mouth.position.set(0, 0.125, -0.112);
  head.add(mouth);

  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.026, 8, 8)), skinMat);
    ear.scale.set(0.45, 1, 0.75);
    ear.position.set(s * 0.105, 0.175, 0.01);
    head.add(ear);

    const eyeWhite = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.018, 8, 8)), eyeWhiteMat);
    eyeWhite.position.set(s * 0.04, 0.195, -0.105);
    head.add(eyeWhite);

    const iris = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.01, 8, 8)), eyeIrisMat);
    iris.position.set(s * 0.04, 0.195, -0.118);
    head.add(iris);

    const brow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.01, 0.015)), hairMat);
    brow.position.set(s * 0.04, 0.22, -0.108);
    brow.rotation.z = -s * 0.12;
    head.add(brow);
  }

  // 1) Malik's textured Afro curl crown (dense ring of textured curls)
  const afroCurlGroup = new THREE.Group();
  const baseCap = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.126, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    hairMat
  );
  baseCap.position.set(0, 0.195, 0.01);
  baseCap.rotation.x = 0.2;
  afroCurlGroup.add(baseCap);

  const curlGeo = trackGeo(new THREE.SphereGeometry(0.032, 6, 6));
  for (let i = 0; i < 28; i++) {
    const phi = (i / 28) * Math.PI * 2 * 2.4;
    const elev = 0.15 + (i / 28) * 1.15;
    const r = 0.122;
    const c = new THREE.Mesh(curlGeo, hairMat);
    c.position.set(
      Math.cos(phi) * Math.cos(elev) * r,
      0.195 + Math.sin(elev) * r,
      0.01 + Math.sin(phi) * Math.cos(elev) * r
    );
    afroCurlGroup.add(c);
  }
  head.add(afroCurlGroup);

  // 2) Amara's close-cropped natural curly crown
  const shortCurlGroup = new THREE.Group();
  const shortHairCap = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.122, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.54)),
    hairMat
  );
  shortHairCap.position.set(0, 0.195, 0.018);
  shortHairCap.rotation.x = 0.34;
  shortCurlGroup.add(shortHairCap);
  head.add(shortCurlGroup);

  // 3) Zayd's draped navy cloth headwrap covering crown, sides & back of head
  const headwrapGroup = new THREE.Group();
  const wrapCrown = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.136, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.64)),
    navyClothMat
  );
  wrapCrown.scale.set(1.02, 1.08, 1.15);
  wrapCrown.position.set(0, 0.195, 0.025);
  wrapCrown.rotation.x = 0.28;
  headwrapGroup.add(wrapCrown);

  for (const s of [-1, 1]) {
    const sideFold = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.045, 0.24, 0.14)),
      navyClothMat
    );
    sideFold.position.set(s * 0.125, 0.11, 0.04);
    sideFold.rotation.z = -s * 0.14;
    headwrapGroup.add(sideFold);
  }
  head.add(headwrapGroup);

  // Anatomical Arms
  const upperArmGeo = trackGeo(
    makeLatheLimb([
      [0.042, -0.25],
      [0.048, -0.14],
      [0.056, -0.04],
      [0.052, 0.02],
    ])
  );
  const forearmGeo = trackGeo(
    makeLatheLimb([
      [0.032, -0.23],
      [0.038, -0.14],
      [0.048, -0.03],
      [0.04, 0.01],
    ])
  );

  const shoulderCaps: THREE.Mesh[] = [];
  const upperArmMeshes: THREE.Mesh[] = [];
  const forearmMeshes: THREE.Mesh[] = [];

  const buildArm = (side: -1 | 1): [THREE.Group, THREE.Group] => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.24, 0.41, 0);
    torso.add(shoulder);

    const deltoid = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.064, 10, 10)),
      pinstripeMat
    );
    shoulderCaps.push(deltoid);
    shoulder.add(deltoid);

    const upperArm = new THREE.Mesh(upperArmGeo, pinstripeMat);
    upperArm.castShadow = true;
    upperArmMeshes.push(upperArm);
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.26;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.castShadow = true;
    forearmMeshes.push(forearm);
    elbow.add(forearm);

    const hand = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.038, 8, 8)),
      skinMat
    );
    hand.scale.set(0.78, 1.2, 0.65);
    hand.position.y = -0.255;
    elbow.add(hand);

    return [shoulder, elbow];
  };

  const [leftShoulder, leftElbow] = buildArm(-1);
  const [rightShoulder, rightElbow] = buildArm(1);

  // Anatomical Legs
  const thighGeo = trackGeo(
    makeLatheLimb([
      [0.058, -0.4],
      [0.072, -0.22],
      [0.086, -0.06],
      [0.078, 0.02],
    ])
  );
  const shinGeo = trackGeo(
    makeLatheLimb([
      [0.042, -0.39],
      [0.054, -0.24],
      [0.066, -0.1],
      [0.055, 0.0],
    ])
  );

  const buildLeg = (side: -1 | 1): [THREE.Group, THREE.Group, THREE.Group] => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, -0.02, 0);
    hips.add(hip);

    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.41;
    hip.add(knee);

    const shin = new THREE.Mesh(shinGeo, pantsMat);
    shin.castShadow = true;
    knee.add(shin);

    const ankle = new THREE.Group();
    ankle.position.y = -0.4;
    knee.add(ankle);

    const shoeBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.105, 0.07, 0.24)),
      leatherMat
    );
    shoeBase.position.set(0, -0.05, -0.048);
    shoeBase.castShadow = true;
    ankle.add(shoeBase);

    const shoeToe = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.052, 10, 8)),
      leatherMat
    );
    shoeToe.scale.set(1.0, 0.72, 1.2);
    shoeToe.position.set(0, -0.045, -0.14);
    ankle.add(shoeToe);

    return [hip, knee, ankle];
  };

  const [leftHip, leftKnee, leftAnkle] = buildLeg(-1);
  const [rightHip, rightKnee, rightAnkle] = buildLeg(1);

  // Power-up Auras
  const shieldAura = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(1.05, 1)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0.25,
        wireframe: true,
      })
    )
  );
  shieldAura.position.y = 1.05;
  shieldAura.visible = false;
  root.add(shieldAura);

  const boostAura = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.65, 0.95, 2.0, 16, 1, true)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    )
  );
  boostAura.position.y = 1.0;
  boostAura.visible = false;
  root.add(boostAura);

  // State-machine damped joint pose
  const cur: JointPose = {
    hipY: 0.95,
    hipRotX: 0,
    hipRotY: 0,
    hipRotZ: 0,
    torsoRotX: 0,
    torsoRotY: 0,
    torsoRotZ: 0,
    headRotX: 0,
    headRotY: 0,
    headRotZ: 0,
    lShoulderX: 0,
    lShoulderZ: 0.12,
    lElbowX: 0.35,
    rShoulderX: 0,
    rShoulderZ: -0.12,
    rElbowX: 0.35,
    lHipX: 0,
    lHipZ: 0.03,
    lKneeX: -0.06,
    lAnkleX: 0,
    rHipX: 0,
    rHipZ: -0.03,
    rKneeX: -0.06,
    rAnkleX: 0,
  };
  const tgt: JointPose = { ...cur };

  let stridePhase = 0;
  let lastStepHalf = 0;

  const setAppearance = (next: CharacterConfig) => {
    skinMat.color.setHex(next.skinColor);
    hairMat.color.setHex(next.hairColor);
    pantsMat.color.setHex(next.pantsColor);

    const style = next.outfitStyle;
    afroCurlGroup.visible = style === 'pinstripe';
    shortCurlGroup.visible = style === 'pink_knit';
    headwrapGroup.visible = style === 'navy_wrap';

    openChestGroup.visible = style === 'pinstripe';
    ruffleGroup.visible = style === 'pink_knit';
    skirtGroup.visible = style === 'pink_knit';
    navyShouldersGroup.visible = style === 'navy_wrap';
    scarfSeg1.visible = style === 'navy_wrap';

    if (style === 'pinstripe') {
      chestMesh.material = pinstripeMat;
      shoulderCaps.forEach((m) => (m.material = pinstripeMat));
      upperArmMeshes.forEach((m) => (m.material = pinstripeMat));
      forearmMeshes.forEach((m) => (m.material = skinMat));
    } else if (style === 'pink_knit') {
      chestMesh.material = pinkKnitMat;
      shoulderCaps.forEach((m) => (m.material = pinkKnitMat));
      upperArmMeshes.forEach((m) => (m.material = pinkKnitMat));
      forearmMeshes.forEach((m) => (m.material = pinkKnitMat));
    } else {
      // Zayd: crisp white ribbed sleeveless tank + bare skin shoulders & arms + draped navy headwrap
      chestMesh.material = whiteTankMat;
      shoulderCaps.forEach((m) => (m.material = skinMat));
      upperArmMeshes.forEach((m) => (m.material = skinMat));
      forearmMeshes.forEach((m) => (m.material = skinMat));
    }
  };

  // Apply initial appearance
  setAppearance(cfg);

  const updateAnimation = (
    dt: number,
    time: number,
    state: RunnerAnimState,
    speedRatio: number,
    laneTilt: number,
    jumpVel: number,
    slideProgress: number,
    hasShield: boolean,
    hasBoost: boolean,
    onFootstep?: () => void
  ) => {
    shieldAura.visible = hasShield;
    if (hasShield) {
      shieldAura.rotation.y += dt * 1.8;
      shieldAura.rotation.x += dt * 0.7;
    }

    boostAura.visible = hasBoost;
    if (hasBoost) {
      boostAura.rotation.y -= dt * 8.0;
      const pulse = 1 + Math.sin(time * 18) * 0.08;
      boostAura.scale.set(pulse, 1, pulse);
    }

    contactShadow.position.y = 0.025 - root.position.y;
    const heightFactor = THREE.MathUtils.clamp(1 - root.position.y * 0.22, 0.35, 1);
    contactShadow.scale.setScalar(heightFactor);
    shadowMat.opacity = 0.58 * heightFactor;

    let blendRate = 18;

    if (state === 'idle') {
      blendRate = 8;
      const breath = Math.sin(time * 2.1);
      tgt.hipY = 0.94 + breath * 0.012;
      tgt.hipRotX = 0;
      tgt.hipRotY = 0;
      tgt.hipRotZ = 0;
      tgt.torsoRotX = -0.04 + breath * 0.015;
      tgt.torsoRotY = Math.sin(time * 0.7) * 0.06;
      tgt.torsoRotZ = 0;
      tgt.headRotX = 0.04;
      tgt.headRotY = Math.sin(time * 0.9) * 0.16;
      tgt.headRotZ = 0;
      tgt.lShoulderX = 0.06;
      tgt.lShoulderZ = 0.12;
      tgt.lElbowX = 0.35;
      tgt.rShoulderX = -0.06;
      tgt.rShoulderZ = -0.12;
      tgt.rElbowX = 0.35;
      tgt.lHipX = 0.04;
      tgt.lHipZ = 0.03;
      tgt.lKneeX = -0.06;
      tgt.lAnkleX = 0.02;
      tgt.rHipX = -0.04;
      tgt.rHipZ = -0.03;
      tgt.rKneeX = -0.06;
      tgt.rAnkleX = 0.02;
    } else if (state === 'crash') {
      blendRate = 11;
      tgt.hipY = 0.34;
      tgt.hipRotX = -1.28;
      tgt.hipRotY = 0.15;
      tgt.hipRotZ = 0.1;
      tgt.torsoRotX = -0.35;
      tgt.torsoRotY = 0;
      tgt.torsoRotZ = 0;
      tgt.headRotX = 0.35;
      tgt.headRotY = -0.2;
      tgt.headRotZ = 0;
      tgt.lShoulderX = 1.15;
      tgt.lShoulderZ = 0.65;
      tgt.lElbowX = 0.45;
      tgt.rShoulderX = 0.95;
      tgt.rShoulderZ = -0.75;
      tgt.rElbowX = 0.55;
      tgt.lHipX = 0.35;
      tgt.lHipZ = 0.22;
      tgt.lKneeX = -0.55;
      tgt.lAnkleX = -0.35;
      tgt.rHipX = -0.25;
      tgt.rHipZ = -0.22;
      tgt.rKneeX = -0.35;
      tgt.rAnkleX = -0.25;
    } else if (state === 'slide') {
      blendRate = 22;
      const sCurve = Math.sin(Math.min(1, slideProgress) * Math.PI);
      tgt.hipY = THREE.MathUtils.lerp(0.92, 0.33, sCurve);
      tgt.hipRotX = 0.26 * sCurve;
      tgt.hipRotY = 0.28 * sCurve;
      tgt.hipRotZ = laneTilt * 0.25;
      tgt.torsoRotX = 0.88 * sCurve;
      tgt.torsoRotY = -0.22 * sCurve;
      tgt.torsoRotZ = 0;
      tgt.headRotX = -0.68 * sCurve;
      tgt.headRotY = 0.12;
      tgt.headRotZ = 0;
      tgt.rHipX = 1.38 * sCurve;
      tgt.rHipZ = -0.05;
      tgt.rKneeX = -0.14 * sCurve;
      tgt.rAnkleX = -0.45 * sCurve;
      tgt.lHipX = 0.52 * sCurve;
      tgt.lHipZ = 0.2;
      tgt.lKneeX = -1.78 * sCurve;
      tgt.lAnkleX = -0.3 * sCurve;
      tgt.lShoulderX = -0.75 * sCurve;
      tgt.lShoulderZ = 0.48;
      tgt.lElbowX = 0.5;
      tgt.rShoulderX = 0.68 * sCurve;
      tgt.rShoulderZ = -0.35;
      tgt.rElbowX = 0.9;
    } else if (state === 'jump') {
      blendRate = 16;
      const rise = THREE.MathUtils.clamp(jumpVel / 12, -1, 1);
      tgt.hipY = 0.94;
      tgt.hipRotX = -0.14 * rise;
      tgt.hipRotY = 0;
      tgt.hipRotZ = laneTilt * 0.45;
      tgt.torsoRotX = -0.22 - 0.1 * rise;
      tgt.torsoRotY = 0;
      tgt.torsoRotZ = -laneTilt * 0.15;
      tgt.headRotX = 0.18;
      tgt.headRotY = 0;
      tgt.headRotZ = 0;
      tgt.rHipX = 1.0 + rise * 0.25;
      tgt.rHipZ = -0.04;
      tgt.rKneeX = -1.35;
      tgt.rAnkleX = -0.4;
      tgt.lHipX = -0.45 + rise * 0.22;
      tgt.lHipZ = 0.04;
      tgt.lKneeX = -0.68;
      tgt.lAnkleX = -0.55;
      tgt.lShoulderX = 1.08 + rise * 0.32;
      tgt.lShoulderZ = 0.24;
      tgt.lElbowX = 0.95;
      tgt.rShoulderX = -0.68 + rise * 0.25;
      tgt.rShoulderZ = -0.24;
      tgt.rElbowX = 0.85;
    } else {
      blendRate = 24;
      const cadence = 10.8 + speedRatio * 5.6;
      stridePhase += dt * cadence;

      const currentHalf = Math.floor(stridePhase / Math.PI);
      if (currentHalf !== lastStepHalf) {
        lastStepHalf = currentHalf;
        onFootstep?.();
      }

      const s = Math.sin(stridePhase);
      const c = Math.cos(stridePhase);
      const bounce = Math.abs(c) * 0.09;
      const stumbleShake = state === 'stumble' ? Math.sin(time * 34) * 0.28 : 0;

      tgt.hipY = 0.89 + bounce;
      tgt.hipRotX = 0;
      tgt.hipRotY = s * 0.15;
      tgt.hipRotZ = laneTilt * 0.58 + stumbleShake * 0.5;

      tgt.torsoRotX = -0.25 - speedRatio * 0.1 + Math.abs(s) * 0.04;
      tgt.torsoRotY = -s * 0.18;
      tgt.torsoRotZ = -laneTilt * 0.18;

      tgt.headRotX = 0.22 + speedRatio * 0.08;
      tgt.headRotY = s * 0.06;
      tgt.headRotZ = stumbleShake * 0.35;

      const legAmp = 0.96 + speedRatio * 0.22;
      tgt.lHipX = s * legAmp;
      tgt.rHipX = -s * legAmp;
      tgt.lHipZ = 0.03;
      tgt.rHipZ = -0.03;

      const lKnee = s > 0 ? -0.24 - c * 0.45 : -1.18 - c * 0.45;
      const rKnee = -s > 0 ? -0.24 + c * 0.45 : -1.18 + c * 0.45;
      tgt.lKneeX = THREE.MathUtils.clamp(lKnee, -1.68, -0.08);
      tgt.rKneeX = THREE.MathUtils.clamp(rKnee, -1.68, -0.08);

      tgt.lAnkleX = s > 0 ? 0.25 : -0.38;
      tgt.rAnkleX = -s > 0 ? 0.25 : -0.38;

      const armAmp = 0.92 + speedRatio * 0.2;
      tgt.lShoulderX = -s * armAmp;
      tgt.rShoulderX = s * armAmp;
      tgt.lShoulderZ = 0.14;
      tgt.rShoulderZ = -0.14;
      tgt.lElbowX = 1.18 + c * 0.25;
      tgt.rElbowX = 1.18 - c * 0.25;
    }

    const d = blendRate;
    cur.hipY = THREE.MathUtils.damp(cur.hipY, tgt.hipY, d, dt);
    cur.hipRotX = THREE.MathUtils.damp(cur.hipRotX, tgt.hipRotX, d, dt);
    cur.hipRotY = THREE.MathUtils.damp(cur.hipRotY, tgt.hipRotY, d, dt);
    cur.hipRotZ = THREE.MathUtils.damp(cur.hipRotZ, tgt.hipRotZ, d, dt);

    cur.torsoRotX = THREE.MathUtils.damp(cur.torsoRotX, tgt.torsoRotX, d, dt);
    cur.torsoRotY = THREE.MathUtils.damp(cur.torsoRotY, tgt.torsoRotY, d, dt);
    cur.torsoRotZ = THREE.MathUtils.damp(cur.torsoRotZ, tgt.torsoRotZ, d, dt);

    cur.headRotX = THREE.MathUtils.damp(cur.headRotX, tgt.headRotX, d, dt);
    cur.headRotY = THREE.MathUtils.damp(cur.headRotY, tgt.headRotY, d, dt);
    cur.headRotZ = THREE.MathUtils.damp(cur.headRotZ, tgt.headRotZ, d, dt);

    cur.lShoulderX = THREE.MathUtils.damp(cur.lShoulderX, tgt.lShoulderX, d, dt);
    cur.lShoulderZ = THREE.MathUtils.damp(cur.lShoulderZ, tgt.lShoulderZ, d, dt);
    cur.lElbowX = THREE.MathUtils.damp(cur.lElbowX, tgt.lElbowX, d, dt);

    cur.rShoulderX = THREE.MathUtils.damp(cur.rShoulderX, tgt.rShoulderX, d, dt);
    cur.rShoulderZ = THREE.MathUtils.damp(cur.rShoulderZ, tgt.rShoulderZ, d, dt);
    cur.rElbowX = THREE.MathUtils.damp(cur.rElbowX, tgt.rElbowX, d, dt);

    cur.lHipX = THREE.MathUtils.damp(cur.lHipX, tgt.lHipX, d, dt);
    cur.lHipZ = THREE.MathUtils.damp(cur.lHipZ, tgt.lHipZ, d, dt);
    cur.lKneeX = THREE.MathUtils.damp(cur.lKneeX, tgt.lKneeX, d, dt);
    cur.lAnkleX = THREE.MathUtils.damp(cur.lAnkleX, tgt.lAnkleX, d, dt);

    cur.rHipX = THREE.MathUtils.damp(cur.rHipX, tgt.rHipX, d, dt);
    cur.rHipZ = THREE.MathUtils.damp(cur.rHipZ, tgt.rHipZ, d, dt);
    cur.rKneeX = THREE.MathUtils.damp(cur.rKneeX, tgt.rKneeX, d, dt);
    cur.rAnkleX = THREE.MathUtils.damp(cur.rAnkleX, tgt.rAnkleX, d, dt);

    hips.position.y = cur.hipY;
    hips.rotation.set(cur.hipRotX, cur.hipRotY, cur.hipRotZ);
    torso.rotation.set(cur.torsoRotX, cur.torsoRotY, cur.torsoRotZ);
    head.rotation.set(cur.headRotX, cur.headRotY, cur.headRotZ);

    leftShoulder.rotation.set(cur.lShoulderX, 0, cur.lShoulderZ);
    leftElbow.rotation.set(cur.lElbowX, 0, 0);
    rightShoulder.rotation.set(cur.rShoulderX, 0, cur.rShoulderZ);
    rightElbow.rotation.set(cur.rElbowX, 0, 0);

    leftHip.rotation.set(cur.lHipX, 0, cur.lHipZ);
    leftKnee.rotation.set(cur.lKneeX, 0, 0);
    leftAnkle.rotation.set(cur.lAnkleX, 0, 0);

    rightHip.rotation.set(cur.rHipX, 0, cur.rHipZ);
    rightKnee.rotation.set(cur.rKneeX, 0, 0);
    rightAnkle.rotation.set(cur.rAnkleX, 0, 0);

    // Skirt flare bounce during sprint/jump
    if (skirtGroup.visible) {
      skirtGroup.rotation.x = state === 'slide' ? -0.35 : state === 'jump' ? 0.18 : 0.08 + Math.abs(cur.lHipX) * 0.14;
    }

    const windFreq = state === 'idle' ? 3.2 : 17.5;
    const windAmp = state === 'idle' ? 0.08 : 0.22;
    scarfSeg1.rotation.set(
      (state === 'idle' ? 0.2 : 0.38) + Math.sin(time * windFreq) * windAmp,
      Math.cos(time * (windFreq * 0.7)) * windAmp - laneTilt * 0.35,
      0
    );
    scarfSeg2.rotation.set(
      Math.sin(time * windFreq - 0.9) * windAmp * 1.25,
      Math.cos(time * (windFreq * 0.7) - 0.8) * windAmp,
      0
    );
  };

  return {
    root,
    shieldAura,
    boostAura,
    contactShadow,
    updateAnimation,
    setAppearance,
    dispose: () => {
      outfitTex.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export interface GuardianBeast {
  root: THREE.Group;
  update: (time: number, offsetIndex: number) => void;
  dispose: () => void;
}

export function createGuardianBeast(shadowBlobMap: THREE.Texture): GuardianBeast {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const hideMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x161215, roughness: 0.75, metalness: 0.14 })
  );
  const boneMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc2b299, roughness: 0.5, metalness: 0.06 })
  );
  const eyeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff3b1f,
      emissive: 0xff2200,
      emissiveIntensity: 2.6,
      roughness: 0.15,
    })
  );

  const shadowGeo = trackGeo(new THREE.PlaneGeometry(1.6, 1.6));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    shadowGeo,
    trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowBlobMap,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      })
    )
  );
  shadow.position.y = 0.03;
  root.add(shadow);

  const body = new THREE.Group();
  body.position.y = 0.88;
  root.add(body);

  const torso = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.46, 1)), hideMat);
  torso.scale.set(1.18, 0.95, 1.35);
  torso.castShadow = true;
  body.add(torso);

  for (let i = 0; i < 4; i++) {
    const spine = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.065, 0.24, 5)), boneMat);
    spine.position.set(0, 0.36 - i * 0.05, -0.15 + i * 0.16);
    spine.rotation.x = 0.45;
    body.add(spine);
  }

  const head = new THREE.Group();
  head.position.set(0, 0.19, -0.5);
  body.add(head);

  const skull = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.28, 1)), hideMat);
  skull.scale.set(0.95, 0.85, 1.15);
  skull.castShadow = true;
  head.add(skull);

  const jaw = new THREE.Group();
  jaw.position.set(0, -0.1, -0.06);
  head.add(jaw);
  const jawMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 0.12, 0.32)), boneMat);
  jawMesh.position.set(0, -0.04, -0.08);
  jaw.add(jawMesh);

  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.058, 8, 8)), eyeMat);
    eye.position.set(s * 0.12, 0.06, -0.23);
    head.add(eye);

    const horn = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.058, 0.35, 6)), boneMat);
    horn.position.set(s * 0.21, 0.22, 0.04);
    horn.rotation.set(-0.35, 0, -s * 0.55);
    head.add(horn);
  }

  const beastArmGeo = trackGeo(
    makeLatheLimb([
      [0.08, -0.65],
      [0.11, -0.35],
      [0.13, -0.05],
      [0.09, 0.05],
    ])
  );

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.46, 0.08, -0.26);
  body.add(leftArm);
  leftArm.add(new THREE.Mesh(beastArmGeo, hideMat));

  const rightArm = new THREE.Group();
  rightArm.position.set(0.46, 0.08, -0.26);
  body.add(rightArm);
  rightArm.add(new THREE.Mesh(beastArmGeo, hideMat));

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.28, -0.15, 0.32);
  body.add(leftLeg);
  leftLeg.add(new THREE.Mesh(beastArmGeo, hideMat));

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.28, -0.15, 0.32);
  body.add(rightLeg);
  rightLeg.add(new THREE.Mesh(beastArmGeo, hideMat));

  const update = (time: number, offsetIndex: number) => {
    const phase = time * 13.8 + offsetIndex * 1.4;
    const gallop = Math.sin(phase);
    body.position.y = 0.82 + Math.abs(Math.cos(phase)) * 0.28;
    body.rotation.x = gallop * 0.18;
    head.rotation.y = Math.sin(time * 5.2 + offsetIndex) * 0.14;
    jaw.rotation.x = 0.15 + Math.abs(Math.sin(time * 9 + offsetIndex)) * 0.32;

    leftArm.rotation.x = gallop * 0.9;
    rightArm.rotation.x = gallop * 0.9 + 0.25;
    leftLeg.rotation.x = -gallop * 0.8;
    rightLeg.rotation.x = -gallop * 0.8 - 0.2;
  };

  return {
    root,
    update,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
