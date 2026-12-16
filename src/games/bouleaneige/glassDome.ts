import * as THREE from 'three';
import { GLOBE_CENTER_Y, GLOBE_RADIUS, getTerrainHeight } from './constants';
import type { BouleTextures } from './textures';

export interface GlassDomeSystem {
  group: THREE.Group;
  triggerBurst: (x: number, y: number, z: number, count?: number) => void;
  update: (dt: number, time: number, cadenceRpm: number, isPedaling: boolean, swirlBoost: number) => void;
  dispose: () => void;
}

const GLASS_VERTEX = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

/**
 * Lightweight crystal glass snow-globe Fresnel + dual-environment specular shader.
 * Renders crystal-clear in the center so the miniature village remains sharp,
 * with warm crown glow, cool winter-window rim on the left, warm fireplace rim on the right,
 * and crisp specular studio reflections at 60 FPS on mobile (zero transmission pass!).
 */
const GLASS_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uSwirl;
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(vViewDir);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);

    // Smooth crystal Fresnel edge highlight
    float fresnel = pow(1.0 - ndotv, 2.85);
    float crispRim = pow(1.0 - ndotv, 5.2);

    // Directional environmental reflection tints matching the cozy parlor
    vec3 R = reflect(-V, N);
    float leftWindow = clamp(-R.x * 0.75 + R.y * 0.25 + 0.35, 0.0, 1.0);
    float rightHearth = clamp(R.x * 0.78 - R.y * 0.1 + 0.35, 0.0, 1.0);
    float topCrown = clamp(N.y * 0.9 + 0.2, 0.0, 1.0);

    vec3 windowTint = vec3(0.74, 0.88, 1.0);
    vec3 hearthTint = vec3(1.0, 0.80, 0.50);
    vec3 crownTint = vec3(1.0, 0.95, 0.84);

    vec3 rimCol = mix(windowTint, hearthTint, clamp(rightHearth / (leftWindow + rightHearth + 0.001), 0.0, 1.0));
    rimCol = mix(rimCol, crownTint, pow(topCrown, 2.2) * 0.65);

    // Dual crisp specular highlights (overhead candle/window reflection patches)
    vec3 light1 = normalize(vec3(-0.52, 0.76, 0.42));
    vec3 light2 = normalize(vec3(0.62, 0.48, 0.62));
    vec3 H1 = normalize(light1 + V);
    vec3 H2 = normalize(light2 + V);
    float spec1 = pow(max(0.0, dot(N, H1)), 90.0) * 0.78;
    float spec2 = pow(max(0.0, dot(N, H2)), 48.0) * 0.36;

    // Soft curved window reflection streak on upper-left glass
    vec3 H3 = normalize(normalize(vec3(-0.75, 0.38, 0.52)) + V);
    float windowPatch = pow(max(0.0, dot(N, H3)), 22.0) * 0.22;

    // Warm golden crown glow at very top of dome (as in bouleaneige.jpg)
    float domeHalo = pow(max(0.0, N.y), 4.5) * (0.28 + uSwirl * 0.22);

    vec3 finalColor =
      rimCol * (fresnel * 0.62 + crispRim * 0.52) +
      vec3(1.0, 0.96, 0.88) * (spec1 + domeHalo) +
      vec3(1.0, 0.86, 0.64) * spec2 +
      vec3(0.78, 0.90, 1.0) * windowPatch;

    // Subtle golden shimmer when Tourbillon Doré is active
    finalColor += vec3(1.0, 0.84, 0.44) * fresnel * uSwirl * 0.35;

    // Keep the center crystal-clear (~0.025) and rim luminous (~0.68)
    float alpha = clamp(
      0.025 + fresnel * 0.46 + crispRim * 0.34 + spec1 * 0.72 + spec2 * 0.32 + windowPatch * 0.35 + domeHalo * 0.45,
      0.0,
      0.78
    );

    // Softly fade near the bottom brass collar seam so there is zero hard edge
    float collarFade = smoothstep(-3.32, -2.75, vLocalPos.y);
    alpha *= collarFade;

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

interface SnowParticle {
  x: number;
  y: number;
  z: number;
  fallSpeed: number;
  phase: number;
  driftRadius: number;
}

interface BurstParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export function createGlassDomeSystem(textures: BouleTextures): GlassDomeSystem {
  const group = new THREE.Group();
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

  // =========================================================================
  // 1. CRYSTAL GLASS SPHERE DOME (CUSTOM FRESNEL SHADER)
  // =========================================================================
  // Trim the very bottom cap that sits inside the walnut pedestal
  const maxTheta = Math.acos(-(3.26 / GLOBE_RADIUS));
  const domeGeo = trackGeo(new THREE.SphereGeometry(GLOBE_RADIUS, 48, 36, 0, Math.PI * 2, 0, maxTheta));
  const domeMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: GLASS_VERTEX,
      fragmentShader: GLASS_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uSwirl: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    }),
  );
  const domeMesh = new THREE.Mesh(domeGeo, domeMat);
  domeMesh.position.y = GLOBE_CENTER_Y;
  domeMesh.renderOrder = 20;
  group.add(domeMesh);

  // =========================================================================
  // 2. INTERNAL SWIRLING FINE SNOW (420 PARTICLES)
  // =========================================================================
  const fineCount = 420;
  const fineData: SnowParticle[] = [];
  const finePos = new Float32Array(fineCount * 3);
  const fineCol = new Float32Array(fineCount * 3);

  const spawnInsideGlobe = (p: SnowParticle, randomHeight: boolean) => {
    // Sample uniformly inside upper/mid spherical dome
    const maxR = GLOBE_RADIUS - 0.24;
    let x = 0;
    let y = GLOBE_CENTER_Y + 2.5;
    let z = 0;
    for (let attempt = 0; attempt < 12; attempt++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const rad = maxR * Math.cbrt(Math.random());
      const cx = rad * Math.sin(phi) * Math.cos(theta);
      const cy = GLOBE_CENTER_Y + rad * Math.cos(phi);
      const cz = rad * Math.sin(phi) * Math.sin(theta);
      const floor = getTerrainHeight(cx, cz) + 0.18;
      if (cy > floor && (randomHeight || cy > GLOBE_CENTER_Y + 0.8)) {
        x = cx;
        y = cy;
        z = cz;
        break;
      }
    }
    p.x = x;
    p.y = y;
    p.z = z;
    p.fallSpeed = 0.22 + Math.random() * 0.42;
    p.phase = Math.random() * Math.PI * 2;
    p.driftRadius = 0.15 + Math.random() * 0.35;
  };

  for (let i = 0; i < fineCount; i++) {
    const p: SnowParticle = { x: 0, y: 0, z: 0, fallSpeed: 0.3, phase: 0, driftRadius: 0.2 };
    spawnInsideGlobe(p, true);
    fineData.push(p);
    finePos[i * 3] = p.x;
    finePos[i * 3 + 1] = p.y;
    finePos[i * 3 + 2] = p.z;

    const warmMix = i % 3 === 0 ? 1 : 0;
    fineCol[i * 3] = 1.0;
    fineCol[i * 3 + 1] = warmMix ? 0.92 : 0.97;
    fineCol[i * 3 + 2] = warmMix ? 0.72 : 1.0;
  }

  const fineGeo = trackGeo(new THREE.BufferGeometry());
  fineGeo.setAttribute('position', new THREE.BufferAttribute(finePos, 3));
  fineGeo.setAttribute('color', new THREE.BufferAttribute(fineCol, 3));

  const fineMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.135,
      map: textures.snowSparkle,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    }),
  );
  const fineSnow = new THREE.Points(fineGeo, fineMat);
  fineSnow.renderOrder = 14;
  group.add(fineSnow);

  // =========================================================================
  // 3. CRYSTALLINE 6-POINTED SNOWFLAKES & GOLDEN STARDUST (72 PARTICLES)
  // =========================================================================
  const flakeCount = 72;
  const flakeData: SnowParticle[] = [];
  const flakePos = new Float32Array(flakeCount * 3);

  for (let i = 0; i < flakeCount; i++) {
    const p: SnowParticle = { x: 0, y: 0, z: 0, fallSpeed: 0.18, phase: 0, driftRadius: 0.3 };
    spawnInsideGlobe(p, true);
    p.fallSpeed *= 0.65;
    flakeData.push(p);
    flakePos[i * 3] = p.x;
    flakePos[i * 3 + 1] = p.y;
    flakePos[i * 3 + 2] = p.z;
  }

  const flakeGeo = trackGeo(new THREE.BufferGeometry());
  flakeGeo.setAttribute('position', new THREE.BufferAttribute(flakePos, 3));

  const flakeMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.34,
      map: textures.snowflake,
      color: 0xfff5db,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    }),
  );
  const crystalFlakes = new THREE.Points(flakeGeo, flakeMat);
  crystalFlakes.renderOrder = 15;
  group.add(crystalFlakes);

  // =========================================================================
  // 4. GOLDEN BUILD-BURST SPARKLE POOL (120 PARTICLES)
  // =========================================================================
  const burstMax = 120;
  const burstData: BurstParticle[] = [];
  const burstPos = new Float32Array(burstMax * 3);
  for (let i = 0; i < burstMax; i++) {
    burstData.push({
      active: false,
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1,
    });
    burstPos[i * 3 + 1] = -50;
  }

  const burstGeo = trackGeo(new THREE.BufferGeometry());
  burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));

  const burstMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.28,
      map: textures.snowSparkle,
      color: 0xffd978,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    }),
  );
  const burstPoints = new THREE.Points(burstGeo, burstMat);
  burstPoints.renderOrder = 16;
  group.add(burstPoints);

  let smoothSwirlAngularVel = 0.14;
  const whiteSnowColor = new THREE.Color(0xfff7e6);
  const goldenSwirlColor = new THREE.Color(0xffd778);

  const stepSnowLayer = (
    particles: SnowParticle[],
    posAttr: THREE.BufferAttribute,
    dt: number,
    time: number,
    angularVel: number,
    liftStrength: number,
  ) => {
    const maxR = GLOBE_RADIUS - 0.22;
    const cosA = Math.cos(angularVel * dt);
    const sinA = Math.sin(angularVel * dt);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      // Gentle cylindrical swirl around globe Y-axis
      const rx = p.x * cosA - p.z * sinA;
      const rz = p.x * sinA + p.z * cosA;
      p.x = rx + Math.sin(time * 0.9 + p.phase) * p.driftRadius * dt;
      p.z = rz + Math.cos(time * 0.82 + p.phase) * p.driftRadius * dt;

      // Soft buoyant swirl lift during active cadence / Tourbillon Doré
      const swirlUp = liftStrength * (0.45 + 0.55 * Math.sin(time * 1.6 + p.phase));
      p.y += (swirlUp - p.fallSpeed) * dt;

      // Keep strictly inside the spherical glass wall
      const dy = p.y - GLOBE_CENTER_Y;
      const distSq = p.x * p.x + dy * dy + p.z * p.z;
      if (distSq > maxR * maxR) {
        const invDist = (maxR * 0.96) / Math.sqrt(distSq);
        p.x *= invDist;
        p.y = GLOBE_CENTER_Y + dy * invDist;
        p.z *= invDist;
      }

      // Respawn gently near the top dome when snowflake settles onto the snowy village
      const floorY = getTerrainHeight(p.x, p.z) + 0.14;
      if (p.y < floorY) {
        spawnInsideGlobe(p, false);
      }

      posAttr.setXYZ(i, p.x, p.y, p.z);
    }
    posAttr.needsUpdate = true;
  };

  return {
    group,

    triggerBurst(x, y, z, count = 28) {
      let spawned = 0;
      for (let i = 0; i < burstMax && spawned < count; i++) {
        const bp = burstData[i];
        if (!bp.active) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 0.5 + Math.random() * 1.4;
          bp.active = true;
          bp.x = x + (Math.random() - 0.5) * 0.35;
          bp.y = y + Math.random() * 0.25;
          bp.z = z + (Math.random() - 0.5) * 0.35;
          bp.vx = Math.cos(angle) * speed;
          bp.vy = 1.15 + Math.random() * 1.55;
          bp.vz = Math.sin(angle) * speed;
          bp.life = 0;
          bp.maxLife = 0.85 + Math.random() * 0.65;
          spawned++;
        }
      }
    },

    update(dt, time, cadenceRpm, isPedaling, swirlBoost) {
      domeMat.uniforms.uTime.value = time;
      domeMat.uniforms.uSwirl.value = swirlBoost;

      const cadenceNorm = isPedaling ? Math.min(1.2, Math.max(0.15, cadenceRpm / 85)) : 0;
      const targetVel = 0.12 + cadenceNorm * 0.55 + swirlBoost * 1.45;
      smoothSwirlAngularVel += (targetVel - smoothSwirlAngularVel) * Math.min(1, dt * 2.5);

      const lift = cadenceNorm * 0.18 + swirlBoost * 0.62;

      stepSnowLayer(
        fineData,
        fineGeo.getAttribute('position') as THREE.BufferAttribute,
        dt,
        time,
        smoothSwirlAngularVel,
        lift,
      );
      stepSnowLayer(
        flakeData,
        flakeGeo.getAttribute('position') as THREE.BufferAttribute,
        dt,
        time,
        smoothSwirlAngularVel * 0.72,
        lift * 0.85,
      );

      // Tint snow softly golden during Tourbillon Doré
      flakeMat.color.copy(whiteSnowColor).lerp(goldenSwirlColor, swirlBoost * 0.85);
      fineMat.opacity = 0.82 + swirlBoost * 0.16;

      // Update golden structure pop-in sparkle bursts
      const bPos = burstGeo.getAttribute('position') as THREE.BufferAttribute;
      let anyBurst = false;
      for (let i = 0; i < burstMax; i++) {
        const bp = burstData[i];
        if (!bp.active) continue;
        anyBurst = true;
        bp.life += dt;
        if (bp.life >= bp.maxLife) {
          bp.active = false;
          bPos.setXYZ(i, 0, -50, 0);
          continue;
        }
        bp.x += bp.vx * dt;
        bp.y += bp.vy * dt;
        bp.z += bp.vz * dt;
        bp.vx *= Math.pow(0.25, dt);
        bp.vz *= Math.pow(0.25, dt);
        bp.vy -= 1.35 * dt;
        bPos.setXYZ(i, bp.x, bp.y, bp.z);
      }
      if (anyBurst) {
        bPos.needsUpdate = true;
      }
    },

    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
