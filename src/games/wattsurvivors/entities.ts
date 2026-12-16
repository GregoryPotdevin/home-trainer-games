import * as THREE from 'three';
import type { EnemyKind } from './types';

export interface EnemyEntity {
  active: boolean;
  id: number;
  kind: EnemyKind;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  xpValue: number;
  isGoldDrop: boolean;
  hitFlash: number;
  chillTimer: number;
  orbHitCd: number;
  bladeHitCd: number;
  hazardCd: number;
  animPhase: number;
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
}

export interface HazardZone {
  active: boolean;
  x: number;
  z: number;
  radius: number;
  elapsed: number;
  duration: number;
  damage: number;
  heroWasInside: boolean;
  detonated: boolean;
  detonateFade: number;
  group: THREE.Group;
  fillMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  fillMat: THREE.MeshBasicMaterial;
}

export interface XpGem {
  active: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  value: number;
  gold: boolean;
  magnetized: boolean;
  phase: number;
  mesh: THREE.Mesh;
}

export interface EntitySystem {
  group: THREE.Group;
  enemies: EnemyEntity[];
  hazards: HazardZone[];
  gems: XpGem[];
  spawnEnemy: (kind: EnemyKind, x: number, z: number, waveScale: number) => EnemyEntity | null;
  killEnemy: (enemy: EnemyEntity) => void;
  spawnHazard: (x: number, z: number, radius: number, duration: number, damage: number) => void;
  spawnGem: (x: number, z: number, value: number, gold: boolean) => void;
  magnetizeAllGems: () => void;
  spawnBurst: (x: number, y: number, z: number, colorHex: number, count?: number, speed?: number) => void;
  updateVisuals: (dt: number, timeSec: number) => void;
  reset: () => void;
  dispose: () => void;
}

const MAX_IMPS = 26;
const MAX_WRAITHS = 16;
const MAX_GOLEMS = 12;
const MAX_BOSSES = 2;
const MAX_HAZARDS = 10;
const MAX_GEMS = 110;
const MAX_PARTICLES = 240;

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
  r: number;
  g: number;
  b: number;
}

export function createEntitySystem(): EntitySystem {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  // =========================================================================
  // 1. SHARED LOW-POLY GEOMETRIES FOR ENEMY ARCHETYPES
  // =========================================================================
  // Imp geometries
  const impTorsoGeo = new THREE.ConeGeometry(0.36, 0.72, 6);
  const impHeadGeo = new THREE.DodecahedronGeometry(0.28, 0);
  const impHornGeo = new THREE.ConeGeometry(0.08, 0.34, 5);
  const impArmGeo = new THREE.BoxGeometry(0.14, 0.44, 0.14);
  const eyeGeo = new THREE.BoxGeometry(0.09, 0.06, 0.06);

  // Wraith geometries
  const wraithRobeGeo = new THREE.ConeGeometry(0.42, 1.28, 7);
  const wraithHeadGeo = new THREE.SphereGeometry(0.26, 8, 7);
  const wraithArmGeo = new THREE.ConeGeometry(0.12, 0.65, 5);

  // Golem / Boss geometries
  const golemTorsoGeo = new THREE.CylinderGeometry(0.62, 0.45, 1.05, 7);
  const golemHeadGeo = new THREE.BoxGeometry(0.46, 0.42, 0.44);
  const golemPauldronGeo = new THREE.DodecahedronGeometry(0.36, 0);
  const golemArmGeo = new THREE.BoxGeometry(0.32, 0.88, 0.34);
  const golemLegGeo = new THREE.BoxGeometry(0.32, 0.62, 0.34);
  const golemHornGeo = new THREE.ConeGeometry(0.11, 0.46, 5);
  const bossCrownGeo = new THREE.TorusGeometry(0.55, 0.075, 6, 8);
  const bossCoreGeo = new THREE.OctahedronGeometry(0.26, 0);

  disposables.push(
    impTorsoGeo,
    impHeadGeo,
    impHornGeo,
    impArmGeo,
    eyeGeo,
    wraithRobeGeo,
    wraithHeadGeo,
    wraithArmGeo,
    golemTorsoGeo,
    golemHeadGeo,
    golemPauldronGeo,
    golemArmGeo,
    golemLegGeo,
    golemHornGeo,
    bossCrownGeo,
    bossCoreGeo,
  );

  // Shared accent eye/core materials
  const impEyeMat = new THREE.MeshBasicMaterial({ color: 0xf4a8ff });
  const wraithEyeMat = new THREE.MeshBasicMaterial({ color: 0xdfffff });
  const golemEyeMat = new THREE.MeshBasicMaterial({ color: 0xffb85c });
  const bossEyeMat = new THREE.MeshBasicMaterial({ color: 0xff3b6b });
  const bossCrownMat = new THREE.MeshStandardMaterial({
    color: 0xff4d6d,
    emissive: 0xff1e56,
    emissiveIntensity: 1.9,
    roughness: 0.25,
    metalness: 0.7,
  });
  const shadowDiscGeo = new THREE.CircleGeometry(0.65, 14);
  const shadowDiscMat = new THREE.MeshBasicMaterial({
    color: 0x070a14,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  disposables.push(impEyeMat, wraithEyeMat, golemEyeMat, bossEyeMat, bossCrownMat, shadowDiscGeo, shadowDiscMat);

  const buildEnemyMesh = (kind: EnemyKind): { g: THREE.Group; bodyMat: THREE.MeshStandardMaterial } => {
    const g = new THREE.Group();
    const shadow = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    g.add(shadow);

    let bodyMat: THREE.MeshStandardMaterial;

    if (kind === 'imp') {
      bodyMat = new THREE.MeshStandardMaterial({
        color: 0x3b265c,
        emissive: 0x2a144d,
        emissiveIntensity: 0.45,
        roughness: 0.62,
        metalness: 0.18,
      });
      const torso = new THREE.Mesh(impTorsoGeo, bodyMat);
      torso.position.y = 0.56;
      torso.castShadow = true;
      g.add(torso);

      const head = new THREE.Mesh(impHeadGeo, bodyMat);
      head.position.set(0, 1.02, 0.08);
      g.add(head);

      const hornL = new THREE.Mesh(impHornGeo, bodyMat);
      hornL.position.set(-0.2, 1.28, 0.02);
      hornL.rotation.set(-0.2, 0, 0.42);
      g.add(hornL);

      const hornR = new THREE.Mesh(impHornGeo, bodyMat);
      hornR.position.set(0.2, 1.28, 0.02);
      hornR.rotation.set(-0.2, 0, -0.42);
      g.add(hornR);

      const armL = new THREE.Mesh(impArmGeo, bodyMat);
      armL.position.set(-0.36, 0.66, 0.18);
      armL.rotation.x = -0.7;
      g.add(armL);

      const armR = new THREE.Mesh(impArmGeo, bodyMat);
      armR.position.set(0.36, 0.66, 0.18);
      armR.rotation.x = -0.7;
      g.add(armR);

      const eyeL = new THREE.Mesh(eyeGeo, impEyeMat);
      eyeL.position.set(-0.1, 1.05, 0.28);
      const eyeR = new THREE.Mesh(eyeGeo, impEyeMat);
      eyeR.position.set(0.1, 1.05, 0.28);
      g.add(eyeL, eyeR);
      shadow.scale.setScalar(0.85);
    } else if (kind === 'wraith') {
      bodyMat = new THREE.MeshStandardMaterial({
        color: 0x67e8f9,
        emissive: 0x22d3ee,
        emissiveIntensity: 1.05,
        roughness: 0.25,
        metalness: 0.1,
        transparent: true,
        opacity: 0.72,
      });
      const robe = new THREE.Mesh(wraithRobeGeo, bodyMat);
      robe.position.y = 0.96;
      g.add(robe);

      const head = new THREE.Mesh(wraithHeadGeo, bodyMat);
      head.position.set(0, 1.62, 0.04);
      g.add(head);

      const armL = new THREE.Mesh(wraithArmGeo, bodyMat);
      armL.position.set(-0.42, 1.22, 0.22);
      armL.rotation.set(-0.9, 0, 0.45);
      g.add(armL);

      const armR = new THREE.Mesh(wraithArmGeo, bodyMat);
      armR.position.set(0.42, 1.22, 0.22);
      armR.rotation.set(-0.9, 0, -0.45);
      g.add(armR);

      const eyeL = new THREE.Mesh(eyeGeo, wraithEyeMat);
      eyeL.position.set(-0.09, 1.64, 0.24);
      const eyeR = new THREE.Mesh(eyeGeo, wraithEyeMat);
      eyeR.position.set(0.09, 1.64, 0.24);
      g.add(eyeL, eyeR);
      shadow.scale.setScalar(0.75);
    } else if (kind === 'golem') {
      bodyMat = new THREE.MeshStandardMaterial({
        color: 0x2a334e,
        emissive: 0x1a1e38,
        emissiveIntensity: 0.35,
        roughness: 0.76,
        metalness: 0.42,
      });
      const legL = new THREE.Mesh(golemLegGeo, bodyMat);
      legL.position.set(-0.32, 0.32, 0);
      const legR = new THREE.Mesh(golemLegGeo, bodyMat);
      legR.position.set(0.32, 0.32, 0);
      g.add(legL, legR);

      const torso = new THREE.Mesh(golemTorsoGeo, bodyMat);
      torso.position.y = 1.05;
      torso.castShadow = true;
      g.add(torso);

      const head = new THREE.Mesh(golemHeadGeo, bodyMat);
      head.position.set(0, 1.68, 0.08);
      g.add(head);

      const hornL = new THREE.Mesh(golemHornGeo, bodyMat);
      hornL.position.set(-0.28, 1.94, 0.04);
      hornL.rotation.z = 0.52;
      const hornR = new THREE.Mesh(golemHornGeo, bodyMat);
      hornR.position.set(0.28, 1.94, 0.04);
      hornR.rotation.z = -0.52;
      g.add(hornL, hornR);

      const pauldronL = new THREE.Mesh(golemPauldronGeo, bodyMat);
      pauldronL.position.set(-0.74, 1.44, 0);
      const pauldronR = new THREE.Mesh(golemPauldronGeo, bodyMat);
      pauldronR.position.set(0.74, 1.44, 0);
      g.add(pauldronL, pauldronR);

      const armL = new THREE.Mesh(golemArmGeo, bodyMat);
      armL.position.set(-0.82, 0.92, 0.12);
      armL.rotation.x = -0.35;
      const armR = new THREE.Mesh(golemArmGeo, bodyMat);
      armR.position.set(0.82, 0.92, 0.12);
      armR.rotation.x = -0.35;
      g.add(armL, armR);

      const eyeL = new THREE.Mesh(eyeGeo, golemEyeMat);
      eyeL.position.set(-0.12, 1.72, 0.3);
      const eyeR = new THREE.Mesh(eyeGeo, golemEyeMat);
      eyeR.position.set(0.12, 1.72, 0.3);
      g.add(eyeL, eyeR);

      shadow.scale.setScalar(1.45);
    } else {
      // Abyssal Boss (2.15x towering obsidian-crimson colossus!)
      bodyMat = new THREE.MeshStandardMaterial({
        color: 0x231636,
        emissive: 0x5c1134,
        emissiveIntensity: 0.72,
        roughness: 0.48,
        metalness: 0.62,
      });
      const bossRoot = new THREE.Group();
      bossRoot.scale.setScalar(1.9);
      g.add(bossRoot);

      const legL = new THREE.Mesh(golemLegGeo, bodyMat);
      legL.position.set(-0.34, 0.32, 0);
      const legR = new THREE.Mesh(golemLegGeo, bodyMat);
      legR.position.set(0.34, 0.32, 0);
      bossRoot.add(legL, legR);

      const torso = new THREE.Mesh(golemTorsoGeo, bodyMat);
      torso.position.y = 1.08;
      torso.castShadow = true;
      bossRoot.add(torso);

      const core = new THREE.Mesh(bossCoreGeo, bossCrownMat);
      core.position.set(0, 1.15, 0.56);
      bossRoot.add(core);

      const head = new THREE.Mesh(golemHeadGeo, bodyMat);
      head.position.set(0, 1.72, 0.06);
      bossRoot.add(head);

      const hornL = new THREE.Mesh(golemHornGeo, bossCrownMat);
      hornL.position.set(-0.34, 2.02, 0.04);
      hornL.rotation.z = 0.56;
      const hornR = new THREE.Mesh(golemHornGeo, bossCrownMat);
      hornR.position.set(0.34, 2.02, 0.04);
      hornR.rotation.z = -0.56;
      bossRoot.add(hornL, hornR);

      const crown = new THREE.Mesh(bossCrownGeo, bossCrownMat);
      crown.rotation.x = Math.PI / 2;
      crown.position.set(0, 2.25, 0);
      bossRoot.add(crown);

      const pauldronL = new THREE.Mesh(golemPauldronGeo, bodyMat);
      pauldronL.position.set(-0.82, 1.5, 0);
      pauldronL.scale.setScalar(1.22);
      const pauldronR = new THREE.Mesh(golemPauldronGeo, bodyMat);
      pauldronR.position.set(0.82, 1.5, 0);
      pauldronR.scale.setScalar(1.22);
      bossRoot.add(pauldronL, pauldronR);

      const armL = new THREE.Mesh(golemArmGeo, bodyMat);
      armL.position.set(-0.92, 0.94, 0.16);
      armL.rotation.x = -0.45;
      const armR = new THREE.Mesh(golemArmGeo, bodyMat);
      armR.position.set(0.92, 0.94, 0.16);
      armR.rotation.x = -0.45;
      bossRoot.add(armL, armR);

      const eyeL = new THREE.Mesh(eyeGeo, bossEyeMat);
      eyeL.position.set(-0.13, 1.76, 0.3);
      const eyeR = new THREE.Mesh(eyeGeo, bossEyeMat);
      eyeR.position.set(0.13, 1.76, 0.3);
      bossRoot.add(eyeL, eyeR);

      shadow.scale.setScalar(2.75);
    }

    disposables.push(bodyMat);
    g.visible = false;
    group.add(g);
    return { g, bodyMat };
  };

  const enemies: EnemyEntity[] = [];
  let nextId = 1;
  const allocateKind = (kind: EnemyKind, count: number) => {
    for (let i = 0; i < count; i++) {
      const { g, bodyMat } = buildEnemyMesh(kind);
      enemies.push({
        active: false,
        id: nextId++,
        kind,
        x: 0,
        z: 0,
        vx: 0,
        vz: 0,
        radius: kind === 'boss' ? 1.85 : kind === 'golem' ? 0.95 : 0.62,
        hp: 1,
        maxHp: 1,
        speed: 3,
        damage: 10,
        xpValue: 10,
        isGoldDrop: false,
        hitFlash: 0,
        chillTimer: 0,
        orbHitCd: 0,
        bladeHitCd: 0,
        hazardCd: 4,
        animPhase: Math.random() * Math.PI * 2,
        group: g,
        bodyMat,
      });
    }
  };
  allocateKind('imp', MAX_IMPS);
  allocateKind('wraith', MAX_WRAITHS);
  allocateKind('golem', MAX_GOLEMS);
  allocateKind('boss', MAX_BOSSES);

  // =========================================================================
  // 2. RED GROUND HAZARD TELEGRAPHS (Dodge with high cadence!)
  // =========================================================================
  const hazardRingGeo = new THREE.RingGeometry(0.86, 1.0, 36);
  const hazardFillGeo = new THREE.CircleGeometry(1.0, 32);
  disposables.push(hazardRingGeo, hazardFillGeo);

  const hazards: HazardZone[] = [];
  for (let i = 0; i < MAX_HAZARDS; i++) {
    const hg = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff2d4e,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const fillMat = new THREE.MeshBasicMaterial({
      color: 0xff3b30,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(hazardRingGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    const fillMesh = new THREE.Mesh(hazardFillGeo, fillMat);
    fillMesh.rotation.x = -Math.PI / 2;
    fillMesh.position.y = 0.01;
    hg.add(ringMesh, fillMesh);
    hg.position.y = 0.07;
    hg.visible = false;
    group.add(hg);
    disposables.push(ringMat, fillMat);

    hazards.push({
      active: false,
      x: 0,
      z: 0,
      radius: 2.6,
      elapsed: 0,
      duration: 1.5,
      damage: 14,
      heroWasInside: false,
      detonated: false,
      detonateFade: 0,
      group: hg,
      fillMesh,
      ringMat,
      fillMat,
    });
  }

  // =========================================================================
  // 3. GLOWING FACETED BLUE & GOLD DIAMOND XP GEMS
  // =========================================================================
  const gemGeo = new THREE.OctahedronGeometry(0.28, 0);
  gemGeo.scale(0.82, 1.32, 0.82);
  const blueGemMat = new THREE.MeshStandardMaterial({
    color: 0x5ce1ff,
    emissive: 0x1cb7ff,
    emissiveIntensity: 1.75,
    roughness: 0.14,
    metalness: 0.35,
  });
  const goldGemMat = new THREE.MeshStandardMaterial({
    color: 0xffe07d,
    emissive: 0xffae24,
    emissiveIntensity: 1.9,
    roughness: 0.14,
    metalness: 0.5,
  });
  disposables.push(gemGeo, blueGemMat, goldGemMat);

  const gems: XpGem[] = [];
  for (let i = 0; i < MAX_GEMS; i++) {
    const mesh = new THREE.Mesh(gemGeo, blueGemMat);
    mesh.visible = false;
    group.add(mesh);
    gems.push({
      active: false,
      x: 0,
      z: 0,
      vx: 0,
      vz: 0,
      value: 10,
      gold: false,
      magnetized: false,
      phase: Math.random() * Math.PI * 2,
      mesh,
    });
  }

  // =========================================================================
  // 4. FIERY SPARK & DEATH BURST PARTICLE SYSTEM
  // =========================================================================
  const pPositions = new Float32Array(MAX_PARTICLES * 3);
  const pColors = new Float32Array(MAX_PARTICLES * 3);
  const pGeo = new THREE.BufferGeometry();
  const pPosAttr = new THREE.BufferAttribute(pPositions, 3);
  const pColAttr = new THREE.BufferAttribute(pColors, 3);
  pGeo.setAttribute('position', pPosAttr);
  pGeo.setAttribute('color', pColAttr);

  const pMat = new THREE.PointsMaterial({
    size: 0.42,
    vertexColors: true,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pPoints = new THREE.Points(pGeo, pMat);
  pPoints.frustumCulled = false;
  group.add(pPoints);
  disposables.push(pGeo, pMat);

  const particles: BurstParticle[] = [];
  for (let i = 0; i < MAX_PARTICLES; i++) {
    pPositions[i * 3 + 1] = -999;
    particles.push({
      active: false,
      x: 0,
      y: -999,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.4,
      r: 1,
      g: 0.8,
      b: 0.4,
    });
  }
  let particleCursor = 0;
  const tmpColor = new THREE.Color();

  const spawnBurst = (
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count = 10,
    speed = 5.5,
  ) => {
    tmpColor.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      const p = particles[particleCursor];
      particleCursor = (particleCursor + 1) % MAX_PARTICLES;
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.85);
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.35;
      p.y = y + (Math.random() - 0.5) * 0.3;
      p.z = z + (Math.random() - 0.5) * 0.35;
      p.vx = Math.cos(a) * spd;
      p.vy = 2.2 + Math.random() * 4.5;
      p.vz = Math.sin(a) * spd;
      p.maxLife = 0.28 + Math.random() * 0.28;
      p.life = p.maxLife;
      p.r = tmpColor.r;
      p.g = tmpColor.g;
      p.b = tmpColor.b;
    }
  };

  const spawnEnemy = (
    kind: EnemyKind,
    x: number,
    z: number,
    waveScale: number,
  ): EnemyEntity | null => {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active && e.kind === kind) {
        e.active = true;
        e.x = x;
        e.z = z;
        e.vx = 0;
        e.vz = 0;
        e.hitFlash = 0;
        e.chillTimer = 0;
        e.orbHitCd = 0;
        e.bladeHitCd = 0;

        if (kind === 'imp') {
          e.maxHp = Math.round(28 * waveScale);
          e.speed = 3.55 + Math.min(1.4, (waveScale - 1) * 0.65);
          e.damage = 7;
          e.xpValue = 12;
          e.isGoldDrop = false;
          e.hazardCd = 99;
        } else if (kind === 'wraith') {
          e.maxHp = Math.round(46 * waveScale);
          e.speed = 2.95 + Math.min(1.1, (waveScale - 1) * 0.5);
          e.damage = 9;
          e.xpValue = 18;
          e.isGoldDrop = Math.random() < 0.22;
          e.hazardCd = 99;
        } else if (kind === 'golem') {
          e.maxHp = Math.round(135 * waveScale);
          e.speed = 1.95 + Math.min(0.65, (waveScale - 1) * 0.3);
          e.damage = 14;
          e.xpValue = 36;
          e.isGoldDrop = true;
          e.hazardCd = 3.2 + Math.random() * 2.4;
        } else {
          // Abyssal Boss
          e.maxHp = Math.round(920 * waveScale);
          e.speed = 2.25;
          e.damage = 18;
          e.xpValue = 120;
          e.isGoldDrop = true;
          e.hazardCd = 2.1;
        }
        e.hp = e.maxHp;
        e.group.position.set(x, 0, z);
        e.group.visible = true;
        return e;
      }
    }
    return null;
  };

  const killEnemy = (enemy: EnemyEntity) => {
    enemy.active = false;
    enemy.group.visible = false;
  };

  const spawnHazard = (
    x: number,
    z: number,
    radius: number,
    duration: number,
    damage: number,
  ) => {
    for (let i = 0; i < MAX_HAZARDS; i++) {
      const h = hazards[i];
      if (!h.active) {
        h.active = true;
        h.x = x;
        h.z = z;
        h.radius = radius;
        h.elapsed = 0;
        h.duration = duration;
        h.damage = damage;
        h.heroWasInside = false;
        h.detonated = false;
        h.detonateFade = 0;
        h.group.position.set(x, 0.07, z);
        h.group.scale.setScalar(radius);
        h.fillMesh.scale.setScalar(0.08);
        h.ringMat.color.setHex(0xff2d4e);
        h.ringMat.opacity = 0.92;
        h.fillMat.color.setHex(0xff3b30);
        h.fillMat.opacity = 0.32;
        h.group.visible = true;
        return;
      }
    }
  };

  const spawnGem = (x: number, z: number, value: number, gold: boolean) => {
    let slot: XpGem | null = null;
    for (let i = 0; i < MAX_GEMS; i++) {
      if (!gems[i].active) {
        slot = gems[i];
        break;
      }
    }
    // If gem pool is full, recycle oldest non-gold gem so gems never stall
    if (!slot) {
      slot = gems.find((g) => !g.gold) ?? gems[0];
    }
    slot.active = true;
    slot.x = x;
    slot.z = z;
    slot.vx = (Math.random() - 0.5) * 2.2;
    slot.vz = (Math.random() - 0.5) * 2.2;
    slot.value = value;
    slot.gold = gold;
    slot.magnetized = false;
    slot.mesh.material = gold ? goldGemMat : blueGemMat;
    slot.mesh.scale.setScalar(gold ? 1.28 : 1.0);
    slot.mesh.position.set(x, 0.46, z);
    slot.mesh.visible = true;
  };

  const magnetizeAllGems = () => {
    for (let i = 0; i < MAX_GEMS; i++) {
      if (gems[i].active) {
        gems[i].magnetized = true;
      }
    }
  };

  const updateVisuals = (dt: number, timeSec: number) => {
    // Update enemy animations & hit-flash / frost tint
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;

      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 6.5);
      if (e.chillTimer > 0) e.chillTimer = Math.max(0, e.chillTimer - dt);
      if (e.orbHitCd > 0) e.orbHitCd = Math.max(0, e.orbHitCd - dt);
      if (e.bladeHitCd > 0) e.bladeHitCd = Math.max(0, e.bladeHitCd - dt);

      // Visual bounce/hover per archetype
      let bobY = 0;
      if (e.kind === 'wraith') {
        bobY = 0.16 + Math.sin(timeSec * 4.2 + e.animPhase) * 0.16;
      } else if (e.kind === 'imp') {
        bobY = Math.abs(Math.sin(timeSec * 10.5 + e.animPhase)) * 0.16;
      } else if (e.kind === 'golem') {
        bobY = Math.abs(Math.sin(timeSec * 5.0 + e.animPhase)) * 0.08;
      } else {
        bobY = Math.abs(Math.sin(timeSec * 3.8 + e.animPhase)) * 0.12;
      }
      e.group.position.set(e.x, bobY, e.z);

      // Emissive tint: white flash on hit, icy cyan on chill, base otherwise
      if (e.hitFlash > 0.05) {
        e.bodyMat.emissive.setHex(0xffffff);
        e.bodyMat.emissiveIntensity = 0.65 + e.hitFlash * 1.4;
      } else if (e.chillTimer > 0) {
        e.bodyMat.emissive.setHex(0x22d3ee);
        e.bodyMat.emissiveIntensity = 0.95;
      } else if (e.kind === 'wraith') {
        e.bodyMat.emissive.setHex(0x22d3ee);
        e.bodyMat.emissiveIntensity = 1.05;
      } else if (e.kind === 'boss') {
        e.bodyMat.emissive.setHex(0x5c1134);
        e.bodyMat.emissiveIntensity = 0.72 + Math.sin(timeSec * 6) * 0.18;
      } else if (e.kind === 'imp') {
        e.bodyMat.emissive.setHex(0x2a144d);
        e.bodyMat.emissiveIntensity = 0.45;
      } else {
        e.bodyMat.emissive.setHex(0x1a1e38);
        e.bodyMat.emissiveIntensity = 0.35;
      }
    }

    // Update XP Gem hover & spin
    for (let i = 0; i < MAX_GEMS; i++) {
      const g = gems[i];
      if (!g.active) continue;
      g.mesh.position.set(g.x, 0.44 + Math.sin(timeSec * 4.4 + g.phase) * 0.1, g.z);
      g.mesh.rotation.y = timeSec * 2.6 + g.phase;
    }

    // Update Burst Particles
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        pPosAttr.setXYZ(i, 0, -999, 0);
      } else {
        p.vy -= 11.5 * dt;
        p.x += p.vx * dt;
        p.y = Math.max(0.08, p.y + p.vy * dt);
        p.z += p.vz * dt;
        p.vx *= 1 - Math.min(1, dt * 3.2);
        p.vz *= 1 - Math.min(1, dt * 3.2);
        const fade = p.life / p.maxLife;
        pPosAttr.setXYZ(i, p.x, p.y, p.z);
        pColAttr.setXYZ(i, p.r * fade, p.g * fade, p.b * fade);
      }
    }
    pPosAttr.needsUpdate = true;
    pColAttr.needsUpdate = true;
  };

  const reset = () => {
    for (const e of enemies) {
      e.active = false;
      e.group.visible = false;
    }
    for (const h of hazards) {
      h.active = false;
      h.group.visible = false;
    }
    for (const g of gems) {
      g.active = false;
      g.mesh.visible = false;
    }
    for (let i = 0; i < MAX_PARTICLES; i++) {
      particles[i].active = false;
      pPosAttr.setXYZ(i, 0, -999, 0);
    }
    pPosAttr.needsUpdate = true;
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return {
    group,
    enemies,
    hazards,
    gems,
    spawnEnemy,
    killEnemy,
    spawnHazard,
    spawnGem,
    magnetizeAllGems,
    spawnBurst,
    updateVisuals,
    reset,
    dispose,
  };
}
