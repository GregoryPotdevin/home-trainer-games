import * as THREE from 'three';
import type { HyperTubeTrack } from './track';

export interface MegacityEnvironment {
  group: THREE.Group;
  envMap: THREE.Texture;
  update: (timeSec: number, dt: number) => void;
  dispose: () => void;
}

/** Deterministic PRNG so skyline composition is curated and consistent every launch */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createSkyDome(): { mesh: THREE.Mesh; disposables: Array<{ dispose: () => void }> } {
  const geo = new THREE.SphereGeometry(2200, 36, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldDir;
      uniform float uTime;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.25, 1.0);

        // Twilight palette matched to hypertube.jpg:
        // deep midnight blue zenith -> slate indigo -> dusty violet -> warm coral-peach dusk horizon
        vec3 colGround = vec3(0.055, 0.08, 0.145);
        vec3 colHorizon = vec3(0.62, 0.42, 0.44);
        vec3 colSunset = vec3(0.86, 0.56, 0.40);
        vec3 colMid = vec3(0.18, 0.24, 0.40);
        vec3 colZenith = vec3(0.045, 0.075, 0.17);

        vec3 col = mix(colGround, colHorizon, smoothstep(-0.18, 0.03, h));
        col = mix(col, colMid, smoothstep(0.02, 0.28, h));
        col = mix(col, colZenith, smoothstep(0.24, 0.82, h));

        // Warm directional dusk glow toward the western skyline (-X / -Z)
        vec3 duskDir = normalize(vec3(-0.58, 0.06, -0.81));
        float sunAmt = max(dot(dir, duskDir), 0.0);
        float horizonBand = exp(-abs(h - 0.04) * 7.5);
        col += colSunset * pow(sunAmt, 3.0) * horizonBand * 0.72;
        col += vec3(0.45, 0.25, 0.52) * horizonBand * 0.24;

        // Soft wispy twilight clouds across mid-sky
        if (h > 0.0) {
          vec2 cloudUv = dir.xz / (h + 0.18) * 1.6 + vec2(uTime * 0.004, -uTime * 0.002);
          float c1 = noise(cloudUv * 2.4);
          float c2 = noise(cloudUv * 5.2 + 3.1);
          float cloud = smoothstep(0.48, 0.82, c1 * 0.65 + c2 * 0.35);
          float cloudFade = smoothstep(0.02, 0.16, h) * (1.0 - smoothstep(0.42, 0.78, h));
          vec3 cloudCol = mix(vec3(0.32, 0.36, 0.52), vec3(0.88, 0.58, 0.48), pow(sunAmt, 2.0));
          col = mix(col, cloudCol, cloud * cloudFade * 0.42);
        }

        // Subtle high-altitude stars near zenith
        if (h > 0.22) {
          vec2 starGrid = floor(dir.xz / (h + 0.05) * 140.0);
          float s = hash(starGrid);
          if (s > 0.994) {
            float twinkle = 0.6 + 0.4 * sin(uTime * 2.5 + s * 90.0);
            col += vec3(0.75, 0.9, 1.0) * smoothstep(0.22, 0.58, h) * twinkle * 0.65;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, disposables: [geo, mat] };
}

function createTwilightEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x16223a);

  // Soft studio reflection panels mimicking twilight horizon + cyan tube + warm boost glow
  const panelGeo = new THREE.PlaneGeometry(18, 6);
  const mats: THREE.Material[] = [];

  const specs: Array<{ pos: [number, number, number]; rotY: number; color: number; scale?: [number, number] }> = [
    { pos: [0, 8, -14], rotY: 0, color: 0x62efff, scale: [1.8, 0.6] },
    { pos: [0, 12, 0], rotY: 0, color: 0x3b82f6, scale: [2.2, 2.2] },
    { pos: [-14, 3, -8], rotY: Math.PI * 0.35, color: 0xff8d4d, scale: [1.6, 0.9] },
    { pos: [14, 4, -8], rotY: -Math.PI * 0.35, color: 0x56d8ff, scale: [1.6, 0.8] },
    { pos: [0, 2, 14], rotY: Math.PI, color: 0x9b5de5, scale: [1.8, 0.9] },
    { pos: [0, -8, 0], rotY: 0, color: 0x101a2e, scale: [3, 3] },
  ];

  for (const s of specs) {
    const m = new THREE.MeshBasicMaterial({ color: s.color, side: THREE.DoubleSide });
    mats.push(m);
    const mesh = new THREE.Mesh(panelGeo, m);
    mesh.position.set(...s.pos);
    mesh.rotation.y = s.rotY;
    if (s.pos[1] >= 12 || s.pos[1] <= -8) {
      mesh.rotation.x = Math.PI * 0.5;
    }
    if (s.scale) mesh.scale.set(s.scale[0], s.scale[1], 1);
    envScene.add(mesh);
  }

  const rt = pmrem.fromScene(envScene, 0.04);
  panelGeo.dispose();
  for (const m of mats) m.dispose();
  pmrem.dispose();

  return rt.texture;
}

function createSkyscraperTextures(): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const rand = mulberry32(4219);
  const w = 512;
  const h = 1024;

  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = w;
  diffCanvas.height = h;
  const dCtx = diffCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const eCtx = emCanvas.getContext('2d')!;

  // Dark sleek architectural blue-slate curtain wall
  const wallGrad = dCtx.createLinearGradient(0, 0, 0, h);
  wallGrad.addColorStop(0, '#131d33');
  wallGrad.addColorStop(0.5, '#192642');
  wallGrad.addColorStop(1, '#0e1628');
  dCtx.fillStyle = wallGrad;
  dCtx.fillRect(0, 0, w, h);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  // Subtle vertical structural glass fins
  dCtx.fillStyle = 'rgba(105, 165, 220, 0.08)';
  for (let x = 0; x < w; x += 32) {
    dCtx.fillRect(x, 0, 2, h);
  }

  // Crisp glowing office floors & illuminated window grids
  const cols = 16;
  const rows = 48;
  const cw = w / cols;
  const rh = h / rows;

  for (let r = 1; r < rows - 1; r++) {
    // Mechanical dark floor band every 10 floors
    if (r % 10 === 0) {
      dCtx.fillStyle = '#09101d';
      dCtx.fillRect(0, r * rh, w, rh);
      continue;
    }

    const floorLitProb = 0.22 + rand() * 0.56;
    const isCyanFloor = rand() < 0.28;
    const isWarmFloor = !isCyanFloor && rand() < 0.52;

    for (let c = 0; c < cols; c++) {
      const lit = rand() < floorLitProb;
      const wx = c * cw + 3;
      const wy = r * rh + 4;
      const ww = cw - 6;
      const wh = rh - 8;

      if (lit) {
        const bright = 0.55 + rand() * 0.45;
        let fill: string;
        if (isCyanFloor) {
          fill = `rgba(${Math.floor(135 * bright)}, ${Math.floor(230 * bright)}, ${Math.floor(255 * bright)}, 1)`;
        } else if (isWarmFloor) {
          fill = `rgba(${Math.floor(255 * bright)}, ${Math.floor(215 * bright)}, ${Math.floor(155 * bright)}, 1)`;
        } else {
          fill = `rgba(${Math.floor(220 * bright)}, ${Math.floor(235 * bright)}, ${Math.floor(255 * bright)}, 1)`;
        }
        dCtx.fillStyle = fill;
        dCtx.fillRect(wx, wy, ww, wh);
        eCtx.fillStyle = fill;
        eCtx.fillRect(wx, wy, ww, wh);
      } else {
        dCtx.fillStyle = 'rgba(28, 44, 72, 0.55)';
        dCtx.fillRect(wx, wy, ww, wh);
      }
    }
  }

  // Glowing cyan/violet rooftop trim line
  eCtx.fillStyle = '#5eeeff';
  eCtx.fillRect(0, 6, w, 6);
  dCtx.fillStyle = '#5eeeff';
  dCtx.fillRect(0, 6, w, 6);

  const map = new THREE.CanvasTexture(diffCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = 4;

  return { map, emissiveMap };
}

function createCityFloorTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#070c18';
  ctx.fillRect(0, 0, size, size);

  // Glowing cyberpunk street avenues far below
  for (let i = 0; i < size; i += 64) {
    ctx.fillStyle = i % 128 === 0 ? 'rgba(56, 189, 248, 0.38)' : 'rgba(255, 138, 60, 0.24)';
    ctx.fillRect(i, 0, 3, size);
    ctx.fillRect(0, i, size, 3);
  }

  // Scattered glowing street plaza dots
  const rand = mulberry32(991);
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const c = i % 3 === 0 ? 'rgba(94, 240, 255, 0.5)' : i % 3 === 1 ? 'rgba(255, 145, 70, 0.45)' : 'rgba(217, 70, 239, 0.42)';
    ctx.fillStyle = c;
    ctx.fillRect(x, y, 4 + rand() * 8, 4 + rand() * 8);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBillboardTextures(): THREE.CanvasTexture[] {
  const configs: Array<{
    bg1: string;
    bg2: string;
    accent: string;
    accent2: string;
    label: string;
    sub: string;
  }> = [
    { bg1: '#071b33', bg2: '#0e3c68', accent: '#4bf2ff', accent2: '#a855f7', label: 'NEOTOKYO', sub: 'HYPERTRANSIT' },
    { bg1: '#26082c', bg2: '#5b135c', accent: '#ff52c2', accent2: '#38bdf8', label: 'AERO·X', sub: 'ANTI-GRAV GP' },
    { bg1: '#281105', bg2: '#6b2808', accent: '#ff9234', accent2: '#ffe08a', label: 'VOLT 90', sub: 'CADENCE CORE' },
    { bg1: '#08202c', bg2: '#0d4e5a', accent: '#34f5c5', accent2: '#60a5fa', label: 'SOLARIS', sub: 'SKYLINE GRID' },
  ];

  return configs.map((cfg) => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, cfg.bg1);
    grad.addColorStop(0.5, cfg.bg2);
    grad.addColorStop(1, cfg.bg1);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 512);

    // Outer neon border
    ctx.strokeStyle = cfg.accent;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 240, 496);

    // Geometric holographic rings / bars
    ctx.strokeStyle = cfg.accent2;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(128, 160, 68, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = cfg.accent;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(128, 160, 44, -0.5, Math.PI * 1.15);
    ctx.stroke();

    // Futuristic equalizer bars
    ctx.fillStyle = cfg.accent;
    for (let i = 0; i < 6; i++) {
      const bw = 42 + ((i * 37) % 130);
      ctx.fillRect(36, 360 + i * 18, bw, 9);
    }

    // Crisp glowing brand typography
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = cfg.accent;
    ctx.shadowBlur = 16;
    ctx.font = '900 36px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(cfg.label, 128, 294);

    ctx.fillStyle = cfg.accent;
    ctx.font = '700 20px JetBrains Mono, monospace';
    ctx.fillText(cfg.sub, 128, 330);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

interface TrafficLane {
  centerX: number;
  centerZ: number;
  radius: number;
  altitude: number;
  angle: number;
  speed: number;
  dir: 1 | -1;
}

interface CruiserData {
  mesh: THREE.Group;
  centerX: number;
  centerZ: number;
  radius: number;
  altitude: number;
  angle: number;
  speed: number;
}

export function createMegacity(
  renderer: THREE.WebGLRenderer,
  track: HyperTubeTrack
): MegacityEnvironment {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const rand = mulberry32(2088);

  // 1. Twilight Sky Dome + Procedural PMREM Environment Map
  const sky = createSkyDome();
  group.add(sky.mesh);
  disposables.push(...sky.disposables);

  const envMap = createTwilightEnvMap(renderer);
  disposables.push(envMap);

  // 2. Vast Cyberpunk City Floor Plane far below the elevated HyperTube
  const floorTex = createCityFloorTexture();
  const floorGeo = new THREE.PlaneGeometry(3600, 3600);
  const floorMat = new THREE.MeshBasicMaterial({
    map: floorTex,
    color: 0xb8d4f4,
  });
  disposables.push(floorTex, floorGeo, floorMat);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI * 0.5;
  floorMesh.position.set(-140, -18, 60);
  group.add(floorMesh);

  // 3. Instanced Towering Futuristic Skyscrapers
  const { map: winMap, emissiveMap: winEmissive } = createSkyscraperTextures();
  disposables.push(winMap, winEmissive);

  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  // Shift pivot to base y = 0 for clean height scaling
  towerGeo.translate(0, 0.5, 0);
  const towerMat = new THREE.MeshStandardMaterial({
    map: winMap,
    emissiveMap: winEmissive,
    emissive: new THREE.Color(0xd8f0ff),
    emissiveIntensity: 1.05,
    metalness: 0.58,
    roughness: 0.34,
    envMapIntensity: 0.9,
  });
  disposables.push(towerGeo, towerMat);

  interface PlacedTower {
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
    rotY: number;
    hasSpire: boolean;
    hasEdgeNeon: boolean;
  }

  const towers: PlacedTower[] = [];
  const circuitCenterX = -150;
  const circuitCenterZ = 80;
  const maxAttempts = 1200;
  const targetTowers = 310;

  for (let attempt = 0; attempt < maxAttempts && towers.length < targetTowers; attempt++) {
    // Concentrate iconic skyscrapers around the circuit perimeter + skyline backdrop
    const ringRoll = rand();
    let x: number;
    let z: number;
    let h: number;

    if (ringRoll < 0.42) {
      // Inner/near skyline towers closely framing the elevated HyperTube
      const angle = rand() * Math.PI * 2;
      const dist = 70 + rand() * 540;
      x = circuitCenterX + Math.cos(angle) * dist;
      z = circuitCenterZ + Math.sin(angle) * dist;
      h = 95 + Math.pow(rand(), 1.35) * 230;
    } else if (ringRoll < 0.8) {
      // Mid-distance mega-towers forming the iconic towering skyline silhouette
      const angle = rand() * Math.PI * 2;
      const dist = 480 + rand() * 520;
      x = circuitCenterX + Math.cos(angle) * dist;
      z = circuitCenterZ + Math.sin(angle) * dist;
      h = 160 + Math.pow(rand(), 1.2) * 290;
    } else {
      // Distant horizon monoliths
      const angle = rand() * Math.PI * 2;
      const dist = 920 + rand() * 560;
      x = circuitCenterX + Math.cos(angle) * dist;
      z = circuitCenterZ + Math.sin(angle) * dist;
      h = 190 + rand() * 340;
    }

    const w = 22 + rand() * 34;
    const d = 22 + rand() * 34;
    const radius = Math.hypot(w, d) * 0.5;

    // Guarantee generous clearance from the 3D track so NO tower ever intersects the tube
    const clearDist = track.minDistanceToTrack(x, 65, z);
    if (clearDist < radius + 34) continue;

    // Avoid direct overlap with existing towers
    let overlaps = false;
    for (let j = 0; j < towers.length; j++) {
      const o = towers[j];
      const minSep = (Math.max(w, d) + Math.max(o.w, o.d)) * 0.54;
      if (Math.abs(x - o.x) < minSep && Math.abs(z - o.z) < minSep) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;

    towers.push({
      x,
      z,
      w,
      d,
      h,
      rotY: Math.floor(rand() * 4) * (Math.PI * 0.5) + (rand() - 0.5) * 0.16,
      hasSpire: h > 195 && rand() < 0.58,
      hasEdgeNeon: h > 165 && rand() < 0.48,
    });
  }

  const towerInst = new THREE.InstancedMesh(towerGeo, towerMat, towers.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < towers.length; i++) {
    const t = towers[i];
    dummy.position.set(t.x, -18, t.z);
    dummy.rotation.set(0, t.rotY, 0);
    dummy.scale.set(t.w, t.h, t.d);
    dummy.updateMatrix();
    towerInst.setMatrixAt(i, dummy.matrix);

    // Subtle cool blue-slate tint variation across skyline
    const shade = 0.72 + (i % 7) * 0.045;
    color.setRGB(shade * 0.88, shade * 0.96, shade * 1.1);
    towerInst.setColorAt(i, color);
  }
  towerInst.instanceMatrix.needsUpdate = true;
  if (towerInst.instanceColor) towerInst.instanceColor.needsUpdate = true;
  group.add(towerInst);

  // 4. Rooftop Spires + Aviation Beacons + Neon Corner Accent Strips
  const spireTowers = towers.filter((t) => t.hasSpire);
  const neonTowers = towers.filter((t) => t.hasEdgeNeon);

  const spireGeo = new THREE.CylinderGeometry(0.45, 2.2, 1, 6);
  spireGeo.translate(0, 0.5, 0);
  const spireMat = new THREE.MeshStandardMaterial({
    color: 0x263858,
    metalness: 0.8,
    roughness: 0.25,
  });
  const beaconGeo = new THREE.SphereGeometry(1.4, 8, 8);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff5a6b });
  disposables.push(spireGeo, spireMat, beaconGeo, beaconMat);

  if (spireTowers.length > 0) {
    const spireInst = new THREE.InstancedMesh(spireGeo, spireMat, spireTowers.length);
    const beaconInst = new THREE.InstancedMesh(beaconGeo, beaconMat, spireTowers.length);
    for (let i = 0; i < spireTowers.length; i++) {
      const t = spireTowers[i];
      const spireH = 26 + (i % 5) * 11;
      dummy.position.set(t.x, -18 + t.h, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(1, spireH, 1);
      dummy.updateMatrix();
      spireInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, -18 + t.h + spireH + 1.2, t.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      beaconInst.setMatrixAt(i, dummy.matrix);
    }
    spireInst.instanceMatrix.needsUpdate = true;
    beaconInst.instanceMatrix.needsUpdate = true;
    group.add(spireInst, beaconInst);
  }

  // Glowing cyan/violet/magenta vertical neon edge strips on hero skyscrapers
  const neonStripGeo = new THREE.BoxGeometry(0.95, 1, 0.95);
  neonStripGeo.translate(0, 0.5, 0);
  const neonStripMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  disposables.push(neonStripGeo, neonStripMat);

  if (neonTowers.length > 0) {
    const neonPalette = [0x4ff6ff, 0xa855f7, 0xff4fd8, 0x38bdf8, 0xff8a3d];
    const neonInst = new THREE.InstancedMesh(neonStripGeo, neonStripMat, neonTowers.length * 2);
    let nIdx = 0;
    for (let i = 0; i < neonTowers.length; i++) {
      const t = neonTowers[i];
      const cHex = neonPalette[i % neonPalette.length];
      color.setHex(cHex);
      const cosR = Math.cos(t.rotY);
      const sinR = Math.sin(t.rotY);

      for (const corner of [-1, 1] as const) {
        const lx = corner * (t.w * 0.5 + 0.3);
        const lz = t.d * 0.5 + 0.3;
        const wx = t.x + lx * cosR - lz * sinR;
        const wz = t.z + lx * sinR + lz * cosR;
        dummy.position.set(wx, -18 + t.h * 0.15, wz);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(1, t.h * 0.85, 1);
        dummy.updateMatrix();
        neonInst.setMatrixAt(nIdx, dummy.matrix);
        neonInst.setColorAt(nIdx, color);
        nIdx++;
      }
    }
    neonInst.instanceMatrix.needsUpdate = true;
    if (neonInst.instanceColor) neonInst.instanceColor.needsUpdate = true;
    group.add(neonInst);
  }

  // 5. Holographic Neon Sky-Billboards mounted on near/mid skyline towers
  const billboardTexList = createBillboardTextures();
  const billboardGeo = new THREE.PlaneGeometry(18, 34);
  const billboardMats = billboardTexList.map(
    (tex) =>
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
      })
  );
  disposables.push(...billboardTexList, billboardGeo, ...billboardMats);

  let billboardCount = 0;
  for (let i = 0; i < towers.length && billboardCount < 48; i++) {
    const t = towers[i];
    if (t.h < 115) continue;
    const distCenter = Math.hypot(t.x - circuitCenterX, t.z - circuitCenterZ);
    if (distCenter > 740) continue;

    const bMesh = new THREE.Mesh(billboardGeo, billboardMats[billboardCount % billboardMats.length]);
    const dirToCenter = new THREE.Vector2(circuitCenterX - t.x, circuitCenterZ - t.z).normalize();
    const offset = Math.max(t.w, t.d) * 0.56 + 1.6;
    const alt = THREE.MathUtils.clamp(52 + rand() * Math.min(t.h - 65, 110), 46, t.h - 28);

    bMesh.position.set(t.x + dirToCenter.x * offset, -18 + alt, t.z + dirToCenter.y * offset);
    bMesh.lookAt(circuitCenterX, -18 + alt, circuitCenterZ);
    group.add(bMesh);
    billboardCount++;
  }

  // 6. Distant Futuristic Hover-Cruisers / Airships gliding in the twilight sky
  const cruisers: CruiserData[] = [];
  const hullGeo = new THREE.SphereGeometry(1, 16, 10);
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x1e2c44,
    metalness: 0.72,
    roughness: 0.3,
  });
  const ringGlowGeo = new THREE.TorusGeometry(0.95, 0.1, 8, 20);
  const ringGlowMat = new THREE.MeshBasicMaterial({ color: 0x62f2ff });
  disposables.push(hullGeo, hullMat, ringGlowGeo, ringGlowMat);

  for (let i = 0; i < 14; i++) {
    const cGroup = new THREE.Group();
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.scale.set(16, 3.8, 6.2);
    cGroup.add(hull);

    const glow = new THREE.Mesh(ringGlowGeo, ringGlowMat);
    glow.rotation.x = Math.PI * 0.5;
    glow.scale.set(13, 4.8, 1);
    glow.position.y = -1.2;
    cGroup.add(glow);

    group.add(cGroup);
    cruisers.push({
      mesh: cGroup,
      centerX: circuitCenterX + (rand() - 0.5) * 320,
      centerZ: circuitCenterZ + (rand() - 0.5) * 320,
      radius: 360 + rand() * 520,
      altitude: 145 + rand() * 145,
      angle: rand() * Math.PI * 2,
      speed: (0.018 + rand() * 0.028) * (i % 2 === 0 ? 1 : -1),
    });
  }

  // 7. Instanced Distant Flying Traffic Light Streaks
  const trafficCount = 140;
  const trafficGeo = new THREE.BoxGeometry(0.75, 0.5, 11.5);
  const trafficMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  disposables.push(trafficGeo, trafficMat);

  const trafficInst = new THREE.InstancedMesh(trafficGeo, trafficMat, trafficCount);
  const trafficLanes: TrafficLane[] = [];

  for (let i = 0; i < trafficCount; i++) {
    const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    trafficLanes.push({
      centerX: circuitCenterX + (rand() - 0.5) * 280,
      centerZ: circuitCenterZ + (rand() - 0.5) * 280,
      radius: 170 + rand() * 760,
      altitude: 18 + rand() * 175,
      angle: rand() * Math.PI * 2,
      speed: (0.06 + rand() * 0.14) * dir,
      dir,
    });
    // Cyan headlights & warm orange/magenta tail lights
    color.setHex(dir === 1 ? (i % 4 === 0 ? 0x70f8ff : 0x38bdf8) : i % 3 === 0 ? 0xff8b38 : 0xff4fa8);
    trafficInst.setColorAt(i, color);
  }
  if (trafficInst.instanceColor) trafficInst.instanceColor.needsUpdate = true;
  group.add(trafficInst);

  const update = (timeSec: number, dt: number) => {
    const skyMat = sky.mesh.material as THREE.ShaderMaterial;
    skyMat.uniforms.uTime.value = timeSec;

    // Advance floating sky cruisers
    for (let i = 0; i < cruisers.length; i++) {
      const c = cruisers[i];
      c.angle += c.speed * dt;
      const x = c.centerX + Math.cos(c.angle) * c.radius;
      const z = c.centerZ + Math.sin(c.angle) * c.radius;
      const bob = Math.sin(timeSec * 0.7 + i) * 3.5;
      c.mesh.position.set(x, c.altitude + bob, z);
      c.mesh.rotation.y = -c.angle + (c.speed > 0 ? 0 : Math.PI);
    }

    // Advance aerial traffic streaks
    for (let i = 0; i < trafficLanes.length; i++) {
      const l = trafficLanes[i];
      l.angle += l.speed * dt;
      const x = l.centerX + Math.cos(l.angle) * l.radius;
      const z = l.centerZ + Math.sin(l.angle) * l.radius;
      dummy.position.set(x, l.altitude, z);
      dummy.rotation.set(0, -l.angle, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trafficInst.setMatrixAt(i, dummy.matrix);
    }
    trafficInst.instanceMatrix.needsUpdate = true;

    // Gentle pulse on holographic billboards
    for (let i = 0; i < billboardMats.length; i++) {
      billboardMats[i].opacity = 0.84 + 0.14 * Math.sin(timeSec * 1.9 + i * 1.6);
    }
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return {
    group,
    envMap,
    update,
    dispose,
  };
}
