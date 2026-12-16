import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  BALL_RADIUS,
  PADDLE_BASE_HALF_W,
  PADDLE_Y,
  POWERUP_SPECS,
  type PowerupKind,
} from './constants';
import type { BrickBlueprint } from './levels';

// ---------------------------------------------------------------------------
// Shared Radial Glow Sprite Texture
// ---------------------------------------------------------------------------

export function createGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.22, 'rgba(255, 232, 185, 0.85)');
  grad.addColorStop(0.5, 'rgba(255, 148, 52, 0.35)');
  grad.addColorStop(1, 'rgba(255, 90, 20, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------------------
// Crystal Brick Shader & Entity
// ---------------------------------------------------------------------------

const BRICK_VERT = /* glsl */ `
  uniform vec3 uHalfSize;
  varying vec3 vLocalPos;
  varying vec3 vLocalNorm;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vLocalPos = position;
    vLocalNorm = position / max(uHalfSize, vec3(0.001));
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const BRICK_FRAG = /* glsl */ `
  uniform vec3 uHalfSize;
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uHitFlash;
  uniform float uArmor;
  uniform float uDamage;
  uniform float uOpacity;
  uniform float uSeed;

  varying vec3 vLocalPos;
  varying vec3 vLocalNorm;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    // Uniform world-unit distance from each crystal face so borders are crisp & equal thickness
    vec3 distFromFace = max(vec3(0.0), uHalfSize - abs(vLocalPos));
    float bx = smoothstep(0.115, 0.014, distFromFace.x);
    float by = smoothstep(0.115, 0.014, distFromFace.y);
    float bz = smoothstep(0.115, 0.014, distFromFace.z);

    // Razor-crisp glowing neon edges along all 12 beveled edges
    float edgeGlow = max(max(bx * by, bx * bz), by * bz);
    float faceRim = smoothstep(0.13, 0.02, min(distFromFace.x, distFromFace.y));

    // View-dependent Fresnel crystal glass reflection
    float ndotv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.2);

    // Glossy diagonal specular glass gleam across the crystal face
    float diag = vLocalNorm.x * 0.62 + vLocalNorm.y * 0.92 + sin(uTime * 0.85 + uSeed) * 0.07;
    float sheen = exp(-pow((diag - 0.18) * 4.2, 2.0)) * 0.44 + exp(-pow((diag + 0.56) * 7.0, 2.0)) * 0.24;

    // Translucent tinted stained-glass interior + bright luminous bloom-triggering edges
    vec3 innerCol = uColor * (0.36 + 0.24 * (1.0 - abs(vLocalNorm.y)));
    vec3 rimCol = mix(uColor, vec3(1.0), 0.46) * (1.55 * edgeGlow + 0.58 * faceRim + 0.85 * fresnel);

    // Armored multi-hit crystal core: bright crystalline lattice & glowing center bar
    float coreDist = length(vLocalNorm.xy * vec2(0.76, 1.18));
    float armorCore = uArmor * smoothstep(0.60, 0.16, coreDist) * (0.78 + 0.22 * sin(uTime * 4.5 + uSeed));
    vec3 armorTint = mix(vec3(0.90, 0.97, 1.0), vec3(1.0, 0.86, 0.48), 0.45) * armorCore * 1.25;

    // Bright glowing fracture veins as armored bricks take hits
    float crackMask = 0.0;
    if (uDamage > 0.01) {
      vec2 p = vLocalNorm.xy * vec2(3.6, 2.2) + vec2(uSeed * 1.7, uSeed * 0.9);
      float c1 = abs(sin(p.x * 3.1 + sin(p.y * 4.2)) + cos(p.y * 3.4 - p.x * 1.9) * 0.55);
      float c2 = abs(sin(p.x * 5.2 - p.y * 3.7 + hash21(floor(p))));
      float vein = smoothstep(0.16, 0.015, min(c1, c2));
      crackMask = vein * uDamage * 1.75;
    }

    vec3 col = innerCol + rimCol + vec3(0.94, 0.98, 1.0) * sheen + armorTint;
    col += vec3(1.0, 0.94, 0.82) * crackMask;
    col = mix(col, vec3(2.0, 2.0, 2.0), clamp(uHitFlash, 0.0, 1.0));

    float alpha = clamp((0.46 + 0.38 * edgeGlow + 0.24 * fresnel + 0.24 * armorCore + 0.25 * crackMask) * uOpacity, 0.0, 0.96);
    gl_FragColor = vec4(col, alpha);
  }
`;

export interface CrystalBrick {
  blueprint: BrickBlueprint;
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  hp: number;
  maxHp: number;
  alive: boolean;
  hitFlash: number;
  spawnDelay: number;
  spawnProgress: number;
  baseY: number;
}

export function createBrickGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  return new RoundedBoxGeometry(w, h, d, 3, 0.085);
}

export function createCrystalBrick(
  bp: BrickBlueprint,
  sharedGeo: THREE.BufferGeometry,
  spawnDelay: number,
): CrystalBrick {
  const mat = new THREE.ShaderMaterial({
    vertexShader: BRICK_VERT,
    fragmentShader: BRICK_FRAG,
    uniforms: {
      uHalfSize: { value: new THREE.Vector3(bp.width * 0.5, bp.height * 0.5, bp.depth * 0.5) },
      uColor: { value: new THREE.Color(bp.color) },
      uTime: { value: 0 },
      uHitFlash: { value: 0 },
      uArmor: { value: bp.maxHp > 1 ? 1.0 : 0.0 },
      uDamage: { value: 0 },
      uOpacity: { value: 0 },
      uSeed: { value: bp.col * 1.37 + bp.row * 2.91 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  const mesh = new THREE.Mesh(sharedGeo, mat);
  mesh.position.set(bp.x, bp.y + 0.4, 0);
  mesh.scale.setScalar(0.01);

  return {
    blueprint: bp,
    mesh,
    material: mat,
    hp: bp.maxHp,
    maxHp: bp.maxHp,
    alive: true,
    hitFlash: 0,
    spawnDelay,
    spawnProgress: 0,
    baseY: bp.y,
  };
}

// ---------------------------------------------------------------------------
// Hovercraft Paddle Entity
// ---------------------------------------------------------------------------

export interface HoverPaddleController {
  group: THREE.Group;
  update: (
    time: number,
    dt: number,
    x: number,
    vx: number,
    halfWidth: number,
    smashReady: boolean,
    hitPulse: number,
  ) => void;
  dispose: () => void;
}

export function createHoverPaddle(envMap: THREE.Texture, glowTex: THREE.Texture): HoverPaddleController {
  const group = new THREE.Group();
  group.position.set(0, PADDLE_Y, 0.25);

  const disposables: { dispose: () => void }[] = [];
  const geo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const mat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Craft visual root (tilts & banks slightly with movement)
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const whiteHullMat = mat(
    new THREE.MeshStandardMaterial({
      color: 0xeef5fc,
      metalness: 0.35,
      roughness: 0.22,
      envMap,
      envMapIntensity: 1.5,
    }),
  );

  const darkTrimMat = mat(
    new THREE.MeshStandardMaterial({
      color: 0x1a2638,
      metalness: 0.72,
      roughness: 0.28,
      envMap,
      envMapIntensity: 1.4,
    }),
  );

  const canopyMat = mat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b1628,
      metalness: 0.25,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMap,
      envMapIntensity: 2.6,
    }),
  );

  const cyanGlowMat = mat(
    new THREE.MeshStandardMaterial({
      color: 0x8af7ff,
      emissive: new THREE.Color(0x1ce8ff),
      emissiveIntensity: 2.3,
      roughness: 0.2,
    }),
  );

  const goldGlowMat = mat(
    new THREE.MeshStandardMaterial({
      color: 0xffe49e,
      emissive: new THREE.Color(0xff9c24),
      emissiveIntensity: 2.6,
      roughness: 0.15,
    }),
  );

  // Main streamlined pearl-white hovercraft chassis
  const mainHull = new THREE.Mesh(geo(new RoundedBoxGeometry(2.65, 0.44, 0.88, 4, 0.14)), whiteHullMat);
  bodyRoot.add(mainHull);

  // Upper nose cowling
  const noseHood = new THREE.Mesh(geo(new RoundedBoxGeometry(1.75, 0.24, 0.72, 3, 0.1)), whiteHullMat);
  noseHood.position.set(0, 0.2, 0.02);
  bodyRoot.add(noseHood);

  // Dark obsidian cockpit canopy dome
  const canopy = new THREE.Mesh(geo(new THREE.SphereGeometry(0.42, 20, 14)), canopyMat);
  canopy.scale.set(1.55, 0.62, 0.92);
  canopy.position.set(0, 0.26, 0.1);
  bodyRoot.add(canopy);

  // Side armored pods (left & right)
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(geo(new RoundedBoxGeometry(0.68, 0.36, 0.92, 3, 0.1)), whiteHullMat);
    pod.position.set(side * 1.24, -0.02, 0.04);
    pod.rotation.z = side * -0.14;
    bodyRoot.add(pod);

    // Cyan glowing side accent bar
    const strip = new THREE.Mesh(geo(new THREE.BoxGeometry(0.52, 0.07, 0.12)), cyanGlowMat);
    strip.position.set(side * 1.15, 0.1, 0.46);
    strip.rotation.z = side * -0.12;
    bodyRoot.add(strip);

    // Glowing cyan hover-rail stabilizer rings flanking the hull
    const hoverRing = new THREE.Mesh(geo(new THREE.TorusGeometry(0.32, 0.036, 10, 22)), cyanGlowMat);
    hoverRing.rotation.y = Math.PI / 2;
    hoverRing.position.set(side * 1.54, 0, -0.18);
    bodyRoot.add(hoverRing);

    // Dark rear thruster nozzle housing
    const nozzle = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.16, 0.2, 0.36, 14)), darkTrimMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(side * 0.72, -0.14, 0.36);
    bodyRoot.add(nozzle);

    // Glowing amber thruster core
    const core = new THREE.Mesh(geo(new THREE.SphereGeometry(0.14, 12, 10)), goldGlowMat);
    core.position.set(side * 0.72, -0.14, 0.52);
    bodyRoot.add(core);
  }

  // Animated rear plasma thruster sprites
  const thrusterSprites: THREE.Sprite[] = [];
  for (const side of [-1, 1]) {
    const spriteMat = mat(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffa038,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const sp = new THREE.Sprite(spriteMat);
    sp.position.set(side * 0.72, -0.18, 0.64);
    sp.scale.set(0.95, 0.95, 1);
    bodyRoot.add(sp);
    thrusterSprites.push(sp);
  }

  // Luminous top deflector bar (lights up bright white/gold on ball bounce or SMASH!)
  const deflectorMat = mat(
    new THREE.MeshStandardMaterial({
      color: 0x9cf8ff,
      emissive: new THREE.Color(0x28eaff),
      emissiveIntensity: 1.9,
      roughness: 0.15,
    }),
  );
  const deflectorBar = new THREE.Mesh(geo(new RoundedBoxGeometry(2.85, 0.09, 0.28, 2, 0.03)), deflectorMat);
  deflectorBar.position.set(0, 0.31, 0.05);
  bodyRoot.add(deflectorBar);

  // WIDE PADDLE Holographic Energy Wings (extend smoothly on left & right)
  const wingMat = mat(
    new THREE.MeshBasicMaterial({
      color: 0x2aefff,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const leftWing = new THREE.Mesh(geo(new RoundedBoxGeometry(1.0, 0.16, 0.34, 2, 0.05)), wingMat);
  const rightWing = new THREE.Mesh(geo(new RoundedBoxGeometry(1.0, 0.16, 0.34, 2, 0.05)), wingMat);
  leftWing.visible = false;
  rightWing.visible = false;
  bodyRoot.add(leftWing);
  bodyRoot.add(rightWing);

  // SMASH Overdrive Front Energy Arc
  const smashArcMat = mat(
    new THREE.MeshBasicMaterial({
      color: 0xffb83d,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const smashArc = new THREE.Mesh(
    geo(new THREE.TorusGeometry(1.65, 0.065, 10, 32, Math.PI * 0.72)),
    smashArcMat,
  );
  smashArc.rotation.z = Math.PI * 0.14;
  smashArc.position.set(0, -0.95, 0.25);
  bodyRoot.add(smashArc);

  const paddleLight = new THREE.PointLight(0x3beeff, 5, 7, 1.6);
  paddleLight.position.set(0, 0.55, 0.8);
  group.add(paddleLight);

  const cCyan = new THREE.Color(0x28eaff);
  const cGold = new THREE.Color(0xffaa2b);
  let smashBlend = 0;

  return {
    group,
    update(time, dt, x, vx, halfWidth, smashReady, hitPulse) {
      group.position.x = x;

      // Dynamic banking & pitch response to cycling power adjustments
      const targetTiltZ = THREE.MathUtils.clamp(-vx * 0.016, -0.18, 0.18);
      const targetYawY = THREE.MathUtils.clamp(vx * 0.012, -0.14, 0.14);
      bodyRoot.rotation.z += (targetTiltZ - bodyRoot.rotation.z) * Math.min(1, dt * 14);
      bodyRoot.rotation.y += (targetYawY - bodyRoot.rotation.y) * Math.min(1, dt * 14);
      bodyRoot.position.y = Math.sin(time * 4.2) * 0.025 - hitPulse * 0.14;

      // Flicker rear plasma thrusters
      const speedBoost = Math.min(0.45, Math.abs(vx) * 0.03);
      for (let i = 0; i < thrusterSprites.length; i++) {
        const flicker = 0.88 + 0.22 * Math.sin(time * 36 + i * 2.1);
        const s = (0.9 + speedBoost + smashBlend * 0.32) * flicker;
        thrusterSprites[i].scale.set(s, s, 1);
      }

      // Smooth WIDE PADDLE holographic wings
      const extraHalf = Math.max(0, halfWidth - PADDLE_BASE_HALF_W);
      if (extraHalf > 0.04) {
        leftWing.visible = true;
        rightWing.visible = true;
        const wingLen = extraHalf + 0.18;
        leftWing.scale.set(wingLen, 1, 1);
        rightWing.scale.set(wingLen, 1, 1);
        leftWing.position.set(-(PADDLE_BASE_HALF_W - 0.1 + extraHalf * 0.5), 0.16, 0.06);
        rightWing.position.set(PADDLE_BASE_HALF_W - 0.1 + extraHalf * 0.5, 0.16, 0.06);
        wingMat.opacity = 0.55 + 0.18 * Math.sin(time * 12);
      } else {
        leftWing.visible = false;
        rightWing.visible = false;
      }

      // SMASH charge visual overdrive
      const targetSmash = smashReady ? 1 : 0;
      smashBlend += (targetSmash - smashBlend) * Math.min(1, dt * 9);

      deflectorMat.emissive.copy(cCyan).lerp(cGold, smashBlend);
      deflectorMat.emissiveIntensity = 1.9 + smashBlend * 1.6 + hitPulse * 2.4;

      smashArcMat.opacity = smashBlend * (0.55 + 0.3 * Math.sin(time * 18));
      smashArc.scale.set((halfWidth / PADDLE_BASE_HALF_W) * (0.96 + 0.06 * Math.sin(time * 22)), 1, 1);

      paddleLight.color.copy(cCyan).lerp(cGold, smashBlend);
      paddleLight.intensity = 5.5 + smashBlend * 6.5 + hitPulse * 8;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// Blazing Plasma Ball + Fiery Ribbon Trail + Crackling Lightning Arc
// ---------------------------------------------------------------------------

const TRAIL_SEGMENTS = 26;

const RIBBON_VERT = /* glsl */ `
  attribute float aProgress;
  varying float vProgress;
  varying vec2 vUv;

  void main() {
    vProgress = aProgress;
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RIBBON_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSmash;
  varying float vProgress;
  varying vec2 vUv;

  void main() {
    // vProgress = 0 at ball head, 1 at tail tip
    float across = abs(vUv.y * 2.0 - 1.0);
    float core = exp(-across * across * 5.2);
    float flame = 0.8 + 0.2 * sin(vProgress * 28.0 - uTime * 24.0);
    float fade = pow(max(0.0, 1.0 - vProgress), 1.45);

    vec3 hotCore = vec3(1.0, 0.98, 0.9);
    vec3 fieryMid = mix(vec3(1.0, 0.56, 0.14), vec3(1.0, 0.82, 0.2), uSmash);
    vec3 outerTint = mix(vec3(0.95, 0.24, 0.45), vec3(0.32, 0.86, 1.0), 0.35 + 0.25 * sin(vProgress * 9.0));

    vec3 col = mix(outerTint, fieryMid, smoothstep(0.05, 0.55, core));
    col = mix(col, hotCore, smoothstep(0.55, 0.95, core) * (1.0 - vProgress * 0.55));
    col *= (1.45 + 0.7 * uSmash) * flame;

    float alpha = (core * 0.95 + 0.18 * (1.0 - across)) * fade;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
  }
`;

export interface PlasmaBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  docked: boolean;
  smashTimer: number;
  meshGroup: THREE.Group;
  trailMesh: THREE.Mesh;
  lightningLine: THREE.Line;
  light: THREE.PointLight | null;
  history: THREE.Vector2[];
  ribbonPositions: Float32Array;
  lightningPositions: Float32Array;
  ribbonMaterial: THREE.ShaderMaterial;
  coronaMat: THREE.MeshBasicMaterial;
  haloSprite: THREE.Sprite;
  lightningMat: THREE.LineBasicMaterial;
  updateVisuals: (time: number) => void;
  resetTrail: (x: number, y: number) => void;
  dispose: () => void;
}

export function createPlasmaBall(
  x: number,
  y: number,
  glowTex: THREE.Texture,
  withPointLight: boolean,
): PlasmaBall {
  const disposables: { dispose: () => void }[] = [];
  const meshGroup = new THREE.Group();
  meshGroup.position.set(x, y, 0.12);

  // Blinding white-hot inner plasma orb
  const coreGeo = new THREE.SphereGeometry(BALL_RADIUS * 0.76, 20, 16);
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  disposables.push(coreGeo, coreMat);
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  meshGroup.add(coreMesh);

  // Outer fiery corona layer
  const coronaGeo = new THREE.SphereGeometry(BALL_RADIUS * 1.18, 20, 16);
  const coronaMat = new THREE.MeshBasicMaterial({
    color: 0xffa638,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(coronaGeo, coronaMat);
  const coronaMesh = new THREE.Mesh(coronaGeo, coronaMat);
  meshGroup.add(coronaMesh);

  // Radial plasma bloom halo sprite
  const haloMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffb24c,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(haloMat);
  const haloSprite = new THREE.Sprite(haloMat);
  haloSprite.scale.set(2.15, 2.15, 1);
  meshGroup.add(haloSprite);

  // Orbiting electric plasma sparks around the orb
  const orbitSparkGeo = new THREE.OctahedronGeometry(0.068, 0);
  const orbitCyanMat = new THREE.MeshBasicMaterial({
    color: 0x8ef5ff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const orbitGoldMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(orbitSparkGeo, orbitCyanMat, orbitGoldMat);

  const orbitSparks: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const spark = new THREE.Mesh(orbitSparkGeo, i % 2 === 0 ? orbitCyanMat : orbitGoldMat);
    meshGroup.add(spark);
    orbitSparks.push(spark);
  }

  // Moving dynamic light illuminating crystal bricks as it flies past
  let light: THREE.PointLight | null = null;
  if (withPointLight) {
    light = new THREE.PointLight(0xffb454, 16, 10, 1.5);
    light.position.set(0, 0, 0.8);
    meshGroup.add(light);
  }

  // Fiery Ribbon Trail (triangle strip mesh)
  const history: THREE.Vector2[] = [];
  for (let i = 0; i < TRAIL_SEGMENTS; i++) {
    history.push(new THREE.Vector2(x, y));
  }

  const vertCount = TRAIL_SEGMENTS * 2;
  const ribbonPositions = new Float32Array(vertCount * 3);
  const ribbonUvs = new Float32Array(vertCount * 2);
  const ribbonProgress = new Float32Array(vertCount);
  const indices: number[] = [];

  for (let i = 0; i < TRAIL_SEGMENTS; i++) {
    const p = i / (TRAIL_SEGMENTS - 1);
    ribbonProgress[i * 2] = p;
    ribbonProgress[i * 2 + 1] = p;
    ribbonUvs[i * 2 * 2] = p;
    ribbonUvs[i * 2 * 2 + 1] = 0;
    ribbonUvs[(i * 2 + 1) * 2] = p;
    ribbonUvs[(i * 2 + 1) * 2 + 1] = 1;
    if (i < TRAIL_SEGMENTS - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const ribbonGeo = new THREE.BufferGeometry();
  ribbonGeo.setAttribute('position', new THREE.BufferAttribute(ribbonPositions, 3));
  ribbonGeo.setAttribute('uv', new THREE.BufferAttribute(ribbonUvs, 2));
  ribbonGeo.setAttribute('aProgress', new THREE.BufferAttribute(ribbonProgress, 1));
  ribbonGeo.setIndex(indices);

  const ribbonMaterial = new THREE.ShaderMaterial({
    vertexShader: RIBBON_VERT,
    fragmentShader: RIBBON_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uSmash: { value: 0 },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(ribbonGeo, ribbonMaterial);
  const trailMesh = new THREE.Mesh(ribbonGeo, ribbonMaterial);
  trailMesh.frustumCulled = false;

  // Crackling Electric Arc Filament dancing along the plasma trail
  const lightningPositions = new Float32Array(TRAIL_SEGMENTS * 3);
  const lightningGeo = new THREE.BufferGeometry();
  lightningGeo.setAttribute('position', new THREE.BufferAttribute(lightningPositions, 3));
  const lightningMat = new THREE.LineBasicMaterial({
    color: 0x9cf0ff,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(lightningGeo, lightningMat);
  const lightningLine = new THREE.Line(lightningGeo, lightningMat);
  lightningLine.frustumCulled = false;

  const ball: PlasmaBall = {
    x,
    y,
    vx: 0,
    vy: 0,
    radius: BALL_RADIUS,
    docked: false,
    smashTimer: 0,
    meshGroup,
    trailMesh,
    lightningLine,
    light,
    history,
    ribbonPositions,
    lightningPositions,
    ribbonMaterial,
    coronaMat,
    haloSprite,
    lightningMat,
    resetTrail(rx, ry) {
      for (let i = 0; i < TRAIL_SEGMENTS; i++) {
        history[i].set(rx, ry);
      }
    },
    updateVisuals(time) {
      meshGroup.position.set(ball.x, ball.y, 0.14);

      // Shift trail history
      for (let i = TRAIL_SEGMENTS - 1; i > 0; i--) {
        history[i].copy(history[i - 1]);
      }
      history[0].set(ball.x, ball.y);

      const isSmash = ball.smashTimer > 0;
      const smashVal = isSmash ? 1.0 : 0.0;
      ribbonMaterial.uniforms.uTime.value = time;
      ribbonMaterial.uniforms.uSmash.value = smashVal;

      const baseWidth = isSmash ? 0.56 : 0.42;

      for (let i = 0; i < TRAIL_SEGMENTS; i++) {
        const curr = history[i];
        const prev = history[Math.max(0, i - 1)];
        const next = history[Math.min(TRAIL_SEGMENTS - 1, i + 1)];
        let dx = prev.x - next.x;
        let dy = prev.y - next.y;
        const len = Math.hypot(dx, dy);
        if (len > 0.0001) {
          dx /= len;
          dy /= len;
        } else {
          dx = 0;
          dy = 1;
        }
        // Perpendicular normal
        const nx = -dy;
        const ny = dx;

        const p = i / (TRAIL_SEGMENTS - 1);
        const halfW = baseWidth * (1.0 - p * 0.88);

        const vIdx = i * 6;
        ribbonPositions[vIdx] = curr.x + nx * halfW;
        ribbonPositions[vIdx + 1] = curr.y + ny * halfW;
        ribbonPositions[vIdx + 2] = 0.06 - p * 0.14;

        ribbonPositions[vIdx + 3] = curr.x - nx * halfW;
        ribbonPositions[vIdx + 4] = curr.y - ny * halfW;
        ribbonPositions[vIdx + 5] = 0.06 - p * 0.14;

        // Electric arc jitter along trail
        const jitterAmp = (i === 0 ? 0 : 0.16 + 0.24 * p) * (isSmash ? 1.45 : 1.0);
        const jitter = Math.sin(time * 52 + i * 2.7) * jitterAmp + Math.cos(time * 37 - i * 4.1) * jitterAmp * 0.5;
        lightningPositions[i * 3] = curr.x + nx * jitter;
        lightningPositions[i * 3 + 1] = curr.y + ny * jitter;
        lightningPositions[i * 3 + 2] = 0.16 - p * 0.1;
      }

      (trailMesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (lightningLine.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

      // Animate orbiting plasma sparks
      const orbitSpeed = isSmash ? 11.5 : 6.8;
      const orbitR = isSmash ? BALL_RADIUS * 2.15 : BALL_RADIUS * 1.65;
      for (let i = 0; i < orbitSparks.length; i++) {
        const ang = time * orbitSpeed + (i * Math.PI) / 2;
        const tilt = i % 2 === 0 ? 0.55 : -0.55;
        orbitSparks[i].position.set(
          Math.cos(ang) * orbitR,
          Math.sin(ang) * orbitR * 0.85,
          Math.sin(ang + tilt) * orbitR * 0.5,
        );
        orbitSparks[i].scale.setScalar(isSmash ? 1.35 : 0.95);
        orbitSparks[i].rotation.x = ang * 1.5;
        orbitSparks[i].rotation.y = ang * 1.2;
      }

      // Pulse orb glow & colors
      const pulse = 1 + Math.sin(time * 24) * 0.09;
      haloSprite.scale.setScalar((isSmash ? 2.75 : 2.15) * pulse);
      coronaMat.color.setHex(isSmash ? 0xffd24c : 0xff9b38);
      (haloSprite.material as THREE.SpriteMaterial).color.setHex(isSmash ? 0xffe066 : 0xffaa44);
      lightningMat.color.setHex(isSmash ? 0xfff08a : 0x8ef2ff);
      lightningMat.opacity = ball.docked ? 0.25 : isSmash ? 0.92 : 0.72;
      trailMesh.visible = !ball.docked;

      if (light) {
        light.color.setHex(isSmash ? 0xffd455 : 0xffaa4c);
        light.intensity = isSmash ? 24 : 15;
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };

  return ball;
}

// ---------------------------------------------------------------------------
// Falling 3D Powerup Capsules
// ---------------------------------------------------------------------------

export interface PowerupCapsule {
  kind: PowerupKind;
  x: number;
  y: number;
  vy: number;
  alive: boolean;
  group: THREE.Group;
  dispose: () => void;
}

export function createPowerupCapsule(
  kind: PowerupKind,
  x: number,
  y: number,
  glowTex: THREE.Texture,
): PowerupCapsule {
  const spec = POWERUP_SPECS[kind];
  const disposables: { dispose: () => void }[] = [];
  const group = new THREE.Group();
  group.position.set(x, y, 0.2);

  // Translucent outer glass cylinder
  const glassGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.62, 16);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: spec.color,
    emissive: new THREE.Color(spec.color),
    emissiveIntensity: 0.75,
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.58,
    clearcoat: 1.0,
  });
  disposables.push(glassGeo, glassMat);
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  group.add(glassMesh);

  // Bright luminous inner energy core
  const coreGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.48, 12);
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  disposables.push(coreGeo, coreMat);
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  group.add(coreMesh);

  // Brushed metallic top & bottom end caps
  const capGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.12, 16);
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xd6e4f2,
    metalness: 0.85,
    roughness: 0.22,
  });
  disposables.push(capGeo, capMat);
  const topCap = new THREE.Mesh(capGeo, capMat);
  topCap.position.y = 0.34;
  const botCap = new THREE.Mesh(capGeo, capMat);
  botCap.position.y = -0.34;
  group.add(topCap, botCap);

  // Subtle glowing aura sprite
  const haloMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: spec.color,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(haloMat);
  const halo = new THREE.Sprite(haloMat);
  halo.scale.set(1.35, 1.55, 1);
  group.add(halo);

  return {
    kind,
    x,
    y,
    vy: -3.45,
    alive: true,
    group,
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// Explosive Crystal Shatter Physics, Sparks, Shockwaves & Flash Lights
// ---------------------------------------------------------------------------

interface CrystalShard {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  age: number;
  life: number;
  baseScale: number;
}

interface SparkStreak {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
}

interface ShockRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
  maxScale: number;
}

interface FlashLightSlot {
  light: THREE.PointLight;
  age: number;
  life: number;
  peak: number;
}

export interface EffectsManager {
  group: THREE.Group;
  spawnBrickShatter: (x: number, y: number, color: number, impactVx: number, impactVy: number) => void;
  spawnHitSparks: (x: number, y: number, color: number, count?: number, bigRing?: boolean) => void;
  update: (dt: number) => void;
  clear: () => void;
  dispose: () => void;
}

export function createEffectsManager(envMap: THREE.Texture): EffectsManager {
  const group = new THREE.Group();

  // Shared geometries for crystal shards, sparks, and rings
  const shardGeos: THREE.BufferGeometry[] = [
    new THREE.OctahedronGeometry(0.2, 0),
    new THREE.TetrahedronGeometry(0.23, 0),
    new THREE.BoxGeometry(0.32, 0.16, 0.16),
  ];
  const sparkGeo = new THREE.PlaneGeometry(0.42, 0.065);
  const ringGeo = new THREE.RingGeometry(0.32, 0.42, 28);

  const shards: CrystalShard[] = [];
  const sparks: SparkStreak[] = [];
  const rings: ShockRing[] = [];

  // Pool of 3 dynamic flash point lights so explosions illuminate neighboring glass bricks
  const flashLights: FlashLightSlot[] = [];
  for (let i = 0; i < 3; i++) {
    const light = new THREE.PointLight(0xffffff, 0, 12, 1.6);
    light.position.set(0, 0, 1.2);
    group.add(light);
    flashLights.push({ light, age: 1, life: 1, peak: 0 });
  }
  let nextLightIdx = 0;

  const triggerFlash = (x: number, y: number, color: number, peak: number) => {
    const slot = flashLights[nextLightIdx];
    nextLightIdx = (nextLightIdx + 1) % flashLights.length;
    slot.light.position.set(x, y, 1.0);
    slot.light.color.setHex(color).lerp(new THREE.Color(0xffffff), 0.45);
    slot.light.intensity = peak;
    slot.age = 0;
    slot.life = 0.24;
    slot.peak = peak;
  };

  const spawnShockRing = (x: number, y: number, color: number, maxScale: number) => {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.position.set(x, y, 0.25);
    mesh.scale.setScalar(0.3);
    group.add(mesh);
    rings.push({ mesh, mat, age: 0, life: 0.34, maxScale });
  };

  return {
    group,
    spawnBrickShatter(x, y, color, impactVx, impactVy) {
      // 12 tumbling glowing faceted 3D crystal shards!
      const shardCount = 12;
      for (let i = 0; i < shardCount; i++) {
        const angle = (i / shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
        const speed = 2.8 + Math.random() * 5.6;
        const shardGeo = shardGeos[i % shardGeos.length];

        const mat = new THREE.MeshStandardMaterial({
          color,
          emissive: new THREE.Color(color),
          emissiveIntensity: 1.55,
          roughness: 0.12,
          metalness: 0.18,
          transparent: true,
          opacity: 0.9,
          envMap,
          envMapIntensity: 1.8,
        });

        const mesh = new THREE.Mesh(shardGeo, mat);
        const baseScale = 0.65 + Math.random() * 0.85;
        mesh.position.set(
          x + (Math.random() - 0.5) * 0.9,
          y + (Math.random() - 0.5) * 0.4,
          (Math.random() - 0.5) * 0.35,
        );
        mesh.scale.set(
          baseScale * (0.8 + Math.random() * 0.7),
          baseScale * (0.6 + Math.random() * 0.6),
          baseScale * (0.6 + Math.random() * 0.6),
        );
        mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        group.add(mesh);

        shards.push({
          mesh,
          mat,
          vx: Math.cos(angle) * speed + impactVx * 0.22,
          vy: Math.sin(angle) * speed + impactVy * 0.18 + 1.2,
          vz: 1.4 + Math.random() * 3.8,
          rx: (Math.random() - 0.5) * 14,
          ry: (Math.random() - 0.5) * 14,
          rz: (Math.random() - 0.5) * 14,
          age: 0,
          life: 0.68 + Math.random() * 0.42,
          baseScale,
        });
      }

      // 16 fiery / crystal radial spark streaks
      for (let i = 0; i < 16; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 6.5 + Math.random() * 9.5;
        const sparkColor = i % 3 === 0 ? 0xffe59c : i % 3 === 1 ? 0xffffff : color;
        const mat = new THREE.MeshBasicMaterial({
          color: sparkColor,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(sparkGeo, mat);
        mesh.position.set(x, y, 0.28);
        mesh.rotation.z = angle;
        group.add(mesh);
        sparks.push({
          mesh,
          mat,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          vz: (Math.random() - 0.5) * 2.5,
          age: 0,
          life: 0.26 + Math.random() * 0.22,
        });
      }

      spawnShockRing(x, y, color, 2.7);
      triggerFlash(x, y, color, 26);
    },
    spawnHitSparks(x, y, color, count = 10, bigRing = false) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 4.2 + Math.random() * 7.5;
        const mat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xffffff : color,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(sparkGeo, mat);
        mesh.position.set(x, y, 0.28);
        mesh.rotation.z = angle;
        mesh.scale.setScalar(0.8);
        group.add(mesh);
        sparks.push({
          mesh,
          mat,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          vz: (Math.random() - 0.5) * 2,
          age: 0,
          life: 0.2 + Math.random() * 0.16,
        });
      }
      if (bigRing) {
        spawnShockRing(x, y, color, 3.3);
        triggerFlash(x, y, color, 22);
      } else {
        triggerFlash(x, y, color, 14);
      }
    },
    update(dt) {
      // Update tumbling crystal shards with gravity & drag
      for (let i = shards.length - 1; i >= 0; i--) {
        const s = shards[i];
        s.age += dt;
        if (s.age >= s.life) {
          group.remove(s.mesh);
          s.mat.dispose();
          shards.splice(i, 1);
          continue;
        }
        const t = s.age / s.life;
        s.vy -= 11.5 * dt; // Gravity
        const drag = Math.max(0.92, 1 - 1.3 * dt);
        s.vx *= drag;
        s.vz *= drag;

        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.rotation.x += s.rx * dt;
        s.mesh.rotation.y += s.ry * dt;
        s.mesh.rotation.z += s.rz * dt;

        const fade = 1 - t * t;
        s.mat.opacity = 0.9 * fade;
        s.mat.emissiveIntensity = 1.65 * fade;
        const shrink = 1 - t * 0.45;
        s.mesh.scale.setScalar(s.baseScale * shrink);
      }

      // Update spark streaks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.age += dt;
        if (sp.age >= sp.life) {
          group.remove(sp.mesh);
          sp.mat.dispose();
          sparks.splice(i, 1);
          continue;
        }
        const t = sp.age / sp.life;
        sp.vy -= 5.0 * dt;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        sp.mesh.rotation.z = Math.atan2(sp.vy, sp.vx);
        sp.mat.opacity = 1 - t;
        sp.mesh.scale.set(1 - t * 0.5, 1 - t * 0.3, 1);
      }

      // Update expanding shockwave rings
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.age += dt;
        if (r.age >= r.life) {
          group.remove(r.mesh);
          r.mat.dispose();
          rings.splice(i, 1);
          continue;
        }
        const t = r.age / r.life;
        const eased = 1 - Math.pow(1 - t, 3);
        r.mesh.scale.setScalar(0.35 + eased * r.maxScale);
        r.mat.opacity = (1 - t) * 0.85;
      }

      // Update flash lights
      for (const slot of flashLights) {
        if (slot.age < slot.life) {
          slot.age += dt;
          const t = Math.min(1, slot.age / slot.life);
          slot.light.intensity = slot.peak * Math.pow(1 - t, 2);
        } else {
          slot.light.intensity = 0;
        }
      }
    },
    clear() {
      for (const s of shards) {
        group.remove(s.mesh);
        s.mat.dispose();
      }
      shards.length = 0;
      for (const sp of sparks) {
        group.remove(sp.mesh);
        sp.mat.dispose();
      }
      sparks.length = 0;
      for (const r of rings) {
        group.remove(r.mesh);
        r.mat.dispose();
      }
      rings.length = 0;
      for (const slot of flashLights) {
        slot.light.intensity = 0;
        slot.age = slot.life;
      }
    },
    dispose() {
      this.clear();
      for (const g of shardGeos) g.dispose();
      sparkGeo.dispose();
      ringGeo.dispose();
    },
  };
}
