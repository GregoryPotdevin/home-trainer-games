import * as THREE from 'three';
import type { StageTheme } from './constants';

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uTime;

  varying vec3 vWorldDir;

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y, -0.25, 1.0);

    // Rich 3-stop warm golden-hour gradient matching Alto's Odyssey / aeroglide.jpg
    vec3 col;
    if (h < 0.0) {
      col = mix(uHorizonColor, uMidColor * 0.92, clamp(-h * 3.5, 0.0, 1.0));
    } else if (h < 0.26) {
      float t = smoothstep(0.0, 0.26, h);
      col = mix(uHorizonColor, uMidColor, t);
    } else {
      float t = smoothstep(0.26, 0.88, h);
      col = mix(uMidColor, uTopColor, t);
    }

    // Horizon warm luminous mist band
    float horizonGlow = exp(-abs(h - 0.02) * 8.5);
    col += uHorizonColor * horizonGlow * 0.24;

    // Sun disc + soft Mie atmospheric halo
    vec3 sunDir = normalize(uSunDir);
    float sunDot = max(dot(dir, sunDir), 0.0);

    // Broad warm atmospheric scatter around sun
    float broadHalo = pow(sunDot, 5.0) * 0.36;
    float tightHalo = pow(sunDot, 42.0) * 0.65;
    float sunDisc = smoothstep(0.9968, 0.9988, sunDot) * 1.65;

    // Subtle shimmering radial sun-rays
    float angle = atan(dir.y - sunDir.y, dir.x - sunDir.x);
    float rays = (0.5 + 0.5 * sin(angle * 7.0 + uTime * 0.15)) * pow(sunDot, 14.0) * 0.14;

    col += uSunColor * (broadHalo + tightHalo + sunDisc + rays);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export interface SkySystem {
  mesh: THREE.Mesh;
  sunDirection: THREE.Vector3;
  update: (playerPos: THREE.Vector3, theme: StageTheme, dt: number, elapsed: number) => void;
  dispose: () => void;
}

export function createSkySystem(initialTheme: StageTheme): SkySystem {
  const sunDirection = new THREE.Vector3();
  computeSunDirection(initialTheme, sunDirection);

  const uniforms = {
    uTopColor: { value: new THREE.Color(initialTheme.skyTop) },
    uMidColor: { value: new THREE.Color(initialTheme.skyMid) },
    uHorizonColor: { value: new THREE.Color(initialTheme.skyHorizon) },
    uSunColor: { value: new THREE.Color(initialTheme.sunColor) },
    uSunDir: { value: sunDirection.clone() },
    uTime: { value: 0 },
  };

  const geometry = new THREE.SphereGeometry(720, 32, 24);
  const material = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;

  const targetTop = new THREE.Color();
  const targetMid = new THREE.Color();
  const targetHorizon = new THREE.Color();
  const targetSun = new THREE.Color();
  const targetSunDir = new THREE.Vector3();

  function update(
    playerPos: THREE.Vector3,
    theme: StageTheme,
    dt: number,
    elapsed: number,
  ): void {
    mesh.position.set(playerPos.x, 0, playerPos.z);

    const lerpRate = Math.min(1, dt * 0.75);
    targetTop.setHex(theme.skyTop);
    targetMid.setHex(theme.skyMid);
    targetHorizon.setHex(theme.skyHorizon);
    targetSun.setHex(theme.sunColor);
    computeSunDirection(theme, targetSunDir);

    uniforms.uTopColor.value.lerp(targetTop, lerpRate);
    uniforms.uMidColor.value.lerp(targetMid, lerpRate);
    uniforms.uHorizonColor.value.lerp(targetHorizon, lerpRate);
    uniforms.uSunColor.value.lerp(targetSun, lerpRate);
    sunDirection.lerp(targetSunDir, lerpRate).normalize();
    uniforms.uSunDir.value.copy(sunDirection);
    uniforms.uTime.value = elapsed;
  }

  function dispose(): void {
    geometry.dispose();
    material.dispose();
  }

  return { mesh, sunDirection, update, dispose };
}

function computeSunDirection(theme: StageTheme, out: THREE.Vector3): THREE.Vector3 {
  const cosElev = Math.cos(theme.sunElevation);
  // Sun lies ahead along -Z, slightly offset in X for dramatic warm rim & canyon shadows
  out.set(
    Math.sin(theme.sunAzimuth) * cosElev,
    Math.sin(theme.sunElevation),
    -Math.cos(theme.sunAzimuth) * cosElev,
  );
  return out.normalize();
}
