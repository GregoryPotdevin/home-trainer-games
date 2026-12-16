import * as THREE from 'three';

export interface SnowSystem {
  points: THREE.Points;
  update: (
    time: number,
    dt: number,
    forwardSpeed: number,
    sleighPos: THREE.Vector3,
    blessingGlow: number,
  ) => void;
  dispose: () => void;
}

const SNOW_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aSeed;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec3 uLanternPos;
  uniform float uBlessingGlow;
  varying float vAlpha;
  varying float vWarmth;

  void main() {
    vec3 pos = position;
    // Gentle winter breeze drift
    pos.x += sin(uTime * 0.75 + aSeed * 6.2831) * 1.15;
    pos.y += cos(uTime * 0.55 + aSeed * 9.42) * 0.35;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(1.0, -mvPos.z);

    // Distance fade so snowflakes melt softly into fog & never block the lens
    float nearFade = smoothstep(2.2, 6.5, dist);
    float farFade = 1.0 - smoothstep(55.0, 96.0, dist);
    vAlpha = nearFade * farFade * (0.55 + 0.35 * sin(uTime * 1.4 + aSeed * 12.0));

    // Catch warm golden light when drifting near the sleigh's lanterns
    float lanternDist = length(pos - uLanternPos);
    vWarmth = clamp(exp(-lanternDist * 0.085) * (0.95 + uBlessingGlow * 0.7), 0.0, 1.0);

    gl_PointSize = aSize * uPixelRatio * (155.0 / dist);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SNOW_FRAG = /* glsl */ `
  varying float vAlpha;
  varying float vWarmth;

  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p);
    if (d > 0.5) discard;

    float soft = smoothstep(0.5, 0.05, d);
    vec3 snowCol = mix(vec3(0.86, 0.93, 1.0), vec3(1.0, 0.87, 0.58), vWarmth);
    gl_FragColor = vec4(snowCol, soft * vAlpha * 0.82);
  }
`;

/**
 * Endless wrapping 3D falling snow volume that drifts serenely through the valley
 * and catches warm golden lantern glow around the sleigh.
 */
export function createSnowSystem(count = 1500): SnowSystem {
  const BOX_W = 92;
  const BOX_H = 40;
  const BOX_D = 104;
  const MIN_Y = -2;
  const MAX_Z = 16;
  const MIN_Z = MAX_Z - BOX_D;

  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const seeds = new Float32Array(count);
  const fallSpeeds = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * BOX_W;
    positions[i * 3 + 1] = MIN_Y + Math.random() * BOX_H;
    positions[i * 3 + 2] = MIN_Z + Math.random() * BOX_D;
    sizes[i] = 1.6 + Math.random() * 2.9;
    seeds[i] = Math.random();
    fallSpeeds[i] = 1.6 + Math.random() * 1.9;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const uniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
    uLanternPos: { value: new THREE.Vector3(0, 7.5, 0) },
    uBlessingGlow: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    vertexShader: SNOW_VERT,
    fragmentShader: SNOW_FRAG,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  function update(
    time: number,
    dt: number,
    forwardSpeed: number,
    sleighPos: THREE.Vector3,
    blessingGlow: number,
  ): void {
    uniforms.uTime.value = time;
    uniforms.uLanternPos.value.copy(sleighPos);
    uniforms.uBlessingGlow.value = blessingGlow;

    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const halfW = BOX_W * 0.5;

    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      let x = arr[idx];
      let y = arr[idx + 1];
      let z = arr[idx + 2];

      y -= fallSpeeds[i] * dt;
      z += forwardSpeed * 0.72 * dt;
      x += Math.sin(time * 0.35 + seeds[i] * 10) * 0.35 * dt;

      if (y < MIN_Y) {
        y += BOX_H;
      }
      if (z > MAX_Z) {
        z -= BOX_D;
        x = sleighPos.x + (Math.random() - 0.5) * BOX_W;
      } else if (z < MIN_Z) {
        z += BOX_D;
      }

      // Wrap X smoothly around sleigh's valley lateral position
      const dx = x - sleighPos.x;
      if (dx > halfW) {
        x -= BOX_W;
      } else if (dx < -halfW) {
        x += BOX_W;
      }

      arr[idx] = x;
      arr[idx + 1] = y;
      arr[idx + 2] = z;
    }

    posAttr.needsUpdate = true;
  }

  function dispose(): void {
    geo.dispose();
    mat.dispose();
  }

  return {
    points,
    update,
    dispose,
  };
}
