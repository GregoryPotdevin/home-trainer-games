import * as THREE from 'three';
import { PALETTE, TRENCH_WIDTH } from './constants';
import type { StarWattTextures } from './textures';

export type HazardKind = 'overhead-girder' | 'lower-barrier' | 'mid-gate' | 'asteroid-drift';

export interface TrenchHazard {
  id: number;
  kind: HazardKind;
  mesh: THREE.Group;
  z: number;
  /** Safe Y interval [safeMinY, safeMaxY] where ship avoids collision */
  safeMinY: number;
  safeMaxY: number;
  /** Optional X center & half-width for asteroid hazards (null => spans full trench width) */
  xCenter: number | null;
  xHalfWidth: number;
  hitApplied: boolean;
  evaded: boolean;
  warningLabel: string;
  directionHint: 'up' | 'down' | 'mid';
}

export type EnemyKind = 'interceptor' | 'twin-turret';

export interface EnemyUnit {
  id: number;
  kind: EnemyKind;
  mesh: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  position: THREE.Vector3;
  baseX: number;
  baseY: number;
  holdZ: number;
  phase: number;
  age: number;
  maxAge: number;
  hp: number;
  maxHp: number;
  fireCooldown: number;
  hitFlash: number;
  scoreValue: number;
  radius: number;
}

export interface BossGeneratorPod {
  id: number;
  index: number;
  mesh: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  localOffset: THREE.Vector3;
  worldPos: THREE.Vector3;
  hp: number;
  maxHp: number;
  alive: boolean;
  hitFlash: number;
}

export interface BossLaserSweep {
  mesh: THREE.Group;
  y: number;
  z: number;
  telegraphTimer: number;
  active: boolean;
  hitApplied: boolean;
  isHigh: boolean;
}

export interface DreadnoughtBoss {
  id: number;
  sector: number;
  mesh: THREE.Group;
  coreMesh: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  tractorBeamMat: THREE.MeshBasicMaterial;
  position: THREE.Vector3;
  hp: number;
  maxHp: number;
  generators: BossGeneratorPod[];
  sweepCooldown: number;
  activeSweep: BossLaserSweep | null;
  hitFlash: number;
  age: number;
  enterProgress: number;
}

export interface LockTargetInfo {
  id: number;
  worldPos: THREE.Vector3;
  isPriority: boolean; // gold lock for heavy turrets & boss weakpoints
  hpRatio: number;
  label: string;
}

export interface PlayerBolt {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  targetId: number | null;
  damage: number;
  life: number;
}

export interface HomingMissile {
  mesh: THREE.Group;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  targetId: number | null;
  age: number;
  maxAge: number;
  damage: number;
  trailTimer: number;
}

export interface EnemyBolt {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  life: number;
  deflected: boolean;
}

interface ExplosionEffect {
  group: THREE.Group;
  core: THREE.Mesh;
  ring: THREE.Mesh;
  sparks: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3 }>;
  age: number;
  duration: number;
  scale: number;
}

interface TrailPuff {
  sprite: THREE.Sprite;
  age: number;
  maxAge: number;
  startScale: number;
}

export interface EntityFactory {
  createHazard: (id: number, kind: HazardKind, startZ: number, sector: number) => TrenchHazard;
  createEnemy: (id: number, kind: EnemyKind, startZ: number, sector: number) => EnemyUnit;
  createBoss: (id: number, sector: number) => DreadnoughtBoss;
  createBossSweep: (y: number, isHigh: boolean) => BossLaserSweep;
  createPlayerBolt: (origin: THREE.Vector3, dir: THREE.Vector3, targetId: number | null) => PlayerBolt;
  createHomingMissile: (
    origin: THREE.Vector3,
    launchVel: THREE.Vector3,
    targetId: number | null,
    damage: number,
  ) => HomingMissile;
  createEnemyBolt: (origin: THREE.Vector3, targetPos: THREE.Vector3, speed: number) => EnemyBolt;
  spawnExplosion: (pos: THREE.Vector3, scale?: number, cyanTint?: boolean) => void;
  spawnMissilePuff: (pos: THREE.Vector3, gold?: boolean) => void;
  updateEffects: (dt: number) => void;
  clearEffects: () => void;
  effectsGroup: THREE.Group;
  dispose: () => void;
}

function makeAsteroidRockGeometry(seed: number, radius: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 1);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = v.clone().normalize();
    const d = 1 + 0.24 * Math.sin(n.x * 4.2 + seed) * Math.cos(n.y * 3.9 - seed);
    v.multiplyScalar(d);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createEntityFactory(textures: StarWattTextures): EntityFactory {
  const effectsGroup = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Shared materials
  const girderMetalMat = new THREE.MeshStandardMaterial({
    color: 0x2c394a,
    map: textures.hullMap,
    metalness: 0.82,
    roughness: 0.34,
  });
  const warningAmberMat = new THREE.MeshStandardMaterial({
    color: 0xffd27d,
    emissive: 0xff9914,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });
  const hazardLaserMat = new THREE.MeshBasicMaterial({
    color: 0xff3b30,
    transparent: true,
    opacity: 0.92,
  });
  const hazardLaserGlowMat = new THREE.MeshBasicMaterial({
    color: 0xff6b4a,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const safeHintCyanMat = new THREE.MeshBasicMaterial({
    color: 0x38e8ff,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const asteroidHazardMat = new THREE.MeshStandardMaterial({
    color: 0x7b8896,
    map: textures.asteroidMap,
    roughness: 0.85,
    metalness: 0.15,
  });
  const enemySteelMat = new THREE.MeshStandardMaterial({
    color: 0x38485c,
    metalness: 0.8,
    roughness: 0.3,
  });
  const enemyAccentMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.85,
    roughness: 0.25,
  });
  const bossHullMat = new THREE.MeshStandardMaterial({
    color: 0x273547,
    map: textures.hullMap,
    metalness: 0.84,
    roughness: 0.32,
  });
  const playerBoltMat = new THREE.MeshBasicMaterial({
    color: 0x7ef9ff,
  });
  const playerBoltHaloMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const enemyBoltMat = new THREE.MeshBasicMaterial({
    color: 0xff5a2b,
  });
  const missileBodyMat = new THREE.MeshBasicMaterial({
    color: 0xfff3b0,
  });
  const missileHaloMat = new THREE.MeshBasicMaterial({
    color: 0x38e8ff,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  disposables.push(
    girderMetalMat,
    warningAmberMat,
    hazardLaserMat,
    hazardLaserGlowMat,
    safeHintCyanMat,
    asteroidHazardMat,
    enemySteelMat,
    enemyAccentMat,
    bossHullMat,
    playerBoltMat,
    playerBoltHaloMat,
    enemyBoltMat,
    missileBodyMat,
    missileHaloMat,
  );

  // Shared geometries
  const fullBeamGeo = new THREE.BoxGeometry(TRENCH_WIDTH - 2.6, 1.35, 1.8);
  const girderStrutGeo = new THREE.BoxGeometry(0.45, 4.2, 0.75);
  const laserBarGeo = new THREE.CylinderGeometry(0.11, 0.11, TRENCH_WIDTH - 2.8, 8);
  laserBarGeo.rotateZ(Math.PI * 0.5);
  const laserGlowGeo = new THREE.CylinderGeometry(0.32, 0.32, TRENCH_WIDTH - 2.8, 8);
  laserGlowGeo.rotateZ(Math.PI * 0.5);
  const emitterPodGeo = new THREE.BoxGeometry(1.1, 2.4, 1.4);
  const safeRailGeo = new THREE.BoxGeometry(TRENCH_WIDTH - 6.0, 0.1, 0.28);
  const asteroidGeo = makeAsteroidRockGeometry(3.1, 1.85);

  const playerBoltGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.8, 6);
  playerBoltGeo.rotateX(Math.PI * 0.5);
  const playerBoltHaloGeo = new THREE.CylinderGeometry(0.22, 0.22, 3.1, 6);
  playerBoltHaloGeo.rotateX(Math.PI * 0.5);

  const enemyBoltGeo = new THREE.CylinderGeometry(0.14, 0.14, 2.6, 6);
  enemyBoltGeo.rotateX(Math.PI * 0.5);

  const missileConeGeo = new THREE.ConeGeometry(0.2, 1.35, 8);
  missileConeGeo.rotateX(Math.PI * 0.5);
  const missileGlowGeo = new THREE.SphereGeometry(0.36, 8, 8);

  // Shared hazard accent geometries
  const beaconBoxGeo = new THREE.BoxGeometry(1.4, 0.28, 0.5);
  const emitterCapGeo = new THREE.BoxGeometry(0.4, 2.2, 0.5);
  const asteroidWarnRingGeo = new THREE.TorusGeometry(2.65, 0.08, 8, 24);

  // Shared enemy geometries
  const heavyHullGeo = new THREE.OctahedronGeometry(1.15, 1);
  const heavyEyeGeo = new THREE.SphereGeometry(0.54, 14, 12);
  const heavyRingGeo = new THREE.TorusGeometry(0.74, 0.12, 8, 18);
  const heavyBoomGeo = new THREE.BoxGeometry(2.1, 0.24, 0.75);
  const heavyPodGeo = new THREE.CylinderGeometry(0.32, 0.38, 1.5, 10);
  heavyPodGeo.rotateX(Math.PI * 0.5);
  const heavyPodGlowGeo = new THREE.SphereGeometry(0.22, 8, 8);

  const intHullGeo = new THREE.OctahedronGeometry(0.85, 0);
  const intEyeGeo = new THREE.SphereGeometry(0.36, 12, 10);
  const intWingGeo = new THREE.BoxGeometry(1.75, 0.14, 0.9);
  const intFinGeo = new THREE.BoxGeometry(0.14, 0.78, 0.55);

  // Shared Dreadnought Boss geometries
  const bossChassisGeo = new THREE.BoxGeometry(8.4, 3.6, 5.2);
  const bossBridgeGeo = new THREE.BoxGeometry(4.6, 1.8, 3.8);
  const bossWingArmGeo = new THREE.BoxGeometry(4.2, 1.2, 3.4);
  const bossArmorPlateGeo = new THREE.BoxGeometry(1.4, 3.2, 3.8);
  const bossCoreGeo = new THREE.SphereGeometry(1.55, 18, 14);
  const bossCoreRingGeo = new THREE.TorusGeometry(2.05, 0.24, 10, 28);
  const bossTractorGeo = new THREE.ConeGeometry(7.2, 42, 16, 1, true);
  bossTractorGeo.rotateX(-Math.PI * 0.5);
  bossTractorGeo.translate(0, 0, 21);
  const bossPodCasingGeo = new THREE.CylinderGeometry(0.92, 1.05, 1.5, 10);
  bossPodCasingGeo.rotateX(Math.PI * 0.5);
  const bossPodOrbGeo = new THREE.SphereGeometry(0.76, 12, 10);

  const explosionCoreGeo = new THREE.SphereGeometry(1.0, 14, 10);
  const explosionRingGeo = new THREE.RingGeometry(0.65, 1.15, 24);
  const sparkGeo = new THREE.BoxGeometry(0.16, 0.16, 0.75);

  disposables.push(
    fullBeamGeo,
    girderStrutGeo,
    laserBarGeo,
    laserGlowGeo,
    emitterPodGeo,
    safeRailGeo,
    asteroidGeo,
    playerBoltGeo,
    playerBoltHaloGeo,
    enemyBoltGeo,
    missileConeGeo,
    missileGlowGeo,
    beaconBoxGeo,
    emitterCapGeo,
    asteroidWarnRingGeo,
    heavyHullGeo,
    heavyEyeGeo,
    heavyRingGeo,
    heavyBoomGeo,
    heavyPodGeo,
    heavyPodGlowGeo,
    intHullGeo,
    intEyeGeo,
    intWingGeo,
    intFinGeo,
    bossChassisGeo,
    bossBridgeGeo,
    bossWingArmGeo,
    bossArmorPlateGeo,
    bossCoreGeo,
    bossCoreRingGeo,
    bossTractorGeo,
    bossPodCasingGeo,
    bossPodOrbGeo,
    explosionCoreGeo,
    explosionRingGeo,
    sparkGeo,
  );

  // Active transient visual effects
  const explosions: ExplosionEffect[] = [];
  const trailPuffs: TrailPuff[] = [];

  // Dynamic explosion point light
  const flashLight = new THREE.PointLight(0xff8c1a, 0, 36, 1.5);
  effectsGroup.add(flashLight);

  function createHazard(id: number, kind: HazardKind, startZ: number, _sector: number): TrenchHazard {
    const group = new THREE.Group();
    group.position.z = startZ;

    let safeMinY = 0;
    let safeMaxY = 12;
    let xCenter: number | null = null;
    let xHalfWidth = TRENCH_WIDTH;
    let warningLabel = '';
    let directionHint: 'up' | 'down' | 'mid' = 'mid';

    if (kind === 'overhead-girder') {
      // Blocks upper half (y >= 5.2) — rider must ease off watts to dive under!
      safeMinY = 0.6;
      safeMaxY = 5.05;
      warningLabel = '▼ POUTRE HAUTE — BAISSE LES WATTS';
      directionHint = 'down';

      const mainBeam = new THREE.Mesh(fullBeamGeo, girderMetalMat);
      mainBeam.position.set(0, 6.2, 0);
      group.add(mainBeam);

      const upperBeam = new THREE.Mesh(fullBeamGeo, girderMetalMat);
      upperBeam.position.set(0, 9.6, 0);
      group.add(upperBeam);

      for (const sx of [-6.5, -2.2, 2.2, 6.5]) {
        const strut = new THREE.Mesh(girderStrutGeo, girderMetalMat);
        strut.position.set(sx, 7.9, 0);
        strut.rotation.z = sx > 0 ? 0.25 : -0.25;
        group.add(strut);
      }

      // Glowing red bottom tripwire + amber caution lights
      const laser = new THREE.Mesh(laserBarGeo, hazardLaserMat);
      laser.position.set(0, 5.25, 0);
      group.add(laser);

      const laserGlow = new THREE.Mesh(laserGlowGeo, hazardLaserGlowMat);
      laserGlow.position.set(0, 5.25, 0);
      group.add(laserGlow);

      for (const wx of [-7.5, 0, 7.5]) {
        const beacon = new THREE.Mesh(beaconBoxGeo, warningAmberMat);
        beacon.position.set(wx, 5.65, 0.9);
        group.add(beacon);
      }

      // Subtle safe lower lane guide bar
      const safeBar = new THREE.Mesh(safeRailGeo, safeHintCyanMat);
      safeBar.position.set(0, 2.6, 0);
      group.add(safeBar);
    } else if (kind === 'lower-barrier') {
      // Blocks lower half (y <= 4.7) — rider must push watts to climb over!
      safeMinY = 4.9;
      safeMaxY = 10.5;
      warningLabel = '▲ BARRIÈRE BASSE — POUSSE LES WATTS';
      directionHint = 'up';

      for (const side of [-1, 1]) {
        const pod = new THREE.Mesh(emitterPodGeo, girderMetalMat);
        pod.position.set(side * (TRENCH_WIDTH * 0.5 - 1.35), 2.8, 0);
        group.add(pod);

        const cap = new THREE.Mesh(emitterCapGeo, warningAmberMat);
        cap.position.set(side * (TRENCH_WIDTH * 0.5 - 1.95), 2.8, 0.4);
        group.add(cap);
      }

      for (const ly of [1.65, 3.05, 4.45]) {
        const bar = new THREE.Mesh(laserBarGeo, hazardLaserMat);
        bar.position.set(0, ly, 0);
        group.add(bar);

        const glow = new THREE.Mesh(laserGlowGeo, hazardLaserGlowMat);
        glow.position.set(0, ly, 0);
        group.add(glow);
      }

      // Subtle safe upper lane guide bar
      const safeBar = new THREE.Mesh(safeRailGeo, safeHintCyanMat);
      safeBar.position.set(0, 6.9, 0);
      group.add(safeBar);
    } else if (kind === 'mid-gate') {
      // Blocks top (>= 7.1) & bottom (<= 2.95) — hold steady mid Tempo corridor!
      safeMinY = 3.0;
      safeMaxY = 7.05;
      warningLabel = '◆ COULOIR CENTRAL — TEMPO STABLE';
      directionHint = 'mid';

      const topBeam = new THREE.Mesh(fullBeamGeo, girderMetalMat);
      topBeam.position.set(0, 8.2, 0);
      group.add(topBeam);

      for (const ly of [7.25, 2.75, 1.55]) {
        const bar = new THREE.Mesh(laserBarGeo, hazardLaserMat);
        bar.position.set(0, ly, 0);
        group.add(bar);
        const glow = new THREE.Mesh(laserGlowGeo, hazardLaserGlowMat);
        glow.position.set(0, ly, 0);
        group.add(glow);
      }

      const safeTop = new THREE.Mesh(safeRailGeo, safeHintCyanMat);
      safeTop.position.set(0, 5.05, 0);
      group.add(safeTop);
    } else {
      // Drifting Asteroid Hazard entering at upper or lower band
      const highRock = id % 2 === 0;
      const rockY = highRock ? 6.8 : 2.9;
      safeMinY = highRock ? 0.8 : 5.1;
      safeMaxY = highRock ? 4.75 : 10.2;
      xCenter = 0;
      xHalfWidth = 5.4;
      warningLabel = highRock
        ? '▼ ASTÉROÏDE HAUT — BAISSE LES WATTS'
        : '▲ ASTÉROÏDE BAS — POUSSE LES WATTS';
      directionHint = highRock ? 'down' : 'up';

      const rock = new THREE.Mesh(asteroidGeo, asteroidHazardMat);
      rock.scale.set(1.55, 1.05, 1.25);
      rock.position.set(0, rockY, 0);
      rock.name = 'asteroidRock';
      group.add(rock);

      // Warning laser ring around asteroid silhouette
      const warnRing = new THREE.Mesh(asteroidWarnRingGeo, warningAmberMat);
      warnRing.position.set(0, rockY, 0);
      group.add(warnRing);
    }

    return {
      id,
      kind,
      mesh: group,
      z: startZ,
      safeMinY,
      safeMaxY,
      xCenter,
      xHalfWidth,
      hitApplied: false,
      evaded: false,
      warningLabel,
      directionHint,
    };
  }

  function createEnemy(id: number, kind: EnemyKind, startZ: number, sector: number): EnemyUnit {
    const group = new THREE.Group();
    const isHeavy = kind === 'twin-turret';

    const coreMat = new THREE.MeshStandardMaterial({
      color: isHeavy ? 0xffd166 : 0xff7744,
      emissive: isHeavy ? PALETTE.enemyCoreOrange : PALETTE.enemyCoreRed,
      emissiveIntensity: 2.3,
      roughness: 0.15,
    });

    if (isHeavy) {
      // Twin-Wing Heavy Drone matching starwatt.jpg amber-locked cruiser drone
      const hull = new THREE.Mesh(heavyHullGeo, enemySteelMat);
      hull.scale.set(1.35, 0.78, 1.1);
      group.add(hull);

      const coreEye = new THREE.Mesh(heavyEyeGeo, coreMat);
      coreEye.position.set(0, 0, 0.92);
      group.add(coreEye);

      const ring = new THREE.Mesh(heavyRingGeo, enemyAccentMat);
      ring.position.set(0, 0, 0.76);
      group.add(ring);

      for (const side of [-1, 1]) {
        const boom = new THREE.Mesh(heavyBoomGeo, enemySteelMat);
        boom.position.set(side * 1.85, 0.1, 0);
        boom.rotation.z = side * 0.12;
        group.add(boom);

        const pod = new THREE.Mesh(heavyPodGeo, enemyAccentMat);
        pod.position.set(side * 2.75, 0.2, 0.1);
        group.add(pod);

        const podGlow = new THREE.Mesh(heavyPodGlowGeo, coreMat);
        podGlow.position.set(side * 2.75, 0.2, 0.85);
        group.add(podGlow);
      }
    } else {
      // Sleek Winged Interceptor Drone matching starwatt.jpg
      const coreHull = new THREE.Mesh(intHullGeo, enemySteelMat);
      coreHull.scale.set(1.15, 0.8, 1.35);
      group.add(coreHull);

      const eye = new THREE.Mesh(intEyeGeo, coreMat);
      eye.position.set(0, 0, 0.75);
      group.add(eye);

      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(intWingGeo, enemySteelMat);
        wing.position.set(side * 1.32, 0.06, -0.05);
        wing.rotation.z = side * -0.18;
        wing.rotation.y = side * 0.24;
        group.add(wing);

        const fin = new THREE.Mesh(intFinGeo, enemyAccentMat);
        fin.position.set(side * 2.05, 0.22, -0.12);
        fin.rotation.z = side * 0.22;
        group.add(fin);
      }
    }

    const laneX = ((id * 53) % 13) - 6.2;
    const laneY = 2.6 + ((id * 37) % 52) * 0.1;
    const holdZ = -34 - ((id * 29) % 24);

    group.position.set(laneX, laneY, startZ);

    const baseHp = isHeavy ? 72 + sector * 14 : 32 + sector * 6;
    return {
      id,
      kind,
      mesh: group,
      coreMat,
      position: group.position,
      baseX: laneX,
      baseY: laneY,
      holdZ,
      phase: id * 1.37,
      age: 0,
      maxAge: isHeavy ? 14 : 11,
      hp: baseHp,
      maxHp: baseHp,
      fireCooldown: 1.6 + (id % 3) * 0.7,
      hitFlash: 0,
      scoreValue: isHeavy ? 380 : 180,
      radius: isHeavy ? 2.4 : 1.75,
    };
  }

  function createBoss(id: number, sector: number): DreadnoughtBoss {
    const group = new THREE.Group();

    // Central armored superstructure
    const mainChassis = new THREE.Mesh(bossChassisGeo, bossHullMat);
    group.add(mainChassis);

    const upperBridge = new THREE.Mesh(bossBridgeGeo, enemyAccentMat);
    upperBridge.position.set(0, 2.35, -0.4);
    group.add(upperBridge);

    // Armored sweeping prow wings
    for (const side of [-1, 1]) {
      const wingArm = new THREE.Mesh(bossWingArmGeo, bossHullMat);
      wingArm.position.set(side * 5.6, -0.2, 0.5);
      wingArm.rotation.z = side * -0.22;
      group.add(wingArm);

      const armorPlate = new THREE.Mesh(bossArmorPlateGeo, enemyAccentMat);
      armorPlate.position.set(side * 7.2, -0.4, 0.9);
      group.add(armorPlate);
    }

    // Glowing Orbital Reactor Core
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xff8a5b,
      emissive: 0xff3b2f,
      emissiveIntensity: 2.4,
      roughness: 0.15,
    });
    const coreMesh = new THREE.Mesh(bossCoreGeo, coreMat);
    coreMesh.position.set(0, 0, 2.45);
    group.add(coreMesh);

    const coreRing = new THREE.Mesh(bossCoreRingGeo, enemyAccentMat);
    coreRing.position.set(0, 0, 2.4);
    group.add(coreRing);

    // Subtle crimson FTMS Tractor Gravity Well beam cone projecting toward the player
    const tractorBeamMat = new THREE.MeshBasicMaterial({
      color: 0xff4b3a,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const tractorBeam = new THREE.Mesh(bossTractorGeo, tractorBeamMat);
    tractorBeam.position.set(0, 0, 2.2);
    group.add(tractorBeam);

    // 3 Destructible Shield Generator Pods (Left Wing, Dorsal Crown, Right Wing)
    const podOffsets = [
      new THREE.Vector3(-5.8, -0.35, 2.15),
      new THREE.Vector3(0, 3.15, 1.35),
      new THREE.Vector3(5.8, -0.35, 2.15),
    ];

    const generators: BossGeneratorPod[] = podOffsets.map((offset, idx) => {
      const podGroup = new THREE.Group();
      podGroup.position.copy(offset);

      const podMat = new THREE.MeshStandardMaterial({
        color: 0xffe082,
        emissive: 0xff9f1c,
        emissiveIntensity: 2.2,
        roughness: 0.18,
      });

      const casing = new THREE.Mesh(bossPodCasingGeo, enemySteelMat);
      podGroup.add(casing);

      const orb = new THREE.Mesh(bossPodOrbGeo, podMat);
      orb.position.z = 0.58;
      podGroup.add(orb);

      group.add(podGroup);

      const podHp = 85 + sector * 22;
      return {
        id: id * 10 + idx + 1,
        index: idx,
        mesh: podGroup,
        coreMat: podMat,
        localOffset: offset.clone(),
        worldPos: new THREE.Vector3(),
        hp: podHp,
        maxHp: podHp,
        alive: true,
        hitFlash: 0,
      };
    });

    group.position.set(0, 5.4, -145);

    const coreHp = 260 + sector * 65;
    return {
      id,
      sector,
      mesh: group,
      coreMesh,
      coreMat,
      tractorBeamMat,
      position: group.position,
      hp: coreHp,
      maxHp: coreHp,
      generators,
      sweepCooldown: 3.4,
      activeSweep: null,
      hitFlash: 0,
      age: 0,
      enterProgress: 0,
    };
  }

  function createBossSweep(y: number, isHigh: boolean): BossLaserSweep {
    const group = new THREE.Group();
    const core = new THREE.Mesh(laserBarGeo, hazardLaserMat);
    const glow = new THREE.Mesh(laserGlowGeo, hazardLaserGlowMat);
    glow.scale.set(1, 2.2, 2.2);
    group.add(core, glow);

    const guide = new THREE.Mesh(safeRailGeo, safeHintCyanMat);
    guide.position.set(0, isHigh ? -3.4 : 3.4, 0);
    group.add(guide);

    group.position.set(0, y, -44);

    return {
      mesh: group,
      y,
      z: -44,
      telegraphTimer: 1.15,
      active: true,
      hitApplied: false,
      isHigh,
    };
  }

  function createPlayerBolt(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    targetId: number | null,
  ): PlayerBolt {
    const bolt = new THREE.Mesh(playerBoltGeo, playerBoltMat);
    const halo = new THREE.Mesh(playerBoltHaloGeo, playerBoltHaloMat);
    bolt.add(halo);
    bolt.position.copy(origin);

    const vel = dir.clone().normalize().multiplyScalar(135);
    return {
      mesh: bolt,
      position: bolt.position,
      velocity: vel,
      targetId,
      damage: 14,
      life: 1.5,
    };
  }

  function createHomingMissile(
    origin: THREE.Vector3,
    launchVel: THREE.Vector3,
    targetId: number | null,
    damage: number,
  ): HomingMissile {
    const group = new THREE.Group();
    const cone = new THREE.Mesh(missileConeGeo, missileBodyMat);
    const halo = new THREE.Mesh(missileGlowGeo, missileHaloMat);
    halo.position.z = -0.48;
    group.add(cone, halo);
    group.position.copy(origin);

    return {
      mesh: group,
      position: group.position,
      velocity: launchVel.clone(),
      targetId,
      age: 0,
      maxAge: 2.7,
      damage,
      trailTimer: 0,
    };
  }

  function createEnemyBolt(origin: THREE.Vector3, targetPos: THREE.Vector3, speed: number): EnemyBolt {
    const mesh = new THREE.Mesh(enemyBoltGeo, enemyBoltMat);
    mesh.position.copy(origin);
    const dir = targetPos.clone().sub(origin).normalize();
    return {
      mesh,
      position: mesh.position,
      velocity: dir.multiplyScalar(speed),
      life: 3.2,
      deflected: false,
    };
  }

  function spawnExplosion(pos: THREE.Vector3, scale = 1.0, cyanTint = false): void {
    const group = new THREE.Group();
    group.position.copy(pos);

    const coreMat = new THREE.MeshBasicMaterial({
      color: cyanTint ? 0x9df9ff : 0xfff3c4,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: cyanTint ? 0x38e8ff : 0xff8c1a,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const sparkMat = new THREE.MeshBasicMaterial({
      color: cyanTint ? 0x67e8f9 : 0xffaa33,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const core = new THREE.Mesh(explosionCoreGeo, coreMat);
    const ring = new THREE.Mesh(explosionRingGeo, ringMat);
    group.add(core, ring);

    const sparks: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3 }> = [];
    const sparkCount = scale > 1.5 ? 14 : 9;
    for (let i = 0; i < sparkCount; i++) {
      const m = new THREE.Mesh(sparkGeo, sparkMat);
      const theta = (i / sparkCount) * Math.PI * 2 + (i % 3) * 0.25;
      const phi = ((i * 37) % 100) * 0.02 - 1.0;
      const spd = (9 + (i % 4) * 4.5) * scale;
      const vel = new THREE.Vector3(
        Math.cos(theta) * Math.sqrt(Math.max(0.1, 1 - phi * phi)) * spd,
        phi * spd,
        Math.sin(theta) * Math.sqrt(Math.max(0.1, 1 - phi * phi)) * spd,
      );
      m.lookAt(vel);
      group.add(m);
      sparks.push({ mesh: m, vel });
    }

    effectsGroup.add(group);
    explosions.push({
      group,
      core,
      ring,
      sparks,
      age: 0,
      duration: scale > 1.5 ? 0.95 : 0.62,
      scale,
    });

    flashLight.position.copy(pos);
    flashLight.color.setHex(cyanTint ? 0x38e8ff : 0xff8c1a);
    flashLight.intensity = 22 * Math.min(2.2, scale);
  }

  function spawnMissilePuff(pos: THREE.Vector3, gold = false): void {
    if (trailPuffs.length > 90) return;
    const mat = new THREE.SpriteMaterial({
      map: textures.glowSprite,
      color: gold ? 0xffd166 : 0x67e8f9,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos);
    const startScale = gold ? 1.15 : 0.9;
    sprite.scale.set(startScale, startScale, 1);
    effectsGroup.add(sprite);
    trailPuffs.push({
      sprite,
      age: 0,
      maxAge: 0.36,
      startScale,
    });
  }

  function updateEffects(dt: number): void {
    flashLight.intensity = Math.max(0, flashLight.intensity - dt * 52);

    for (let i = explosions.length - 1; i >= 0; i--) {
      const ex = explosions[i];
      ex.age += dt;
      const t = ex.age / ex.duration;
      if (t >= 1) {
        effectsGroup.remove(ex.group);
        (ex.core.material as THREE.Material).dispose();
        (ex.ring.material as THREE.Material).dispose();
        if (ex.sparks.length > 0) {
          (ex.sparks[0].mesh.material as THREE.Material).dispose();
        }
        explosions.splice(i, 1);
        continue;
      }

      const easeOut = 1 - Math.pow(1 - t, 3);
      ex.core.scale.setScalar((0.5 + easeOut * 2.25) * ex.scale);
      (ex.core.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t * 1.15);

      ex.ring.scale.setScalar((0.6 + easeOut * 4.2) * ex.scale);
      (ex.ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 * (1 - t));

      for (const sp of ex.sparks) {
        sp.mesh.position.addScaledVector(sp.vel, dt);
        sp.vel.multiplyScalar(Math.max(0, 1 - dt * 2.4));
        (sp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
      }
    }

    for (let i = trailPuffs.length - 1; i >= 0; i--) {
      const pf = trailPuffs[i];
      pf.age += dt;
      const t = pf.age / pf.maxAge;
      if (t >= 1) {
        effectsGroup.remove(pf.sprite);
        pf.sprite.material.dispose();
        trailPuffs.splice(i, 1);
        continue;
      }
      const s = pf.startScale * (1 + t * 0.9);
      pf.sprite.scale.set(s, s, 1);
      pf.sprite.material.opacity = (1 - t) * 0.72;
    }
  }

  function clearEffects(): void {
    for (const ex of explosions) {
      effectsGroup.remove(ex.group);
      (ex.core.material as THREE.Material).dispose();
      (ex.ring.material as THREE.Material).dispose();
      if (ex.sparks.length > 0) {
        (ex.sparks[0].mesh.material as THREE.Material).dispose();
      }
    }
    explosions.length = 0;

    for (const pf of trailPuffs) {
      effectsGroup.remove(pf.sprite);
      pf.sprite.material.dispose();
    }
    trailPuffs.length = 0;
    flashLight.intensity = 0;
  }

  return {
    createHazard,
    createEnemy,
    createBoss,
    createBossSweep,
    createPlayerBolt,
    createHomingMissile,
    createEnemyBolt,
    spawnExplosion,
    spawnMissilePuff,
    updateEffects,
    clearEffects,
    effectsGroup,
    dispose() {
      clearEffects();
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
