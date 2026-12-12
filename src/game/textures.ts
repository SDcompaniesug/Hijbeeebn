import * as THREE from 'three';

export interface ProceduralTextureSet {
  sandstoneMap: THREE.CanvasTexture;
  sandstoneBump: THREE.CanvasTexture;
  sanctumMap: THREE.CanvasTexture;
  sanctumBump: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  mossWallMap: THREE.CanvasTexture;
  mossWallBump: THREE.CanvasTexture;
  foliageMap: THREE.CanvasTexture;
  cliffMap: THREE.CanvasTexture;
  shadowBlobMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function hash2d(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Detailed Carved Sandstone Flagstones (Albedo + Bump)
  const [sandCanvas, sandCtx] = makeCanvas(512, 512);
  const [sandBumpCanvas, sandBumpCtx] = makeCanvas(512, 512);

  sandCtx.fillStyle = '#7e6a4f';
  sandCtx.fillRect(0, 0, 512, 512);
  sandBumpCtx.fillStyle = '#404040';
  sandBumpCtx.fillRect(0, 0, 512, 512);

  const rows = 4;
  const cols = 4;
  const cellW = 512 / cols;
  const cellH = 512 / rows;

  for (let r = 0; r < rows; r++) {
    const rowOffset = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cellW + rowOffset;
      const y = r * cellH;
      const tone = hash2d(c + 11, r + 23);
      const l = Math.floor(136 + tone * 30);
      const g = Math.floor(114 + tone * 25);
      const b = Math.floor(82 + tone * 18);

      sandCtx.fillStyle = `rgb(${l},${g},${b})`;
      sandCtx.fillRect(x + 3, y + 3, cellW - 6, cellH - 6);

      // Chiseled edge highlight & inner carved border
      sandCtx.strokeStyle = 'rgba(242,222,188,0.28)';
      sandCtx.lineWidth = 2;
      sandCtx.strokeRect(x + 5, y + 5, cellW - 10, cellH - 10);

      sandCtx.strokeStyle = 'rgba(54,42,28,0.34)';
      sandCtx.lineWidth = 2;
      sandCtx.strokeRect(x + 14, y + 14, cellW - 28, cellH - 28);

      // Subtle hairline cracks
      if (hash2d(c + 5, r + 9) > 0.55) {
        sandCtx.strokeStyle = 'rgba(38,28,18,0.45)';
        sandCtx.lineWidth = 1.4;
        sandCtx.beginPath();
        const cx = x + cellW * 0.3;
        const cy = y + cellH * 0.25;
        sandCtx.moveTo(cx, cy);
        sandCtx.lineTo(cx + 22, cy + 19);
        sandCtx.lineTo(cx + 38, cy + 44);
        sandCtx.stroke();
      }

      const bVal = Math.floor(165 + tone * 45);
      sandBumpCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      sandBumpCtx.fillRect(x + 4, y + 4, cellW - 8, cellH - 8);
      sandBumpCtx.strokeStyle = '#242424';
      sandBumpCtx.lineWidth = 6;
      sandBumpCtx.strokeRect(x, y, cellW, cellH);

      // Creeping moss along stone seams
      if (hash2d(c * 3, r * 7) > 0.4) {
        sandCtx.fillStyle = 'rgba(58, 94, 42, 0.42)';
        for (let m = 0; m < 10; m++) {
          const mx = x + hash2d(c + m, r) * cellW;
          const my = y + (m % 2 === 0 ? 4 : cellH - 6);
          sandCtx.beginPath();
          sandCtx.arc(mx, my, 3 + hash2d(m, c) * 6, 0, Math.PI * 2);
          sandCtx.fill();
        }
      }
    }
  }

  for (let i = 0; i < 5500; i++) {
    const px = hash2d(i, 1) * 512;
    const py = hash2d(i, 2) * 512;
    const dark = hash2d(i, 3) > 0.5;
    sandCtx.fillStyle = dark ? 'rgba(28,20,12,0.14)' : 'rgba(248,235,210,0.1)';
    sandCtx.fillRect(px, py, 2, 2);
    sandBumpCtx.fillStyle = dark ? 'rgba(75,75,75,0.28)' : 'rgba(220,220,220,0.22)';
    sandBumpCtx.fillRect(px, py, 2, 2);
  }

  // 2. Inner Sanctum Carved Basalt + Gold/Jade Relief
  const [sanctumCanvas, sanctumCtx] = makeCanvas(512, 512);
  const [sanctumBumpCanvas, sanctumBumpCtx] = makeCanvas(512, 512);

  sanctumCtx.fillStyle = '#25292e';
  sanctumCtx.fillRect(0, 0, 512, 512);
  sanctumBumpCtx.fillStyle = '#606060';
  sanctumBumpCtx.fillRect(0, 0, 512, 512);

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const x = c * 128;
      const y = r * 128;
      const shade = Math.floor(38 + hash2d(c + 5, r + 9) * 20);
      sanctumCtx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 8})`;
      sanctumCtx.fillRect(x + 3, y + 3, 122, 122);

      sanctumCtx.strokeStyle =
        c === 1 || c === 2 ? 'rgba(205, 162, 68, 0.45)' : 'rgba(42, 152, 118, 0.42)';
      sanctumCtx.lineWidth = 2.5;
      sanctumCtx.strokeRect(x + 14, y + 14, 100, 100);
      sanctumCtx.strokeRect(x + 28, y + 28, 72, 72);

      sanctumBumpCtx.fillStyle = `rgb(${155 + (shade - 38) * 2}, ${155 + (shade - 38) * 2}, ${155 + (shade - 38) * 2})`;
      sanctumBumpCtx.fillRect(x + 4, y + 4, 120, 120);
      sanctumBumpCtx.strokeStyle = '#1d1d1d';
      sanctumBumpCtx.lineWidth = 6;
      sanctumBumpCtx.strokeRect(x, y, 128, 128);
    }
  }

  // 3. Weathered Bridge Timber Planks
  const [woodCanvas, woodCtx] = makeCanvas(512, 512);
  const [woodBumpCanvas, woodBumpCtx] = makeCanvas(512, 512);

  woodCtx.fillStyle = '#472f1c';
  woodCtx.fillRect(0, 0, 512, 512);
  woodBumpCtx.fillStyle = '#505050';
  woodBumpCtx.fillRect(0, 0, 512, 512);

  const planks = 8;
  const plankH = 512 / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * plankH;
    const tone = hash2d(p, 42);
    const rCol = Math.floor(94 + tone * 32);
    const gCol = Math.floor(64 + tone * 24);
    const bCol = Math.floor(38 + tone * 14);

    woodCtx.fillStyle = `rgb(${rCol},${gCol},${bCol})`;
    woodCtx.fillRect(0, y + 2, 512, plankH - 4);

    for (let g = 0; g < 26; g++) {
      const gy = y + 5 + hash2d(p, g) * (plankH - 10);
      woodCtx.strokeStyle = g % 2 === 0 ? 'rgba(36,20,10,0.32)' : 'rgba(165,120,76,0.18)';
      woodCtx.lineWidth = 1.6;
      woodCtx.beginPath();
      woodCtx.moveTo(0, gy);
      woodCtx.bezierCurveTo(
        170,
        gy + (hash2d(g, 1) - 0.5) * 7,
        340,
        gy + (hash2d(g, 2) - 0.5) * 7,
        512,
        gy
      );
      woodCtx.stroke();
    }

    woodCtx.fillStyle = '#25211e';
    woodCtx.beginPath();
    woodCtx.arc(24, y + plankH * 0.5, 5, 0, Math.PI * 2);
    woodCtx.arc(488, y + plankH * 0.5, 5, 0, Math.PI * 2);
    woodCtx.fill();

    woodBumpCtx.fillStyle = '#b8b8b8';
    woodBumpCtx.fillRect(0, y + 3, 512, plankH - 6);
    woodBumpCtx.fillStyle = '#1f1f1f';
    woodBumpCtx.fillRect(0, y, 512, 4);
  }

  // 4. Mossy Carved Temple Wall Relief + Bump
  const [wallCanvas, wallCtx] = makeCanvas(512, 512);
  const [wallBumpCanvas, wallBumpCtx] = makeCanvas(512, 512);
  wallCtx.fillStyle = '#655642';
  wallCtx.fillRect(0, 0, 512, 512);
  wallBumpCtx.fillStyle = '#808080';
  wallBumpCtx.fillRect(0, 0, 512, 512);

  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 4; c++) {
      const x = c * 128 + (r % 2) * 64;
      const y = r * 85;
      const t = hash2d(c + 19, r + 3);
      wallCtx.fillStyle = `rgb(${98 + t * 28}, ${86 + t * 24}, ${66 + t * 18})`;
      wallCtx.fillRect(x + 2, y + 2, 124, 81);
      wallCtx.strokeStyle = 'rgba(38,31,21,0.5)';
      wallCtx.lineWidth = 3;
      wallCtx.strokeRect(x + 2, y + 2, 124, 81);

      // Ancient geometric relief inside blocks
      wallCtx.strokeStyle = 'rgba(170,148,112,0.22)';
      wallCtx.lineWidth = 2;
      wallCtx.strokeRect(x + 14, y + 14, 100, 57);

      const bv = Math.floor(145 + t * 50);
      wallBumpCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      wallBumpCtx.fillRect(x + 3, y + 3, 122, 79);
      wallBumpCtx.strokeStyle = '#252525';
      wallBumpCtx.lineWidth = 5;
      wallBumpCtx.strokeRect(x, y, 128, 85);
    }
  }
  const mossGrad = wallCtx.createLinearGradient(0, 0, 0, 270);
  mossGrad.addColorStop(0, 'rgba(52, 92, 36, 0.85)');
  mossGrad.addColorStop(0.6, 'rgba(52, 92, 36, 0.35)');
  mossGrad.addColorStop(1, 'rgba(52, 92, 36, 0)');
  wallCtx.fillStyle = mossGrad;
  wallCtx.fillRect(0, 0, 512, 270);

  // 5. Lush Jungle Palm & Fern Foliage Texture
  const [leafCanvas, leafCtx] = makeCanvas(256, 256);
  leafCtx.fillStyle = '#234a1f';
  leafCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 65; i++) {
    const lx = hash2d(i, 7) * 256;
    const ly = hash2d(i, 8) * 256;
    leafCtx.fillStyle = i % 3 === 0 ? '#3f7c33' : i % 3 === 1 ? '#2d6126' : '#1b3e17';
    leafCtx.beginPath();
    leafCtx.ellipse(lx, ly, 28, 9, hash2d(i, 9) * Math.PI, 0, Math.PI * 2);
    leafCtx.fill();
  }

  // 6. Canyon Cliff Rock Strata Texture
  const [cliffCanvas, cliffCtx] = makeCanvas(512, 512);
  cliffCtx.fillStyle = '#4e3f32';
  cliffCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 16) {
    const t = hash2d(y, 17);
    cliffCtx.fillStyle = `rgb(${74 + t * 34}, ${58 + t * 26}, ${44 + t * 18})`;
    cliffCtx.fillRect(0, y, 512, 15);
  }
  for (let i = 0; i < 2000; i++) {
    cliffCtx.fillStyle = i % 2 === 0 ? 'rgba(20,16,12,0.2)' : 'rgba(180,155,125,0.12)';
    cliffCtx.fillRect(hash2d(i, 4) * 512, hash2d(i, 5) * 512, 4, 2);
  }

  // 7. Soft Radial Contact Shadow Blob
  const [shadowCanvas, shadowCtx] = makeCanvas(128, 128);
  const rad = shadowCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
  rad.addColorStop(0, 'rgba(0,0,0,0.7)');
  rad.addColorStop(0.55, 'rgba(0,0,0,0.3)');
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  shadowCtx.fillStyle = rad;
  shadowCtx.fillRect(0, 0, 128, 128);

  const configureColorTex = (canvas: HTMLCanvasElement, rx = 1, ry = 1): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  };

  const configureDataTex = (canvas: HTMLCanvasElement, rx = 1, ry = 1): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  };

  const sandstoneMap = configureColorTex(sandCanvas, 1, 2);
  const sandstoneBump = configureDataTex(sandBumpCanvas, 1, 2);
  const sanctumMap = configureColorTex(sanctumCanvas, 1, 2);
  const sanctumBump = configureDataTex(sanctumBumpCanvas, 1, 2);
  const woodMap = configureColorTex(woodCanvas, 1, 2);
  const woodBump = configureDataTex(woodBumpCanvas, 1, 2);
  const mossWallMap = configureColorTex(wallCanvas, 1, 1);
  const mossWallBump = configureDataTex(wallBumpCanvas, 1, 1);
  const foliageMap = configureColorTex(leafCanvas, 2, 2);
  const cliffMap = configureColorTex(cliffCanvas, 2, 2);

  const shadowBlobMap = new THREE.CanvasTexture(shadowCanvas);
  shadowBlobMap.needsUpdate = true;

  return {
    sandstoneMap,
    sandstoneBump,
    sanctumMap,
    sanctumBump,
    woodMap,
    woodBump,
    mossWallMap,
    mossWallBump,
    foliageMap,
    cliffMap,
    shadowBlobMap,
    dispose: () => {
      sandstoneMap.dispose();
      sandstoneBump.dispose();
      sanctumMap.dispose();
      sanctumBump.dispose();
      woodMap.dispose();
      woodBump.dispose();
      mossWallMap.dispose();
      mossWallBump.dispose();
      foliageMap.dispose();
      cliffMap.dispose();
      shadowBlobMap.dispose();
    },
  };
}

export function createAtmosphericSkyDome(): {
  mesh: THREE.Mesh;
  setBiomeColors: (zenithHex: number, horizonHex: number, sunHex: number) => void;
  dispose: () => void;
} {
  const geo = new THREE.SphereGeometry(135, 24, 16);
  const uniforms = {
    uZenith: { value: new THREE.Color(0x28455d) },
    uHorizon: { value: new THREE.Color(0xc9884f) },
    uSunColor: { value: new THREE.Color(0xffe1a8) },
    uSunDir: { value: new THREE.Vector3(0.45, 0.35, -0.82).normalize() },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.55));
        float sunDot = max(dot(normalize(vWorldDir), uSunDir), 0.0);
        col += uSunColor * pow(sunDot, 24.0) * 0.45;
        col += uSunColor * pow(sunDot, 180.0) * 0.9;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  const targetZenith = new THREE.Color();
  const targetHorizon = new THREE.Color();
  const targetSun = new THREE.Color();

  return {
    mesh,
    setBiomeColors: (zenithHex: number, horizonHex: number, sunHex: number) => {
      targetZenith.setHex(zenithHex);
      targetHorizon.setHex(horizonHex);
      targetSun.setHex(sunHex);
      uniforms.uZenith.value.lerp(targetZenith, 0.04);
      uniforms.uHorizon.value.lerp(targetHorizon, 0.04);
      uniforms.uSunColor.value.lerp(targetSun, 0.04);
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
