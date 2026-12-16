import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { GameBridge, MountedGame } from '../../core/types';
import {
  ALTITUDE_FTP_MAX,
  ALTITUDE_FTP_MIN,
  BARREL_ROLL_DURATION,
  BOSS_INTERVAL_SEC,
  LOCK_CADENCE_MIN_RPM,
  LOCK_CADENCE_OPT_MAX,
  LOCK_CADENCE_OPT_MIN,
  MAX_LOCK_TARGETS,
  MISSILE_CHARGE_LOCK_BONUS,
  MISSILE_CHARGE_RATE_BASE,
  PALETTE,
  SHIELD_RECHARGE_DELAY,
  SHIP_MAX_Y,
  SHIP_MIN_Y,
  SHIP_Z,
  SPRINT_FTP_TRIGGER,
} from './constants';
import {
  createEntityFactory,
  type DreadnoughtBoss,
  type EnemyBolt,
  type EnemyUnit,
  type HazardKind,
  type HomingMissile,
  type LockTargetInfo,
  type PlayerBolt,
  type TrenchHazard,
} from './entities';
import { createStarWattEnvironment } from './environment';
import { createStarWattHud, type ProjectedLockReticle } from './hud';
import { createStarfighter } from './starfighter';
import { createStarWattTextures } from './textures';

function mapFtpToTargetY(ftpRatio: number, isPedaling: boolean): number {
  if (!isPedaling && ftpRatio < 0.08) {
    return SHIP_MIN_Y + 0.9;
  }
  const t = THREE.MathUtils.clamp(
    (ftpRatio - ALTITUDE_FTP_MIN) / (ALTITUDE_FTP_MAX - ALTITUDE_FTP_MIN),
    0,
    1,
  );
  return THREE.MathUtils.lerp(SHIP_MIN_Y, SHIP_MAX_Y, t);
}

function normAltitude(y: number): number {
  return THREE.MathUtils.clamp((y - SHIP_MIN_Y) / (SHIP_MAX_Y - SHIP_MIN_Y), 0, 1);
}

export function mountStarWatt(container: HTMLElement, bridge: GameBridge): MountedGame {
  // Ensure clean container sizing
  container.style.position = 'relative';
  container.style.overflow = 'hidden';

  const initialWidth = Math.max(1, container.clientWidth);
  const initialHeight = Math.max(1, container.clientHeight);

  // --- 1. Three.js Renderer, Scene, Camera, Half-Res UnrealBloom Composer ---
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(initialWidth, initialHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.bgDeep);
  scene.fog = new THREE.FogExp2(PALETTE.fogColor, 0.0052);

  const camera = new THREE.PerspectiveCamera(62, initialWidth / initialHeight, 0.3, 420);
  camera.position.set(0, 5.2, 11.4);

  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(initialWidth * 0.5)), Math.max(1, Math.floor(initialHeight * 0.5))),
    0.46,
    0.35,
    0.8,
  );
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  // --- 2. Core World Subsystems ---
  const textures = createStarWattTextures();
  const env = createStarWattEnvironment(textures);
  scene.add(env.group);

  const starfighter = createStarfighter(textures);
  scene.add(starfighter.root);

  const factory = createEntityFactory(textures);
  const dynamicGroup = new THREE.Group();
  scene.add(dynamicGroup);
  scene.add(factory.effectsGroup);

  const hud = createStarWattHud(container);

  // --- 3. Mutable Gameplay State ---
  let nextId = 1;
  let elapsed = 0;
  let sector = 1;
  let sectorFlightTime = 0;
  let score = 0;
  let combo = 1;
  let maxCombo = 1;
  let kills = 0;
  let lastReportedScore = -1;
  let scoreReportTimer = 0;

  let shipX = 0;
  let shipY = 4.6;
  let shipVx = 0;
  let shipVy = 0;

  let shield = 100;
  let sinceLastHit = 10;
  let invulnTimer = 0;
  let shieldRebootTimer = 0;

  let missileCharge = 0.62; // Start partway charged so riders get an exciting early salvo!
  let missileReadyNotified = false;
  let barrelRollTimer = 0;

  let fireCooldown = 0;
  let muzzleFlashTimer = 0;
  let hitFlashTimer = 0;
  let damageVignette = 0;
  let boostVignette = 0;
  let shakeIntensity = 0;

  let calloutText: string | null = null;
  let calloutTone: 'cyan' | 'gold' | 'red' = 'cyan';
  let calloutTimer = 0;

  let hazardSpawnTimer = 3.2;
  let enemySpawnTimer = 1.6;
  let hazardPatternIndex = 0;

  let appliedGrade = 0;
  let lastSentGrade = -99;
  let gradeSendTimer = 0;
  let bossAtmosphere = 0;

  const hazards: TrenchHazard[] = [];
  const enemies: EnemyUnit[] = [];
  const playerBolts: PlayerBolt[] = [];
  const missiles: HomingMissile[] = [];
  const enemyBolts: EnemyBolt[] = [];
  let boss: DreadnoughtBoss | null = null;

  const lockedTargets: LockTargetInfo[] = [];
  const projectedReticles: ProjectedLockReticle[] = [];

  const tempVec = new THREE.Vector3();
  const tempDir = new THREE.Vector3();
  const tempLook = new THREE.Vector3();

  function showCallout(text: string, tone: 'cyan' | 'gold' | 'red', duration = 1.7): void {
    calloutText = text;
    calloutTone = tone;
    calloutTimer = duration;
  }

  function clearDynamicEntities(): void {
    for (const h of hazards) dynamicGroup.remove(h.mesh);
    hazards.length = 0;

    for (const e of enemies) {
      dynamicGroup.remove(e.mesh);
      e.coreMat.dispose();
    }
    enemies.length = 0;

    for (const b of playerBolts) dynamicGroup.remove(b.mesh);
    playerBolts.length = 0;

    for (const m of missiles) dynamicGroup.remove(m.mesh);
    missiles.length = 0;

    for (const eb of enemyBolts) dynamicGroup.remove(eb.mesh);
    enemyBolts.length = 0;

    if (boss) {
      if (boss.activeSweep) {
        dynamicGroup.remove(boss.activeSweep.mesh);
      }
      dynamicGroup.remove(boss.mesh);
      boss.coreMat.dispose();
      boss.tractorBeamMat.dispose();
      for (const pod of boss.generators) pod.coreMat.dispose();
      boss = null;
    }

    factory.clearEffects();
  }

  function resetGameState(): void {
    clearDynamicEntities();
    nextId = 1;
    elapsed = 0;
    sector = 1;
    sectorFlightTime = 0;
    score = 0;
    combo = 1;
    maxCombo = 1;
    kills = 0;
    lastReportedScore = -1;
    scoreReportTimer = 0;

    shipX = 0;
    shipY = 4.6;
    shipVx = 0;
    shipVy = 0;

    shield = 100;
    sinceLastHit = 10;
    invulnTimer = 0;
    shieldRebootTimer = 0;

    missileCharge = 0.65;
    missileReadyNotified = false;
    barrelRollTimer = 0;

    fireCooldown = 0;
    muzzleFlashTimer = 0;
    hitFlashTimer = 0;
    damageVignette = 0;
    boostVignette = 0;
    shakeIntensity = 0;

    hazardSpawnTimer = 3.2;
    enemySpawnTimer = 3.2;
    hazardPatternIndex = 0;
    bossAtmosphere = 0;
    appliedGrade = 0;
    lastSentGrade = -99;
    bridge.setGrade(0, 0);

    // Immediate opening patrol ahead in trench for instant Star Fox engagement
    const scoutA = factory.createEnemy(nextId++, 'interceptor', -64, sector);
    scoutA.baseX = -3.8;
    scoutA.baseY = 5.8;
    scoutA.holdZ = -38;
    scoutA.position.set(scoutA.baseX, scoutA.baseY, -64);
    dynamicGroup.add(scoutA.mesh);
    enemies.push(scoutA);

    const scoutB = factory.createEnemy(nextId++, 'twin-turret', -82, sector);
    scoutB.baseX = 3.6;
    scoutB.baseY = 4.6;
    scoutB.holdZ = -48;
    scoutB.position.set(scoutB.baseX, scoutB.baseY, -82);
    dynamicGroup.add(scoutB.mesh);
    enemies.push(scoutB);

    showCallout('SECTOR 01 · ENGAGE TRENCH RUN', 'cyan', 2.2);
  }

  function applyDamage(amount: number, reason: string): void {
    if (invulnTimer > 0 || barrelRollTimer > 0 || shieldRebootTimer > 0) return;

    shield = Math.max(0, shield - amount);
    sinceLastHit = 0;
    invulnTimer = 1.1;
    hitFlashTimer = 0.45;
    damageVignette = 0.92;
    shakeIntensity = Math.max(shakeIntensity, 0.72);
    combo = 1;
    bridge.audio.playImpact();

    if (shield <= 0) {
      shieldRebootTimer = 1.6;
      score = Math.max(0, score - 150);
      showCallout('BOUCLIER HS · REDÉMARRAGE AUTO...', 'red', 1.8);
    } else {
      showCallout(reason, 'red', 1.2);
    }
  }

  function addKillScore(basePoints: number, label?: string): void {
    kills += 1;
    combo = Math.min(20, combo + 1);
    maxCombo = Math.max(maxCombo, combo);
    score += basePoints * (1 + (combo - 1) * 0.15);
    if (label) {
      showCallout(label, 'gold', 1.3);
    }
  }

  function findTargetPositionById(targetId: number | null): THREE.Vector3 | null {
    if (targetId === null) return null;
    for (const e of enemies) {
      if (e.id === targetId) return e.position;
    }
    if (boss) {
      if (boss.id === targetId) {
        return tempVec.set(boss.position.x, boss.position.y, boss.position.z + 2.4);
      }
      for (const pod of boss.generators) {
        if (pod.alive && pod.id === targetId) {
          return pod.worldPos;
        }
      }
    }
    return null;
  }

  function collectLockTargets(cadenceLocked: boolean): void {
    lockedTargets.length = 0;
    if (!cadenceLocked) return;

    const candidates: Array<{ info: LockTargetInfo; distSq: number }> = [];

    // Boss targets take priority when Dreadnought is in engagement range
    if (boss && boss.position.z > -95) {
      const alivePods = boss.generators.filter((p) => p.alive);
      if (alivePods.length > 0) {
        for (const pod of alivePods) {
          candidates.push({
            info: {
              id: pod.id,
              worldPos: pod.worldPos.clone(),
              isPriority: true,
              hpRatio: pod.hp / pod.maxHp,
              label: 'SHIELD GEN',
            },
            distSq: pod.worldPos.distanceToSquared(starfighter.root.position),
          });
        }
      } else {
        const coreWorld = boss.position.clone().add(new THREE.Vector3(0, 0, 2.4));
        candidates.push({
          info: {
            id: boss.id,
            worldPos: coreWorld,
            isPriority: true,
            hpRatio: boss.hp / boss.maxHp,
            label: 'CORE LOCK',
          },
          distSq: coreWorld.distanceToSquared(starfighter.root.position),
        });
      }
    }

    for (const e of enemies) {
      if (e.position.z < -95 || e.position.z > -6) continue;
      candidates.push({
        info: {
          id: e.id,
          worldPos: e.position.clone(),
          isPriority: e.kind === 'twin-turret',
          hpRatio: e.hp / e.maxHp,
          label: 'LOCK-ON',
        },
        distSq: e.position.distanceToSquared(starfighter.root.position),
      });
    }

    candidates.sort((a, b) => {
      if (a.info.isPriority !== b.info.isPriority) return a.info.isPriority ? -1 : 1;
      return a.distSq - b.distSq;
    });

    const limit = Math.min(MAX_LOCK_TARGETS, candidates.length);
    for (let i = 0; i < limit; i++) {
      lockedTargets.push(candidates[i].info);
    }
  }

  function triggerSprintMissileSalvo(): void {
    missileCharge = 0;
    missileReadyNotified = false;
    barrelRollTimer = BARREL_ROLL_DURATION;
    boostVignette = 0.85;
    shakeIntensity = Math.max(shakeIntensity, 0.35);
    bridge.audio.playBoost();

    const salvoCount = 6;
    const targetsPool: Array<number | null> = [];

    if (lockedTargets.length > 0) {
      for (let i = 0; i < salvoCount; i++) {
        targetsPool.push(lockedTargets[i % lockedTargets.length].id);
      }
    } else if (boss) {
      const alivePods = boss.generators.filter((p) => p.alive);
      for (let i = 0; i < salvoCount; i++) {
        targetsPool.push(alivePods.length > 0 ? alivePods[i % alivePods.length].id : boss.id);
      }
    } else if (enemies.length > 0) {
      for (let i = 0; i < salvoCount; i++) {
        targetsPool.push(enemies[i % enemies.length].id);
      }
    } else {
      for (let i = 0; i < salvoCount; i++) {
        targetsPool.push(null);
      }
    }

    for (let i = 0; i < salvoCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const spreadX = side * (9 + (i >> 1) * 5.5);
      const spreadY = ((i % 3) - 1) * 5.2 + 2.0;
      const origin = side < 0 ? starfighter.muzzleLeftWorld : starfighter.muzzleRightWorld;
      const launchVel = new THREE.Vector3(spreadX, spreadY, -44);

      const missile = factory.createHomingMissile(origin, launchVel, targetsPool[i], 48);
      dynamicGroup.add(missile.mesh);
      missiles.push(missile);
    }

    showCallout('BARREL ROLL + SPRINT MISSILE SALVO!', 'gold', 1.75);
  }

  function damageBossCore(dmg: number): void {
    if (!boss) return;
    const alivePods = boss.generators.filter((p) => p.alive).length;
    // Core takes 35% damage while shield generators are still online, 100% once shattered!
    const effectiveDmg = alivePods > 0 ? dmg * 0.35 : dmg;
    boss.hp -= effectiveDmg;
    boss.hitFlash = 0.2;
    bridge.audio.playBrickHit(combo, alivePods === 0);

    if (boss.hp <= 0) {
      // Massive multi-burst Dreadnought destruction!
      const bp = boss.position.clone();
      factory.spawnExplosion(bp, 3.2, false);
      factory.spawnExplosion(bp.clone().add(new THREE.Vector3(-4.5, 1.2, 1.5)), 2.2, true);
      factory.spawnExplosion(bp.clone().add(new THREE.Vector3(4.5, -0.8, 1.5)), 2.2, false);

      if (boss.activeSweep) {
        dynamicGroup.remove(boss.activeSweep.mesh);
      }
      dynamicGroup.remove(boss.mesh);
      boss.coreMat.dispose();
      boss.tractorBeamMat.dispose();
      for (const pod of boss.generators) pod.coreMat.dispose();

      const clearBonus = 2500 * sector;
      score += clearBonus;
      kills += 1;
      combo = Math.min(20, combo + 3);
      maxCombo = Math.max(maxCombo, combo);
      shakeIntensity = 1.1;
      boostVignette = 0.7;

      boss = null;
      sector += 1;
      sectorFlightTime = 0;
      hazardSpawnTimer = 3.5;
      enemySpawnTimer = 2.6;

      bridge.audio.playLevelUp();
      showCallout(`DREADNOUGHT DÉTRUIT! +${clearBonus} · SECTOR 0${sector}`, 'gold', 2.8);
    }
  }

  function damageBossPod(podId: number, dmg: number): boolean {
    if (!boss) return false;
    for (const pod of boss.generators) {
      if (!pod.alive || pod.id !== podId) continue;
      pod.hp -= dmg;
      pod.hitFlash = 0.22;
      bridge.audio.playBrickHit(combo, true);

      if (pod.hp <= 0) {
        pod.alive = false;
        pod.mesh.visible = false;
        factory.spawnExplosion(pod.worldPos, 2.0, false);
        shakeIntensity = Math.max(shakeIntensity, 0.55);
        addKillScore(600);
        const remaining = boss.generators.filter((p) => p.alive).length;
        showCallout(
          remaining === 0
            ? 'BOUCLIERS DÉTRUITS — FRAPPE LE CŒUR!'
            : `GÉNÉRATEUR DÉTRUIT! (${remaining} RESTANT${remaining > 1 ? 'S' : ''})`,
          'gold',
          2.0,
        );
        bridge.audio.playRing(combo);
      }
      return true;
    }
    return false;
  }

  function spawnNextHazard(): void {
    // Cycle thoughtfully across overhead girders, lower barriers, mid gates & drifting asteroids
    const pattern: HazardKind[] = [
      'overhead-girder',
      'lower-barrier',
      'asteroid-drift',
      'mid-gate',
      'overhead-girder',
      'lower-barrier',
    ];
    const kind = pattern[hazardPatternIndex % pattern.length];
    hazardPatternIndex += 1;

    const hazard = factory.createHazard(nextId++, kind, -185, sector);
    dynamicGroup.add(hazard.mesh);
    hazards.push(hazard);
  }

  function spawnEnemySquadron(): void {
    if (enemies.length >= 5) return;
    const count = sector >= 2 && nextId % 2 === 0 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const isHeavy = i === 0 && (nextId % 3 === 0 || sector >= 2);
      const enemy = factory.createEnemy(
        nextId++,
        isHeavy ? 'twin-turret' : 'interceptor',
        -135 - i * 16,
        sector,
      );
      dynamicGroup.add(enemy.mesh);
      enemies.push(enemy);
    }
  }

  function spawnBossWave(): void {
    boss = factory.createBoss(nextId++, sector);
    dynamicGroup.add(boss.mesh);
    bridge.audio.playCountdown(false);
    showCallout(`⚠ SECTOR 0${sector} DREADNOUGHT — GRAVITY WELL!`, 'red', 2.6);
  }

  // Initialize first run
  resetGameState();

  // --- 4. Resize Observer ---
  function handleResize(): void {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloomPass.resolution.set(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
  }

  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(container);

  // --- 5. Main 60 FPS Simulation & Render Loop ---
  let rafId = 0;
  let lastTime = performance.now();
  let disposed = false;

  function step(now: number): void {
    if (disposed) return;
    rafId = requestAnimationFrame(step);

    const rawDt = (now - lastTime) * 0.001;
    lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (bridge.isPaused()) {
      if (lastSentGrade !== 0) {
        lastSentGrade = 0;
        bridge.setGrade(0, 0);
      }
      composer.render();
      return;
    }

    elapsed += dt;
    const tel = bridge.getTelemetry();

    // Forward cruise speed scales slightly with watts + surge + sector
    const forwardSpeed =
      52 +
      THREE.MathUtils.clamp(tel.ftpRatio, 0, 1.5) * 20 +
      (barrelRollTimer > 0 ? 18 : 0) +
      (sector - 1) * 3;

    // 1. Ship Vertical Altitude (driven directly by Watts / ftpRatio!) & Gentle Tactical Lateral Weave
    const targetY = mapFtpToTargetY(tel.ftpRatio, tel.isPedaling);
    const prevY = shipY;
    shipY = THREE.MathUtils.lerp(shipY, targetY, 1 - Math.exp(-dt * 5.6));
    shipVy = (shipY - prevY) / dt;

    // Gentle responsive lateral positioning toward primary locked enemy (so fighter frames dynamically like starwatt.jpg!)
    let targetX = Math.sin(elapsed * 0.72) * 2.15;
    if (lockedTargets.length > 0) {
      targetX = THREE.MathUtils.clamp(lockedTargets[0].worldPos.x * 0.42, -3.6, 3.6);
    }
    const prevX = shipX;
    shipX = THREE.MathUtils.lerp(shipX, targetX, 1 - Math.exp(-dt * 2.6));
    shipVx = (shipX - prevX) / dt;

    // 2. Cadence Lock-On & Sprint Missile Charging
    const cadenceLocked = tel.cadence >= LOCK_CADENCE_MIN_RPM;
    const cadenceOptimal =
      tel.cadence >= LOCK_CADENCE_OPT_MIN && tel.cadence <= LOCK_CADENCE_OPT_MAX;

    if (barrelRollTimer > 0) {
      barrelRollTimer = Math.max(0, barrelRollTimer - dt);
    } else {
      const chargeRate =
        MISSILE_CHARGE_RATE_BASE +
        (cadenceOptimal ? MISSILE_CHARGE_LOCK_BONUS : cadenceLocked ? MISSILE_CHARGE_LOCK_BONUS * 0.55 : 0) +
        (tel.ftpRatio >= 0.85 ? 0.025 : 0);
      missileCharge = Math.min(1, missileCharge + chargeRate * dt);
      if (missileCharge >= 1 && !missileReadyNotified) {
        missileReadyNotified = true;
        bridge.audio.playPowerup();
      }
    }

    // Trigger Sprint Missile Salvo + Barrel Roll on Surge!
    const surgeActive = tel.isSurging || tel.ftpRatio >= SPRINT_FTP_TRIGGER;
    if (missileCharge >= 1 && surgeActive && barrelRollTimer <= 0) {
      triggerSprintMissileSalvo();
    }

    // 3. Shield Recharge & Emergency Reboot
    sinceLastHit += dt;
    invulnTimer = Math.max(0, invulnTimer - dt);
    hitFlashTimer = Math.max(0, hitFlashTimer - dt);
    muzzleFlashTimer = Math.max(0, muzzleFlashTimer - dt);
    damageVignette = Math.max(0, damageVignette - dt * 2.2);
    boostVignette = Math.max(0, boostVignette - dt * 1.6);
    shakeIntensity = Math.max(0, shakeIntensity - dt * 2.6);

    if (calloutTimer > 0) {
      calloutTimer = Math.max(0, calloutTimer - dt);
      if (calloutTimer <= 0) calloutText = null;
    }

    let shieldRecharging = false;
    if (shieldRebootTimer > 0) {
      shieldRebootTimer = Math.max(0, shieldRebootTimer - dt);
      if (shieldRebootTimer <= 0) {
        shield = 65;
        invulnTimer = 1.4;
        bridge.audio.playPowerup();
        showCallout('BOUCLIER RÉTABLI (65%)', 'cyan', 1.4);
      }
    } else if (sinceLastHit >= SHIELD_RECHARGE_DELAY && shield < 100 && tel.ftpRatio >= 0.35) {
      shieldRecharging = true;
      shield = Math.min(100, shield + (3.2 + tel.ftpRatio * 6.5) * dt);
    }

    // Passive trench flight score ticks while pedaling
    if (tel.isPedaling) {
      score += dt * (14 + tel.ftpRatio * 18);
    }

    // 4. Wave & Boss Director + FTMS Gravity Well Resistance
    if (!boss) {
      sectorFlightTime += dt;
      bossAtmosphere = Math.max(0, bossAtmosphere - dt * 0.9);
      appliedGrade = THREE.MathUtils.lerp(appliedGrade, 0, Math.min(1, dt * 3.5));

      hazardSpawnTimer -= dt;
      if (hazardSpawnTimer <= 0 && sectorFlightTime < BOSS_INTERVAL_SEC - 5) {
        spawnNextHazard();
        hazardSpawnTimer = Math.max(3.1, 4.6 - (sector - 1) * 0.25);
      }

      enemySpawnTimer -= dt;
      if (enemySpawnTimer <= 0 && sectorFlightTime < BOSS_INTERVAL_SEC - 3) {
        spawnEnemySquadron();
        enemySpawnTimer = Math.max(2.9, 4.2 - (sector - 1) * 0.2);
      }

      if (sectorFlightTime >= BOSS_INTERVAL_SEC) {
        spawnBossWave();
      }
    } else {
      bossAtmosphere = Math.min(1, bossAtmosphere + dt * 1.1);
      const alivePods = boss.generators.filter((p) => p.alive).length;
      const targetBossGrade = 4.0 + Math.min(1.6, (sector - 1) * 0.5) + alivePods * 0.45;
      appliedGrade = THREE.MathUtils.lerp(appliedGrade, targetBossGrade, Math.min(1, dt * 1.8));
    }

    // Throttled FTMS grade updates to smart trainer (~3 Hz)
    gradeSendTimer -= dt;
    if (gradeSendTimer <= 0) {
      gradeSendTimer = 0.32;
      const roundedGrade = Math.round(appliedGrade * 10) / 10;
      if (Math.abs(roundedGrade - lastSentGrade) >= 0.1) {
        lastSentGrade = roundedGrade;
        bridge.setGrade(roundedGrade, boss ? 3.0 : 0);
      }
    }

    // 5. Update Environment & Hero Starfighter
    env.setBossAtmosphere(bossAtmosphere);
    env.update(dt, elapsed, forwardSpeed, shipY, shipX);
    starfighter.update(dt, elapsed, {
      x: shipX,
      y: shipY,
      vy: shipVy,
      vx: shipVx,
      ftpRatio: tel.ftpRatio,
      cadenceLocked,
      barrelRollTimer,
      hitFlashTimer,
      shieldRecharging,
      muzzleFlashTimer,
    });

    // 6. Update Trench Hazards & Track Nearest Warning
    let nearestWarningText: string | null = null;
    let nearestWarningTone: 'up' | 'down' | 'mid' | 'boss' | null = null;
    let safeMinNorm: number | null = null;
    let safeMaxNorm: number | null = null;
    let nearestDistZ = Infinity;

    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      h.z += forwardSpeed * dt;
      h.mesh.position.z = h.z;

      if (h.kind === 'asteroid-drift') {
        const rock = h.mesh.getObjectByName('asteroidRock');
        if (rock) {
          rock.rotation.x += dt * 0.95;
          rock.rotation.y += dt * 1.2;
        }
      }

      // Upcoming warning telegraphing (gives ~2.8s advance clarity)
      const distAhead = SHIP_Z - h.z;
      if (distAhead > 2 && distAhead < 145 && distAhead < nearestDistZ) {
        nearestDistZ = distAhead;
        nearestWarningText = h.warningLabel;
        nearestWarningTone = h.directionHint;
        safeMinNorm = normAltitude(h.safeMinY);
        safeMaxNorm = normAltitude(h.safeMaxY);
      }

      // Collision check inside ship Z band
      if (!h.hitApplied && h.z >= SHIP_Z - 1.5 && h.z <= SHIP_Z + 1.35) {
        const inX = h.xCenter === null || Math.abs(shipX - h.xCenter) <= h.xHalfWidth;
        const outsideSafeY = shipY < h.safeMinY || shipY > h.safeMaxY;
        if (inX && outsideSafeY) {
          h.hitApplied = true;
          factory.spawnExplosion(starfighter.root.position, 1.35, false);
          applyDamage(24, 'IMPACT OBSTACLE! AJUSTE TES WATTS');
        }
      }

      // Clean evade reward
      if (!h.hitApplied && !h.evaded && h.z > SHIP_Z + 2.1) {
        h.evaded = true;
        score += 75 * (1 + (combo - 1) * 0.1);
        bridge.audio.playRing(Math.min(5, combo));
      }

      if (h.z > 22) {
        dynamicGroup.remove(h.mesh);
        hazards.splice(i, 1);
      }
    }

    // 7. Update Enemy Drones
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      e.age += dt;

      // Smooth approach into engagement band, weave, then eventually peel past
      if (e.age < e.maxAge - 2.2) {
        e.position.z = THREE.MathUtils.lerp(e.position.z, e.holdZ, Math.min(1, dt * 1.9));
      } else {
        e.position.z += forwardSpeed * 0.85 * dt;
      }

      e.position.x = e.baseX + Math.sin(elapsed * 1.45 + e.phase) * 2.4;
      e.position.y = THREE.MathUtils.clamp(
        e.baseY + Math.cos(elapsed * 1.8 + e.phase) * 1.15,
        2.1,
        8.6,
      );
      e.mesh.rotation.z = Math.cos(elapsed * 1.45 + e.phase) * 0.25;
      e.mesh.rotation.y = Math.sin(elapsed * 0.9 + e.phase) * 0.18;

      if (e.hitFlash > 0) {
        e.hitFlash = Math.max(0, e.hitFlash - dt);
        e.coreMat.emissiveIntensity = 2.3 + e.hitFlash * 16;
      } else {
        e.coreMat.emissiveIntensity = 2.3;
      }

      // Fire red plasma bolts toward player when in trench combat band
      e.fireCooldown -= dt;
      if (e.fireCooldown <= 0 && e.position.z > -72 && e.position.z < -18) {
        e.fireCooldown = e.kind === 'twin-turret' ? 2.1 : 2.9;
        const bolt = factory.createEnemyBolt(
          e.position.clone().add(new THREE.Vector3(0, 0, 1.2)),
          new THREE.Vector3(shipX, shipY, SHIP_Z),
          46 + sector * 3,
        );
        dynamicGroup.add(bolt.mesh);
        enemyBolts.push(bolt);
      }

      if (e.position.z > 18) {
        dynamicGroup.remove(e.mesh);
        e.coreMat.dispose();
        enemies.splice(i, 1);
      }
    }

    // 8. Update Sector Dreadnought Boss & Sweeping Beams
    if (boss) {
      boss.age += dt;
      boss.enterProgress = Math.min(1, boss.enterProgress + dt * 0.42);
      const targetBossZ = -48;
      boss.position.z = THREE.MathUtils.lerp(-145, targetBossZ, 1 - Math.pow(1 - boss.enterProgress, 3));
      boss.position.x = Math.sin(boss.age * 0.75) * 3.1;
      boss.position.y = 5.3 + Math.cos(boss.age * 1.05) * 0.95;
      boss.mesh.rotation.z = Math.cos(boss.age * 0.75) * 0.08;

      boss.tractorBeamMat.opacity = 0.1 + Math.sin(elapsed * 6) * 0.04;
      if (boss.hitFlash > 0) {
        boss.hitFlash = Math.max(0, boss.hitFlash - dt);
        boss.coreMat.emissiveIntensity = 2.4 + boss.hitFlash * 15;
      } else {
        boss.coreMat.emissiveIntensity = 2.4 + Math.sin(elapsed * 5) * 0.4;
      }

      boss.mesh.updateWorldMatrix(true, true);
      for (const pod of boss.generators) {
        if (!pod.alive) continue;
        pod.worldPos.copy(pod.localOffset).applyMatrix4(boss.mesh.matrixWorld);
        if (pod.hitFlash > 0) {
          pod.hitFlash = Math.max(0, pod.hitFlash - dt);
          pod.coreMat.emissiveIntensity = 2.2 + pod.hitFlash * 16;
        } else {
          pod.coreMat.emissiveIntensity = 2.2;
        }
      }

      // Boss horizontal sweeping laser attacks (forces watts altitude modulation!)
      if (boss.enterProgress >= 0.92) {
        if (!boss.activeSweep) {
          boss.sweepCooldown -= dt;
          if (boss.sweepCooldown <= 0) {
            const isHigh = Math.floor(boss.age) % 2 === 0;
            const sweepY = isHigh ? 6.55 : 2.95;
            boss.activeSweep = factory.createBossSweep(sweepY, isHigh);
            dynamicGroup.add(boss.activeSweep.mesh);
            boss.sweepCooldown = 3.6;
            bridge.audio.playCountdown(false);
          }
        } else {
          const sw = boss.activeSweep;
          if (sw.telegraphTimer > 0) {
            sw.telegraphTimer -= dt;
            sw.z = boss.position.z + 3.5;
            sw.mesh.position.z = sw.z;
            sw.mesh.scale.y = 0.65 + Math.sin(elapsed * 28) * 0.35;
          } else {
            sw.mesh.scale.y = 1.0;
            sw.z += (forwardSpeed + 22) * dt;
            sw.mesh.position.z = sw.z;
          }

          nearestWarningText = sw.isHigh
            ? '▼ LASER BOSS HAUT — BAISSE LES WATTS!'
            : '▲ LASER BOSS BAS — POUSSE LES WATTS!';
          nearestWarningTone = 'boss';
          safeMinNorm = normAltitude(sw.isHigh ? SHIP_MIN_Y : 5.0);
          safeMaxNorm = normAltitude(sw.isHigh ? 4.8 : SHIP_MAX_Y);

          if (!sw.hitApplied && sw.z >= SHIP_Z - 1.3 && sw.z <= SHIP_Z + 1.3) {
            const hit = sw.isHigh ? shipY > 4.95 : shipY < 4.7;
            if (hit) {
              sw.hitApplied = true;
              factory.spawnExplosion(starfighter.root.position, 1.5, false);
              applyDamage(22, 'RAYON DREADNOUGHT! ESQUIVE AUX WATTS');
            }
          }

          if (sw.z > 18) {
            dynamicGroup.remove(sw.mesh);
            boss.activeSweep = null;
          }
        }
      }
    }

    // 9. Target Lock-On Acquisition & Twin Plasma Cannon Auto-Fire
    collectLockTargets(cadenceLocked);

    fireCooldown -= dt;
    const canFire = cadenceLocked || tel.cadence >= 52;
    if (canFire && fireCooldown <= 0 && (lockedTargets.length > 0 || enemies.length > 0 || boss)) {
      fireCooldown = cadenceOptimal ? 0.145 : cadenceLocked ? 0.195 : 0.34;
      muzzleFlashTimer = 0.1;

      const primaryTarget = lockedTargets.length > 0 ? lockedTargets[0] : null;
      const muzzles = [starfighter.muzzleLeftWorld, starfighter.muzzleRightWorld];

      for (let m = 0; m < 2; m++) {
        const target =
          lockedTargets.length > 1
            ? lockedTargets[m % lockedTargets.length]
            : primaryTarget;

        if (target) {
          tempDir.copy(target.worldPos).sub(muzzles[m]).normalize();
        } else {
          tempDir.set(0, 0, -1);
        }

        const bolt = factory.createPlayerBolt(muzzles[m], tempDir, target ? target.id : null);
        dynamicGroup.add(bolt.mesh);
        playerBolts.push(bolt);
      }
    }

    // 10. Update Player Plasma Bolts & Hit Resolution
    for (let i = playerBolts.length - 1; i >= 0; i--) {
      const b = playerBolts[i];
      b.life -= dt;

      // Soft target tracking for locked bolts
      const tPos = findTargetPositionById(b.targetId);
      if (tPos) {
        tempDir.copy(tPos).sub(b.position).normalize().multiplyScalar(138);
        b.velocity.lerp(tempDir, Math.min(1, dt * 8.5));
      }

      b.position.addScaledVector(b.velocity, dt);
      tempLook.copy(b.position).add(b.velocity);
      b.mesh.lookAt(tempLook);

      let consumed = b.life <= 0 || b.position.z < -170;

      if (!consumed) {
        // Check enemy hits
        for (let ei = enemies.length - 1; ei >= 0; ei--) {
          const e = enemies[ei];
          if (b.position.distanceToSquared(e.position) <= (e.radius + 0.9) * (e.radius + 0.9)) {
            e.hp -= b.damage;
            e.hitFlash = 0.2;
            consumed = true;
            bridge.audio.playBrickHit(combo, false);

            if (e.hp <= 0) {
              factory.spawnExplosion(e.position, e.kind === 'twin-turret' ? 1.85 : 1.25, false);
              dynamicGroup.remove(e.mesh);
              e.coreMat.dispose();
              enemies.splice(ei, 1);
              addKillScore(e.scoreValue);
              missileCharge = Math.min(1, missileCharge + 0.075);
              shakeIntensity = Math.max(shakeIntensity, 0.25);
            }
            break;
          }
        }
      }

      if (!consumed && boss) {
        // Check Boss Shield Generators first
        for (const pod of boss.generators) {
          if (!pod.alive) continue;
          if (b.position.distanceToSquared(pod.worldPos) <= 2.35 * 2.35) {
            damageBossPod(pod.id, b.damage);
            consumed = true;
            break;
          }
        }
        // Check Boss Central Core
        if (!consumed && boss) {
          const corePos = tempVec.set(boss.position.x, boss.position.y, boss.position.z + 2.4);
          if (b.position.distanceToSquared(corePos) <= 3.1 * 3.1) {
            damageBossCore(b.damage);
            consumed = true;
          }
        }
      }

      if (consumed) {
        dynamicGroup.remove(b.mesh);
        playerBolts.splice(i, 1);
      }
    }

    // 11. Update Homing Sprint Missiles
    for (let i = missiles.length - 1; i >= 0; i--) {
      const m = missiles[i];
      m.age += dt;
      m.trailTimer -= dt;

      if (m.trailTimer <= 0) {
        m.trailTimer = 0.025;
        factory.spawnMissilePuff(m.position, i % 2 === 0);
      }

      let tPos = findTargetPositionById(m.targetId);
      if (!tPos) {
        // Retarget nearest active enemy or boss automatically!
        if (boss) {
          const alivePod = boss.generators.find((p) => p.alive);
          m.targetId = alivePod ? alivePod.id : boss.id;
          tPos = findTargetPositionById(m.targetId);
        } else if (enemies.length > 0) {
          m.targetId = enemies[0].id;
          tPos = enemies[0].position;
        }
      }

      if (tPos && m.age > 0.14) {
        const desiredSpeed = 94;
        tempDir.copy(tPos).sub(m.position).normalize().multiplyScalar(desiredSpeed);
        m.velocity.lerp(tempDir, Math.min(1, dt * 8.2));
      } else {
        m.velocity.z -= 55 * dt;
      }

      m.position.addScaledVector(m.velocity, dt);
      tempLook.copy(m.position).add(m.velocity);
      m.mesh.lookAt(tempLook);

      let detonated = m.age >= m.maxAge || m.position.z < -175;

      if (!detonated) {
        for (let ei = enemies.length - 1; ei >= 0; ei--) {
          const e = enemies[ei];
          if (m.position.distanceToSquared(e.position) <= (e.radius + 1.55) * (e.radius + 1.55)) {
            detonated = true;
            e.hp -= m.damage;
            factory.spawnExplosion(m.position, 1.75, false);
            bridge.audio.playBrickHit(combo, true);

            if (e.hp <= 0) {
              dynamicGroup.remove(e.mesh);
              e.coreMat.dispose();
              enemies.splice(ei, 1);
              addKillScore(e.scoreValue + 90);
              shakeIntensity = Math.max(shakeIntensity, 0.42);
            }
            break;
          }
        }
      }

      if (!detonated && boss) {
        for (const pod of boss.generators) {
          if (!pod.alive) continue;
          if (m.position.distanceToSquared(pod.worldPos) <= 2.9 * 2.9) {
            detonated = true;
            factory.spawnExplosion(m.position, 1.9, true);
            damageBossPod(pod.id, m.damage);
            break;
          }
        }
        if (!detonated && boss) {
          const corePos = tempVec.set(boss.position.x, boss.position.y, boss.position.z + 2.4);
          if (m.position.distanceToSquared(corePos) <= 3.6 * 3.6) {
            detonated = true;
            factory.spawnExplosion(m.position, 2.0, false);
            damageBossCore(m.damage);
          }
        }
      }

      if (detonated) {
        dynamicGroup.remove(m.mesh);
        missiles.splice(i, 1);
      }
    }

    // 12. Update Enemy Blaster Bolts & Barrel-Roll Deflection
    for (let i = enemyBolts.length - 1; i >= 0; i--) {
      const eb = enemyBolts[i];
      eb.life -= dt;
      eb.position.addScaledVector(eb.velocity, dt);
      tempLook.copy(eb.position).add(eb.velocity);
      eb.mesh.lookAt(tempLook);

      let remove = eb.life <= 0 || eb.position.z > 16 || eb.position.z < -140;

      if (!remove && !eb.deflected) {
        const distSq = eb.position.distanceToSquared(starfighter.root.position);
        if (barrelRollTimer > 0 && distSq <= 12.5) {
          // Deflect incoming red plasma laser with 360° Barrel Roll!
          eb.deflected = true;
          eb.velocity.multiplyScalar(-1.45);
          eb.velocity.x += (i % 2 === 0 ? 1 : -1) * 16;
          eb.velocity.y += 8;
          factory.spawnExplosion(eb.position, 0.85, true);
          bridge.audio.playPaddleBounce(true);
          score += 120 * combo;
          showCallout('TIR DÉVIÉ! +120', 'cyan', 1.1);
        } else if (distSq <= 2.6) {
          remove = true;
          factory.spawnExplosion(eb.position, 1.0, false);
          applyDamage(14, 'TIR ENNEMI! BARREL ROLL POUR DÉVIER');
        }
      }

      if (remove) {
        dynamicGroup.remove(eb.mesh);
        enemyBolts.splice(i, 1);
      }
    }

    // 13. Update Explosions & Smoke Trails
    factory.updateEffects(dt);

    // 14. Dynamic Cinematic Chase Camera with Shake & Surge FOV
    const targetFov = barrelRollTimer > 0 ? 69 : 62 + THREE.MathUtils.clamp(tel.ftpRatio - 0.5, 0, 0.9) * 4.5;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 6));
      camera.updateProjectionMatrix();
    }

    const shakeX = shakeIntensity > 0 ? (Math.sin(elapsed * 67) * 0.48) * shakeIntensity : 0;
    const shakeY = shakeIntensity > 0 ? (Math.cos(elapsed * 53) * 0.38) * shakeIntensity : 0;

    camera.position.set(
      THREE.MathUtils.lerp(camera.position.x, shipX * 0.48, Math.min(1, dt * 5)) + shakeX,
      THREE.MathUtils.lerp(camera.position.y, shipY * 0.62 + 2.35, Math.min(1, dt * 5)) + shakeY,
      11.2,
    );
    camera.lookAt(shipX * 0.25, shipY * 0.45 + 3.25, -38);
    camera.updateMatrixWorld();

    // 15. Project 3D Locked Enemies into Crisp 2D Screen Reticle Coordinates
    projectedReticles.length = 0;
    const vpW = container.clientWidth;
    const vpH = container.clientHeight;

    for (const lt of lockedTargets) {
      tempVec.copy(lt.worldPos).project(camera);
      const inFront = tempVec.z >= -1 && tempVec.z <= 1;
      const sx = (tempVec.x * 0.5 + 0.5) * vpW;
      const sy = (-tempVec.y * 0.5 + 0.5) * vpH;
      const onScreen = inFront && sx > 32 && sx < vpW - 32 && sy > 58 && sy < vpH - 96;

      projectedReticles.push({
        x: sx,
        y: sy,
        visible: onScreen,
        isPriority: lt.isPriority,
        hpRatio: lt.hpRatio,
        label: lt.label,
      });
    }

    // 16. Update Tactical HUD Overlay
    let bossHpRatio = 0;
    let bossPodsLeft = 0;
    if (boss) {
      bossPodsLeft = boss.generators.filter((p) => p.alive).length;
      const podsHp = boss.generators.reduce((acc, p) => acc + (p.alive ? p.hp : 0), 0);
      const podsMax = boss.generators.reduce((acc, p) => acc + p.maxHp, 0);
      bossHpRatio = (boss.hp + podsHp) / Math.max(1, boss.maxHp + podsMax);
    }

    hud.update({
      watts: tel.fastPower,
      ftpRatio: tel.ftpRatio,
      cadence: tel.cadence,
      cadenceLocked,
      cadenceOptimal,
      shield,
      shieldRecharging,
      shieldRebooting: shieldRebootTimer > 0,
      missileCharge,
      missileReady: missileCharge >= 1,
      barrelRollActive: barrelRollTimer > 0,
      altitudeNorm: normAltitude(shipY),
      safeMinNorm,
      safeMaxNorm,
      score,
      combo,
      sector,
      bossActive: boss !== null,
      bossName: `DREADNOUGHT MK-${sector}`,
      bossHpRatio,
      bossShieldPodsLeft: bossPodsLeft,
      appliedGrade,
      warningText: nearestWarningText,
      warningTone: nearestWarningTone,
      calloutText,
      calloutTone,
      damageFlash: damageVignette,
      boostFlash: boostVignette,
      reticles: projectedReticles,
    });

    // 17. Report Score Periodically to Shell Hub
    scoreReportTimer -= dt;
    const roundedScore = Math.round(score);
    if (scoreReportTimer <= 0 && roundedScore !== lastReportedScore) {
      scoreReportTimer = 0.8;
      lastReportedScore = roundedScore;
      bridge.reportScore(roundedScore, {
        sector,
        kills,
        maxCombo,
      });
    }

    // 18. Render with Half-Res UnrealBloom
    composer.render();
  }

  rafId = requestAnimationFrame(step);

  return {
    restart() {
      resetGameState();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      bridge.setGrade(0, 0);

      clearDynamicEntities();
      hud.dispose();
      starfighter.dispose();
      env.dispose();
      factory.dispose();
      textures.dispose();

      composer.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
