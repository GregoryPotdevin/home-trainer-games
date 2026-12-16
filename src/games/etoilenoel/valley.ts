import * as THREE from 'three';
import {
  CHAPTERS,
  CHUNK_COUNT,
  CHUNK_LENGTH,
  clamp,
  valleyCenterX,
} from './constants';

export type LandmarkKind = 'chalet' | 'grandTree' | 'starArch' | 'lampCluster';

export interface LitEvent {
  kind: LandmarkKind;
  worldX: number;
  worldY: number;
  worldZ: number;
}

export interface ValleyUpdateResult {
  newlyLit: LitEvent[];
  approachingSpecial: boolean;
}

export interface ValleySystem {
  group: THREE.Group;
  update: (
    time: number,
    dt: number,
    worldDist: number,
    chapterIndex: number,
    auroraIntensity: number,
    sleighPos: THREE.Vector3,
    autoIllumRadius: number,
  ) => ValleyUpdateResult;
  triggerBlessingIllumination: (sleighPos: THREE.Vector3, radius: number) => LitEvent[];
  reset: () => void;
  dispose: () => void;
}

interface SmokePuff {
  mesh: THREE.Mesh;
  phase: number;
  baseX: number;
  baseY: number;
  baseZ: number;
}

interface LandmarkHandle {
  kind: LandmarkKind;
  group: THREE.Group;
  localOffsetX: number;
  localZ: number;
  lit: boolean;
  litProgress: number;
  emissiveMats: THREE.MeshStandardMaterial[];
  baseEmissive: number;
  targetEmissive: number;
  glowMesh: THREE.Mesh | null;
  twinklePhase: number;
  smokes: SmokePuff[];
}

interface ValleyChunk {
  index: number;
  startDist: number;
  group: THREE.Group;
  terrainGeo: THREE.BufferGeometry;
  terrainMesh: THREE.Mesh;
  landmarks: LandmarkHandle[];
  staticProps: Array<{ obj: THREE.Object3D; offsetX: number; localZ: number; baseY: number }>;
}

const ICE_VERT = /* glsl */ `
  varying vec2 vWorldXZ;
  varying vec3 vViewPos;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldXZ = wp.xz;
    vec4 mvPos = viewMatrix * wp;
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const ICE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uWorldDist;
  uniform float uAuroraIntensity;
  uniform vec3 uIceTint;
  uniform vec3 uAuroraPrimary;
  uniform vec3 uAuroraGold;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  varying vec2 vWorldXZ;
  varying vec3 vViewPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  // Subtle crystalline Voronoi ice crack line
  float iceCracks(vec2 uv) {
    vec2 g = floor(uv);
    vec2 f = fract(uv);
    float md1 = 8.0;
    float md2 = 8.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 o = vec2(float(x), float(y));
        vec2 r = o + vec2(hash21(g + o), hash21(g + o + 17.3)) - f;
        float d = dot(r, r);
        if (d < md1) {
          md2 = md1;
          md1 = d;
        } else if (d < md2) {
          md2 = d;
        }
      }
    }
    float edge = sqrt(md2) - sqrt(md1);
    return 1.0 - smoothstep(0.0, 0.055, edge);
  }

  void main() {
    vec2 iceCoord = vec2(vWorldXZ.x, vWorldXZ.y - uWorldDist);
    float frost = noise(iceCoord * 0.14) * 0.65 + noise(iceCoord * 0.42) * 0.35;
    float cracks = iceCracks(iceCoord * 0.085);

    // Fresnel grazing sheen
    vec3 V = normalize(vViewPos);
    float fresnel = pow(1.0 - max(dot(vec3(0.0, 1.0, 0.0), V), 0.0), 3.0);

    // Base deep frozen lake surface with frosted patches
    vec3 col = mix(uIceTint * 0.62, uIceTint * 1.18 + vec3(0.12, 0.16, 0.22), frost);

    // Animated emerald & champagne-gold Aurora Borealis reflections gliding on the ice
    float wave = sin(vWorldXZ.x * 0.085 + uTime * 0.42 + frost * 2.5) * 0.5 + 0.5;
    float wave2 = cos(iceCoord.y * 0.032 - uTime * 0.3 + vWorldXZ.x * 0.04) * 0.5 + 0.5;
    vec3 auroraRef = mix(uAuroraPrimary, uAuroraGold, wave2 * 0.42);
    float refStrength = (0.22 + 0.58 * fresnel) * (0.45 + uAuroraIntensity * 0.72) * (0.5 + 0.5 * wave);
    col += auroraRef * refStrength * 0.52;

    // Warm golden moonlight / shoreline glint
    float shimmer = pow(noise(iceCoord * 0.65 + vec2(uTime * 0.15, -uTime * 0.1)), 3.0);
    col += vec3(0.95, 0.88, 0.72) * shimmer * 0.18;

    // Crisp crystalline white-cyan ice fracture lines
    col = mix(col, vec3(0.76, 0.90, 0.98), cracks * 0.42);

    // Distance fog matching scene fog seamlessly
    float dist = length(vViewPos);
    float fogFactor = smoothstep(uFogNear, uFogFar, dist);
    col = mix(col, uFogColor, fogFactor);

    gl_FragColor = vec4(col, 1.0);
  }
`;

function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0, 'rgba(255,212,120,0.85)');
    grad.addColorStop(0.45, 'rgba(255,176,74,0.34)');
    grad.addColorStop(1, 'rgba(255,150,50,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createBurstStarTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0, 'rgba(255,253,235,1)');
    grad.addColorStop(0.32, 'rgba(255,220,130,0.85)');
    grad.addColorStop(1, 'rgba(255,180,60,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic pseudo-random helper for consistent picturesque chunk layouts */
function seeded(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Computes snow terrain height at lateral offset `dx` from valley centerline.
 * Center (`|dx| < 12.5`) dips below y = 0 so the central frozen ice lake shines through!
 */
function bankHeight(dx: number, worldDist: number): number {
  const absX = Math.abs(dx);
  const lakeHalf = 12.2 + Math.sin(worldDist * 0.017) * 2.2;
  if (absX <= lakeHalf - 1.5) {
    return -1.4;
  }
  const shoreT = clamp((absX - (lakeHalf - 1.5)) / 8.5, 0, 1);
  const smoothShore = shoreT * shoreT * (3 - 2 * shoreT);
  const terrace = -1.4 + smoothShore * 2.9; // rises softly from -1.4 to +1.5 along snowy village shelf

  // Beyond the cozy village shelf (|dx| > 26), alpine foothills climb smoothly
  const hillT = clamp((absX - 24) / 38, 0, 1);
  const hill = hillT * hillT * 20.5;
  const undulation =
    Math.sin(worldDist * 0.045 + dx * 0.11) * 0.75 * smoothShore +
    Math.cos(worldDist * 0.025 - dx * 0.07) * 0.55 * hillT;

  return terrace + hill + undulation;
}

export function createValleySystem(): ValleySystem {
  const group = new THREE.Group();

  // Shared materials across all chunks for high FPS
  const snowTerrainMat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    fog: true,
  });
  const plasterMat = new THREE.MeshLambertMaterial({ color: 0xe7dfd1 });
  const timberMat = new THREE.MeshLambertMaterial({ color: 0x3f2719 });
  const stoneMat = new THREE.MeshLambertMaterial({ color: 0x626b7a });
  const snowRoofMat = new THREE.MeshLambertMaterial({ color: 0xeef5ff });
  const pineGreenMat = new THREE.MeshLambertMaterial({ color: 0x1d4039 });
  const pineSnowMat = new THREE.MeshLambertMaterial({ color: 0xdce8f7 });
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x3b2416 });
  const ironMat = new THREE.MeshLambertMaterial({ color: 0x222936 });
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0xe6effa,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const archGoldMat = new THREE.MeshStandardMaterial({
    color: 0xf4c762,
    roughness: 0.28,
    metalness: 0.78,
    emissive: 0xc2841e,
    emissiveIntensity: 0.35,
  });

  // Shared reusable geometries
  const glowTex = createSoftGlowTexture();
  const groundGlowGeo = new THREE.PlaneGeometry(1, 1);
  groundGlowGeo.rotateX(-Math.PI * 0.5);

  const pineTrunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 1.8, 6);
  const pineTier1Geo = new THREE.ConeGeometry(2.1, 2.7, 7);
  const pineTier2Geo = new THREE.ConeGeometry(1.65, 2.4, 7);
  const pineTier3Geo = new THREE.ConeGeometry(1.12, 2.0, 7);
  const snowCap1Geo = new THREE.ConeGeometry(1.96, 1.25, 7);
  const snowCap2Geo = new THREE.ConeGeometry(1.52, 1.15, 7);
  const snowCap3Geo = new THREE.ConeGeometry(1.04, 1.05, 7);

  const smokeGeo = new THREE.SphereGeometry(0.42, 7, 6);
  const fairyOrbGeo = new THREE.SphereGeometry(0.11, 6, 5);
  const starTopperGeo = new THREE.OctahedronGeometry(0.55, 0);

  // 1. Central Frozen Ice Lake Plane (spans full visible corridor, anchored to sleigh X)
  const iceUniforms = {
    uTime: { value: 0 },
    uWorldDist: { value: 0 },
    uAuroraIntensity: { value: 0.4 },
    uIceTint: { value: new THREE.Color(CHAPTERS[0].iceTint) },
    uAuroraPrimary: { value: new THREE.Color(CHAPTERS[0].auroraPrimary) },
    uAuroraGold: { value: new THREE.Color(CHAPTERS[0].auroraGold) },
    uFogColor: { value: new THREE.Color(CHAPTERS[0].fogColor) },
    uFogNear: { value: 110 },
    uFogFar: { value: 330 },
  };
  const iceGeo = new THREE.PlaneGeometry(150, CHUNK_COUNT * CHUNK_LENGTH + 80, 1, 1);
  iceGeo.rotateX(-Math.PI * 0.5);
  const iceMat = new THREE.ShaderMaterial({
    vertexShader: ICE_VERT,
    fragmentShader: ICE_FRAG,
    uniforms: iceUniforms,
  });
  const iceMesh = new THREE.Mesh(iceGeo, iceMat);
  iceMesh.position.set(0, -0.05, -(CHUNK_COUNT * CHUNK_LENGTH) * 0.42);
  group.add(iceMesh);

  // 2. Illumination Sparkle Burst Particle Pool (world space)
  const BURST_POOL = 240;
  const bPos = new Float32Array(BURST_POOL * 3);
  const bCol = new Float32Array(BURST_POOL * 3);
  const bVel = new Float32Array(BURST_POOL * 3);
  const bAge = new Float32Array(BURST_POOL);
  const bLife = new Float32Array(BURST_POOL);
  for (let i = 0; i < BURST_POOL; i++) {
    bAge[i] = 99;
    bLife[i] = 1;
    bPos[i * 3 + 1] = -999;
  }

  const burstTex = createBurstStarTexture();
  const burstGeo = new THREE.BufferGeometry();
  burstGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
  burstGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
  const burstMat = new THREE.PointsMaterial({
    size: 1.55,
    map: burstTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const burstPoints = new THREE.Points(burstGeo, burstMat);
  burstPoints.frustumCulled = false;
  group.add(burstPoints);

  let burstCursor = 0;
  function spawnLandmarkSparkles(
    x: number,
    y: number,
    z: number,
    count: number,
    spread: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const idx = burstCursor;
      burstCursor = (burstCursor + 1) % BURST_POOL;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * spread;
      bPos[idx * 3] = x + Math.cos(a) * r;
      bPos[idx * 3 + 1] = y + Math.random() * 2.4;
      bPos[idx * 3 + 2] = z + Math.sin(a) * r;
      bVel[idx * 3] = Math.cos(a) * (1.2 + Math.random() * 2.2);
      bVel[idx * 3 + 1] = 2.4 + Math.random() * 4.2;
      bVel[idx * 3 + 2] = Math.sin(a) * (1.2 + Math.random() * 2.2);
      bAge[idx] = 0;
      bLife[idx] = 1.0 + Math.random() * 0.85;
    }
  }

  // Helper: Build a snow-dusted layered Alpine pine tree
  function createPineTree(scale: number): THREE.Group {
    const pine = new THREE.Group();
    const trunk = new THREE.Mesh(pineTrunkGeo, trunkMat);
    trunk.position.y = 0.9;
    pine.add(trunk);

    const t1 = new THREE.Mesh(pineTier1Geo, pineGreenMat);
    t1.position.y = 2.45;
    pine.add(t1);
    const s1 = new THREE.Mesh(snowCap1Geo, pineSnowMat);
    s1.position.y = 3.22;
    pine.add(s1);

    const t2 = new THREE.Mesh(pineTier2Geo, pineGreenMat);
    t2.position.y = 4.15;
    pine.add(t2);
    const s2 = new THREE.Mesh(snowCap2Geo, pineSnowMat);
    s2.position.y = 4.82;
    pine.add(s2);

    const t3 = new THREE.Mesh(pineTier3Geo, pineGreenMat);
    t3.position.y = 5.65;
    pine.add(t3);
    const s3 = new THREE.Mesh(snowCap3Geo, pineSnowMat);
    s3.position.y = 6.18;
    pine.add(s3);

    pine.scale.setScalar(scale);
    return pine;
  }

  // Helper: Build a Grand Christmas Tree with spiraling fairy lights & glowing star topper
  function createGrandChristmasTree(
    offsetX: number,
    localZ: number,
    seedVal: number,
  ): LandmarkHandle {
    const treeGroup = new THREE.Group();
    const basePine = createPineTree(1.62);
    treeGroup.add(basePine);

    const fairyMat = new THREE.MeshStandardMaterial({
      color: 0xffe8a3,
      emissive: 0xffb84d,
      emissiveIntensity: 0.25,
      roughness: 0.2,
      metalness: 0.1,
    });

    // Spiraling golden fairy-light garland beads wrapping up the tree
    const beadCount = 26;
    for (let i = 0; i < beadCount; i++) {
      const t = i / (beadCount - 1);
      const angle = t * Math.PI * 6.5;
      const radius = (3.05 * (1 - t * 0.78)) + 0.15;
      const y = 2.3 + t * 7.4;
      const bead = new THREE.Mesh(fairyOrbGeo, fairyMat);
      bead.scale.setScalar(1.35);
      bead.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      treeGroup.add(bead);
    }

    // Glowing Golden Christmas Star Topper
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xfff3b8,
      emissive: 0xffca57,
      emissiveIntensity: 0.35,
      roughness: 0.15,
      metalness: 0.45,
    });
    const topper = new THREE.Mesh(starTopperGeo, starMat);
    topper.position.y = 11.45;
    topper.scale.set(1.15, 1.45, 0.55);
    treeGroup.add(topper);

    const glowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowDisc = new THREE.Mesh(groundGlowGeo, glowMat);
    glowDisc.scale.set(14, 1, 14);
    glowDisc.position.y = 0.2;
    treeGroup.add(glowDisc);

    return {
      kind: 'grandTree',
      group: treeGroup,
      localOffsetX: offsetX,
      localZ,
      lit: false,
      litProgress: 0,
      emissiveMats: [fairyMat, starMat],
      baseEmissive: 0.28,
      targetEmissive: 2.45,
      glowMesh: glowDisc,
      twinklePhase: seedVal * 6.28,
      smokes: [],
    };
  }

  // Helper: Build a Cozy Half-Timbered Alpine Chalet with snow roof, glowing windows, fairy eaves & chimney smoke
  function createAlpineChalet(
    offsetX: number,
    localZ: number,
    facingSign: number,
    seedVal: number,
  ): LandmarkHandle {
    const chalet = new THREE.Group();
    const scale = 0.92 + seeded(seedVal + 1.3) * 0.24;

    // Stone foundation
    const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.9, 6.6), stoneMat);
    base.position.y = 0.45;
    chalet.add(base);

    // Cream plaster main walls
    const walls = new THREE.Mesh(new THREE.BoxGeometry(5.3, 3.2, 6.2), plasterMat);
    walls.position.y = 2.5;
    chalet.add(walls);

    // Half-timber oak beams (corners & horizontal belt)
    const beamH = new THREE.Mesh(new THREE.BoxGeometry(5.48, 0.22, 6.38), timberMat);
    beamH.position.y = 2.45;
    chalet.add(beamH);
    const beamTop = new THREE.Mesh(new THREE.BoxGeometry(5.48, 0.22, 6.38), timberMat);
    beamTop.position.y = 4.02;
    chalet.add(beamTop);

    const postGeo = new THREE.BoxGeometry(0.24, 3.3, 0.24);
    for (const px of [-2.6, 0, 2.6]) {
      for (const pz of [-3.05, 3.05]) {
        const post = new THREE.Mesh(postGeo, timberMat);
        post.position.set(px, 2.5, pz);
        chalet.add(post);
      }
    }

    // Steep snow-laden gable roof (4-sided prism made with 3-segment cylinder rotated)
    const roofGeo = new THREE.ConeGeometry(4.25, 2.9, 4);
    roofGeo.rotateY(Math.PI * 0.25);
    const roofTimber = new THREE.Mesh(roofGeo, timberMat);
    roofTimber.scale.set(1.06, 1.0, 1.24);
    roofTimber.position.y = 5.42;
    chalet.add(roofTimber);

    const snowRoof = new THREE.Mesh(roofGeo, snowRoofMat);
    snowRoof.scale.set(1.09, 1.02, 1.26);
    snowRoof.position.y = 5.62;
    chalet.add(snowRoof);

    // Stone chimney + gentle drifting smoke puffs
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.88, 2.3, 0.88), stoneMat);
    chimney.position.set(1.15, 6.2, -1.25);
    chalet.add(chimney);

    const smokes: SmokePuff[] = [];
    for (let s = 0; s < 3; s++) {
      const puff = new THREE.Mesh(smokeGeo, smokeMat);
      puff.position.set(1.15, 7.6 + s * 1.1, -1.25);
      chalet.add(puff);
      smokes.push({
        mesh: puff,
        phase: s / 3 + seeded(seedVal + s),
        baseX: 1.15,
        baseY: 7.45,
        baseZ: -1.25,
      });
    }

    // Illuminatable warm paned windows on lake-facing side & front/back gables
    const windowMat = new THREE.MeshStandardMaterial({
      color: 0xffe4a8,
      emissive: 0xffa838,
      emissiveIntensity: 0.14,
      roughness: 0.22,
      metalness: 0.05,
    });
    const fairyMat = new THREE.MeshStandardMaterial({
      color: 0xfff0b8,
      emissive: 0xffc65c,
      emissiveIntensity: 0.12,
      roughness: 0.2,
    });

    const winGeo = new THREE.BoxGeometry(0.14, 1.05, 0.92);
    const mullionVGeo = new THREE.BoxGeometry(0.18, 1.08, 0.09);
    const mullionHGeo = new THREE.BoxGeometry(0.18, 0.09, 0.96);

    // Windows facing the frozen lake (+X or -X)
    for (const wz of [-1.45, 1.45]) {
      for (const wy of [1.85, 3.22]) {
        const w = new THREE.Mesh(winGeo, windowMat);
        w.position.set(facingSign * 2.66, wy, wz);
        chalet.add(w);

        const mv = new THREE.Mesh(mullionVGeo, timberMat);
        mv.position.set(facingSign * 2.67, wy, wz);
        chalet.add(mv);

        const mh = new THREE.Mesh(mullionHGeo, timberMat);
        mh.position.set(facingSign * 2.67, wy, wz);
        chalet.add(mh);
      }
    }

    // Front gable glowing attic window (facing +Z towards the approaching sleigh!)
    const frontWin = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.08, 0.14), windowMat);
    frontWin.position.set(0, 3.25, 3.1);
    chalet.add(frontWin);
    const lowerFrontWinL = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.98, 0.14), windowMat);
    lowerFrontWinL.position.set(-1.3, 1.85, 3.1);
    chalet.add(lowerFrontWinL);
    const lowerFrontWinR = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.98, 0.14), windowMat);
    lowerFrontWinR.position.set(1.3, 1.85, 3.1);
    chalet.add(lowerFrontWinR);

    // Twinkling eave fairy-light beads along the front & lake-facing roofline
    for (let b = 0; b < 7; b++) {
      const t = (b / 6) * 2 - 1;
      const eaveBead = new THREE.Mesh(fairyOrbGeo, fairyMat);
      eaveBead.position.set(t * 2.75, 4.18, 3.32);
      chalet.add(eaveBead);

      const sideBead = new THREE.Mesh(fairyOrbGeo, fairyMat);
      sideBead.position.set(facingSign * 2.95, 4.18, t * 3.15);
      chalet.add(sideBead);
    }

    // Warm golden bounce glow on the snow around the chalet
    const glowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0.05,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowDisc = new THREE.Mesh(groundGlowGeo, glowMat);
    glowDisc.scale.set(15.5, 1, 16.5);
    glowDisc.position.y = 0.25;
    chalet.add(glowDisc);

    chalet.scale.setScalar(scale);
    // Subtle cozy angle toward the valley vista
    chalet.rotation.y = facingSign * -0.22;

    return {
      kind: 'chalet',
      group: chalet,
      localOffsetX: offsetX,
      localZ,
      lit: false,
      litProgress: 0,
      emissiveMats: [windowMat, fairyMat],
      baseEmissive: 0.14,
      targetEmissive: 2.25,
      glowMesh: glowDisc,
      twinklePhase: seedVal * 9.1,
      smokes,
    };
  }

  // Helper: Build a Victorian Snow-Covered Streetlamp Pair along the shoreline
  function createStreetlampCluster(
    offsetX: number,
    localZ: number,
    seedVal: number,
  ): LandmarkHandle {
    const cluster = new THREE.Group();
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffecc2,
      emissive: 0xffb347,
      emissiveIntensity: 0.16,
      roughness: 0.15,
    });

    const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 3.6, 6);
    const lampBulbGeo = new THREE.SphereGeometry(0.26, 8, 6);
    const capGeo = new THREE.ConeGeometry(0.36, 0.25, 6);

    for (let i = 0; i < 2; i++) {
      const lamp = new THREE.Group();
      const pole = new THREE.Mesh(poleGeo, ironMat);
      pole.position.y = 1.8;
      lamp.add(pole);

      const bulb = new THREE.Mesh(lampBulbGeo, bulbMat);
      bulb.position.y = 3.75;
      lamp.add(bulb);

      const cap = new THREE.Mesh(capGeo, ironMat);
      cap.position.y = 4.05;
      lamp.add(cap);

      lamp.position.set(i * 1.1, 0, i * 6.5 - 3.25);
      cluster.add(lamp);
    }

    const glowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0.04,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowDisc = new THREE.Mesh(groundGlowGeo, glowMat);
    glowDisc.scale.set(9.5, 1, 13.0);
    glowDisc.position.y = 0.16;
    cluster.add(glowDisc);

    return {
      kind: 'lampCluster',
      group: cluster,
      localOffsetX: offsetX,
      localZ,
      lit: false,
      litProgress: 0,
      emissiveMats: [bulbMat],
      baseEmissive: 0.18,
      targetEmissive: 2.5,
      glowMesh: glowDisc,
      twinklePhase: seedVal * 5.7,
      smokes: [],
    };
  }

  // Helper: Build a Magical Golden Wishing Star Arch spanning the frozen lake
  function createStarArch(localZ: number, seedVal: number): LandmarkHandle {
    const archGroup = new THREE.Group();
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xfff5cc,
      emissive: 0xffcb59,
      emissiveIntensity: 0.42,
      roughness: 0.15,
      metalness: 0.4,
    });

    // Graceful sweeping golden archway over the frozen lake
    const archGeo = new THREE.TorusGeometry(13.2, 0.24, 8, 32, Math.PI);
    const arch = new THREE.Mesh(archGeo, archGoldMat);
    arch.position.y = 0.2;
    archGroup.add(arch);

    // Frosted timber base pillars
    const pillarGeo = new THREE.CylinderGeometry(0.42, 0.54, 4.2, 8);
    for (const px of [-13.2, 13.2]) {
      const p = new THREE.Mesh(pillarGeo, timberMat);
      p.position.set(px, 1.9, 0);
      archGroup.add(p);
    }

    // Hanging golden wishing stars along the arch crown
    for (let i = 0; i < 9; i++) {
      const angle = (0.15 + (i / 8) * 0.7) * Math.PI;
      const sx = Math.cos(angle) * 13.2;
      const sy = Math.sin(angle) * 13.2 - 0.35;
      const orb = new THREE.Mesh(starTopperGeo, starMat);
      const isCrown = i === 4;
      orb.scale.setScalar(isCrown ? 1.55 : 0.72);
      orb.position.set(sx, sy, 0);
      archGroup.add(orb);
    }

    const glowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowDisc = new THREE.Mesh(groundGlowGeo, glowMat);
    glowDisc.scale.set(24, 1, 12);
    glowDisc.position.y = 0.12;
    archGroup.add(glowDisc);

    return {
      kind: 'starArch',
      group: archGroup,
      localOffsetX: 0,
      localZ,
      lit: false,
      litProgress: 0,
      emissiveMats: [starMat],
      baseEmissive: 0.48,
      targetEmissive: 2.75,
      glowMesh: glowDisc,
      twinklePhase: seedVal * 7.3,
      smokes: [],
    };
  }

  // Helper: Wooden lakefront pier & snowy fence props
  function createWoodenPier(sideSign: number): THREE.Group {
    const pier = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.18, 2.2), timberMat);
    deck.position.set(-sideSign * 2.2, 0.35, 0);
    pier.add(deck);
    const snowEdge = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.08, 1.9), snowRoofMat);
    snowEdge.position.set(-sideSign * 2.2, 0.46, 0);
    pier.add(snowEdge);
    const postGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.3, 6);
    for (const px of [-0.5, -2.5, -4.4]) {
      for (const pz of [-0.95, 0.95]) {
        const p = new THREE.Mesh(postGeo, timberMat);
        p.position.set(sideSign * px, 0.45, pz);
        pier.add(p);
      }
    }
    return pier;
  }

  function createAlpineFence(): THREE.Group {
    const fence = new THREE.Group();
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 6.2), timberMat);
    rail.position.y = 0.85;
    fence.add(rail);
    const rail2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 6.2), timberMat);
    rail2.position.y = 0.45;
    fence.add(rail2);
    const postGeo = new THREE.BoxGeometry(0.16, 1.1, 0.16);
    for (const pz of [-2.8, 0, 2.8]) {
      const p = new THREE.Mesh(postGeo, timberMat);
      p.position.set(0, 0.55, pz);
      fence.add(p);
    }
    return fence;
  }

  // 3. Build modular chunks
  const SEG_X = 28;
  const SEG_Z = 10;
  const TERRAIN_WIDTH = 132;

  const chunks: ValleyChunk[] = [];
  const snowBright = new THREE.Color(0xeef5ff);
  const snowShadow = new THREE.Color(0x9cb4d4);
  const snowShore = new THREE.Color(0xb8cde6);
  const tmpCol = new THREE.Color();

  function updateChunkGeometryAndProps(chunk: ValleyChunk, startDist: number): void {
    chunk.startDist = startDist;

    // Reshape snow valley banks along the curved centerline
    // Map iz = 0 -> -CHUNK_LENGTH and iz = SEG_Z -> 0 so PlaneGeometry triangles wind upward (+Y normal)
    const pos = chunk.terrainGeo.attributes.position as THREE.BufferAttribute;
    const col = chunk.terrainGeo.attributes.color as THREE.BufferAttribute;
    let idx = 0;
    for (let iz = 0; iz <= SEG_Z; iz++) {
      const v = 1 - iz / SEG_Z;
      const localZ = -v * CHUNK_LENGTH;
      const wDist = startDist + v * CHUNK_LENGTH;
      const cx = valleyCenterX(wDist);

      for (let ix = 0; ix <= SEG_X; ix++) {
        const u = ix / SEG_X;
        const dx = (u - 0.5) * TERRAIN_WIDTH;
        const y = bankHeight(dx, wDist);
        pos.setXYZ(idx, cx + dx, y, localZ);

        // Snow twilight shading: crisp white crests, cool alpine blue shadows
        const hillFactor = clamp((y - 1.2) / 14, 0, 1);
        const shoreFactor = clamp((y + 0.5) / 2.2, 0, 1);
        tmpCol.copy(snowShore).lerp(snowBright, shoreFactor);
        tmpCol.lerp(snowShadow, hillFactor * 0.35 + (dx > 0 ? 0.08 : 0.0));
        col.setXYZ(idx, tmpCol.r, tmpCol.g, tmpCol.b);
        idx++;
      }
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    chunk.terrainGeo.computeVertexNormals();

    // Reposition landmarks & reset illumination state for fresh upcoming villages
    const isBehindStart = startDist < 0;
    for (const lm of chunk.landmarks) {
      const wDist = startDist - lm.localZ;
      const cx = valleyCenterX(wDist);
      const y =
        lm.kind === 'starArch'
          ? 0.0
          : Math.max(0.35, bankHeight(lm.localOffsetX, wDist) - 0.12);
      lm.group.position.set(cx + lm.localOffsetX, y, lm.localZ);
      lm.lit = isBehindStart;
      lm.litProgress = isBehindStart ? 1 : 0;
      for (const m of lm.emissiveMats) {
        m.emissiveIntensity = isBehindStart ? lm.targetEmissive : lm.baseEmissive;
      }
      if (lm.glowMesh) {
        (lm.glowMesh.material as THREE.MeshBasicMaterial).opacity = isBehindStart
          ? 0.45
          : lm.kind === 'starArch'
            ? 0.14
            : 0.04;
      }
    }

    // Reposition static scenic props (pines, fences, piers)
    for (const sp of chunk.staticProps) {
      const wDist = startDist - sp.localZ;
      const cx = valleyCenterX(wDist);
      const y =
        sp.baseY >= 0
          ? sp.baseY
          : Math.max(0.1, bankHeight(sp.offsetX, wDist) - 0.18);
      sp.obj.position.set(cx + sp.offsetX, y, sp.localZ);
    }
  }

  for (let c = 0; c < CHUNK_COUNT; c++) {
    const chunkGroup = new THREE.Group();

    const terrainGeo = new THREE.PlaneGeometry(
      TERRAIN_WIDTH,
      CHUNK_LENGTH,
      SEG_X,
      SEG_Z,
    );
    const vertCount = (SEG_X + 1) * (SEG_Z + 1);
    terrainGeo.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(vertCount * 3), 3),
    );

    const terrainMesh = new THREE.Mesh(terrainGeo, snowTerrainMat);
    chunkGroup.add(terrainMesh);

    const landmarks: LandmarkHandle[] = [];
    const staticProps: ValleyChunk['staticProps'] = [];

    // 2-3 Cozy Alpine Chalets per chunk alternating left/right banks
    const chaletSideA = c % 2 === 0 ? -1 : 1;
    const chaletA = createAlpineChalet(
      chaletSideA * (18.5 + seeded(c * 7 + 1) * 4.5),
      -12 - seeded(c * 7 + 2) * 8,
      -chaletSideA,
      c * 13 + 1,
    );
    chunkGroup.add(chaletA.group);
    landmarks.push(chaletA);

    const chaletB = createAlpineChalet(
      -chaletSideA * (18.0 + seeded(c * 7 + 3) * 5.0),
      -34 - seeded(c * 7 + 4) * 10,
      chaletSideA,
      c * 13 + 2,
    );
    chunkGroup.add(chaletB.group);
    landmarks.push(chaletB);

    if (c % 2 === 1) {
      const chaletC = createAlpineChalet(
        chaletSideA * (24.5 + seeded(c * 7 + 5) * 4.5),
        -45,
        -chaletSideA,
        c * 13 + 3,
      );
      chunkGroup.add(chaletC.group);
      landmarks.push(chaletC);
    }

    // 1 Grand Frosted Christmas Tree per chunk right by the shoreline sightline
    const treeSide = c % 2 === 0 ? 1 : -1;
    const grandTree = createGrandChristmasTree(
      treeSide * (16.5 + seeded(c * 11 + 4) * 3.5),
      -24 - seeded(c * 11 + 5) * 8,
      c * 19 + 7,
    );
    chunkGroup.add(grandTree.group);
    landmarks.push(grandTree);

    // 1 Warm Victorian Streetlamp Cluster along the snowy path
    const lampSide = c % 2 === 0 ? -1 : 1;
    const lamps = createStreetlampCluster(
      lampSide * 15.2,
      -28,
      c * 17 + 3,
    );
    chunkGroup.add(lamps.group);
    landmarks.push(lamps);

    // Every 2nd chunk has a luminous Wishing Star Arch gracefully spanning the frozen lake
    if (c % 2 === 1) {
      const arch = createStarArch(-48, c * 23 + 5);
      chunkGroup.add(arch.group);
      landmarks.push(arch);
    }

    // Wooden pier jutting gently onto the frozen lake
    const pierSide = c % 2 === 0 ? 1 : -1;
    const pier = createWoodenPier(pierSide);
    chunkGroup.add(pier);
    staticProps.push({
      obj: pier,
      offsetX: pierSide * 13.8,
      localZ: -18 - (c % 3) * 9,
      baseY: 0.05,
    });

    // Cozy Alpine wooden fences near chalets
    const fence = createAlpineFence();
    chunkGroup.add(fence);
    staticProps.push({
      obj: fence,
      offsetX: chaletSideA * 15.6,
      localZ: -15,
      baseY: -1,
    });

    // Lush snow-dusted Alpine pine forest framing both valley banks
    const pineCount = 16;
    for (let p = 0; p < pineCount; p++) {
      const side = p % 2 === 0 ? -1 : 1;
      const tier = Math.floor(p / 2);
      const offsetX =
        side * (21.5 + seeded(c * 31 + p * 3.1) * 28.0);
      const localZ = -((tier + seeded(c * 31 + p * 5.7)) / (pineCount / 2)) * CHUNK_LENGTH;
      const pineScale = 0.72 + seeded(c * 31 + p * 7.3) * 0.75;
      const pine = createPineTree(pineScale);
      pine.rotation.y = seeded(c * 31 + p * 9.1) * Math.PI * 2;
      chunkGroup.add(pine);
      staticProps.push({ obj: pine, offsetX, localZ, baseY: -1 });
    }

    const startDist = (c - 1) * CHUNK_LENGTH;
    const chunk: ValleyChunk = {
      index: c,
      startDist,
      group: chunkGroup,
      terrainGeo,
      terrainMesh,
      landmarks,
      staticProps,
    };
    updateChunkGeometryAndProps(chunk, startDist);
    group.add(chunkGroup);
    chunks.push(chunk);
  }

  let furthestDist = (CHUNK_COUNT - 2) * CHUNK_LENGTH;

  function illuminateLandmark(
    lm: LandmarkHandle,
    chunkZ: number,
    outList: LitEvent[],
  ): void {
    if (lm.lit) return;
    lm.lit = true;
    const wx = lm.group.position.x;
    const wy = lm.group.position.y + (lm.kind === 'grandTree' ? 6.5 : 3.4);
    const wz = chunkZ + lm.group.position.z;
    spawnLandmarkSparkles(
      wx,
      wy,
      wz,
      lm.kind === 'grandTree' || lm.kind === 'starArch' ? 28 : 16,
      lm.kind === 'starArch' ? 7.5 : 3.6,
    );
    outList.push({
      kind: lm.kind,
      worldX: wx,
      worldY: wy,
      worldZ: wz,
    });
  }

  function triggerBlessingIllumination(
    sleighPos: THREE.Vector3,
    radius: number,
  ): LitEvent[] {
    const litEvents: LitEvent[] = [];
    for (const chunk of chunks) {
      const chunkZ = chunk.group.position.z;
      for (const lm of chunk.landmarks) {
        if (lm.lit) continue;
        const wx = lm.group.position.x;
        const wz = chunkZ + lm.group.position.z;
        const distSq =
          (wx - sleighPos.x) * (wx - sleighPos.x) +
          (wz - sleighPos.z) * (wz - sleighPos.z);
        if (distSq <= radius * radius) {
          illuminateLandmark(lm, chunkZ, litEvents);
        }
      }
    }
    return litEvents;
  }

  function reset(): void {
    furthestDist = (CHUNK_COUNT - 2) * CHUNK_LENGTH;
    for (let c = 0; c < chunks.length; c++) {
      const startDist = (c - 1) * CHUNK_LENGTH;
      updateChunkGeometryAndProps(chunks[c], startDist);
      chunks[c].group.position.z = -startDist;
    }
    for (let i = 0; i < BURST_POOL; i++) {
      bAge[i] = 99;
      bPos[i * 3 + 1] = -999;
    }
    burstGeo.attributes.position.needsUpdate = true;
  }

  const tmpIce = new THREE.Color();
  const tmpAu1 = new THREE.Color();
  const tmpAuGold = new THREE.Color();
  const tmpFog = new THREE.Color();

  function update(
    time: number,
    dt: number,
    worldDist: number,
    chapterIndex: number,
    auroraIntensity: number,
    sleighPos: THREE.Vector3,
    autoIllumRadius: number,
  ): ValleyUpdateResult {
    const ch = CHAPTERS[chapterIndex % CHAPTERS.length];
    const blend = 1 - Math.exp(-0.9 * dt);

    tmpIce.setHex(ch.iceTint);
    tmpAu1.setHex(ch.auroraPrimary);
    tmpAuGold.setHex(ch.auroraGold);
    tmpFog.setHex(ch.fogColor);

    iceUniforms.uTime.value = time;
    iceUniforms.uWorldDist.value = worldDist;
    iceUniforms.uAuroraIntensity.value = auroraIntensity;
    iceUniforms.uIceTint.value.lerp(tmpIce, blend);
    iceUniforms.uAuroraPrimary.value.lerp(tmpAu1, blend);
    iceUniforms.uAuroraGold.value.lerp(tmpAuGold, blend);
    iceUniforms.uFogColor.value.lerp(tmpFog, blend);
    iceMesh.position.x = sleighPos.x;

    const newlyLit: LitEvent[] = [];
    let approachingSpecial = false;

    for (const chunk of chunks) {
      // Position chunk relative to current world distance
      let relZ = worldDist - chunk.startDist;
      if (relZ > CHUNK_LENGTH * 1.32) {
        furthestDist += CHUNK_LENGTH;
        updateChunkGeometryAndProps(chunk, furthestDist);
        relZ = worldDist - chunk.startDist;
      }
      chunk.group.position.z = relZ;

      for (const lm of chunk.landmarks) {
        const wz = relZ + lm.group.position.z;
        const wx = lm.group.position.x;

        // Detect an unlit Grand Christmas Tree or Wishing Star Arch glowing softly ahead
        if (
          !lm.lit &&
          (lm.kind === 'grandTree' || lm.kind === 'starArch') &&
          wz < -10 &&
          wz > -68
        ) {
          approachingSpecial = true;
        }

        // Gentle automatic proximity illumination as you glide serenely nearby
        if (!lm.lit && wz > -autoIllumRadius && wz < 12) {
          const dx = wx - sleighPos.x;
          if (Math.abs(dx) < 36) {
            illuminateLandmark(lm, relZ, newlyLit);
          }
        }

        // Smooth warm light bloom transition + subtle fairy-light twinkle
        if (lm.lit && lm.litProgress < 1) {
          lm.litProgress = Math.min(1, lm.litProgress + dt * 1.55);
        }

        const eased = lm.litProgress * lm.litProgress * (3 - 2 * lm.litProgress);
        const twinkle =
          lm.litProgress > 0.05
            ? 0.92 + 0.08 * Math.sin(time * 4.5 + lm.twinklePhase)
            : 0.9 + 0.1 * Math.sin(time * 2.2 + lm.twinklePhase);

        const emissiveVal =
          (lm.baseEmissive + (lm.targetEmissive - lm.baseEmissive) * eased) *
          twinkle;

        for (const mat of lm.emissiveMats) {
          mat.emissiveIntensity = emissiveVal;
        }

        if (lm.glowMesh) {
          const glowMat = lm.glowMesh.material as THREE.MeshBasicMaterial;
          const baseOp = lm.kind === 'starArch' ? 0.14 : 0.04;
          const maxOp = lm.kind === 'starArch' ? 0.62 : 0.48;
          glowMat.opacity = (baseOp + (maxOp - baseOp) * eased) * twinkle;
        }

        // Gentle rising chimney smoke puffs on chalets
        if (lm.smokes.length > 0) {
          for (const puff of lm.smokes) {
            const cyc = (time * 0.24 + puff.phase) % 1;
            puff.mesh.position.set(
              puff.baseX + Math.sin(time * 0.8 + puff.phase * 6) * 0.45 * cyc + cyc * 0.8,
              puff.baseY + cyc * 3.6,
              puff.baseZ + cyc * 0.4,
            );
            const s = (0.55 + cyc * 1.35) * (0.7 + eased * 0.45);
            puff.mesh.scale.setScalar(s);
          }
        }
      }
    }

    // Update illumination golden sparkle burst pool
    let anyBurst = false;
    for (let i = 0; i < BURST_POOL; i++) {
      if (bAge[i] >= bLife[i]) continue;
      anyBurst = true;
      bAge[i] += dt;
      if (bAge[i] >= bLife[i]) {
        bPos[i * 3 + 1] = -999;
        bCol[i * 3] = 0;
        bCol[i * 3 + 1] = 0;
        bCol[i * 3 + 2] = 0;
        continue;
      }
      const idx = i * 3;
      bPos[idx] += bVel[idx] * dt;
      bPos[idx + 1] += bVel[idx + 1] * dt;
      bPos[idx + 2] += bVel[idx + 2] * dt;
      bVel[idx + 1] -= 1.2 * dt; // soft floaty sparkle gravity

      const u = bAge[i] / bLife[i];
      const fade = Math.sin(u * Math.PI) * (0.75 + 0.25 * Math.sin(time * 16 + i));
      bCol[idx] = 1.0 * fade;
      bCol[idx + 1] = 0.88 * fade;
      bCol[idx + 2] = 0.52 * fade;
    }

    if (anyBurst) {
      burstGeo.attributes.position.needsUpdate = true;
      burstGeo.attributes.color.needsUpdate = true;
    }

    return {
      newlyLit,
      approachingSpecial,
    };
  }

  function dispose(): void {
    iceGeo.dispose();
    iceMat.dispose();
    burstGeo.dispose();
    burstMat.dispose();
    burstTex.dispose();
    glowTex.dispose();
    groundGlowGeo.dispose();
    pineTrunkGeo.dispose();
    pineTier1Geo.dispose();
    pineTier2Geo.dispose();
    pineTier3Geo.dispose();
    snowCap1Geo.dispose();
    snowCap2Geo.dispose();
    snowCap3Geo.dispose();
    smokeGeo.dispose();
    fairyOrbGeo.dispose();
    starTopperGeo.dispose();

    snowTerrainMat.dispose();
    plasterMat.dispose();
    timberMat.dispose();
    stoneMat.dispose();
    snowRoofMat.dispose();
    pineGreenMat.dispose();
    pineSnowMat.dispose();
    trunkMat.dispose();
    ironMat.dispose();
    smokeMat.dispose();
    archGoldMat.dispose();

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (!disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
    });
  }

  return {
    group,
    update,
    triggerBlessingIllumination,
    reset,
    dispose,
  };
}
