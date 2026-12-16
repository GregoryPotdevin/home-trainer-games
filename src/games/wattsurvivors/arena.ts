import * as THREE from 'three';
import { ARENA_RADIUS } from './types';

export interface ArenaSystem {
  group: THREE.Group;
  update: (timeSec: number, dt: number, bossIntensity: number) => void;
  dispose: () => void;
}

interface BrazierVisual {
  light: THREE.PointLight;
  outerFlame: THREE.Mesh;
  innerFlame: THREE.Mesh;
  emberCore: THREE.Mesh;
  baseIntensity: number;
  phase: number;
  pos: THREE.Vector3;
}

function createFlagstoneTextures(): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;

  // Deterministic pseudo-random helper
  let seed = 133742;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Base dark mortar fill
  ctx.fillStyle = '#182132';
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#181818';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#e8e8e8';
  rCtx.fillRect(0, 0, size, size);

  // Subtle ambient moonlit vignette base
  const baseGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.5);
  baseGrad.addColorStop(0, '#36475f');
  baseGrad.addColorStop(0.55, '#2b394e');
  baseGrad.addColorStop(0.88, '#1f2b3d');
  baseGrad.addColorStop(1, '#141c2a');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Draw concentric rings of weathered ancient flagstones
  const ringRadii = [0, 74, 134, 198, 262, 326, 390, 452, 506];
  for (let rIdx = 0; rIdx < ringRadii.length - 1; rIdx++) {
    const r0 = ringRadii[rIdx];
    const r1 = ringRadii[rIdx + 1];
    const midR = (r0 + r1) * 0.5;
    const count = rIdx === 0 ? 8 : Math.max(12, Math.round((2 * Math.PI * midR) / 62));
    const step = (Math.PI * 2) / count;
    const angleOffset = (rIdx % 2) * step * 0.5;

    for (let i = 0; i < count; i++) {
      const a0 = angleOffset + i * step + 0.014;
      const a1 = angleOffset + (i + 1) * step - 0.014;
      const padIn = r0 === 0 ? 4 : r0 + 2.8;
      const padOut = r1 - 2.8;

      const shade = 0.84 + rand() * 0.3;
      const blueShift = Math.floor(rand() * 14);
      const baseR = Math.min(255, Math.floor((48 + blueShift * 0.35) * shade));
      const baseG = Math.min(255, Math.floor((63 + blueShift * 0.45) * shade));
      const baseB = Math.min(255, Math.floor((84 + blueShift * 0.7) * shade));

      const drawStonePath = (target: CanvasRenderingContext2D) => {
        target.beginPath();
        target.arc(cx, cy, padOut, a0, a1);
        target.arc(cx, cy, padIn, a1, a0, true);
        target.closePath();
      };

      // Color stone slab
      drawStonePath(ctx);
      ctx.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
      ctx.fill();

      // Subtle moonlit bevel highlight on outer/inner arc
      ctx.strokeStyle = `rgba(145, 178, 218, ${0.09 + rand() * 0.08})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Dark crevice outline
      ctx.strokeStyle = 'rgba(11, 16, 26, 0.72)';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Bump slab (raised)
      drawStonePath(bCtx);
      const bumpVal = Math.floor(155 + rand() * 60);
      bCtx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
      bCtx.fill();
      bCtx.strokeStyle = '#121212';
      bCtx.lineWidth = 4.2;
      bCtx.stroke();

      // Roughness slab (smoother worn tops, rougher joints)
      drawStonePath(rCtx);
      const roughVal = Math.floor(148 + rand() * 52);
      rCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
      rCtx.fill();

      // Occasional stone crack across slab
      if (rand() < 0.34) {
        const ca = a0 + (a1 - a0) * (0.25 + rand() * 0.5);
        const cr0 = padIn + (padOut - padIn) * (0.1 + rand() * 0.25);
        const cr1 = padIn + (padOut - padIn) * (0.65 + rand() * 0.28);
        const x0 = cx + Math.cos(ca) * cr0;
        const y0 = cy + Math.sin(ca) * cr0;
        const xm = cx + Math.cos(ca + (rand() - 0.5) * 0.08) * ((cr0 + cr1) * 0.5);
        const ym = cy + Math.sin(ca + (rand() - 0.5) * 0.08) * ((cr0 + cr1) * 0.5);
        const x1 = cx + Math.cos(ca + (rand() - 0.5) * 0.1) * cr1;
        const y1 = cy + Math.sin(ca + (rand() - 0.5) * 0.1) * cr1;

        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(xm, ym);
        ctx.lineTo(x1, y1);
        ctx.strokeStyle = 'rgba(12, 17, 27, 0.52)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        bCtx.beginPath();
        bCtx.moveTo(x0, y0);
        bCtx.lineTo(xm, ym);
        bCtx.lineTo(x1, y1);
        bCtx.strokeStyle = '#2a2a2a';
        bCtx.lineWidth = 2.0;
        bCtx.stroke();
      }
    }
  }

  // Carved subtle stone dais circles around center
  ctx.strokeStyle = 'rgba(130, 165, 210, 0.22)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 134, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 262, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle moss patches near outer perimeter ruins
  for (let m = 0; m < 75; m++) {
    const angle = rand() * Math.PI * 2;
    const dist = 365 + rand() * 135;
    const mx = cx + Math.cos(angle) * dist;
    const my = cy + Math.sin(angle) * dist;
    const rad = 10 + rand() * 24;
    const mossGrad = ctx.createRadialGradient(mx, my, 1, mx, my, rad);
    mossGrad.addColorStop(0, `rgba(42, 76, 56, ${0.28 + rand() * 0.22})`);
    mossGrad.addColorStop(1, 'rgba(42, 76, 56, 0)');
    ctx.fillStyle = mossGrad;
    ctx.beginPath();
    ctx.arc(mx, my, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine stone surface grain speckles
  for (let s = 0; s < 3500; s++) {
    const x = rand() * size;
    const y = rand() * size;
    const bright = rand() > 0.5;
    ctx.fillStyle = bright ? 'rgba(195, 215, 240, 0.045)' : 'rgba(8, 12, 20, 0.07)';
    ctx.fillRect(x, y, 2, 2);
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = 4;

  return { colorMap, bumpMap, roughnessMap };
}

function createWallStoneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b2434';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 4;
  const cols = 4;
  const rw = 256 / cols;
  const rh = 256 / rows;

  let seed = 88412;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (rw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * rw + offset + 2;
      const y = r * rh + 2;
      const v = 0.85 + rand() * 0.3;
      const cr = Math.floor(48 * v);
      const cg = Math.floor(61 * v);
      const cb = Math.floor(82 * v);
      ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
      ctx.fillRect(x, y, rw - 4, rh - 4);
      ctx.strokeStyle = 'rgba(155, 185, 222, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 1, y + 1, rw - 6, rh - 6);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

export function createRuinsArena(): ArenaSystem {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  const { colorMap, bumpMap, roughnessMap } = createFlagstoneTextures();
  const wallTex = createWallStoneTexture();
  disposables.push(colorMap, bumpMap, roughnessMap, wallTex);

  // 1. Main circular flagstone floor
  const floorGeo = new THREE.CylinderGeometry(ARENA_RADIUS + 1.2, ARENA_RADIUS + 1.8, 1.4, 48);
  const floorMat = new THREE.MeshStandardMaterial({
    map: colorMap,
    bumpMap,
    bumpScale: 0.14,
    roughnessMap,
    roughness: 0.84,
    metalness: 0.08,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.y = -0.7;
  floorMesh.receiveShadow = true;
  group.add(floorMesh);
  disposables.push(floorGeo, floorMat);

  // Outer dark abyssal cliff base under the ruins
  const cliffGeo = new THREE.CylinderGeometry(ARENA_RADIUS + 2.2, ARENA_RADIUS + 6.5, 12, 32);
  const cliffMat = new THREE.MeshStandardMaterial({
    color: 0x111826,
    roughness: 0.96,
    metalness: 0.04,
  });
  const cliffMesh = new THREE.Mesh(cliffGeo, cliffMat);
  cliffMesh.position.y = -7.3;
  group.add(cliffMesh);
  disposables.push(cliffGeo, cliffMat);

  // Shared weathered stone materials for walls, pillars, rubble
  const stoneMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    color: 0x99b0ce,
    roughness: 0.88,
    metalness: 0.08,
  });
  const darkStoneMat = new THREE.MeshStandardMaterial({
    color: 0x263246,
    roughness: 0.92,
    metalness: 0.08,
  });
  const mossStoneMat = new THREE.MeshStandardMaterial({
    color: 0x2f4844,
    roughness: 0.95,
    metalness: 0.04,
  });
  disposables.push(stoneMat, darkStoneMat, mossStoneMat);

  // 2. Perimeter ruined low stone wall with battlements & gaps
  const wallSegments = 28;
  const wallRadius = ARENA_RADIUS + 0.9;
  const segGeo = new THREE.BoxGeometry(3.85, 1.55, 1.15);
  const capGeo = new THREE.BoxGeometry(1.5, 0.55, 1.28);
  disposables.push(segGeo, capGeo);

  for (let i = 0; i < wallSegments; i++) {
    const angle = (i / wallSegments) * Math.PI * 2;
    // Leave subtle low ruined breaches on front side so isometric camera stays unobstructed!
    const isFrontCameraSide = Math.sin(angle) > 0.52;
    const heightScale = isFrontCameraSide
      ? 0.36 + (i % 3) * 0.1
      : 0.82 + ((i * 7) % 5) * 0.14;

    const seg = new THREE.Mesh(segGeo, stoneMat);
    seg.position.set(
      Math.cos(angle) * wallRadius,
      (1.55 * heightScale) * 0.5 - 0.05,
      Math.sin(angle) * wallRadius,
    );
    seg.rotation.y = -angle + Math.PI / 2;
    seg.scale.y = heightScale;
    seg.castShadow = true;
    seg.receiveShadow = true;
    group.add(seg);

    // Add crenellated capstones mostly on the back/sides (matches preview image!)
    if (!isFrontCameraSide && i % 2 === 0) {
      const cap = new THREE.Mesh(capGeo, darkStoneMat);
      cap.position.set(
        Math.cos(angle) * wallRadius,
        1.55 * heightScale + 0.22,
        Math.sin(angle) * wallRadius,
      );
      cap.rotation.y = -angle + Math.PI / 2;
      cap.castShadow = true;
      group.add(cap);
    }
  }

  // 3. Ancient carved stone pillars around the perimeter (back & sides taller for dramatic framing)
  const plinthGeo = new THREE.BoxGeometry(2.15, 0.75, 2.15);
  const shaftGeo = new THREE.CylinderGeometry(0.68, 0.78, 1, 10);
  const capitalGeo = new THREE.BoxGeometry(2.0, 0.62, 2.0);
  const brokenTopGeo = new THREE.ConeGeometry(0.7, 0.75, 7);
  disposables.push(plinthGeo, shaftGeo, capitalGeo, brokenTopGeo);

  const pillarAngles = [
    -Math.PI * 0.84,
    -Math.PI * 0.64,
    -Math.PI * 0.36,
    -Math.PI * 0.16,
    Math.PI * 0.06,
    Math.PI * 0.94,
    Math.PI * 0.28,
    Math.PI * 0.72,
  ];

  for (let i = 0; i < pillarAngles.length; i++) {
    const a = pillarAngles[i];
    const isFront = Math.sin(a) > 0.35;
    const isBroken = i % 2 === 1 || isFront;
    const height = isFront ? 1.85 : isBroken ? 3.5 + (i % 3) * 0.7 : 5.6 + (i % 2) * 0.8;
    const r = ARENA_RADIUS + 1.35;

    const pGroup = new THREE.Group();
    pGroup.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    pGroup.rotation.y = -a;

    const plinth = new THREE.Mesh(plinthGeo, darkStoneMat);
    plinth.position.y = 0.375;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    pGroup.add(plinth);

    const shaft = new THREE.Mesh(shaftGeo, stoneMat);
    shaft.scale.y = height;
    shaft.position.y = 0.75 + height * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    pGroup.add(shaft);

    if (!isBroken) {
      const cap = new THREE.Mesh(capitalGeo, darkStoneMat);
      cap.position.y = 0.75 + height + 0.31;
      cap.castShadow = true;
      pGroup.add(cap);
    } else {
      const broken = new THREE.Mesh(brokenTopGeo, stoneMat);
      broken.position.y = 0.75 + height + 0.28;
      broken.rotation.z = 0.22 * (i % 2 === 0 ? 1 : -1);
      pGroup.add(broken);
    }

    group.add(pGroup);
  }

  // Scattered mossy rubble boulders near outer ring
  const rubbleGeo = new THREE.DodecahedronGeometry(0.55, 0);
  disposables.push(rubbleGeo);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.17;
    const r = ARENA_RADIUS + 0.15 - (i % 3) * 0.22;
    const rock = new THREE.Mesh(rubbleGeo, i % 3 === 0 ? mossStoneMat : darkStoneMat);
    const s = 0.55 + (i % 4) * 0.22;
    rock.scale.set(s * 1.2, s * 0.65, s);
    rock.position.set(Math.cos(a) * r, s * 0.22, Math.sin(a) * r);
    rock.rotation.set(i * 0.6, i * 1.1, i * 0.4);
    group.add(rock);
  }

  // 4. Four Warm Flickering Fire Braziers (matching warm amber fire contrast in preview!)
  const braziers: BrazierVisual[] = [];
  const brazierAngles = [
    -Math.PI * 0.74, // Back-Left (NW)
    -Math.PI * 0.26, // Back-Right (NE)
    -Math.PI * 0.06, // Mid-Right (E)
    -Math.PI * 0.94, // Mid-Left (W)
  ];

  const pedGeo = new THREE.CylinderGeometry(0.46, 0.68, 0.92, 8);
  const bowlGeo = new THREE.CylinderGeometry(0.76, 0.38, 0.44, 8);
  const coalGeo = new THREE.DodecahedronGeometry(0.46, 0);
  const outerFlameGeo = new THREE.ConeGeometry(0.44, 1.35, 6);
  const innerFlameGeo = new THREE.ConeGeometry(0.24, 0.92, 5);
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x3b312a,
    roughness: 0.55,
    metalness: 0.72,
  });
  const coalMat = new THREE.MeshStandardMaterial({
    color: 0xff5a12,
    emissive: 0xff5a12,
    emissiveIntensity: 2.2,
    roughness: 0.6,
  });
  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: 0xff8c1a,
    transparent: true,
    opacity: 0.9,
  });
  const innerFlameMat = new THREE.MeshBasicMaterial({
    color: 0xfff0a0,
    transparent: true,
    opacity: 0.96,
  });
  disposables.push(
    pedGeo,
    bowlGeo,
    coalGeo,
    outerFlameGeo,
    innerFlameGeo,
    ironMat,
    coalMat,
    outerFlameMat,
    innerFlameMat,
  );

  for (let i = 0; i < brazierAngles.length; i++) {
    const a = brazierAngles[i];
    const r = ARENA_RADIUS - 0.55;
    const bx = Math.cos(a) * r;
    const bz = Math.sin(a) * r;

    const bGroup = new THREE.Group();
    bGroup.position.set(bx, 0, bz);

    const ped = new THREE.Mesh(pedGeo, darkStoneMat);
    ped.position.y = 0.46;
    ped.castShadow = true;
    bGroup.add(ped);

    const bowl = new THREE.Mesh(bowlGeo, ironMat);
    bowl.position.y = 1.05;
    bGroup.add(bowl);

    const emberCore = new THREE.Mesh(coalGeo, coalMat);
    emberCore.position.y = 1.22;
    emberCore.scale.set(1.1, 0.45, 1.1);
    bGroup.add(emberCore);

    const outerFlame = new THREE.Mesh(outerFlameGeo, outerFlameMat);
    outerFlame.position.y = 1.85;
    bGroup.add(outerFlame);

    const innerFlame = new THREE.Mesh(innerFlameGeo, innerFlameMat);
    innerFlame.position.y = 1.66;
    bGroup.add(innerFlame);

    const light = new THREE.PointLight(0xff8c32, 24, 15.5, 1.55);
    light.position.set(0, 2.2, 0);
    bGroup.add(light);

    group.add(bGroup);
    braziers.push({
      light,
      outerFlame,
      innerFlame,
      emberCore,
      baseIntensity: 24,
      phase: i * 1.7 + 0.4,
      pos: new THREE.Vector3(bx, 1.55, bz),
    });
  }

  // 5. Floating Fire Embers rising from Braziers + Ambient Moonlit Dust Motes
  const emberCount = 48;
  const emberPos = new Float32Array(emberCount * 3);
  const emberLife = new Float32Array(emberCount);
  const emberBrazierIdx = new Uint8Array(emberCount);
  for (let i = 0; i < emberCount; i++) {
    const bIdx = i % braziers.length;
    emberBrazierIdx[i] = bIdx;
    emberLife[i] = Math.random();
    const bp = braziers[bIdx].pos;
    emberPos[i * 3] = bp.x + (Math.random() - 0.5) * 0.6;
    emberPos[i * 3 + 1] = bp.y + emberLife[i] * 3.4;
    emberPos[i * 3 + 2] = bp.z + (Math.random() - 0.5) * 0.6;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const emberMat = new THREE.PointsMaterial({
    color: 0xffb347,
    size: 0.22,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const emberPoints = new THREE.Points(emberGeo, emberMat);
  group.add(emberPoints);
  disposables.push(emberGeo, emberMat);

  // Subtle moonlit ambient dust motes around the ruins
  const moteCount = 90;
  const motePos = new Float32Array(moteCount * 3);
  const motePhase = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = 5 + Math.random() * (ARENA_RADIUS + 6);
    motePos[i * 3] = Math.cos(a) * rad;
    motePos[i * 3 + 1] = 0.8 + Math.random() * 8.5;
    motePos[i * 3 + 2] = Math.sin(a) * rad;
    motePhase[i] = Math.random() * Math.PI * 2;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0x8cc8ff,
    size: 0.16,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  group.add(motePoints);
  disposables.push(moteGeo, moteMat);

  // 6. Distant starry night backdrop ring outside the ruins
  const starCount = 160;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = ARENA_RADIUS + 14 + Math.random() * 28;
    starPos[i * 3] = Math.cos(a) * rad;
    starPos[i * 3 + 1] = -8 + Math.random() * 22;
    starPos[i * 3 + 2] = Math.sin(a) * rad;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xb8d9ff,
    size: 0.24,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  group.add(starPoints);
  disposables.push(starGeo, starMat);

  // Subtle crimson abyssal perimeter glow ring during Boss waves
  const bossRimGeo = new THREE.RingGeometry(ARENA_RADIUS - 0.5, ARENA_RADIUS + 0.35, 64);
  const bossRimMat = new THREE.MeshBasicMaterial({
    color: 0xff2b55,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const bossRimMesh = new THREE.Mesh(bossRimGeo, bossRimMat);
  bossRimMesh.rotation.x = -Math.PI / 2;
  bossRimMesh.position.y = 0.05;
  group.add(bossRimMesh);
  disposables.push(bossRimGeo, bossRimMat);

  const update = (timeSec: number, dt: number, bossIntensity: number) => {
    // Animate flickering fire braziers
    for (let i = 0; i < braziers.length; i++) {
      const b = braziers[i];
      const f1 = Math.sin(timeSec * 11.5 + b.phase);
      const f2 = Math.cos(timeSec * 19.3 + b.phase * 1.7);
      const flicker = 0.86 + f1 * 0.1 + f2 * 0.06;

      b.light.intensity = b.baseIntensity * flicker * (1 + bossIntensity * 0.2);
      b.outerFlame.scale.set(
        0.92 + f2 * 0.1,
        0.9 + f1 * 0.18,
        0.92 - f2 * 0.1,
      );
      b.outerFlame.rotation.y = timeSec * 1.8 + b.phase;
      b.innerFlame.scale.set(0.95 - f1 * 0.08, 0.92 + f2 * 0.15, 0.95 + f1 * 0.08);
      b.innerFlame.rotation.y = -timeSec * 2.5 + b.phase;
    }

    // Rise fire embers from braziers
    const eAttr = emberGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < emberCount; i++) {
      emberLife[i] += dt * (0.48 + (i % 5) * 0.09);
      const b = braziers[emberBrazierIdx[i]];
      if (emberLife[i] >= 1) {
        emberLife[i] -= 1;
        eAttr.setXYZ(
          i,
          b.pos.x + (Math.random() - 0.5) * 0.55,
          b.pos.y,
          b.pos.z + (Math.random() - 0.5) * 0.55,
        );
      } else {
        const curX = eAttr.getX(i) + Math.sin(timeSec * 3.5 + i) * dt * 0.28;
        const curY = b.pos.y + emberLife[i] * 3.8;
        const curZ = eAttr.getZ(i) + Math.cos(timeSec * 3.1 + i) * dt * 0.28;
        eAttr.setXYZ(i, curX, curY, curZ);
      }
    }
    eAttr.needsUpdate = true;

    // Gentle drift for moonlit dust motes
    const mAttr = moteGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < moteCount; i++) {
      const y = mAttr.getY(i) + Math.sin(timeSec * 0.9 + motePhase[i]) * dt * 0.18;
      mAttr.setY(i, y);
    }
    mAttr.needsUpdate = true;

    // Boss gravity field perimeter pulse
    bossRimMat.opacity =
      bossIntensity > 0.01
        ? bossIntensity * (0.32 + Math.sin(timeSec * 5.2) * 0.14)
        : 0;
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return { group, update, dispose };
}
