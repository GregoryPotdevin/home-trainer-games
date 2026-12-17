import * as THREE from 'three';
import { GIFT_PALETTES, lerp } from './constants';

export type GiftFlightKind = 'to_kid' | 'to_sack';

export interface GiftCatchEvent {
  kind: GiftFlightKind;
  kidId: number;
  isGolden: boolean;
  worldPos: THREE.Vector3;
}

interface PooledGift {
  group: THREE.Group;
  boxMesh: THREE.Mesh;
  ribbon1: THREE.Mesh;
  ribbon2: THREE.Mesh;
  bowL: THREE.Mesh;
  bowR: THREE.Mesh;
  active: boolean;
  kind: GiftFlightKind;
  isGolden: boolean;
  kidId: number;
  t: number;
  duration: number;
  arcHeight: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  rotSpeed: THREE.Vector3;
  sparkleAccum: number;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  active: boolean;
  life: number;
  maxLife: number;
  vel: THREE.Vector3;
  rotSpeed: number;
  baseScale: number;
}

export interface GiftsSystem {
  group: THREE.Group;
  launchToKid: (
    startPos: THREE.Vector3,
    kidId: number,
    initialTargetPos: THREE.Vector3,
    isGolden: boolean,
  ) => void;
  launchElfRefill: (startPos: THREE.Vector3, sackPos: THREE.Vector3) => void;
  spawnCatchBurst: (worldPos: THREE.Vector3, isGolden: boolean) => void;
  spawnSnowPuff: (worldPos: THREE.Vector3) => void;
  update: (
    dt: number,
    resolveKidPos: (kidId: number, out: THREE.Vector3) => THREE.Vector3,
    resolveSackPos: (out: THREE.Vector3) => THREE.Vector3,
    onArrive: (event: GiftCatchEvent) => void,
  ) => void;
  reset: () => void;
  dispose: () => void;
}

const GIFT_POOL_SIZE = 28;
const PARTICLE_POOL_SIZE = 120;

export function createGiftsSystem(): GiftsSystem {
  const group = new THREE.Group();
  const geoms: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geoms.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // Shared geometries for wrapped gifts
  const boxGeo = regGeo(new THREE.BoxGeometry(0.42, 0.36, 0.42));
  const rib1Geo = regGeo(new THREE.BoxGeometry(0.44, 0.38, 0.085));
  const rib2Geo = regGeo(new THREE.BoxGeometry(0.085, 0.38, 0.44));
  const bowGeo = regGeo(new THREE.TorusGeometry(0.085, 0.028, 6, 12));

  // Palette materials
  const boxMats = GIFT_PALETTES.map((p) =>
    regMat(new THREE.MeshStandardMaterial({ color: p.box, roughness: 0.42, metalness: 0.08 })),
  );
  const ribMats = GIFT_PALETTES.map((p) =>
    regMat(
      new THREE.MeshStandardMaterial({
        color: p.ribbon,
        roughness: 0.28,
        metalness: 0.45,
        emissive: p.ribbon,
        emissiveIntensity: 0.16,
      }),
    ),
  );

  // Special glowing Golden Gift material for PLUIE DE CADEAUX!
  const goldenBoxMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd24d,
      roughness: 0.22,
      metalness: 0.72,
      emissive: 0xffae22,
      emissiveIntensity: 1.05,
    }),
  );
  const goldenRibMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xff425c,
      roughness: 0.25,
      metalness: 0.35,
      emissive: 0xff3b58,
      emissiveIntensity: 0.55,
    }),
  );

  const gifts: PooledGift[] = [];
  for (let i = 0; i < GIFT_POOL_SIZE; i++) {
    const gGroup = new THREE.Group();
    const palIdx = i % GIFT_PALETTES.length;
    const boxMesh = new THREE.Mesh(boxGeo, boxMats[palIdx]);
    const ribbon1 = new THREE.Mesh(rib1Geo, ribMats[palIdx]);
    const ribbon2 = new THREE.Mesh(rib2Geo, ribMats[palIdx]);
    const bowL = new THREE.Mesh(bowGeo, ribMats[palIdx]);
    bowL.position.set(-0.07, 0.22, 0);
    bowL.rotation.set(0.2, 0.4, 0.5);
    const bowR = new THREE.Mesh(bowGeo, ribMats[palIdx]);
    bowR.position.set(0.07, 0.22, 0);
    bowR.rotation.set(0.2, -0.4, -0.5);

    gGroup.add(boxMesh, ribbon1, ribbon2, bowL, bowR);
    gGroup.visible = false;
    group.add(gGroup);

    gifts.push({
      group: gGroup,
      boxMesh,
      ribbon1,
      ribbon2,
      bowL,
      bowR,
      active: false,
      kind: 'to_kid',
      isGolden: false,
      kidId: 0,
      t: 0,
      duration: 0.9,
      arcHeight: 2.2,
      startPos: new THREE.Vector3(),
      endPos: new THREE.Vector3(),
      rotSpeed: new THREE.Vector3(),
      sparkleAccum: 0,
    });
  }

  // Pooled burst particles (golden stars, rosy hearts, snow puffs)
  const starGeo = regGeo(new THREE.OctahedronGeometry(0.11, 0));
  const puffGeo = regGeo(new THREE.SphereGeometry(0.12, 7, 7));

  const starGoldMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xffe46b,
      emissive: 0xffc633,
      emissiveIntensity: 1.9,
      roughness: 0.25,
    }),
  );
  const heartPinkMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xff5c8a,
      emissive: 0xff3b72,
      emissiveIntensity: 1.5,
      roughness: 0.3,
    }),
  );
  const mintStarMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x6dffb3,
      emissive: 0x35e88c,
      emissiveIntensity: 1.5,
      roughness: 0.3,
    }),
  );
  const snowPuffMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4f9ff,
      roughness: 0.92,
      transparent: true,
      opacity: 0.85,
    }),
  );

  const particles: BurstParticle[] = [];
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    const mesh = new THREE.Mesh(starGeo, starGoldMat);
    mesh.visible = false;
    group.add(mesh);
    particles.push({
      mesh,
      active: false,
      life: 0,
      maxLife: 0.7,
      vel: new THREE.Vector3(),
      rotSpeed: 4,
      baseScale: 1,
    });
  }

  let particleCursor = 0;
  const spawnParticle = (
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    mat: THREE.Material,
    geo: THREE.BufferGeometry,
    maxLife: number,
    scale: number,
  ) => {
    const p = particles[particleCursor];
    particleCursor = (particleCursor + 1) % particles.length;
    p.active = true;
    p.life = 0;
    p.maxLife = maxLife;
    p.vel.copy(vel);
    p.rotSpeed = (Math.random() - 0.5) * 11;
    p.baseScale = scale;
    p.mesh.geometry = geo;
    p.mesh.material = mat;
    p.mesh.position.copy(pos);
    p.mesh.scale.setScalar(scale);
    p.mesh.visible = true;
  };

  let giftCursor = 0;
  const acquireGift = (): PooledGift => {
    for (let i = 0; i < gifts.length; i++) {
      const idx = (giftCursor + i) % gifts.length;
      if (!gifts[idx].active) {
        giftCursor = (idx + 1) % gifts.length;
        return gifts[idx];
      }
    }
    const g = gifts[giftCursor];
    giftCursor = (giftCursor + 1) % gifts.length;
    return g;
  };

  const styleGift = (g: PooledGift, isGolden: boolean) => {
    if (isGolden) {
      g.boxMesh.material = goldenBoxMat;
      g.ribbon1.material = goldenRibMat;
      g.ribbon2.material = goldenRibMat;
      g.bowL.material = goldenRibMat;
      g.bowR.material = goldenRibMat;
      g.group.scale.setScalar(1.26);
    } else {
      const idx = Math.floor(Math.random() * GIFT_PALETTES.length);
      g.boxMesh.material = boxMats[idx];
      g.ribbon1.material = ribMats[idx];
      g.ribbon2.material = ribMats[idx];
      g.bowL.material = ribMats[idx];
      g.bowR.material = ribMats[idx];
      g.group.scale.setScalar(0.86 + Math.random() * 0.28);
    }
  };

  const tmpPos = new THREE.Vector3();
  const tmpVel = new THREE.Vector3();

  return {
    group,
    launchToKid: (startPos, kidId, initialTargetPos, isGolden) => {
      const g = acquireGift();
      g.active = true;
      g.kind = 'to_kid';
      g.isGolden = isGolden;
      g.kidId = kidId;
      g.t = 0;
      g.duration = isGolden ? 0.72 + Math.random() * 0.2 : 0.78 + Math.random() * 0.24;
      g.arcHeight = isGolden ? 2.65 + Math.random() * 0.8 : 1.9 + Math.random() * 0.75;
      g.startPos.copy(startPos);
      g.endPos.copy(initialTargetPos);
      g.rotSpeed.set(
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 9,
      );
      g.sparkleAccum = 0;
      styleGift(g, isGolden);
      g.group.position.copy(startPos);
      g.group.visible = true;
    },

    launchElfRefill: (startPos, sackPos) => {
      const g = acquireGift();
      g.active = true;
      g.kind = 'to_sack';
      g.isGolden = false;
      g.kidId = -1;
      g.t = 0;
      g.duration = 0.72;
      g.arcHeight = 2.15;
      g.startPos.copy(startPos);
      g.endPos.copy(sackPos);
      g.rotSpeed.set(4.5, 6.2, -3.5);
      g.sparkleAccum = 0;
      styleGift(g, false);
      g.group.position.copy(startPos);
      g.group.visible = true;
    },

    spawnCatchBurst: (worldPos, isGolden) => {
      const count = isGolden ? 14 : 8;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
        const speed = (isGolden ? 2.8 : 2.0) + Math.random() * 1.8;
        tmpVel.set(
          Math.cos(angle) * speed,
          2.2 + Math.random() * 2.4,
          Math.sin(angle) * speed,
        );
        const mat =
          isGolden || i % 3 === 0
            ? starGoldMat
            : i % 3 === 1
              ? heartPinkMat
              : mintStarMat;
        spawnParticle(worldPos, tmpVel, mat, starGeo, 0.65 + Math.random() * 0.3, isGolden ? 1.25 : 0.92);
      }
    },

    spawnSnowPuff: (worldPos) => {
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        tmpVel.set(Math.cos(angle) * 1.6, 0.8 + Math.random() * 1.1, Math.sin(angle) * 1.6);
        spawnParticle(worldPos, tmpVel, snowPuffMat, puffGeo, 0.52, 1.05);
      }
    },

    update: (dt, resolveKidPos, resolveSackPos, onArrive) => {
      for (const g of gifts) {
        if (!g.active) continue;
        g.t += dt / g.duration;

        if (g.kind === 'to_kid') {
          resolveKidPos(g.kidId, g.endPos);
        } else {
          resolveSackPos(g.endPos);
        }

        if (g.t >= 1) {
          g.active = false;
          g.group.visible = false;
          onArrive({
            kind: g.kind,
            kidId: g.kidId,
            isGolden: g.isGolden,
            worldPos: g.endPos.clone(),
          });
          continue;
        }

        const u = g.t;
        const x = lerp(g.startPos.x, g.endPos.x, u);
        const z = lerp(g.startPos.z, g.endPos.z, u);
        const baseY = lerp(g.startPos.y, g.endPos.y, u);
        const arcY = 4 * g.arcHeight * u * (1 - u);

        g.group.position.set(x, baseY + arcY, z);
        g.group.rotation.x += g.rotSpeed.x * dt;
        g.group.rotation.y += g.rotSpeed.y * dt;
        g.group.rotation.z += g.rotSpeed.z * dt;

        // Subtle sparkle trail behind flying gifts
        g.sparkleAccum += dt;
        const sparkleInterval = g.isGolden ? 0.045 : 0.11;
        if (g.sparkleAccum >= sparkleInterval) {
          g.sparkleAccum = 0;
          tmpPos.copy(g.group.position);
          tmpVel.set(
            (Math.random() - 0.5) * 0.5,
            0.4 + Math.random() * 0.4,
            (Math.random() - 0.5) * 0.5,
          );
          spawnParticle(
            tmpPos,
            tmpVel,
            g.isGolden ? starGoldMat : g.kind === 'to_sack' ? mintStarMat : heartPinkMat,
            starGeo,
            0.34,
            g.isGolden ? 0.72 : 0.48,
          );
        }
      }

      for (const p of particles) {
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
        const ratio = p.life / p.maxLife;
        p.vel.y -= 5.8 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.y += p.rotSpeed * dt;
        p.mesh.rotation.x += p.rotSpeed * 0.6 * dt;
        const s = p.baseScale * (1 - ratio * ratio);
        p.mesh.scale.setScalar(Math.max(0.01, s));
      }
    },

    reset: () => {
      for (const g of gifts) {
        g.active = false;
        g.group.visible = false;
      }
      for (const p of particles) {
        p.active = false;
        p.mesh.visible = false;
      }
    },

    dispose: () => {
      for (const g of geoms) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
