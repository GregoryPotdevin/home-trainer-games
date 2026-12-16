import * as THREE from 'three';
import { CHAPTERS, clamp } from './constants';

export interface SkySystem {
  group: THREE.Group;
  update: (
    time: number,
    dt: number,
    chapterIndex: number,
    auroraIntensity: number,
    sleighX: number,
  ) => void;
  triggerFireworks: (originX: number) => void;
  dispose: () => void;
}

interface FireworkBurst {
  active: boolean;
  age: number;
  maxAge: number;
  origin: THREE.Vector3;
  colorA: THREE.Color;
  colorB: THREE.Color;
  velocities: Float32Array;
  baseOffsets: Float32Array;
}

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uMidSky;
  uniform vec3 uHorizon;
  uniform float uHorizonGlow;
  varying vec3 vWorldDir;

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, 0.0, 1.0);

    // Smooth Alpine twilight gradient
    vec3 col = mix(uHorizon, uMidSky, smoothstep(0.0, 0.24, h));
    col = mix(col, uZenith, smoothstep(0.20, 0.78, h));

    // Soft warm golden-peach glow straight down the valley (-Z)
    float forwardFocus = pow(max(0.0, -dir.z), 3.0);
    float band = exp(-pow((dir.y - 0.045) * 9.5, 2.0));
    col += vec3(1.0, 0.78, 0.56) * band * forwardFocus * (0.28 + uHorizonGlow * 0.18);

    // Subtle soft emerald ambient haze near upper aurora band
    float auroraMist = exp(-pow((dir.y - 0.32) * 4.5, 2.0)) * max(0.0, -dir.z);
    col += vec3(0.08, 0.30, 0.28) * auroraMist * (0.14 + uHorizonGlow * 0.26);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const AURORA_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  varying vec2 vUv;
  varying float vWave;

  void main() {
    vUv = uv;
    vec3 pos = position;

    float wave1 = sin(uv.x * 9.0 + uTime * 0.38 + uSeed) * 8.5;
    float wave2 = cos(uv.x * 16.0 - uTime * 0.24 + uSeed * 1.7) * 4.2;
    float sway = (wave1 + wave2) * (0.4 + uv.y * 0.85);

    pos.z += sway;
    pos.y += sin(uv.x * 6.5 + uTime * 0.3 + uSeed) * 3.5 * uv.y;
    vWave = sin(uv.x * 18.0 + uTime * 0.65 + uSeed) * 0.5 + 0.5;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const AURORA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uIntensity;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  uniform vec3 uColorGold;
  varying vec2 vUv;
  varying float vWave;

  float hash(float n) {
    return fract(sin(n) * 43758.5453123);
  }

  float noise1D(float x) {
    float i = floor(x);
    float f = fract(x);
    float u = f * f * (3.0 - 2.0 * f);
    return mix(hash(i), hash(i + 1.0), u);
  }

  void main() {
    // Vertical glowing curtain rays
    float x = vUv.x;
    float y = vUv.y;

    float rays = 0.0;
    rays += noise1D(x * 26.0 + uTime * 0.22 + uSeed) * 0.50;
    rays += noise1D(x * 58.0 - uTime * 0.35 + uSeed * 2.1) * 0.32;
    rays += noise1D(x * 110.0 + uTime * 0.5 + uSeed * 3.4) * 0.18;

    float curtain = smoothstep(0.24, 0.86, rays);
    // Crisp bright lower edge fading softly upward into starry sky
    float verticalFade = smoothstep(0.0, 0.16, y) * pow(1.0 - smoothstep(0.12, 1.0, y), 1.55);
    // Horizontal end taper
    float edgeFade = smoothstep(0.0, 0.15, x) * smoothstep(1.0, 0.85, x);

    vec3 col = mix(uColorPrimary, uColorSecondary, smoothstep(0.15, 0.72, y));
    // Shimmering champagne-gold crest highlights
    float goldMix = smoothstep(0.35, 0.92, y) * (0.35 + 0.65 * vWave);
    col = mix(col, uColorGold, goldMix * 0.48);

    float alpha = curtain * verticalFade * edgeFade * uIntensity;
    if (alpha < 0.005) discard;

    gl_FragColor = vec4(col * (1.25 + uIntensity * 0.45), clamp(alpha, 0.0, 0.88));
  }
`;

const STAR_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vTwinkle;
  varying vec3 vColor;

  void main() {
    vColor = color;
    vTwinkle = 0.58 + 0.42 * sin(uTime * 1.8 + aPhase);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixelRatio * (260.0 / max(1.0, -mvPos.z));
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STAR_FRAG = /* glsl */ `
  varying float vTwinkle;
  varying vec3 vColor;

  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p);
    if (d > 0.5) discard;
    float core = exp(-d * d * 26.0);
    float halo = smoothstep(0.5, 0.0, d) * 0.45;
    float a = (core + halo) * vTwinkle;
    gl_FragColor = vec4(vColor * (1.1 + core * 0.8), a);
  }
`;

function createStarTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0, 'rgba(255,252,235,1)');
    grad.addColorStop(0.28, 'rgba(255,228,158,0.85)');
    grad.addColorStop(0.65, 'rgba(255,196,110,0.22)');
    grad.addColorStop(1, 'rgba(255,196,110,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Delicate 4-point Christmas star glint
    ctx.strokeStyle = 'rgba(255,250,230,0.85)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(c, 5);
    ctx.lineTo(c, size - 5);
    ctx.moveTo(5, c);
    ctx.lineTo(size - 5, c);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds distant Alpine snow-capped mountain panorama wrapping the far horizon.
 */
function buildAlpineHorizonMountains(): THREE.Group {
  const group = new THREE.Group();

  // Two concentric ridges: closer rugged snow peaks + taller distant alpine silhouettes
  const layers = [
    {
      radius: 265,
      segments: 96,
      baseY: -12,
      minHeight: 24,
      maxHeight: 68,
      seed: 1.3,
      rockColor: new THREE.Color(0x2d4363),
      snowColor: new THREE.Color(0xd7e4f2),
    },
    {
      radius: 340,
      segments: 96,
      baseY: -14,
      minHeight: 38,
      maxHeight: 96,
      seed: 4.7,
      rockColor: new THREE.Color(0x243859),
      snowColor: new THREE.Color(0xc5d7ec),
    },
  ];

  for (const layer of layers) {
    const verts: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    // Arc spanning front hemisphere (-130 deg to +130 deg around -Z)
    const arcSpan = Math.PI * 1.45;
    const startAngle = -Math.PI * 0.5 - arcSpan * 0.5;
    const rows = 5;

    for (let i = 0; i <= layer.segments; i++) {
      const u = i / layer.segments;
      const angle = startAngle + u * arcSpan;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      // Dip gently directly down the central valley (-Z, u = 0.5) so the horizon vista opens up
      const centerDip = 1.0 - 0.58 * Math.exp(-Math.pow((u - 0.5) * 6.5, 2));

      const ridgeNoise =
        Math.abs(Math.sin(u * 23.0 + layer.seed)) * 0.52 +
        Math.abs(Math.sin(u * 51.0 + layer.seed * 2.3)) * 0.28 +
        Math.abs(Math.cos(u * 11.0 - layer.seed)) * 0.2;

      const peakH =
        (layer.minHeight + ridgeNoise * (layer.maxHeight - layer.minHeight)) *
        centerDip;

      for (let r = 0; r <= rows; r++) {
        const v = r / rows;
        // Slight terraced slope inward toward valley floor at the base
        const radOffset = (1 - v) * 28;
        const x = cosA * (layer.radius - radOffset);
        const z = sinA * (layer.radius - radOffset);
        const ridgeJitter =
          v > 0 && v < 1
            ? Math.sin(u * 77.0 + r * 3.1 + layer.seed) * 2.2 * (1 - v * 0.4)
            : 0;
        const y = layer.baseY + peakH * v + ridgeJitter;

        verts.push(x, y, z);

        // Snow-capped upper slopes & sunlit facet highlights
        const snowLine = 0.34 + 0.16 * Math.sin(u * 39.0 + layer.seed);
        const snowFactor = clamp((v - snowLine) / (1.0 - snowLine), 0, 1);
        const facet = 0.88 + 0.14 * Math.sin(u * 61.0 + layer.seed);
        const c = layer.rockColor.clone().lerp(layer.snowColor, snowFactor);
        c.multiplyScalar(facet);
        colors.push(c.r, c.g, c.b);
      }
    }

    const stride = rows + 1;
    for (let i = 0; i < layer.segments; i++) {
      for (let r = 0; r < rows; r++) {
        const a = i * stride + r;
        const b = (i + 1) * stride + r;
        const c = (i + 1) * stride + (r + 1);
        const d = i * stride + (r + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    const mat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      fog: true,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geom, mat);
    group.add(mesh);
  }

  return group;
}

export function createSkySystem(): SkySystem {
  const group = new THREE.Group();

  // 1. Twilight Sky Dome
  const skyUniforms = {
    uZenith: { value: new THREE.Color(CHAPTERS[0].zenithColor) },
    uMidSky: { value: new THREE.Color(CHAPTERS[0].midSkyColor) },
    uHorizon: { value: new THREE.Color(CHAPTERS[0].horizonColor) },
    uHorizonGlow: { value: 0.35 },
  };
  const skyGeo = new THREE.SphereGeometry(420, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyDome);

  // 2. Twinkling Starfield
  const starCount = 850;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  const starSize = new Float32Array(starCount);
  const starPhase = new Float32Array(starCount);

  const palette = [
    new THREE.Color(0xfff7e2),
    new THREE.Color(0xdbeeff),
    new THREE.Color(0xffe1a8),
    new THREE.Color(0xffffff),
  ];

  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.14 + Math.random() * 0.86);
    const r = 365 + Math.random() * 25;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const c = palette[i % palette.length];
    starCol[i * 3] = c.r;
    starCol[i * 3 + 1] = c.g;
    starCol[i * 3 + 2] = c.b;

    starSize[i] = 1.6 + Math.pow(Math.random(), 2.2) * 3.8;
    starPhase[i] = Math.random() * Math.PI * 2;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));

  const starUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
  };
  const starMat = new THREE.ShaderMaterial({
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    uniforms: starUniforms,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  group.add(stars);

  // 3. Multi-layered Animated Aurora Borealis Ribbons
  const auroraMaterials: THREE.ShaderMaterial[] = [];
  const ribbonSpecs = [
    { radius: 270, height: 66, yBase: 66, arc: 1.55, offsetAngle: -0.1, seed: 1.2, baseAlpha: 0.72 },
    { radius: 240, height: 54, yBase: 54, arc: 1.25, offsetAngle: 0.24, seed: 4.5, baseAlpha: 0.56 },
    { radius: 300, height: 74, yBase: 82, arc: 1.75, offsetAngle: -0.26, seed: 8.1, baseAlpha: 0.44 },
  ];

  for (const spec of ribbonSpecs) {
    const segsX = 72;
    const segsY = 12;
    const geom = new THREE.PlaneGeometry(1, 1, segsX, segsY);
    const pos = geom.attributes.position as THREE.BufferAttribute;

    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) + 0.5;
      const v = pos.getY(i) + 0.5;
      const angle = -Math.PI * 0.5 + (u - 0.5) * spec.arc + spec.offsetAngle;
      // Gentle S-curve ribbon depth
      const rad = spec.radius + Math.sin(u * Math.PI * 2.5 + spec.seed) * 26;
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      const y = spec.yBase + v * spec.height + Math.sin(u * Math.PI * 3.0) * 8;
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;

    const mat = new THREE.ShaderMaterial({
      vertexShader: AURORA_VERT,
      fragmentShader: AURORA_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uSeed: { value: spec.seed },
        uIntensity: { value: spec.baseAlpha },
        uColorPrimary: { value: new THREE.Color(CHAPTERS[0].auroraPrimary) },
        uColorSecondary: { value: new THREE.Color(CHAPTERS[0].auroraSecondary) },
        uColorGold: { value: new THREE.Color(CHAPTERS[0].auroraGold) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });
    auroraMaterials.push(mat);

    const ribbon = new THREE.Mesh(geom, mat);
    ribbon.userData.baseAlpha = spec.baseAlpha;
    group.add(ribbon);
  }

  // 4. Distant Panoramic Snow-Capped Alpine Mountains
  const mountains = buildAlpineHorizonMountains();
  group.add(mountains);

  // 5. Gentle Celebratory Starlight Fireworks Pool (for 25/25 chapter completions)
  const BURST_COUNT = 3;
  const PARTICLES_PER_BURST = 56;
  const TOTAL_FW = BURST_COUNT * PARTICLES_PER_BURST;
  const fwPositions = new Float32Array(TOTAL_FW * 3);
  const fwColors = new Float32Array(TOTAL_FW * 3);
  fwPositions.fill(-9999);

  const fwGeo = new THREE.BufferGeometry();
  fwGeo.setAttribute('position', new THREE.BufferAttribute(fwPositions, 3));
  fwGeo.setAttribute('color', new THREE.BufferAttribute(fwColors, 3));

  const starTex = createStarTexture();
  const fwMat = new THREE.PointsMaterial({
    size: 4.8,
    map: starTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const fwPoints = new THREE.Points(fwGeo, fwMat);
  fwPoints.frustumCulled = false;
  group.add(fwPoints);

  const bursts: FireworkBurst[] = [];
  for (let b = 0; b < BURST_COUNT; b++) {
    bursts.push({
      active: false,
      age: 0,
      maxAge: 2.8,
      origin: new THREE.Vector3(),
      colorA: new THREE.Color(0xffe296),
      colorB: new THREE.Color(0x63ffcb),
      velocities: new Float32Array(PARTICLES_PER_BURST * 3),
      baseOffsets: new Float32Array(PARTICLES_PER_BURST * 3),
    });
  }

  function triggerFireworks(originX: number): void {
    const palettes: readonly [number, number][] = [
      [0xffe394, 0xffb35c],
      [0x6cffcb, 0xfff0b8],
      [0xa6e8ff, 0xffd275],
    ];
    for (let b = 0; b < BURST_COUNT; b++) {
      const burst = bursts[b];
      burst.active = true;
      burst.age = -b * 0.38; // staggered gentle blossoms
      burst.maxAge = 2.7 + b * 0.25;
      burst.origin.set(
        originX + (b - 1) * 38 + (Math.random() - 0.5) * 10,
        44 + (b === 1 ? 12 : 0) + Math.random() * 6,
        -135 - b * 14,
      );
      burst.colorA.setHex(palettes[b % palettes.length][0]);
      burst.colorB.setHex(palettes[b % palettes.length][1]);

      for (let i = 0; i < PARTICLES_PER_BURST; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const spd = 11 + Math.random() * 14;
        burst.velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * spd;
        burst.velocities[i * 3 + 1] = Math.cos(phi) * spd * 0.85 + 3.5;
        burst.velocities[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * spd * 0.45;
      }
    }
  }

  // Scratch colors for smooth chapter transitions
  const tmpZenith = new THREE.Color();
  const tmpMid = new THREE.Color();
  const tmpHorizon = new THREE.Color();
  const tmpAu1 = new THREE.Color();
  const tmpAu2 = new THREE.Color();
  const tmpAuGold = new THREE.Color();
  const tmpColor = new THREE.Color();

  function update(
    time: number,
    dt: number,
    chapterIndex: number,
    auroraIntensity: number,
    sleighX: number,
  ): void {
    const ch = CHAPTERS[chapterIndex % CHAPTERS.length];
    const blend = 1 - Math.exp(-0.9 * dt);

    tmpZenith.setHex(ch.zenithColor);
    tmpMid.setHex(ch.midSkyColor);
    tmpHorizon.setHex(ch.horizonColor);
    tmpAu1.setHex(ch.auroraPrimary);
    tmpAu2.setHex(ch.auroraSecondary);
    tmpAuGold.setHex(ch.auroraGold);

    skyUniforms.uZenith.value.lerp(tmpZenith, blend);
    skyUniforms.uMidSky.value.lerp(tmpMid, blend);
    skyUniforms.uHorizon.value.lerp(tmpHorizon, blend);
    skyUniforms.uHorizonGlow.value = auroraIntensity;

    starUniforms.uTime.value = time;

    const auroraScale = 0.68 + auroraIntensity * 0.92;
    for (let i = 0; i < auroraMaterials.length; i++) {
      const mat = auroraMaterials[i];
      mat.uniforms.uTime.value = time;
      const baseAlpha = ribbonSpecs[i].baseAlpha;
      mat.uniforms.uIntensity.value = baseAlpha * auroraScale;
      mat.uniforms.uColorPrimary.value.lerp(tmpAu1, blend);
      mat.uniforms.uColorSecondary.value.lerp(tmpAu2, blend);
      mat.uniforms.uColorGold.value.lerp(tmpAuGold, blend);
    }

    // Keep distant sky & mountain panorama gently anchored to the sleigh horizontally
    group.position.x = sleighX * 0.88;

    // Update celebratory fireworks
    let anyFw = false;
    for (let b = 0; b < BURST_COUNT; b++) {
      const burst = bursts[b];
      const baseIdx = b * PARTICLES_PER_BURST;
      if (!burst.active) {
        continue;
      }
      burst.age += dt;
      if (burst.age >= burst.maxAge) {
        burst.active = false;
        for (let i = 0; i < PARTICLES_PER_BURST; i++) {
          fwPositions[(baseIdx + i) * 3 + 1] = -9999;
        }
        anyFw = true;
        continue;
      }
      anyFw = true;
      if (burst.age < 0) {
        for (let i = 0; i < PARTICLES_PER_BURST; i++) {
          fwPositions[(baseIdx + i) * 3 + 1] = -9999;
        }
        continue;
      }

      const t = burst.age / burst.maxAge;
      const drag = 1 - Math.exp(-burst.age * 1.4);
      const fade = Math.pow(1 - t, 1.35) * (0.78 + 0.22 * Math.sin(time * 18 + b));

      for (let i = 0; i < PARTICLES_PER_BURST; i++) {
        const idx = (baseIdx + i) * 3;
        const vx = burst.velocities[i * 3];
        const vy = burst.velocities[i * 3 + 1];
        const vz = burst.velocities[i * 3 + 2];

        fwPositions[idx] = burst.origin.x - group.position.x + vx * drag * 1.15;
        fwPositions[idx + 1] =
          burst.origin.y + vy * drag * 1.05 - 3.6 * burst.age * burst.age;
        fwPositions[idx + 2] = burst.origin.z + vz * drag;

        tmpColor.copy(burst.colorA).lerp(burst.colorB, (i % 5) / 4);
        fwColors[idx] = tmpColor.r * fade;
        fwColors[idx + 1] = tmpColor.g * fade;
        fwColors[idx + 2] = tmpColor.b * fade;
      }
    }

    if (anyFw) {
      fwGeo.attributes.position.needsUpdate = true;
      fwGeo.attributes.color.needsUpdate = true;
    }
  }

  function dispose(): void {
    skyGeo.dispose();
    skyMat.dispose();
    starGeo.dispose();
    starMat.dispose();
    starTex.dispose();
    fwGeo.dispose();
    fwMat.dispose();
    for (const mat of auroraMaterials) {
      mat.dispose();
    }
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }

  return {
    group,
    update,
    triggerFireworks,
    dispose,
  };
}
