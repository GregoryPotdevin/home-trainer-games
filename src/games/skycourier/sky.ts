import * as THREE from 'three';
import { PALETTE, seededRandom } from './constants';

export interface SkySystem {
  root: THREE.Group;
  update: (playerPos: THREE.Vector3, dt: number, elapsed: number) => void;
  dispose: () => void;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uBelow;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  varying vec3 vWorldDir;

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = dir.y;

    // Rich Studio Ghibli cerulean zenith -> azure mid -> bright sunlit horizon -> soft cloud sea below
    vec3 col;
    if (h >= 0.0) {
      float t1 = smoothstep(0.0, 0.28, h);
      float t2 = smoothstep(0.22, 0.85, h);
      col = mix(uHorizon, uMid, t1);
      col = mix(col, uZenith, t2);
    } else {
      float tb = smoothstep(0.0, -0.45, h);
      col = mix(uHorizon, uBelow, tb);
    }

    // Subtle warm sunlit horizon band
    float horizonWarmth = exp(-abs(h - 0.02) * 8.0);
    col += vec3(0.09, 0.07, 0.04) * horizonWarmth;

    // Bright joyful sun disc + warm atmospheric halo
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float sunHalo = pow(sunDot, 12.0) * 0.24 + pow(sunDot, 64.0) * 0.42;
    float sunDisc = smoothstep(0.9965, 0.9992, sunDot);
    col += uSunColor * sunHalo;
    col = mix(col, vec3(1.0, 0.99, 0.93), sunDisc);

    gl_FragColor = vec4(col, 1.0);
  }
`;

interface CloudRecord {
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  driftSpeed: number;
  bobPhase: number;
  isLowerSea: boolean;
}

export function createSkySystem(): SkySystem {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // 1. Sky Dome
  const domeGeo = new THREE.SphereGeometry(720, 32, 20);
  geometries.push(domeGeo);

  const sunDir = new THREE.Vector3(-0.42, 0.48, -0.77).normalize();
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color(PALETTE.skyZenith) },
      uMid: { value: new THREE.Color(PALETTE.skyMid) },
      uHorizon: { value: new THREE.Color(PALETTE.skyHorizon) },
      uBelow: { value: new THREE.Color(0xc2e2f5) },
      uSunDir: { value: sunDir },
      uSunColor: { value: new THREE.Color(PALETTE.sunColor) },
    },
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
  });
  materials.push(domeMat);

  const domeMesh = new THREE.Mesh(domeGeo, domeMat);
  domeMesh.renderOrder = -10;
  root.add(domeMesh);

  // 2. Stylized Fluffy Low-Poly Cloud Banks (Instanced puffs for silky 60 FPS)
  // Using icosahedron detail=1 with flat-ish soft shading gives that iconic Wind Waker / Ghibli puff look!
  const puffGeo = new THREE.IcosahedronGeometry(1, 1);
  geometries.push(puffGeo);

  const upperCloudMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    emissive: 0xdff1ff,
    emissiveIntensity: 0.24,
  });
  const lowerCloudMat = new THREE.MeshLambertMaterial({
    color: 0xf4faff,
    emissive: 0xcbe6f8,
    emissiveIntensity: 0.28,
  });
  materials.push(upperCloudMat, lowerCloudMat);

  const rand = seededRandom(4021);
  const PUFFS_PER_CLUSTER = 5;
  const UPPER_CLUSTERS = 38;
  const LOWER_CLUSTERS = 52;

  const upperInst = new THREE.InstancedMesh(
    puffGeo,
    upperCloudMat,
    UPPER_CLUSTERS * PUFFS_PER_CLUSTER,
  );
  const lowerInst = new THREE.InstancedMesh(
    puffGeo,
    lowerCloudMat,
    LOWER_CLUSTERS * PUFFS_PER_CLUSTER,
  );
  upperInst.frustumCulled = false;
  lowerInst.frustumCulled = false;
  root.add(upperInst);
  root.add(lowerInst);

  const upperClouds: CloudRecord[] = [];
  const lowerClouds: CloudRecord[] = [];

  // Precompute local puff offsets per cluster so each cloud has a billowing Ghibli silhouette
  const puffOffsets: Array<[number, number, number, number]> = [
    [0.0, 0.25, 0.0, 1.05],
    [-0.95, 0.0, 0.15, 0.78],
    [0.95, 0.05, -0.1, 0.82],
    [-0.45, 0.45, -0.35, 0.72],
    [0.48, 0.35, 0.32, 0.68],
  ];

  const CLOUD_SPAN_Z = 760;

  for (let i = 0; i < UPPER_CLUSTERS; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    upperClouds.push({
      x: side * (55 + rand() * 210) + (rand() - 0.5) * 80,
      y: 56 + rand() * 72,
      z: -rand() * CLOUD_SPAN_Z + 120,
      scaleX: 18 + rand() * 22,
      scaleY: 8 + rand() * 9,
      scaleZ: 14 + rand() * 16,
      driftSpeed: 1.5 + rand() * 2.5,
      bobPhase: rand() * Math.PI * 2,
      isLowerSea: false,
    });
  }

  for (let i = 0; i < LOWER_CLUSTERS; i++) {
    lowerClouds.push({
      x: (rand() - 0.5) * 460,
      y: -38 - rand() * 34,
      z: -rand() * CLOUD_SPAN_Z + 120,
      scaleX: 28 + rand() * 34,
      scaleY: 11 + rand() * 11,
      scaleZ: 24 + rand() * 26,
      driftSpeed: 0.9 + rand() * 1.6,
      bobPhase: rand() * Math.PI * 2,
      isLowerSea: true,
    });
  }

  const dummy = new THREE.Object3D();

  function updateCloudLayer(
    inst: THREE.InstancedMesh,
    clusters: CloudRecord[],
    playerPos: THREE.Vector3,
    dt: number,
    elapsed: number,
  ): void {
    let idx = 0;
    for (let i = 0; i < clusters.length; i++) {
      const c = clusters[i];
      c.x += c.driftSpeed * dt;

      // Recycle seamlessly ahead of player as player flies in -Z
      if (c.z > playerPos.z + 110) {
        c.z -= CLOUD_SPAN_Z;
        if (c.isLowerSea) {
          c.x = playerPos.x + (Math.sin(i * 19.3 + elapsed * 0.1) * 230);
        } else {
          const side = i % 2 === 0 ? 1 : -1;
          c.x = playerPos.x + side * (75 + ((i * 37) % 190));
        }
      }
      if (c.x - playerPos.x > 290) {
        c.x -= 580;
      } else if (c.x - playerPos.x < -290) {
        c.x += 580;
      }

      const bob = Math.sin(elapsed * 0.45 + c.bobPhase) * 1.1;
      for (let p = 0; p < PUFFS_PER_CLUSTER; p++) {
        const [ox, oy, oz, sr] = puffOffsets[p];
        dummy.position.set(
          c.x + ox * c.scaleX * 0.72,
          c.y + bob + oy * c.scaleY * 0.7,
          c.z + oz * c.scaleZ * 0.72,
        );
        dummy.rotation.set(0, (i + p) * 0.7, 0);
        dummy.scale.set(
          c.scaleX * sr * 0.62,
          c.scaleY * sr * 0.72,
          c.scaleZ * sr * 0.62,
        );
        dummy.updateMatrix();
        inst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
  }

  return {
    root,
    update: (playerPos, dt, elapsed) => {
      domeMesh.position.copy(playerPos);
      updateCloudLayer(upperInst, upperClouds, playerPos, dt, elapsed);
      updateCloudLayer(lowerInst, lowerClouds, playerPos, dt, elapsed);
    },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
