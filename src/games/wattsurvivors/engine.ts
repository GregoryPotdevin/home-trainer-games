import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { GameBridge, MountedGame } from '../../core/types';
import { createRuinsArena } from './arena';
import { createEntitySystem, type EnemyEntity } from './entities';
import { createHeroSystem } from './hero';
import { createWattSurvivorsHud } from './hud';
import {
  ALL_UPGRADE_IDS,
  ARENA_RADIUS,
  BOSS_INTERVAL_SEC,
  HERO_MAX_PLAY_RADIUS,
  RESTART_COUNTDOWN_SEC,
  UPGRADE_CHOICE_DURATION_SEC,
  UPGRADE_DEFS,
  UPGRADE_FTP_SPLIT,
  type RunSummary,
  type UpgradeChoiceState,
  type UpgradeId,
  type UpgradeLevels,
} from './types';

const BOSS_NAMES = [
  'SEIGNEUR ABYSSAL',
  'COLOSSE DU NÉANT',
  'TITAN D’OBSIDIENNE',
  'ARCHONTE DES OMBRES',
];

function createInitialUpgrades(): UpgradeLevels {
  return {
    lightning_orbs: 2,
    spirit_blades: 2,
    chain_lightning: 1,
    frost_aura: 0,
    arcane_bolts: 1,
    aegis_magnet: 0,
  };
}

function xpNeededForLevel(level: number): number {
  return Math.round(58 + (level - 1) * 34 + Math.pow(level - 1, 1.32) * 14);
}

export function mountWattSurvivors(
  container: HTMLElement,
  bridge: GameBridge,
): MountedGame {
  let disposed = false;
  let rafId = 0;

  const prevPosition = container.style.position;
  if (!prevPosition || prevPosition === 'static') {
    container.style.position = 'relative';
  }
  const prevOverflow = container.style.overflow;
  container.style.overflow = 'hidden';

  const initW = Math.max(container.clientWidth, 320);
  const initH = Math.max(container.clientHeight, 240);

  // =========================================================================
  // 1. RENDERER, SCENE, ISOMETRIC CAMERA & HALF-RES BLOOM
  // =========================================================================
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(initW, initH);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a1326);
  scene.fog = new THREE.FogExp2(0x0c162b, 0.0135);

  const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.5, 160);

  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(initW / 2)), Math.max(1, Math.floor(initH / 2))),
    0.48,
    0.36,
    0.8,
  );
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  // =========================================================================
  // 2. MOONLIT RUINS LIGHTING RIG
  // =========================================================================
  const hemiLight = new THREE.HemisphereLight(0x7aaee8, 0x161f33, 1.05);
  scene.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0x95c5ff, 1.55);
  moonLight.position.set(-14, 28, -12);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.width = 1024;
  moonLight.shadow.mapSize.height = 1024;
  moonLight.shadow.camera.near = 6;
  moonLight.shadow.camera.far = 65;
  const shadowSpan = 20;
  moonLight.shadow.camera.left = -shadowSpan;
  moonLight.shadow.camera.right = shadowSpan;
  moonLight.shadow.camera.top = shadowSpan;
  moonLight.shadow.camera.bottom = -shadowSpan;
  moonLight.shadow.bias = -0.0005;
  scene.add(moonLight);

  const warmRimLight = new THREE.DirectionalLight(0xffa452, 0.55);
  warmRimLight.position.set(16, 12, 16);
  scene.add(warmRimLight);

  // =========================================================================
  // 3. 3D SYSTEMS (ARENA, HERO + SPELLS, ENEMIES + GEMS + HAZARDS)
  // =========================================================================
  const arena = createRuinsArena();
  scene.add(arena.group);

  const hero = createHeroSystem();
  scene.add(hero.root);
  scene.add(hero.worldGroup);

  const entities = createEntitySystem();
  scene.add(entities.group);

  // =========================================================================
  // 4. GAME STATE
  // =========================================================================
  let heroX = 0;
  let heroZ = 0;
  let heroVx = 0;
  let heroVz = 0;
  let heroHp = 100;
  let heroMaxHp = 100;
  let heroHitFlash = 0;
  let heroInvulnTimer = 0;

  let orbitPhase = 0;
  let orbAngle = 0;
  let bladeAngle = 0;
  let bladeBeatTimer = 0;
  let bladePulse = 0;
  let chainTimer = 0.6;
  let boltTimer = 0.9;
  let frostTimer = 3.2;

  let sprintCharge = 0.25;
  let novaFlash = 0;
  let novaCooldown = 0;

  let survivalTimeSec = 0;
  let simTimeSec = 0;
  let wave = 1;
  let spawnTimer = 0.4;
  let nextBossTimeSec = BOSS_INTERVAL_SEC;
  let bossCountSpawned = 0;
  let bossesSlain = 0;
  let activeBoss: EnemyEntity | null = null;
  let activeBossName = BOSS_NAMES[0];
  let bossVisualIntensity = 0;

  let level = 1;
  let xp = 0;
  let xpTarget = xpNeededForLevel(1);
  let kills = 0;
  let score = 0;
  let dodges = 0;
  let novasTriggered = 0;
  let upgrades: UpgradeLevels = createInitialUpgrades();
  let upgradeChoice: UpgradeChoiceState | null = null;

  let wattSum = 0;
  let wattSamples = 0;
  let runSummary: RunSummary | null = null;
  let restartCountdown = RESTART_COUNTDOWN_SEC;

  let appliedGrade = 0;
  let gradeSendTimer = 0;
  let scoreReportTimer = 0;
  let lastReportedScore = 0;

  let camShake = 0;
  const camPos = new THREE.Vector3(0, 21.5, 19.5);
  const camLook = new THREE.Vector3(0, 0.5, 0);

  const pickUpgradePair = (): [UpgradeId, UpgradeId] | null => {
    const available = ALL_UPGRADE_IDS.filter(
      (id) => upgrades[id] < UPGRADE_DEFS[id].maxLevel,
    );
    if (available.length === 0) return null;
    if (available.length === 1) return [available[0], available[0]];

    // Shuffle available upgrades cleanly
    const pool = [...available];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }

    // Prefer a tactical/utility option on Left (ease off) and offensive burst on Right (push)
    const defensivePreferred: UpgradeId[] = ['frost_aura', 'aegis_magnet', 'spirit_blades'];
    const leftIdx = pool.findIndex((id) => defensivePreferred.includes(id));
    if (leftIdx > 0) {
      const chosenLeft = pool[leftIdx];
      pool.splice(leftIdx, 1);
      return [chosenLeft, pool[0]];
    }
    return [pool[0], pool[1]];
  };

  const applyUpgrade = (side: 'left' | 'right') => {
    if (!upgradeChoice) return;
    const def = side === 'left' ? upgradeChoice.left : upgradeChoice.right;
    upgrades[def.id] = Math.min(def.maxLevel, upgrades[def.id] + 1);

    if (def.id === 'aegis_magnet') {
      heroMaxHp += 15;
      heroHp = Math.min(heroMaxHp, heroHp + 28);
    }

    bridge.audio.playPowerup();
    entities.spawnBurst(heroX, 1.2, heroZ, 0xffe066, 18, 6.2);
    hud.showBanner(
      `${def.name.toUpperCase()} NV.${upgrades[def.id]}`,
      def.description,
      'gold',
      2100,
    );
    upgradeChoice = null;
  };

  const triggerLevelUp = () => {
    level += 1;
    score += 200 * level;
    heroHp = Math.min(heroMaxHp, heroHp + 8);
    bridge.audio.playLevelUp();
    entities.spawnBurst(heroX, 1.3, heroZ, 0x7eeeff, 22, 7.0);

    const pair = pickUpgradePair();
    if (pair) {
      upgradeChoice = {
        left: UPGRADE_DEFS[pair[0]],
        right: UPGRADE_DEFS[pair[1]],
        leftProgress: 0,
        rightProgress: 0,
        timeRemainingSec: UPGRADE_CHOICE_DURATION_SEC,
        totalDurationSec: UPGRADE_CHOICE_DURATION_SEC,
        recommendedSide: 'right',
      };
    } else {
      // All maxed: grant full heal + big score bonus!
      heroHp = heroMaxHp;
      score += 600;
      hud.showBanner(`NIVEAU ${level} · MAÎTRISE !`, '+600 SCORE & SOIN COMPLET', 'gold', 1900);
    }
  };

  const spawnPerimeterEnemy = (kind: 'imp' | 'wraith' | 'golem' | 'boss', waveScale: number) => {
    const angle = Math.random() * Math.PI * 2;
    const spawnR = ARENA_RADIUS - 1.1;
    const sx = Math.cos(angle) * spawnR;
    const sz = Math.sin(angle) * spawnR;
    return entities.spawnEnemy(kind, sx, sz, waveScale);
  };

  const startNewRun = () => {
    entities.reset();
    hero.reset();

    heroX = 0;
    heroZ = 0;
    heroVx = 0;
    heroVz = 0;
    heroMaxHp = 100;
    heroHp = 100;
    heroHitFlash = 0;
    heroInvulnTimer = 0.8;

    orbitPhase = 0;
    orbAngle = 0;
    bladeAngle = 0;
    bladeBeatTimer = 0;
    bladePulse = 0;
    chainTimer = 0.55;
    boltTimer = 0.85;
    frostTimer = 2.6;

    sprintCharge = 0.3;
    novaFlash = 0;
    novaCooldown = 0;

    survivalTimeSec = 0;
    wave = 1;
    spawnTimer = 0.25;
    nextBossTimeSec = BOSS_INTERVAL_SEC;
    bossCountSpawned = 0;
    bossesSlain = 0;
    activeBoss = null;
    activeBossName = BOSS_NAMES[0];
    bossVisualIntensity = 0;

    level = 1;
    xp = 0;
    xpTarget = xpNeededForLevel(1);
    kills = 0;
    score = 0;
    dodges = 0;
    novasTriggered = 0;
    upgrades = createInitialUpgrades();
    upgradeChoice = null;

    wattSum = 0;
    wattSamples = 0;
    runSummary = null;
    restartCountdown = RESTART_COUNTDOWN_SEC;
    appliedGrade = 0;
    lastReportedScore = 0;
    camShake = 0;

    bridge.setGrade(0, 0);
    bridge.audio.playCountdown(true);

    // Populate an immediate dramatic opening ring of Shadow Imps & Wraiths so frame 1 is thrilling!
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const r = ARENA_RADIUS - 2.2 - (i % 2) * 1.4;
      entities.spawnEnemy(i % 4 === 0 ? 'wraith' : 'imp', Math.cos(a) * r, Math.sin(a) * r, 0.9);
    }

    hud.showBanner(
      'WATT SURVIVORS 3D',
      'WATTS = PUISSANCE ARCANIQUE · 90+ RPM = ESQUIVE AGILE',
      'cyan',
      2800,
    );
  };

  const hud = createWattSurvivorsHud(container, {
    onPickUpgrade: (side) => applyUpgrade(side),
    onRestart: () => startNewRun(),
  });

  startNewRun();

  // ResizeObserver for responsive canvas & half-res bloom
  const resizeObserver = new ResizeObserver((entries) => {
    const rect = entries[0]?.contentRect;
    if (!rect) return;
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloomPass.resolution.set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
  });
  resizeObserver.observe(container);

  // Helper: damage an enemy, handle death bursts, XP drops, score, and Boss defeat!
  const damageEnemy = (
    enemy: EnemyEntity,
    dmg: number,
    knockX: number,
    knockZ: number,
    burstColor: number,
  ) => {
    if (!enemy.active) return;
    enemy.hp -= dmg;
    enemy.hitFlash = 1.0;

    const kbResist = enemy.kind === 'boss' ? 0.22 : enemy.kind === 'golem' ? 0.45 : 1.0;
    enemy.vx += knockX * kbResist;
    enemy.vz += knockZ * kbResist;

    entities.spawnBurst(enemy.x, 1.0, enemy.z, burstColor, 5, 4.2);

    if (enemy.hp <= 0) {
      const ex = enemy.x;
      const ez = enemy.z;
      const wasBoss = enemy.kind === 'boss';
      const xpVal = enemy.xpValue;
      const goldDrop = enemy.isGoldDrop;
      const killScore =
        wasBoss ? 1500 : enemy.kind === 'golem' ? 140 : enemy.kind === 'wraith' ? 75 : 40;

      entities.killEnemy(enemy);
      kills += 1;
      score += killScore;
      sprintCharge = Math.min(1, sprintCharge + (wasBoss ? 0.55 : enemy.kind === 'golem' ? 0.065 : 0.024));

      // Explosive fiery orange-gold + violet spark burst on death (matching preview!)
      entities.spawnBurst(ex, 1.0, ez, wasBoss ? 0xffae24 : 0xff7b29, wasBoss ? 36 : 12, wasBoss ? 9.5 : 6.0);
      entities.spawnBurst(ex, 1.0, ez, 0x7c8cff, wasBoss ? 22 : 6, 5.2);

      if (wasBoss) {
        activeBoss = null;
        bossesSlain += 1;
        heroHp = Math.min(heroMaxHp, heroHp + 28);
        bridge.audio.playLevelUp();
        camShake = Math.max(camShake, 0.7);
        // Shower of golden XP gems!
        for (let g = 0; g < 12; g++) {
          const ga = (g / 12) * Math.PI * 2;
          entities.spawnGem(
            ex + Math.cos(ga) * (0.9 + (g % 3) * 0.55),
            ez + Math.sin(ga) * (0.9 + (g % 3) * 0.55),
            18,
            true,
          );
        }
        entities.magnetizeAllGems();
        hud.showBanner(
          'BOSS ABYSSAL VAINCU !',
          '+1500 SCORE · GRAVITÉ LEVÉE · +28 PV',
          'gold',
          2800,
        );
      } else {
        entities.spawnGem(ex, ez, xpVal, goldDrop);
        bridge.audio.playBrickHit(Math.min(12, kills % 12), enemy.kind === 'golem');
      }
    }
  };

  // Trigger SPRINT NOVA massive shockwave across the arena!
  const triggerSprintNova = (waveScale: number) => {
    sprintCharge = 0;
    novaFlash = 1.0;
    novaCooldown = 2.8;
    novasTriggered += 1;
    score += 350;
    camShake = Math.max(camShake, 0.82);

    hero.triggerLightningNova(heroX, heroZ);
    entities.magnetizeAllGems();
    bridge.audio.playBoost();

    const novaDmg = (135 + upgrades.aegis_magnet * 42 + upgrades.chain_lightning * 24) * waveScale;
    let zappedVisuals = 0;

    for (let i = 0; i < entities.enemies.length; i++) {
      const e = entities.enemies[i];
      if (!e.active) continue;
      const dx = e.x - heroX;
      const dz = e.z - heroZ;
      const dist = Math.hypot(dx, dz) || 1;
      if (dist < 17.5) {
        const push = e.kind === 'boss' ? 10.5 : 15.5;
        if (zappedVisuals < 10) {
          hero.spawnChainArc(heroX, heroZ, e.x, e.z, 0xffe066);
          zappedVisuals += 1;
        }
        damageEnemy(e, novaDmg, (dx / dist) * push, (dz / dist) * push, 0x7eeeff);
      }
    }

    hud.showBanner(
      '⚡ LIGHTNING NOVA !',
      'ONDE DE CHOC & AIMANT XP TOTAL !',
      'nova',
      2000,
    );
  };

  // =========================================================================
  // 5. MAIN 60 FPS GAME LOOP
  // =========================================================================
  let lastTs = performance.now();

  const tick = (now: number) => {
    if (disposed) return;
    rafId = window.requestAnimationFrame(tick);

    const rawDt = Math.min(Math.max((now - lastTs) / 1000, 0.001), 0.05);
    lastTs = now;

    if (bridge.isPaused()) {
      composer.render();
      return;
    }

    const telemetry = bridge.getTelemetry();
    const ftpRatio = Math.max(0, telemetry.ftpRatio);
    const cadence = Math.max(0, telemetry.cadence);
    const isAgileDodge = cadence >= 90 || telemetry.isSurging;

    // Handle Run Summary / Auto Pedal-to-Restart
    if (runSummary) {
      const speedMult = telemetry.isPedaling ? 1.45 : 0.75;
      restartCountdown = Math.max(0, restartCountdown - rawDt * speedMult);
      runSummary.restartCountdownSec = restartCountdown;

      simTimeSec += rawDt * 0.25;
      arena.update(simTimeSec, rawDt * 0.25, 0);
      entities.updateVisuals(rawDt * 0.25, simTimeSec);
      composer.render();

      hud.update({
        hp: 0,
        maxHp: heroMaxHp,
        shieldRegenActive: upgrades.aegis_magnet > 0,
        powerWatts: telemetry.power,
        ftpRatio,
        zone: telemetry.zone,
        cadenceRpm: cadence,
        isAgileDodge,
        sprintCharge,
        novaReady: false,
        novaFlash: 0,
        survivalTimeSec,
        wave,
        bossProgress: 0,
        bossActive: false,
        bossName: activeBossName,
        bossHpRatio: 0,
        appliedGrade: 0,
        kills,
        level,
        score,
        xpRatio: xp / Math.max(1, xpTarget),
        upgrades,
        upgradeChoice: null,
        runSummary,
        hazardWarning: false,
      });

      if (restartCountdown <= 0) {
        startNewRun();
      }
      return;
    }

    // Heroic 35% bullet-time while Hands-Free Dual Upgrade Banner is open!
    const timeScale = upgradeChoice ? 0.35 : 1.0;
    const dt = rawDt * timeScale;
    simTimeSec += dt;
    survivalTimeSec += dt;

    wattSum += telemetry.power;
    wattSamples += 1;

    // Process Hands-Free Dual Level-Up Selection (uses real rawDt!)
    if (upgradeChoice) {
      upgradeChoice.timeRemainingSec -= rawDt;
      const leaningRight = ftpRatio >= UPGRADE_FTP_SPLIT;
      upgradeChoice.recommendedSide = leaningRight ? 'right' : 'left';
      const fillRate = 0.5; // ~2.0s holding a side locks it in early!
      if (leaningRight) {
        upgradeChoice.rightProgress = Math.min(1, upgradeChoice.rightProgress + rawDt * fillRate);
        upgradeChoice.leftProgress = Math.max(0, upgradeChoice.leftProgress - rawDt * 0.22);
      } else {
        upgradeChoice.leftProgress = Math.min(1, upgradeChoice.leftProgress + rawDt * fillRate);
        upgradeChoice.rightProgress = Math.max(0, upgradeChoice.rightProgress - rawDt * 0.22);
      }

      if (upgradeChoice.leftProgress >= 1) {
        applyUpgrade('left');
      } else if (upgradeChoice.rightProgress >= 1) {
        applyUpgrade('right');
      } else if (upgradeChoice.timeRemainingSec <= 0) {
        applyUpgrade(
          upgradeChoice.rightProgress >= upgradeChoice.leftProgress ? 'right' : 'left',
        );
      }
    }

    // Power Factor from Watts (Zone 2–3 steady efficiency; Zone 4–6 explosive power!)
    const powerFactor = THREE.MathUtils.clamp(0.48 + ftpRatio * 0.94, 0.48, 2.25);
    const waveScale = 1 + (wave - 1) * 0.24 + survivalTimeSec * 0.0022;

    // Passive HP regeneration from Aegis & Magnet upgrade
    if (upgrades.aegis_magnet > 0 && heroHp < heroMaxHp) {
      heroHp = Math.min(heroMaxHp, heroHp + (1.2 + upgrades.aegis_magnet * 0.85) * dt);
    }

    // Charge Sprint Nova from watts (steady Z2-Z3 builds steadily, pushing hard supercharges!)
    if (novaCooldown > 0) novaCooldown = Math.max(0, novaCooldown - dt);
    if (novaFlash > 0) novaFlash = Math.max(0, novaFlash - rawDt * 1.8);
    if (heroHitFlash > 0) heroHitFlash = Math.max(0, heroHitFlash - rawDt * 3.5);
    if (heroInvulnTimer > 0) heroInvulnTimer = Math.max(0, heroInvulnTimer - dt);

    const novaChargeRate =
      ftpRatio >= 0.95
        ? 0.072 + (ftpRatio - 0.95) * 0.14
        : 0.018 + Math.max(0, ftpRatio - 0.35) * 0.048;
    sprintCharge = Math.min(1, sprintCharge + novaChargeRate * dt);

    // Check Sprint Nova Trigger on Surge!
    const surgeHit =
      telemetry.isSurging ||
      ftpRatio >= 1.15 ||
      (ftpRatio >= 1.02 && cadence >= 95);
    if (sprintCharge >= 1.0 && novaCooldown <= 0 && surgeHit && !upgradeChoice) {
      triggerSprintNova(waveScale);
    }

    // =========================================================================
    // A. CADENCE-DRIVEN INTELLIGENT HERO KITING & EVASIVE DODGING
    // =========================================================================
    // Cadence controls kiting radius & agility!
    const cadenceNorm = THREE.MathUtils.clamp((cadence - 55) / 50, 0, 1.15);
    const targetOrbitRadius = isAgileDodge
      ? THREE.MathUtils.lerp(7.6, 10.2, Math.min(1, (cadence - 88) / 22))
      : cadence >= 70
        ? THREE.MathUtils.lerp(4.4, 6.8, (cadence - 70) / 20)
        : 3.4;

    const angularSpeed = (0.42 + cadenceNorm * 0.72) * (isAgileDodge ? 1.24 : 1.0);
    orbitPhase += angularSpeed * dt;

    let desiredX = Math.cos(orbitPhase) * targetOrbitRadius;
    let desiredZ = Math.sin(orbitPhase) * targetOrbitRadius;

    // 1. Strong Evasive Repulsion from Active Red Ground Hazards!
    let hazardWarning = false;
    for (let i = 0; i < entities.hazards.length; i++) {
      const h = entities.hazards[i];
      if (!h.active || h.detonated) continue;
      const dx = heroX - h.x;
      const dz = heroZ - h.z;
      const dist = Math.hypot(dx, dz) || 0.01;
      const safeDist = h.radius + 1.5;
      if (dist < safeDist) {
        if (dist < h.radius + 0.35) {
          h.heroWasInside = true;
          hazardWarning = true;
        }
        // High cadence darts decisively out of red danger zones!
        const dodgeStrength = isAgileDodge ? 10.5 : 3.4;
        const factor = (1 - dist / safeDist) * dodgeStrength;
        desiredX += (dx / dist) * factor;
        desiredZ += (dz / dist) * factor;
      }
    }

    // 2. Tactical Repulsion from Nearby Enemies (smart kiting!)
    let repX = 0;
    let repZ = 0;
    for (let i = 0; i < entities.enemies.length; i++) {
      const e = entities.enemies[i];
      if (!e.active) continue;
      const dx = heroX - e.x;
      const dz = heroZ - e.z;
      const dist = Math.hypot(dx, dz);
      const dangerRange = e.radius + 3.4;
      if (dist > 0.01 && dist < dangerRange) {
        const weight = (1 - dist / dangerRange) * (e.kind === 'boss' ? 3.8 : 1.45);
        repX += (dx / dist) * weight;
        repZ += (dz / dist) * weight;
      }
    }
    desiredX += repX * (isAgileDodge ? 2.1 : 1.2);
    desiredZ += repZ * (isAgileDodge ? 2.1 : 1.2);

    // 3. Gentle Attraction toward nearby XP Gems when agile!
    if (!hazardWarning) {
      let bestGemDist = 8.5;
      let gx = 0;
      let gz = 0;
      let foundGem = false;
      for (let i = 0; i < entities.gems.length; i++) {
        const g = entities.gems[i];
        if (!g.active) continue;
        const d = Math.hypot(g.x - heroX, g.z - heroZ);
        if (d < bestGemDist && d > 1.2) {
          bestGemDist = d;
          gx = g.x;
          gz = g.z;
          foundGem = true;
        }
      }
      if (foundGem) {
        const gemPull = isAgileDodge ? 0.34 : 0.16;
        desiredX = THREE.MathUtils.lerp(desiredX, gx, gemPull);
        desiredZ = THREE.MathUtils.lerp(desiredZ, gz, gemPull);
      }
    }

    // Clamp desired point strictly inside playable stone arena
    const desiredLen = Math.hypot(desiredX, desiredZ);
    if (desiredLen > HERO_MAX_PLAY_RADIUS) {
      desiredX = (desiredX / desiredLen) * HERO_MAX_PLAY_RADIUS;
      desiredZ = (desiredZ / desiredLen) * HERO_MAX_PLAY_RADIUS;
    }

    // Smooth agile steering velocity scaled by cadence
    const maxHeroSpeed = isAgileDodge ? 10.8 : 4.2 + cadenceNorm * 3.8;
    const toDx = desiredX - heroX;
    const toDz = desiredZ - heroZ;
    const toDist = Math.hypot(toDx, toDz);
    const targetVx = toDist > 0.08 ? (toDx / toDist) * Math.min(maxHeroSpeed, toDist * 3.6) : 0;
    const targetVz = toDist > 0.08 ? (toDz / toDist) * Math.min(maxHeroSpeed, toDist * 3.6) : 0;

    const steerAccel = isAgileDodge ? 9.5 : 5.4;
    heroVx += (targetVx - heroVx) * Math.min(1, dt * steerAccel);
    heroVz += (targetVz - heroVz) * Math.min(1, dt * steerAccel);

    heroX += heroVx * dt;
    heroZ += heroVz * dt;
    const curRad = Math.hypot(heroX, heroZ);
    if (curRad > HERO_MAX_PLAY_RADIUS) {
      heroX = (heroX / curRad) * HERO_MAX_PLAY_RADIUS;
      heroZ = (heroZ / curRad) * HERO_MAX_PLAY_RADIUS;
    }

    // =========================================================================
    // B. ARCANE ARSENAL: ORBS, SPIRIT BLADES, CHAIN LIGHTNING, BOLTS, FROST
    // =========================================================================
    const orbCount = Math.min(8, 1 + upgrades.lightning_orbs);
    const bladeCount = Math.min(8, upgrades.spirit_blades);
    const orbRadius = 3.25 + upgrades.lightning_orbs * 0.12;
    const bladeRadius = 2.05 + upgrades.spirit_blades * 0.1;

    orbAngle += (1.75 + powerFactor * 1.42 + upgrades.lightning_orbs * 0.16) * dt;
    bladeAngle -= (1.35 + powerFactor * 1.05 + upgrades.spirit_blades * 0.14) * dt;

    // Rhythmic Spirit Blade slash beat
    const beatInterval = Math.max(0.42, 1.12 / (0.85 + powerFactor * 0.45));
    bladeBeatTimer += dt;
    if (bladeBeatTimer >= beatInterval) {
      bladeBeatTimer -= beatInterval;
      bladePulse = 1.0;
    }
    bladePulse = Math.max(0, bladePulse - dt * 3.8);

    // Update Hero 3D visuals & world-space orb/blade coordinates
    hero.updateVisuals({
      dt,
      timeSec: simTimeSec,
      heroX,
      heroZ,
      velX: heroVx,
      velZ: heroVz,
      ftpRatio,
      cadenceRpm: cadence,
      orbCount,
      bladeCount,
      orbRadius,
      bladeRadius,
      orbAngle,
      bladeAngle,
      bladePulse,
      hitFlash: heroHitFlash,
      shieldActive: upgrades.aegis_magnet > 0,
      agileDodge: isAgileDodge,
    });

    // 1. Lightning Orb & Spirit Blade Collisions against Enemies
    const orbDmg = (16 + upgrades.lightning_orbs * 5) * powerFactor;
    const bladeDmg = (20 + upgrades.spirit_blades * 6) * powerFactor * (1 + bladePulse * 0.45);

    for (let i = 0; i < entities.enemies.length; i++) {
      const e = entities.enemies[i];
      if (!e.active) continue;

      // Check Lightning Orbs
      if (e.orbHitCd <= 0) {
        for (let o = 0; o < hero.orbPositions.length; o++) {
          const op = hero.orbPositions[o];
          const dx = e.x - op.x;
          const dz = e.z - op.z;
          const hitR = e.radius + 0.72;
          if (dx * dx + dz * dz < hitR * hitR) {
            e.orbHitCd = 0.28;
            const len = Math.hypot(e.x - heroX, e.z - heroZ) || 1;
            damageEnemy(
              e,
              orbDmg,
              ((e.x - heroX) / len) * 4.5,
              ((e.z - heroZ) / len) * 4.5,
              0x928aff,
            );
            break;
          }
        }
      }

      if (!e.active) continue;

      // Check Spirit Blades
      if (e.bladeHitCd <= 0) {
        for (let b = 0; b < hero.bladePositions.length; b++) {
          const bp = hero.bladePositions[b];
          const dx = e.x - bp.x;
          const dz = e.z - bp.z;
          const hitR = e.radius + 0.85;
          if (dx * dx + dz * dz < hitR * hitR) {
            e.bladeHitCd = 0.26;
            const len = Math.hypot(e.x - heroX, e.z - heroZ) || 1;
            damageEnemy(
              e,
              bladeDmg,
              ((e.x - heroX) / len) * 5.2,
              ((e.z - heroZ) / len) * 5.2,
              0x67e8f9,
            );
            break;
          }
        }
      }
    }

    // 2. Chain Lightning Auto-Zaps proportional to Watts!
    chainTimer -= dt * (0.75 + powerFactor * 0.85);
    if (chainTimer <= 0 && hero.orbPositions.length > 0) {
      chainTimer = Math.max(0.32, 1.05 - upgrades.chain_lightning * 0.09);
      const maxBounces = 1 + upgrades.chain_lightning * 2;
      const chainDmg = (18 + upgrades.chain_lightning * 10) * powerFactor;
      const visited = new Set<number>();

      // Start from a random active lightning orb
      const startOrb = hero.orbPositions[Math.floor(Math.random() * hero.orbPositions.length)];
      let curX = startOrb.x;
      let curZ = startOrb.z;

      for (let bounce = 0; bounce < maxBounces; bounce++) {
        let bestEnemy: EnemyEntity | null = null;
        let bestD2 = bounce === 0 ? 11.5 * 11.5 : 6.8 * 6.8;
        for (let i = 0; i < entities.enemies.length; i++) {
          const e = entities.enemies[i];
          if (!e.active || visited.has(e.id)) continue;
          const dx = e.x - curX;
          const dz = e.z - curZ;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestEnemy = e;
          }
        }
        if (!bestEnemy) break;

        visited.add(bestEnemy.id);
        hero.spawnChainArc(curX, curZ, bestEnemy.x, bestEnemy.z, 0x82dcff);
        const nx = bestEnemy.x;
        const nz = bestEnemy.z;
        const distFromHero = Math.hypot(nx - heroX, nz - heroZ) || 1;
        damageEnemy(
          bestEnemy,
          chainDmg * (bounce === 0 ? 1 : 0.82),
          ((nx - heroX) / distFromHero) * 3.0,
          ((nz - heroZ) / distFromHero) * 3.0,
          0x7ce6ff,
        );
        curX = nx;
        curZ = nz;
      }
    }

    // 3. Arcane Bolts firing at nearest enemies
    if (upgrades.arcane_bolts > 0) {
      boltTimer -= dt * (0.75 + powerFactor * 0.72);
      if (boltTimer <= 0) {
        boltTimer = Math.max(0.38, 1.15 - upgrades.arcane_bolts * 0.08);
        const boltCount = 1 + upgrades.arcane_bolts;
        const boltDmg = (22 + upgrades.arcane_bolts * 7) * powerFactor;

        // Find nearest enemies
        const targets: { e: EnemyEntity; d2: number }[] = [];
        for (let i = 0; i < entities.enemies.length; i++) {
          const e = entities.enemies[i];
          if (!e.active) continue;
          const dx = e.x - heroX;
          const dz = e.z - heroZ;
          targets.push({ e, d2: dx * dx + dz * dz });
        }
        targets.sort((a, b) => a.d2 - b.d2);

        const toFire = Math.min(boltCount, targets.length);
        for (let k = 0; k < toFire; k++) {
          const t = targets[k].e;
          const dx = t.x - heroX;
          const dz = t.z - heroZ;
          const len = Math.hypot(dx, dz) || 1;
          hero.spawnArcaneBolt(heroX, heroZ, dx / len, dz / len, 17.5, boltDmg);
        }
      }
    }

    // Update active Arcane Bolts
    for (let i = 0; i < hero.bolts.length; i++) {
      const b = hero.bolts[i];
      if (!b.active) continue;
      b.life -= dt;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.mesh.position.set(b.x, 1.05, b.z);

      if (b.life <= 0 || Math.hypot(b.x, b.z) > ARENA_RADIUS + 2) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }

      for (let j = 0; j < entities.enemies.length; j++) {
        const e = entities.enemies[j];
        if (!e.active) continue;
        const dx = e.x - b.x;
        const dz = e.z - b.z;
        const hr = e.radius + 0.42;
        if (dx * dx + dz * dz < hr * hr) {
          const vLen = Math.hypot(b.vx, b.vz) || 1;
          damageEnemy(e, b.damage, (b.vx / vLen) * 3.8, (b.vz / vLen) * 3.8, 0xffd166);
          b.active = false;
          b.mesh.visible = false;
          break;
        }
      }
    }

    // 4. Frost Aura Ring Shockwave (chills & slows enemies!)
    if (upgrades.frost_aura > 0) {
      frostTimer -= dt * (0.8 + powerFactor * 0.45);
      if (frostTimer <= 0) {
        frostTimer = Math.max(2.1, 4.4 - upgrades.frost_aura * 0.42);
        const frostRadius = 5.4 + upgrades.frost_aura * 1.1;
        const frostDmg = (18 + upgrades.frost_aura * 12) * powerFactor;
        hero.triggerFrostWave(heroX, heroZ, frostRadius);

        for (let i = 0; i < entities.enemies.length; i++) {
          const e = entities.enemies[i];
          if (!e.active) continue;
          const dx = e.x - heroX;
          const dz = e.z - heroZ;
          const dist = Math.hypot(dx, dz) || 1;
          if (dist < frostRadius + e.radius) {
            e.chillTimer = 3.2 + upgrades.frost_aura * 0.4;
            damageEnemy(e, frostDmg, (dx / dist) * 3.2, (dz / dist) * 3.2, 0x38f2ff);
          }
        }
      }
    }

    // =========================================================================
    // C. WAVE DIRECTOR & 90-SECOND ABYSSAL BOSSES (WITH FTMS GRAVITY)
    // =========================================================================
    const newWave = Math.floor(survivalTimeSec / 30) + 1;
    if (newWave > wave) {
      wave = newWave;
      hud.showBanner(
        `VAGUE ${wave}`,
        wave >= 3 ? 'GOLEMS BLINDÉS & ZONES ROUGES EN APPROCHE !' : 'LES SPECTRES REJOIGNENT LA HORDE !',
        'cyan',
        2100,
      );
    }

    // Spawn Abyssal Boss every 90 seconds!
    if (survivalTimeSec >= nextBossTimeSec && !activeBoss) {
      bossCountSpawned += 1;
      nextBossTimeSec += BOSS_INTERVAL_SEC;
      activeBossName = BOSS_NAMES[(bossCountSpawned - 1) % BOSS_NAMES.length];
      const boss = spawnPerimeterEnemy('boss', 1 + (bossCountSpawned - 1) * 0.65);
      if (boss) {
        activeBoss = boss;
        camShake = Math.max(camShake, 0.55);
        bridge.audio.playImpact();
        const bossGrade = Math.min(7.0, 5.0 + (bossCountSpawned - 1) * 0.8);
        hud.showBanner(
          `💀 ${activeBossName}`,
          `CHAMP DE GRAVITÉ +${bossGrade.toFixed(1)}% · ESQUIVE LES ZONES ROUGES !`,
          'boss',
          3200,
        );
      }
    }

    // Continuous Wave Spawner (cap active enemies smoothly for 60 FPS!)
    let activeEnemyCount = 0;
    for (let i = 0; i < entities.enemies.length; i++) {
      if (entities.enemies[i].active) activeEnemyCount += 1;
    }

    spawnTimer -= dt;
    const targetCap = Math.min(44, 14 + wave * 5);
    if (spawnTimer <= 0 && activeEnemyCount < targetCap) {
      const batch = wave >= 4 ? 3 : wave >= 2 ? 2 : 1;
      for (let b = 0; b < batch; b++) {
        const r = Math.random();
        let kind: 'imp' | 'wraith' | 'golem' = 'imp';
        if (wave >= 3 && r < 0.22) kind = 'golem';
        else if (wave >= 2 && r < 0.52) kind = 'wraith';
        else if (r < 0.24) kind = 'wraith';
        spawnPerimeterEnemy(kind, waveScale);
      }
      spawnTimer = Math.max(0.42, 1.45 - wave * 0.13);
    }

    // =========================================================================
    // D. ENEMY AI, SEPARATION, RED HAZARD TELEGRAPHS & CONTACT DAMAGE
    // =========================================================================
    for (let i = 0; i < entities.enemies.length; i++) {
      const e = entities.enemies[i];
      if (!e.active) continue;

      const dx = heroX - e.x;
      const dz = heroZ - e.z;
      const dist = Math.hypot(dx, dz) || 0.01;
      const chillMult = e.chillTimer > 0 ? 0.52 : 1.0;

      // Move toward hero + decay knockback
      const moveSpeed = e.speed * chillMult;
      e.vx += ((dx / dist) * moveSpeed - e.vx) * Math.min(1, dt * 5.0);
      e.vz += ((dz / dist) * moveSpeed - e.vz) * Math.min(1, dt * 5.0);

      // Lightweight soft separation from neighboring enemies
      for (let j = i + 1; j < entities.enemies.length; j++) {
        const o = entities.enemies[j];
        if (!o.active) continue;
        const sdx = e.x - o.x;
        const sdz = e.z - o.z;
        const minSep = e.radius + o.radius + 0.15;
        const d2 = sdx * sdx + sdz * sdz;
        if (d2 > 0.0001 && d2 < minSep * minSep) {
          const d = Math.sqrt(d2);
          const push = (minSep - d) * 0.5;
          const nx = sdx / d;
          const nz = sdz / d;
          e.x += nx * push;
          e.z += nz * push;
          o.x -= nx * push;
          o.z -= nz * push;
        }
      }

      e.x += e.vx * dt;
      e.z += e.vz * dt;

      // Keep enemies inside circular ruins wall
      const eRad = Math.hypot(e.x, e.z);
      if (eRad > ARENA_RADIUS - 0.6) {
        e.x = (e.x / eRad) * (ARENA_RADIUS - 0.6);
        e.z = (e.z / eRad) * (ARENA_RADIUS - 0.6);
      }

      // Face hero
      e.group.rotation.y = Math.atan2(dx, dz);

      // Golems & Bosses telegraph red ground hazard zones around hero!
      if (e.kind === 'boss' || e.kind === 'golem') {
        e.hazardCd -= dt;
        if (e.hazardCd <= 0 && dist < 13.5) {
          if (e.kind === 'boss') {
            e.hazardCd = 2.85;
            // Lead hero slightly for tactical cadence dodging!
            const tx = THREE.MathUtils.clamp(heroX + heroVx * 0.35, -HERO_MAX_PLAY_RADIUS, HERO_MAX_PLAY_RADIUS);
            const tz = THREE.MathUtils.clamp(heroZ + heroVz * 0.35, -HERO_MAX_PLAY_RADIUS, HERO_MAX_PLAY_RADIUS);
            entities.spawnHazard(tx, tz, 3.25, 1.55, 16);
          } else {
            e.hazardCd = 5.4 + Math.random() * 2.2;
            entities.spawnHazard(heroX, heroZ, 2.35, 1.65, 11);
          }
        }
      }

      // Enemy contact damage on hero
      if (heroInvulnTimer <= 0 && dist < e.radius + 0.72) {
        const dmg = e.damage * (isAgileDodge ? 0.75 : 1.0);
        heroHp = Math.max(0, heroHp - dmg);
        heroHitFlash = 1.0;
        heroInvulnTimer = 0.65;
        camShake = Math.max(camShake, 0.36);
        bridge.audio.playImpact();
        entities.spawnBurst(heroX, 1.1, heroZ, 0xff3b5c, 12, 5.5);

        // Push enemy back slightly on contact
        e.vx -= (dx / dist) * 6.5;
        e.vz -= (dz / dist) * 6.5;
      }
    }

    // =========================================================================
    // E. UPDATE RED GROUND HAZARDS (DETONATION OR AGILE DODGE BONUS!)
    // =========================================================================
    for (let i = 0; i < entities.hazards.length; i++) {
      const h = entities.hazards[i];
      if (!h.active) continue;

      if (!h.detonated) {
        h.elapsed += dt;
        const p = Math.min(1, h.elapsed / h.duration);
        h.fillMesh.scale.setScalar(0.08 + p * 0.92);
        h.ringMat.opacity = 0.7 + Math.sin(simTimeSec * 24) * 0.25;
        h.fillMat.opacity = 0.22 + p * 0.38;

        if (h.elapsed >= h.duration) {
          h.detonated = true;
          h.detonateFade = 0.32;
          h.ringMat.color.setHex(0xffb703);
          h.fillMat.color.setHex(0xff5a1f);
          entities.spawnBurst(h.x, 0.4, h.z, 0xff4d2e, 18, 6.8);

          const distHero = Math.hypot(heroX - h.x, heroZ - h.z);
          if (distHero < h.radius + 0.35) {
            if (heroInvulnTimer <= 0) {
              heroHp = Math.max(0, heroHp - h.damage);
              heroHitFlash = 1.0;
              heroInvulnTimer = 0.7;
              camShake = Math.max(camShake, 0.5);
              bridge.audio.playImpact();
            }
          } else if (h.heroWasInside) {
            // Hero successfully dodged out of the red danger zone!
            dodges += 1;
            score += 150;
            sprintCharge = Math.min(1, sprintCharge + 0.14);
            bridge.audio.playRing(Math.min(8, dodges));
            entities.spawnBurst(heroX, 1.2, heroZ, 0x38f2ff, 10, 4.8);
          }
        }
      } else {
        h.detonateFade -= dt;
        if (h.detonateFade <= 0) {
          h.active = false;
          h.group.visible = false;
        } else {
          const f = h.detonateFade / 0.32;
          h.ringMat.opacity = f * 0.9;
          h.fillMat.opacity = f * 0.5;
        }
      }
    }

    // =========================================================================
    // F. XP GEM MAGNETISM & LEVEL-UP PROGRESSION
    // =========================================================================
    const magnetRadius =
      3.8 + upgrades.aegis_magnet * 1.45 + (isAgileDodge ? 2.25 : 0);

    for (let i = 0; i < entities.gems.length; i++) {
      const g = entities.gems[i];
      if (!g.active) continue;

      // Decay initial drop scatter velocity
      g.x += g.vx * dt;
      g.z += g.vz * dt;
      g.vx *= 1 - Math.min(1, dt * 6);
      g.vz *= 1 - Math.min(1, dt * 6);

      const dx = heroX - g.x;
      const dz = heroZ - g.z;
      const dist = Math.hypot(dx, dz) || 0.01;

      if (dist < magnetRadius) {
        g.magnetized = true;
      }

      if (g.magnetized) {
        const pullSpeed = 14.5 + (isAgileDodge ? 5.0 : 0);
        g.x += (dx / dist) * pullSpeed * dt;
        g.z += (dz / dist) * pullSpeed * dt;
      }

      if (dist < 1.05) {
        g.active = false;
        g.mesh.visible = false;
        xp += g.value;
        score += g.gold ? 50 : 15;
        bridge.audio.playRing(g.gold ? 6 : 2);

        if (xp >= xpTarget && !upgradeChoice) {
          xp -= xpTarget;
          xpTarget = xpNeededForLevel(level + 1);
          triggerLevelUp();
        }
      }
    }

    // =========================================================================
    // G. FTMS GRAVITY RESISTANCE (BOSS FIELD: +5% TO +7%) & SCORE REPORTING
    // =========================================================================
    const targetBossIntensity = activeBoss ? 1.0 : 0.0;
    bossVisualIntensity += (targetBossIntensity - bossVisualIntensity) * Math.min(1, rawDt * 2.5);

    const targetGrade = activeBoss
      ? Math.min(7.0, 5.0 + (bossCountSpawned - 1) * 0.8)
      : Math.min(1.5, (wave - 1) * 0.25);
    appliedGrade += (targetGrade - appliedGrade) * Math.min(1, rawDt * 2.0);

    gradeSendTimer += rawDt;
    if (gradeSendTimer >= 0.35) {
      gradeSendTimer = 0;
      bridge.setGrade(Number(appliedGrade.toFixed(1)), 0);
    }

    scoreReportTimer += rawDt;
    if (scoreReportTimer >= 6.0) {
      scoreReportTimer = 0;
      if (score - lastReportedScore >= 120) {
        lastReportedScore = score;
        bridge.reportScore(Math.round(score), {
          wave,
          level,
          kills,
          bossesSlain,
        });
      }
    }

    // Check Hero Defeat -> Run Summary
    if (heroHp <= 0) {
      heroHp = 0;
      upgradeChoice = null;
      bridge.setGrade(0, 0);
      bridge.audio.playImpact();
      const avgWatts = wattSamples > 0 ? wattSum / wattSamples : telemetry.power;
      restartCountdown = RESTART_COUNTDOWN_SEC;
      runSummary = {
        survivalTimeSec,
        kills,
        level,
        wave,
        bossesSlain,
        score,
        avgWatts,
        dodges,
        novasTriggered,
        restartCountdownSec: restartCountdown,
      };
      bridge.reportScore(Math.round(score), {
        survivalSec: Math.round(survivalTimeSec),
        kills,
        level,
        wave,
        bossesSlain,
      });
    }

    // =========================================================================
    // H. UPDATE VISUALS, ISOMETRIC CAMERA & RENDER
    // =========================================================================
    arena.update(simTimeSec, dt, bossVisualIntensity);
    entities.updateVisuals(dt, simTimeSec);

    // Smooth Isometric 3/4 Camera following hero while framing the circular ruins
    camShake = Math.max(0, camShake - rawDt * 2.6);
    const shakeX = camShake > 0 ? Math.sin(now * 0.055) * camShake * 0.55 : 0;
    const shakeY = camShake > 0 ? Math.cos(now * 0.067) * camShake * 0.4 : 0;

    const targetCamX = heroX * 0.42 + shakeX;
    const targetCamY = 21.0 + shakeY;
    const targetCamZ = heroZ * 0.42 + 19.6;

    camPos.x += (targetCamX - camPos.x) * Math.min(1, rawDt * 4.5);
    camPos.y += (targetCamY - camPos.y) * Math.min(1, rawDt * 4.5);
    camPos.z += (targetCamZ - camPos.z) * Math.min(1, rawDt * 4.5);

    camLook.x += (heroX * 0.55 - camLook.x) * Math.min(1, rawDt * 5.2);
    camLook.z += (heroZ * 0.55 - camLook.z) * Math.min(1, rawDt * 5.2);

    camera.position.copy(camPos);
    camera.lookAt(camLook);

    // Subtle bloom pulse on Lightning Nova
    bloomPass.strength = 0.48 + novaFlash * 0.34;

    // Update HUD
    const bossCycleProgress = activeBoss
      ? 1
      : 1 - Math.max(0, nextBossTimeSec - survivalTimeSec) / BOSS_INTERVAL_SEC;

    hud.update({
      hp: heroHp,
      maxHp: heroMaxHp,
      shieldRegenActive: upgrades.aegis_magnet > 0,
      powerWatts: telemetry.power,
      ftpRatio,
      zone: telemetry.zone,
      cadenceRpm: cadence,
      isAgileDodge,
      sprintCharge,
      novaReady: sprintCharge >= 1.0 && novaCooldown <= 0,
      novaFlash,
      survivalTimeSec,
      wave,
      bossProgress: bossCycleProgress,
      bossActive: activeBoss !== null,
      bossName: activeBossName,
      bossHpRatio: activeBoss ? Math.max(0, activeBoss.hp / activeBoss.maxHp) : 0,
      appliedGrade,
      kills,
      level,
      score,
      xpRatio: xp / Math.max(1, xpTarget),
      upgrades,
      upgradeChoice,
      runSummary,
      hazardWarning,
    });

    composer.render();
  };

  rafId = window.requestAnimationFrame(tick);

  return {
    restart: () => {
      startNewRun();
    },
    dispose: () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      bridge.setGrade(0, 0);

      hud.dispose();
      entities.dispose();
      hero.dispose();
      arena.dispose();

      composer.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      container.style.position = prevPosition;
      container.style.overflow = prevOverflow;
    },
  };
}
