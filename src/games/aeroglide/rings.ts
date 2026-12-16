import * as THREE from 'three';
import {
  ALT_MAX,
  ALT_MIN,
  RING_PERFECT_RADIUS,
  RING_RADIUS,
  RING_SPACING_Z,
  canyonCenterX,
  ftpToAltitude,
} from './constants';

export type RingPassResult =
  | { type: 'none' }
  | { type: 'hit'; perfect: boolean; ringOrder: number; pos: THREE.Vector3 }
  | { type: 'miss'; ringOrder: number };

export interface RingEntity {
  id: number;
  group: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  haloMesh: THREE.Mesh;
  sparkleGroup: THREE.Group;
  position: THREE.Vector3;
  targetFtp: number;
  state: 'active' | 'collected' | 'missed';
  collectAnim: number; // 0..1 after collected
}

interface BurstParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
}

const MAX_ACTIVE_RINGS = 10;
const MAX_BURST_PARTICLES = 240;
const AMBIENT_DUST_COUNT = 180;

const HALO_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HALO_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    // Crisp glowing ring band at r ~ 0.68 with concentric inner shimmer at r ~ 0.36
    float outerBand = exp(-pow((r - 0.68) * 11.0, 2.0));
    float innerBand = exp(-pow((r - 0.34) * 14.0, 2.0)) * 0.45;
    float softAura = exp(-pow((r - 0.68) * 3.8, 2.0)) * 0.38;

    float angle = atan(p.y, p.x);
    float shimmer = 0.85 + 0.15 * sin(angle * 6.0 - uTime * 3.0);

    float intensity = (outerBand + innerBand + softAura) * shimmer;
    float alpha = clamp(intensity * uOpacity, 0.0, 1.0);
    if (alpha < 0.01) discard;

    // Hot cream-white core blending to rich warm gold
    vec3 col = mix(uColor, vec3(1.0, 0.98, 0.88), clamp(outerBand * 0.75, 0.0, 1.0));
    gl_FragColor = vec4(col * 1.4, alpha);
  }
`;

export interface RingSystem {
  root: THREE.Group;
  update: (params: {
    playerPos: THREE.Vector3;
    prevPlayerZ: number;
    dt: number;
    elapsed: number;
    stage: number;
    cadenceBoost: boolean;
    getArchCrownNearZ: (z: number) => number | null;
  }) => RingPassResult;
  getNextTargetAltitude: () => { current: number; upcoming: number | null; targetFtp: number };
  getNextRingX: () => number;
  spawnBurst: (origin: THREE.Vector3, count: number, colorScale?: number) => void;
  reset: (getArchCrownNearZ: (z: number) => number | null) => void;
  dispose: () => void;
}

export function createRingSystem(): RingSystem {
  const root = new THREE.Group();

  // Shared geometries for golden rings
  const outerTorusGeo = new THREE.TorusGeometry(RING_RADIUS, 0.24, 10, 36);
  const innerTorusGeo = new THREE.TorusGeometry(RING_RADIUS * 0.46, 0.12, 8, 28);
  const haloPlaneGeo = new THREE.PlaneGeometry(RING_RADIUS * 3.0, RING_RADIUS * 3.0);
  const sparkleGeo = new THREE.OctahedronGeometry(0.24, 0);

  // Luminous golden materials designed to trigger subtle UnrealBloomPass glow
  const outerMatActive = new THREE.MeshStandardMaterial({
    color: 0xffe484,
    emissive: 0xffc648,
    emissiveIntensity: 1.55,
    roughness: 0.2,
    metalness: 0.75,
  });

  const outerMatNext = new THREE.MeshStandardMaterial({
    color: 0xfff2b0,
    emissive: 0xffd75e,
    emissiveIntensity: 2.15,
    roughness: 0.15,
    metalness: 0.7,
  });

  const innerMat = new THREE.MeshStandardMaterial({
    color: 0xfff3be,
    emissive: 0xffcf56,
    emissiveIntensity: 1.6,
    roughness: 0.2,
    metalness: 0.65,
    transparent: true,
    opacity: 0.88,
  });

  const sparkleMat = new THREE.MeshBasicMaterial({
    color: 0xfff5c4,
  });

  const haloUniforms = {
    uColor: { value: new THREE.Color(0xffca52) },
    uOpacity: { value: 0.78 },
    uTime: { value: 0 },
  };
  const haloMat = new THREE.ShaderMaterial({
    vertexShader: HALO_VERTEX_SHADER,
    fragmentShader: HALO_FRAGMENT_SHADER,
    uniforms: haloUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  // Ring pool
  const rings: RingEntity[] = [];
  let nextSpawnIndex = 0;

  // =========================================================================
  // BURST & CADENCE SPARKLE PARTICLE SYSTEM
  // =========================================================================
  const burstParticles: BurstParticle[] = [];
  const burstPosArr = new Float32Array(MAX_BURST_PARTICLES * 3);
  const burstColArr = new Float32Array(MAX_BURST_PARTICLES * 3);
  const burstGeo = new THREE.BufferGeometry();
  burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPosArr, 3));
  burstGeo.setAttribute('color', new THREE.BufferAttribute(burstColArr, 3));

  const glowSpriteTex = createSoftGlowTexture();
  const burstMat = new THREE.PointsMaterial({
    size: 1.45,
    map: glowSpriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const burstPoints = new THREE.Points(burstGeo, burstMat);
  burstPoints.frustumCulled = false;
  burstPoints.renderOrder = 6;
  root.add(burstPoints);

  // =========================================================================
  // AMBIENT FLOATING GOLDEN CANYON DUST MOTES
  // =========================================================================
  const dustPosArr = new Float32Array(AMBIENT_DUST_COUNT * 3);
  for (let i = 0; i < AMBIENT_DUST_COUNT; i++) {
    dustPosArr[i * 3] = (Math.random() - 0.5) * 80;
    dustPosArr[i * 3 + 1] = 4 + Math.random() * 52;
    dustPosArr[i * 3 + 2] = -Math.random() * 220;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPosArr, 3));
  const dustMat = new THREE.PointsMaterial({
    size: 0.72,
    map: glowSpriteTex,
    color: 0xffe4a8,
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  root.add(dustPoints);

  function createRingSlot(): RingEntity {
    const group = new THREE.Group();

    const outerRing = new THREE.Mesh(outerTorusGeo, outerMatActive);
    group.add(outerRing);

    const innerRing = new THREE.Mesh(innerTorusGeo, innerMat);
    group.add(innerRing);

    const haloMesh = new THREE.Mesh(haloPlaneGeo, haloMat);
    haloMesh.renderOrder = 5;
    group.add(haloMesh);

    const sparkleGroup = new THREE.Group();
    const sparkleCount = 8;
    for (let i = 0; i < sparkleCount; i++) {
      const a = (i / sparkleCount) * Math.PI * 2;
      const sp = new THREE.Mesh(sparkleGeo, sparkleMat);
      const r = RING_RADIUS + 0.65 + (i % 2) * 0.45;
      sp.position.set(Math.cos(a) * r, Math.sin(a) * r, (i % 2 === 0 ? 1 : -1) * 0.35);
      sparkleGroup.add(sp);
    }
    group.add(sparkleGroup);

    root.add(group);

    return {
      id: 0,
      group,
      outerRing,
      innerRing,
      haloMesh,
      sparkleGroup,
      position: new THREE.Vector3(),
      targetFtp: 0.75,
      state: 'active',
      collectAnim: 0,
    };
  }

  for (let i = 0; i < MAX_ACTIVE_RINGS; i++) {
    rings.push(createRingSlot());
  }

  /** Choreographed workout interval curve (FTP 0.45..1.25) so pedaling feels dynamic & musical */
  function computeRingFtpPattern(idx: number): number {
    // First 2 rings start invitingly around comfortable endurance/tempo (70% -> 82% FTP)
    if (idx === 0) return 0.68;
    if (idx === 1) return 0.84;

    const cycle = idx % 20;
    // Structured 20-ring interval profile per stage:
    // Warm cruise -> wave climb -> tempo arch crest -> recovery valley -> sprint peak -> glide
    const pattern = [
      0.65, 0.78, 0.92, 1.05, 0.82,
      0.55, 0.48, 0.62, 0.88, 1.12,
      1.20, 0.94, 0.68, 0.52, 0.74,
      0.96, 1.15, 1.24, 0.86, 0.62,
    ];
    const base = pattern[cycle];
    // Slight organic variety across stages while remaining within 0.45..1.25 FTP
    const stageShift = Math.sin(idx * 0.63) * 0.05;
    return THREE.MathUtils.clamp(base + stageShift, 0.45, 1.25);
  }

  function placeRing(
    ring: RingEntity,
    orderIndex: number,
    getArchCrownNearZ: (z: number) => number | null,
  ): void {
    const z = -(orderIndex + 1) * RING_SPACING_Z - 18;
    const centerX = canyonCenterX(z);
    // Gentle scenic horizontal offset inside the canyon so canyon curves feel alive
    const weaveX = Math.sin(orderIndex * 0.85) * 4.2;
    const x = centerX + weaveX;

    let targetFtp = computeRingFtpPattern(orderIndex);
    let y = ftpToAltitude(targetFtp);

    // Frame rings cleanly through or right above sandstone arches (never clipped inside stone!)
    const archCrownY = getArchCrownNearZ(z);
    if (archCrownY !== null) {
      if (y > archCrownY - 7.0 && y < archCrownY + 5.5) {
        if (targetFtp >= 0.95 && archCrownY + 6.5 <= ALT_MAX) {
          y = archCrownY + 6.5;
          targetFtp = 0.35 + ((y - ALT_MIN) / (ALT_MAX - ALT_MIN)) * (1.25 - 0.35);
        } else {
          y = Math.max(ALT_MIN + 2, archCrownY - 9.5);
          targetFtp = 0.35 + ((y - ALT_MIN) / (ALT_MAX - ALT_MIN)) * (1.25 - 0.35);
        }
      }
    }

    ring.id = orderIndex;
    ring.targetFtp = targetFtp;
    ring.position.set(x, y, z);
    ring.state = 'active';
    ring.collectAnim = 0;

    ring.group.visible = true;
    ring.group.position.copy(ring.position);
    ring.group.scale.setScalar(1);
    ring.outerRing.material = outerMatActive;
    ring.innerRing.visible = true;
    ring.haloMesh.visible = true;
    ring.sparkleGroup.visible = true;
  }

  function spawnBurst(origin: THREE.Vector3, count: number, colorScale = 1): void {
    for (let i = 0; i < count; i++) {
      if (burstParticles.length >= MAX_BURST_PARTICLES) {
        burstParticles.shift();
      }
      const angle = Math.random() * Math.PI * 2;
      const radialSpeed = 6 + Math.random() * 14;
      const zSpeed = (Math.random() - 0.3) * 16;
      burstParticles.push({
        pos: new THREE.Vector3(
          origin.x + Math.cos(angle) * (Math.random() * 2.5),
          origin.y + Math.sin(angle) * (Math.random() * 2.5),
          origin.z,
        ),
        vel: new THREE.Vector3(
          Math.cos(angle) * radialSpeed,
          Math.sin(angle) * radialSpeed + 1.5,
          zSpeed,
        ),
        life: 0,
        maxLife: 0.65 + Math.random() * 0.55,
        size: colorScale,
      });
    }
  }

  let cadenceSparkAccum = 0;

  function update(params: {
    playerPos: THREE.Vector3;
    prevPlayerZ: number;
    dt: number;
    elapsed: number;
    stage: number;
    cadenceBoost: boolean;
    getArchCrownNearZ: (z: number) => number | null;
  }): RingPassResult {
    const {
      playerPos,
      prevPlayerZ,
      dt,
      elapsed,
      cadenceBoost,
      getArchCrownNearZ,
    } = params;

    haloUniforms.uTime.value = elapsed;

    let result: RingPassResult = { type: 'none' };

    // Identify the closest upcoming active ring so it glows extra bright
    let nextActiveRing: RingEntity | null = null;
    for (const r of rings) {
      if (r.state === 'active' && r.position.z <= playerPos.z + 2) {
        if (!nextActiveRing || r.position.z > nextActiveRing.position.z) {
          nextActiveRing = r;
        }
      }
    }

    for (const ring of rings) {
      // Recycle rings well behind the camera
      if (ring.position.z > playerPos.z + 40) {
        placeRing(ring, nextSpawnIndex++, getArchCrownNearZ);
        continue;
      }

      if (ring.state === 'active') {
        const isNext = ring === nextActiveRing;
        ring.outerRing.material = isNext ? outerMatNext : outerMatActive;

        // Gentle organic float & concentric inner shimmer rotation
        const pulse = isNext ? 1.0 + Math.sin(elapsed * 4.5) * 0.045 : 1.0;
        ring.group.scale.setScalar(pulse);
        ring.innerRing.rotation.z = elapsed * 1.15 + ring.id;
        ring.innerRing.rotation.x = Math.sin(elapsed * 1.4 + ring.id) * 0.28;
        ring.sparkleGroup.rotation.z = -elapsed * 0.95;

        // Plane crossing check (player moves in -Z, so prevPlayerZ >= ringZ >= playerPos.z)
        const crossed =
          prevPlayerZ >= ring.position.z - 1.5 &&
          playerPos.z <= ring.position.z + 1.5;

        if (crossed) {
          const dx = playerPos.x - ring.position.x;
          const dy = playerPos.y - ring.position.y;
          // Generous horizontal forgiveness (hands-free cycling focuses on altitude!)
          const dist = Math.hypot(dx * 0.65, dy);
          if (dist <= RING_RADIUS + 1.2) {
            ring.state = 'collected';
            ring.collectAnim = 0;
            const perfect = Math.abs(dy) <= RING_PERFECT_RADIUS;
            spawnBurst(ring.position, perfect ? 56 : 38, perfect ? 1.35 : 1.0);
            result = {
              type: 'hit',
              perfect,
              ringOrder: ring.id,
              pos: ring.position.clone(),
            };
          } else if (playerPos.z < ring.position.z - 1.5) {
            ring.state = 'missed';
            ring.group.visible = false;
            result = { type: 'miss', ringOrder: ring.id };
          }
        } else if (playerPos.z < ring.position.z - 4.0) {
          ring.state = 'missed';
          ring.group.visible = false;
          result = { type: 'miss', ringOrder: ring.id };
        }
      } else if (ring.state === 'collected') {
        ring.collectAnim += dt * 2.6;
        if (ring.collectAnim >= 1) {
          ring.group.visible = false;
        } else {
          // Dramatic expanding golden shockwave dissolve
          const s = 1 + ring.collectAnim * 1.55;
          ring.group.scale.setScalar(s);
          ring.innerRing.visible = false;
          ring.sparkleGroup.visible = false;
        }
      }
    }

    // High-cadence (>90 RPM) golden boost sparkles streaming off the glider!
    if (cadenceBoost) {
      cadenceSparkAccum += dt * 28;
      while (cadenceSparkAccum >= 1) {
        cadenceSparkAccum -= 1;
        if (burstParticles.length >= MAX_BURST_PARTICLES) {
          burstParticles.shift();
        }
        burstParticles.push({
          pos: new THREE.Vector3(
            playerPos.x + (Math.random() - 0.5) * 6.5,
            playerPos.y + (Math.random() - 0.5) * 1.4,
            playerPos.z + 1.2 + Math.random() * 1.5,
          ),
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 2.2,
            (Math.random() - 0.5) * 1.8,
            10 + Math.random() * 8,
          ),
          life: 0,
          maxLife: 0.45 + Math.random() * 0.35,
          size: 0.9,
        });
      }
    }

    // Update burst particles buffer
    for (let i = burstParticles.length - 1; i >= 0; i--) {
      const p = burstParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        burstParticles.splice(i, 1);
      } else {
        p.pos.addScaledVector(p.vel, dt);
        p.vel.multiplyScalar(1 - dt * 1.4);
      }
    }

    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      if (i < burstParticles.length) {
        const p = burstParticles[i];
        const fade = 1 - p.life / p.maxLife;
        burstPosArr[i * 3] = p.pos.x;
        burstPosArr[i * 3 + 1] = p.pos.y;
        burstPosArr[i * 3 + 2] = p.pos.z;

        // Bright warm gold fading out
        burstColArr[i * 3] = 1.0 * fade * p.size;
        burstColArr[i * 3 + 1] = 0.86 * fade * p.size;
        burstColArr[i * 3 + 2] = 0.42 * fade * p.size;
      } else {
        burstPosArr[i * 3] = 0;
        burstPosArr[i * 3 + 1] = -9999;
        burstPosArr[i * 3 + 2] = 0;
        burstColArr[i * 3] = 0;
        burstColArr[i * 3 + 1] = 0;
        burstColArr[i * 3 + 2] = 0;
      }
    }
    (burstGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (burstGeo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;

    // Recycle ambient golden canyon dust motes around the player
    for (let i = 0; i < AMBIENT_DUST_COUNT; i++) {
      let dx = dustPosArr[i * 3];
      let dy = dustPosArr[i * 3 + 1];
      let dz = dustPosArr[i * 3 + 2];

      dy += Math.sin(elapsed * 0.9 + i) * dt * 0.35;
      if (dz > playerPos.z + 25) {
        dz = playerPos.z - 140 - Math.random() * 80;
        dx = canyonCenterX(dz) + (Math.random() - 0.5) * 65;
        dy = 5 + Math.random() * 48;
      }
      dustPosArr[i * 3] = dx;
      dustPosArr[i * 3 + 1] = dy;
      dustPosArr[i * 3 + 2] = dz;
    }
    (dustGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    return result;
  }

  function getNextTargetAltitude(): {
    current: number;
    upcoming: number | null;
    targetFtp: number;
  } {
    const active = rings
      .filter((r) => r.state === 'active')
      .sort((a, b) => b.position.z - a.position.z); // closest ahead (largest Z) first
    if (active.length === 0) {
      return { current: ftpToAltitude(0.75), upcoming: null, targetFtp: 0.75 };
    }
    return {
      current: active[0].position.y,
      upcoming: active.length > 1 ? active[1].position.y : null,
      targetFtp: active[0].targetFtp,
    };
  }

  function getNextRingX(): number {
    let closest: RingEntity | null = null;
    for (const r of rings) {
      if (r.state === 'active') {
        if (!closest || r.position.z > closest.position.z) {
          closest = r;
        }
      }
    }
    return closest ? closest.position.x : 0;
  }

  function reset(getArchCrownNearZ: (z: number) => number | null): void {
    nextSpawnIndex = 0;
    burstParticles.length = 0;
    for (const ring of rings) {
      placeRing(ring, nextSpawnIndex++, getArchCrownNearZ);
    }
  }

  function dispose(): void {
    outerTorusGeo.dispose();
    innerTorusGeo.dispose();
    haloPlaneGeo.dispose();
    sparkleGeo.dispose();
    burstGeo.dispose();
    dustGeo.dispose();

    outerMatActive.dispose();
    outerMatNext.dispose();
    innerMat.dispose();
    sparkleMat.dispose();
    haloMat.dispose();
    burstMat.dispose();
    dustMat.dispose();
    glowSpriteTex.dispose();
  }

  return {
    root,
    update,
    getNextTargetAltitude,
    getNextRingX,
    spawnBurst,
    reset,
    dispose,
  };
}

/** Generate a crisp soft radial glow CanvasTexture for golden sparkles & canyon dust */
function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2,
    );
    grad.addColorStop(0, 'rgba(255, 252, 232, 1)');
    grad.addColorStop(0.28, 'rgba(255, 224, 128, 0.85)');
    grad.addColorStop(0.65, 'rgba(255, 184, 72, 0.25)');
    grad.addColorStop(1, 'rgba(255, 160, 40, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
