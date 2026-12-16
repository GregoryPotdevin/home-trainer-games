import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { GameBridge, MountedGame } from '../../core/types';
import { createChristmasAudio } from './audio';
import {
  CHAPTERS,
  LANDMARKS_PER_CHAPTER,
  SLEIGH_BASE_Y,
  clamp,
  computeGentleGrade,
  damp,
  valleyCenterX,
  valleyElevation,
  valleySlopeX,
} from './constants';
import { createEtoileNoelHud } from './hud';
import { createSkySystem } from './sky';
import { createSleighSystem } from './sleigh';
import { createSnowSystem } from './snow';
import { createValleySystem, type LitEvent } from './valley';

export function mountEtoileNoel(
  container: HTMLElement,
  bridge: GameBridge,
): MountedGame {
  let disposed = false;
  let rafId = 0;

  // Ensure container can host absolute overlays cleanly
  const prevPosition = container.style.position;
  if (!prevPosition || prevPosition === 'static') {
    container.style.position = 'relative';
  }

  // =========================================================================
  // 1. RENDERER, SCENE, CAMERA & HALF-RES BLOOM POST-PROCESSING
  // =========================================================================
  const width = Math.max(1, container.clientWidth);
  const height = Math.max(1, container.clientHeight);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const sceneFog = new THREE.Fog(CHAPTERS[0].fogColor, 110, 330);
  scene.fog = sceneFog;

  const camera = new THREE.PerspectiveCamera(50, width / height, 0.5, 520);
  camera.position.set(-3.4, SLEIGH_BASE_Y + 3.2, 11.4);

  // Half-resolution UnrealBloomPass so warm windows, fairy lights, stardust & aurora glow warmly at 60 FPS
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(
      Math.max(1, Math.floor(width / 2)),
      Math.max(1, Math.floor(height / 2)),
    ),
    0.45,
    0.4,
    0.78,
  );
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  // =========================================================================
  // 2. TWILIGHT ALPINE LIGHTING
  // =========================================================================
  // Soft starry twilight sky light + cool snow ground bounce
  const hemiLight = new THREE.HemisphereLight(0x88b2e8, 0x2c3c5c, 1.05);
  scene.add(hemiLight);

  // Crisp pale moonlight rim grazing snow peaks & pine tops
  const moonLight = new THREE.DirectionalLight(0xcfe0ff, 1.15);
  moonLight.position.set(-45, 72, -35);
  scene.add(moonLight);

  // Warm gentle horizon fill from the twilight sunset glow
  const horizonFill = new THREE.DirectionalLight(0xffcfa0, 0.42);
  horizonFill.position.set(18, 16, -90);
  scene.add(horizonFill);

  // =========================================================================
  // 3. WORLD SYSTEMS, AUDIO & FROSTED-GLASS HUD
  // =========================================================================
  const sky = createSkySystem();
  scene.add(sky.group);

  const valley = createValleySystem();
  scene.add(valley.group);

  const sleigh = createSleighSystem();
  scene.add(sleigh.group);
  scene.add(sleigh.trailGroup);

  const snow = createSnowSystem(1500);
  scene.add(snow.points);

  const christmasAudio = createChristmasAudio(bridge);
  const hud = createEtoileNoelHud(container);

  // =========================================================================
  // 4. COZY GAME STATE
  // =========================================================================
  let simTime = 0;
  let worldDist = 0;
  let forwardSpeed = 4.0;
  let sleighX = valleyCenterX(0);
  let sleighY = SLEIGH_BASE_Y;
  let bankAngle = 0;

  let chapterIndex = 0;
  let chaptersCompleted = 0;
  let villageLit = 0;
  let totalLandmarksLit = 0;
  let blessingsTriggered = 0;
  let score = 0;

  let magicGlow = 18; // Start with a welcoming touch of golden glow
  let blessingTimer = 0;
  let blessingCooldown = 0;
  let auroraBoost = 0.28;
  let baselineWatts = 95;
  let coastingDuration = 0;
  let chimeCounter = 0;
  let lastGradePush = -1;
  let lastScoreReport = 0;
  let lastSpecialToastTime = -10;

  const sleighPos = new THREE.Vector3(sleighX, sleighY, 0);
  const lookTarget = new THREE.Vector3();
  const tmpFogCol = new THREE.Color();

  function initBaseline(): void {
    const profile = bridge.getProfile();
    baselineWatts = clamp(profile.ftp * 0.48, 72, 130);
  }

  function resetState(): void {
    simTime = 0;
    worldDist = 0;
    forwardSpeed = 4.5;
    sleighX = valleyCenterX(0);
    sleighY = SLEIGH_BASE_Y;
    bankAngle = 0;

    chapterIndex = 0;
    chaptersCompleted = 0;
    villageLit = 0;
    totalLandmarksLit = 0;
    blessingsTriggered = 0;
    score = 0;

    magicGlow = 18;
    blessingTimer = 0;
    blessingCooldown = 0;
    auroraBoost = 0.28;
    coastingDuration = 0;
    chimeCounter = 0;
    lastGradePush = -1;
    lastScoreReport = 0;
    lastSpecialToastTime = -10;

    initBaseline();
    valley.reset();
    sleigh.reset(sleighX, sleighY);

    sceneFog.color.setHex(CHAPTERS[0].fogColor);
    camera.position.set(sleighX - 3.6, sleighY + 3.2, 11.4);
    lookTarget.set(sleighX + 2.2, sleighY - 0.85, -34);
    camera.lookAt(lookTarget);

    hud.showToast(`✨ ${CHAPTERS[0].name} — Bonne glisse étoilée !`);
  }

  function pushScore(force = false): void {
    if (!force && simTime - lastScoreReport < 2.5) return;
    lastScoreReport = simTime;
    bridge.reportScore(Math.round(score), {
      chalets: totalLandmarksLit,
      chapitres: chaptersCompleted + 1,
      benedictions: blessingsTriggered,
    });
  }

  function handleLitEvents(events: LitEvent[], fromBlessing: boolean): void {
    if (events.length === 0) return;

    let playedTree = false;
    let playedChalet = false;

    for (const ev of events) {
      totalLandmarksLit += 1;
      villageLit += 1;

      if (ev.kind === 'grandTree') {
        score += 110;
        magicGlow = Math.min(100, magicGlow + (fromBlessing ? 0 : 7));
        if (!fromBlessing && !playedTree) {
          christmasAudio.playTreeChime();
          playedTree = true;
          if (simTime - lastSpecialToastTime > 4.2) {
            hud.showToast('✨ Grand Sapin illuminé !');
            lastSpecialToastTime = simTime;
          }
        }
      } else if (ev.kind === 'starArch') {
        score += 140;
        magicGlow = Math.min(100, magicGlow + (fromBlessing ? 0 : 12));
        auroraBoost = Math.min(1.0, auroraBoost + 0.28);
        if (!fromBlessing && !playedTree) {
          christmasAudio.playTreeChime();
          playedTree = true;
          if (simTime - lastSpecialToastTime > 4.2) {
            hud.showToast('🌟 Arche d’Étoile illuminée !');
            lastSpecialToastTime = simTime;
          }
        }
      } else if (ev.kind === 'chalet') {
        score += 65;
        magicGlow = Math.min(100, magicGlow + (fromBlessing ? 0 : 3.5));
        if (!fromBlessing && !playedChalet) {
          christmasAudio.playChaletChime(chimeCounter++);
          playedChalet = true;
        }
      } else {
        score += 40;
        magicGlow = Math.min(100, magicGlow + (fromBlessing ? 0 : 2.5));
        if (!fromBlessing && !playedChalet) {
          christmasAudio.playChaletChime(chimeCounter++);
          playedChalet = true;
        }
      }

      // Check chapter completion (25/25 Village Illuminé!)
      if (villageLit >= LANDMARKS_PER_CHAPTER) {
        villageLit = 0;
        chaptersCompleted += 1;
        chapterIndex = (chapterIndex + 1) % CHAPTERS.length;
        score += 500;
        auroraBoost = 1.0;

        sky.triggerFireworks(sleighX);
        christmasAudio.playChapterCelebration();
        hud.showToast(
          `🎄 Village enchanté ! · ${CHAPTERS[chapterIndex].name}`,
        );
        lastSpecialToastTime = simTime;
        pushScore(true);
      }
    }
  }

  function triggerStarburstBlessing(): void {
    blessingsTriggered += 1;
    blessingTimer = 4.4;
    blessingCooldown = 6.5;
    magicGlow = 12;
    auroraBoost = 1.0;
    score += 240;

    sleigh.triggerBlessingWave();
    christmasAudio.playStarburstBlessing();

    const blessedEvents = valley.triggerBlessingIllumination(sleighPos, 74);
    handleLitEvents(blessedEvents, true);

    const blessingToasts = [
      '❄️ Aurore Boréale éveillée !',
      '⭐ Bénédiction d’Étoile sur la vallée !',
      '✨ Pluie d’étoiles de Noël !',
    ] as const;
    hud.showToast(
      blessingToasts[(blessingsTriggered - 1) % blessingToasts.length],
    );
    lastSpecialToastTime = simTime;
    pushScore(true);
  }

  // Initialize starting state
  resetState();

  // =========================================================================
  // 5. RESPONSIVE RESIZE HANDLING
  // =========================================================================
  function handleResize(): void {
    if (disposed) return;
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloomPass.setSize(
      Math.max(1, Math.floor(w / 2)),
      Math.max(1, Math.floor(h / 2)),
    );
  }

  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(container);
  window.addEventListener('resize', handleResize);

  // =========================================================================
  // 6. MAIN COZY 60 FPS ANIMATION LOOP
  // =========================================================================
  let lastTs = performance.now();

  function tick(now: number): void {
    if (disposed) return;
    rafId = window.requestAnimationFrame(tick);

    const rawDt = (now - lastTs) / 1000;
    lastTs = now;

    if (bridge.isPaused()) {
      composer.render();
      return;
    }

    const dt = Math.min(rawDt, 0.05);
    simTime += dt;

    const telemetry = bridge.getTelemetry();
    const profile = bridge.getProfile();
    const watts = Math.max(0, telemetry.fastPower || telemetry.power || 0);
    const displayWatts = Math.max(0, telemetry.power || telemetry.fastPower || 0);
    const rpm = Math.max(0, telemetry.cadence || 0);
    const isPedaling = telemetry.isPedaling || watts >= 18 || rpm >= 20;

    // Track gentle cruising baseline (never demanding, comfortable at 70-130 W)
    if (isPedaling && watts >= 40) {
      baselineWatts = damp(
        baselineWatts,
        clamp(watts, 65, Math.max(130, profile.ftp * 0.85)),
        0.055,
        dt,
      );
      coastingDuration = 0;
    } else {
      coastingDuration += dt;
    }

    // Serene gliding speed: cozy & effortless at 70-130 W, gentle drift when coasting
    let targetSpeed = 1.9;
    if (isPedaling) {
      const normalizedEffort = clamp(watts / 120, 0.25, 1.85);
      const cadenceBonus = clamp((rpm - 50) / 45, 0, 1) * 2.4;
      targetSpeed = 8.8 + normalizedEffort * 6.4 + cadenceBonus;
    }
    if (blessingTimer > 0) {
      targetSpeed += 2.6;
    }
    forwardSpeed = damp(forwardSpeed, targetSpeed, 2.2, dt);
    worldDist += forwardSpeed * dt;

    // Gentle passive distance magic points while pedaling
    if (isPedaling) {
      score += forwardSpeed * dt * 0.45;
    }

    // Smoothly fill Magic Glow gauge during steady pedaling
    if (blessingTimer > 0) {
      blessingTimer = Math.max(0, blessingTimer - dt);
    }
    if (blessingCooldown > 0) {
      blessingCooldown = Math.max(0, blessingCooldown - dt);
    }

    if (isPedaling && blessingTimer <= 0) {
      const smoothCadenceFactor = rpm >= 62 ? 1.25 : 1.0;
      const steadyFill = (3.8 + clamp(watts / 110, 0.35, 1.35) * 2.4) * smoothCadenceFactor;
      magicGlow = Math.min(100, magicGlow + steadyFill * dt);
    }

    // Smooth valley centerline glide + gentle banking
    const targetX = valleyCenterX(worldDist) - 2.1; // Slight scenic offset framing the right lake & left pines
    const slope = valleySlopeX(worldDist);
    const elev = valleyElevation(worldDist);
    const targetY =
      SLEIGH_BASE_Y + elev * 0.42 + (blessingTimer > 0 ? 0.55 : 0);

    sleighX = damp(sleighX, targetX, 3.2, dt);
    sleighY = damp(sleighY, targetY, 2.8, dt);
    const targetBank = clamp(-slope * 1.45, -0.22, 0.22);
    bankAngle = damp(bankAngle, targetBank, 3.5, dt);

    sleighPos.set(sleighX, sleighY, 0);

    // Aurora Borealis intensity responds organically to Magic Glow + Starburst Blessings
    const targetAurora = clamp(
      0.34 + (magicGlow / 100) * 0.42 + (blessingTimer > 0 ? 0.45 : 0),
      0.3,
      1.0,
    );
    auroraBoost = damp(auroraBoost, targetAurora, 1.4, dt);

    // Update world systems
    const blessingPulse = blessingTimer > 0 ? Math.min(1, blessingTimer / 1.8) : 0;
    sleigh.update(
      simTime,
      dt,
      sleighX,
      sleighY,
      bankAngle,
      forwardSpeed,
      magicGlow / 100,
      blessingPulse,
    );

    const autoIllumRadius = blessingTimer > 0 ? 52 : 34;
    const valleyResult = valley.update(
      simTime,
      dt,
      worldDist,
      chapterIndex,
      auroraBoost,
      sleighPos,
      autoIllumRadius,
    );

    handleLitEvents(valleyResult.newlyLit, false);

    // Soft Optional Interaction: Golden Starburst Blessing!
    const gentlePushThreshold = Math.max(baselineWatts * 1.15, baselineWatts + 14);
    const isGentlePush =
      isPedaling && (watts >= gentlePushThreshold || rpm >= 76);
    const blessingReady =
      blessingCooldown <= 0 &&
      blessingTimer <= 0 &&
      ((magicGlow >= 65 && valleyResult.approachingSpecial) || magicGlow >= 85);

    if (
      blessingCooldown <= 0 &&
      blessingTimer <= 0 &&
      ((blessingReady && isGentlePush) || magicGlow >= 99.6)
    ) {
      triggerStarburstBlessing();
    }

    // Update sky, snow & smooth chapter fog tint
    const ch = CHAPTERS[chapterIndex % CHAPTERS.length];
    tmpFogCol.setHex(ch.fogColor);
    sceneFog.color.lerp(tmpFogCol, 1 - Math.exp(-0.9 * dt));

    sky.update(simTime, dt, chapterIndex, auroraBoost, sleighX);
    snow.update(simTime, dt, forwardSpeed, sleighPos, blessingPulse);

    // Cinematic 3/4 rear-left camera framing matching etoilenoel.jpg
    const aheadX = valleyCenterX(worldDist + 34);
    const camTargetX = sleighX - 2.9 - bankAngle * 2.5;
    const camTargetY = sleighY + 2.85;
    const camTargetZ = 10.6;

    camera.position.x = damp(camera.position.x, camTargetX, 3.6, dt);
    camera.position.y = damp(camera.position.y, camTargetY, 3.0, dt);
    camera.position.z = damp(camera.position.z, camTargetZ, 3.0, dt);

    lookTarget.set(
      damp(lookTarget.x, aheadX + 2.2, 3.2, dt),
      sleighY - 0.85,
      -34,
    );
    camera.lookAt(lookTarget);

    // Ultra-gentle FTMS grade (0.0% to +1.5% max, throttled)
    if (simTime - lastGradePush >= 0.45) {
      lastGradePush = simTime;
      const grade = computeGentleGrade(worldDist, blessingTimer > 0);
      bridge.setGrade(Number(grade.toFixed(2)), 0);
    }

    // Periodic score sync
    pushScore(false);

    // Update serene frosted-glass HUD
    hud.update({
      watts: displayWatts,
      rpm,
      villageLit,
      villageTarget: LANDMARKS_PER_CHAPTER,
      chapterName: ch.name,
      magicGlowPct: magicGlow,
      blessingReady,
      blessingActive: blessingTimer > 0,
      isCoastingLong: coastingDuration > 4.5,
    });

    composer.render();
  }

  rafId = window.requestAnimationFrame(tick);

  function restart(): void {
    if (disposed) return;
    resetState();
    bridge.setGrade(0, 0);
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    window.cancelAnimationFrame(rafId);
    resizeObserver.disconnect();
    window.removeEventListener('resize', handleResize);

    if (score > 0) {
      bridge.reportScore(Math.round(score), {
        chalets: totalLandmarksLit,
        chapitres: chaptersCompleted + 1,
        benedictions: blessingsTriggered,
      });
    }
    bridge.setGrade(0, 0);

    hud.dispose();
    christmasAudio.dispose();
    sky.dispose();
    valley.dispose();
    sleigh.dispose();
    snow.dispose();

    bloomPass.dispose();
    composer.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  }

  return {
    dispose,
    restart,
  };
}
