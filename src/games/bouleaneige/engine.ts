import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { GameBridge, MountedGame } from '../../core/types';
import {
  GLOBE_CENTER_Y,
  STRUCTURES_PER_LEVEL,
  TOTAL_STRUCTURES,
  VILLAGE_MILESTONES,
  type CameraViewMode,
} from './constants';
import { createGlassDomeSystem } from './glassDome';
import { createBouleHud } from './hud';
import { createMusicBoxAudio } from './musicBoxAudio';
import { createMusicBoxBase } from './musicBoxBase';
import { createParlorSystem } from './parlor';
import { createBouleTextures } from './textures';
import { createVillageSystem } from './village';

export function mountBouleANeige(
  container: HTMLElement,
  bridge: GameBridge,
): MountedGame {
  let disposed = false;
  let rafId = 0;

  const prevPosition = container.style.position;
  if (!prevPosition || prevPosition === 'static') {
    container.style.position = 'relative';
  }

  // =========================================================================
  // 1. RENDERER, SCENE, CAMERA & HALF-RES WARM BLOOM PIPELINE
  // =========================================================================
  const initWidth = Math.max(1, container.clientWidth);
  const initHeight = Math.max(1, container.clientHeight);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(initWidth, initHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.cursor = 'grab';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x160c07);

  const camera = new THREE.PerspectiveCamera(40, initWidth / initHeight, 0.25, 140);

  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(
      Math.max(1, Math.floor(initWidth / 2)),
      Math.max(1, Math.floor(initHeight / 2)),
    ),
    0.42, // warm gentle bloom strength
    0.36, // crisp soft radius
    0.8, // high threshold so tree star, chalet windows, fairy lights & golden flakes glow
  );
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  // =========================================================================
  // 2. WARM CANDLELIT WINTER PARLOR LIGHTING RIG
  // =========================================================================
  // Cool winter skylight above blending into warm mahogany bounce below
  const hemiLight = new THREE.HemisphereLight(0xdce9ff, 0x5c361d, 0.92);
  scene.add(hemiLight);

  // Warm main key light illuminating snow roofs, chalets & brass base
  const keyLight = new THREE.DirectionalLight(0xffe6bf, 1.65);
  keyLight.position.set(7.5, 13.5, 8.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.width = 1024;
  keyLight.shadow.mapSize.height = 1024;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 32;
  keyLight.shadow.camera.left = -7.5;
  keyLight.shadow.camera.right = 7.5;
  keyLight.shadow.camera.top = 7.5;
  keyLight.shadow.camera.bottom = -7.5;
  keyLight.shadow.bias = -0.0006;
  scene.add(keyLight);

  // Cool frosty winter window rim fill from the left
  const windowFill = new THREE.DirectionalLight(0x8cb8f0, 0.85);
  windowFill.position.set(-11, 7.5, -4);
  scene.add(windowFill);

  // Warm crackling fireplace accent light from the right
  const hearthLight = new THREE.PointLight(0xff943d, 22, 26, 1.6);
  hearthLight.position.set(9.5, 2.2, -3.5);
  scene.add(hearthLight);

  // Soft warm interior glow radiating from the central Christmas village square
  const villageGlowLight = new THREE.PointLight(0xffc96e, 3.2, 10.5, 1.8);
  villageGlowLight.position.set(0, 3.35, -0.1);
  scene.add(villageGlowLight);

  // =========================================================================
  // 3. BUILD WORLD SYSTEMS, AUDIO & HUD
  // =========================================================================
  const textures = createBouleTextures();
  const parlor = createParlorSystem(textures);
  const musicBoxBase = createMusicBoxBase(textures);
  const village = createVillageSystem(textures);
  const glassDome = createGlassDomeSystem(textures);
  const musicAudio = createMusicBoxAudio();

  scene.add(parlor.group);
  scene.add(musicBoxBase.group);
  scene.add(village.group);
  scene.add(glassDome.group);

  // Camera orbit & view state
  let cameraMode: CameraViewMode = 'global';
  let autoOrbit = true;
  // Starting azimuth ~0.64 rad frames both clockwork gears (+Z) & wind-up key (+X) like bouleaneige.jpg!
  let orbitAngle = 0.64;
  let targetOrbitOffset = 0;
  let smoothRadius = 17.4;
  let smoothCamY = 6.35;
  let smoothTargetY = 3.2;

  const hud = createBouleHud(container, {
    onToggleCameraMode() {
      cameraMode = cameraMode === 'global' ? 'village' : 'global';
    },
    onToggleAutoOrbit() {
      autoOrbit = !autoOrbit;
    },
  });

  // Optional gentle pointer drag to peek around the snow globe
  let isDragging = false;
  let lastPointerX = 0;
  const onPointerDown = (e: PointerEvent) => {
    bridge.audio.unlock();
    isDragging = true;
    lastPointerX = e.clientX;
    renderer.domElement.style.cursor = 'grabbing';
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - lastPointerX;
    lastPointerX = e.clientX;
    orbitAngle -= dx * 0.0065;
  };
  const onPointerUp = () => {
    if (!isDragging) return;
    isDragging = false;
    renderer.domElement.style.cursor = 'grab';
  };
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

  // =========================================================================
  // 4. COZY GAMEPLAY PROGRESSION STATE
  // =========================================================================
  let elapsed = 0;
  let energyProgress = 0; // 0..1 towards next structure / féerie wave
  let cozyLevel = 1;
  let postCompleteWaves = 0;
  let score = 0;
  let lastReportedScore = -1;
  let reportTimer = 0;

  // Soft Tourbillon Doré (optional gentle push surge)
  let swirlTimer = 0;
  let swirlCooldown = 0;
  let smoothSwirlBoost = 0;
  let rollingAvgPower = 90;
  let lastAppliedGrade = -99;

  const updateGrade = (gradePercent: number) => {
    const clamped = Math.max(0, Math.min(1, Math.round(gradePercent * 10) / 10));
    if (Math.abs(clamped - lastAppliedGrade) >= 0.1) {
      lastAppliedGrade = clamped;
      bridge.setGrade(clamped, 0);
    }
  };

  const seedStarterVillage = () => {
    // Immediately reveal the Grand Sapin, Gifts, and first glowing Chalet so frame 1 is cozy & alive
    for (let i = 0; i < 3; i++) {
      village.unlockNext();
    }
  };
  seedStarterVillage();

  const resetGame = () => {
    village.reset();
    seedStarterVillage();
    musicAudio.reset();
    energyProgress = 0;
    cozyLevel = 1;
    postCompleteWaves = 0;
    score = 0;
    lastReportedScore = -1;
    reportTimer = 0;
    swirlTimer = 0;
    swirlCooldown = 0;
    smoothSwirlBoost = 0;
    orbitAngle = 0.64;
    targetOrbitOffset = 0;
    updateGrade(0);
  };

  // Start with ultra-gentle flat 0% FTMS grade
  updateGrade(0);

  // =========================================================================
  // 5. RESPONSIVE RESIZE OBSERVER
  // =========================================================================
  const updateSize = (w: number, h: number) => {
    const safeW = Math.max(1, Math.floor(w));
    const safeH = Math.max(1, Math.floor(h));
    camera.aspect = safeW / safeH;
    camera.updateProjectionMatrix();
    renderer.setSize(safeW, safeH);
    composer.setSize(safeW, safeH);
    bloomPass.resolution.set(
      Math.max(1, Math.floor(safeW / 2)),
      Math.max(1, Math.floor(safeH / 2)),
    );
  };

  const resizeObserver = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        updateSize(width, height);
      }
    }
  });
  resizeObserver.observe(container);

  // =========================================================================
  // 6. MAIN ANIMATION LOOP
  // =========================================================================
  let lastFrameMs = performance.now();

  const updateCamera = (dt: number) => {
    if (autoOrbit && !isDragging) {
      // Serene, soothing orbit pace (~1 full gentle turn every ~75 seconds)
      orbitAngle += dt * 0.085;
    }

    const aspect = camera.aspect;
    const isPortrait = aspect < 0.95;

    // Frame the globe + pedestal gracefully across both wide desktop & portrait phones
    const desiredRadius =
      cameraMode === 'global'
        ? isPortrait
          ? 21.8
          : 17.2
        : isPortrait
          ? 12.8
          : 10.6;
    const desiredY = cameraMode === 'global' ? 6.15 : 4.65;
    const desiredTargetY = cameraMode === 'global' ? 3.25 : 2.95;

    const lerpFactor = Math.min(1, dt * 2.8);
    smoothRadius += (desiredRadius - smoothRadius) * lerpFactor;
    smoothCamY += (desiredY - smoothCamY) * lerpFactor;
    smoothTargetY += (desiredTargetY - smoothTargetY) * lerpFactor;

    const finalAngle = orbitAngle + targetOrbitOffset;
    camera.position.set(
      Math.sin(finalAngle) * smoothRadius,
      smoothCamY + Math.sin(elapsed * 0.45) * 0.08,
      Math.cos(finalAngle) * smoothRadius,
    );
    camera.lookAt(0, smoothTargetY, 0);
  };

  const tick = (nowMs: number) => {
    if (disposed) return;
    rafId = window.requestAnimationFrame(tick);

    const rawDt = (nowMs - lastFrameMs) / 1000;
    lastFrameMs = nowMs;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    const paused = bridge.isPaused();
    const telemetry = bridge.getTelemetry();
    const profile = bridge.getProfile();
    const audioEnabled = bridge.audio.isEnabled();

    if (!paused) {
      elapsed += dt;

      const power = telemetry.fastPower;
      const isPedaling = telemetry.isPedaling || power > 8;
      // Visual pace (music box tempo, gears, train, snow) driven purely by watts (% FTP)
      const cadence = isPedaling ? Math.max(25, Math.min(115, (telemetry.ftpRatio || power / Math.max(100, profile.ftp)) * 95)) : 0;

      // Track soft rolling average power for gentle Tourbillon Doré detection
      if (isPedaling) {
        rollingAvgPower += (power - rollingAvgPower) * Math.min(1, dt * 0.25);
      }

      if (swirlCooldown > 0) swirlCooldown = Math.max(0, swirlCooldown - dt);
      if (swirlTimer > 0) swirlTimer = Math.max(0, swirlTimer - dt);

      // Optional gentle push triggers Tourbillon de Neige Dorée!
      const gentlePushThreshold = Math.max(profile.ftp * 0.85, rollingAvgPower + 28, 120);
      const triggerSwirl =
        isPedaling &&
        swirlTimer <= 0 &&
        swirlCooldown <= 0 &&
        (telemetry.isSurging || power >= gentlePushThreshold);

      if (triggerSwirl) {
        swirlTimer = 6.0;
        swirlCooldown = 14.0;
        score += 150;
        glassDome.triggerBurst(0, GLOBE_CENTER_Y + 0.5, 0, 36);
        musicAudio.playSwirlBurst(audioEnabled, paused);
        hud.showToast(
          '✦ Tourbillon de Neige Dorée !',
          'Les flocons d’or accélèrent la magie du village',
          'swirl',
        );
      }

      const swirlActive = swirlTimer > 0;
      const targetSwirl = swirlActive ? 1 : 0;
      smoothSwirlBoost += (targetSwirl - smoothSwirlBoost) * Math.min(1, dt * 3.0);

      // Whisper-light FTMS grade (0% flat relaxation, max +0.8% gentle warmth during swirl)
      const desiredGrade = swirlActive ? 0.8 : isPedaling ? 0.2 : 0.0;
      updateGrade(desiredGrade);

      // Pedaling gently winds the music box & fills Énergie Féerique
      if (isPedaling) {
        const ftpNorm = Math.max(0.32, Math.min(1.45, telemetry.ftpRatio || power / Math.max(100, profile.ftp)));
        // Calibrated so relaxed pedaling builds a new 3D structure roughly every ~7–9 seconds
        const swirlMultiplier = swirlActive ? 1.85 : 1.0;
        const fillRate = (0.095 + ftpNorm * 0.072) * swirlMultiplier;

        energyProgress += dt * fillRate;
        score += dt * (8 + ftpNorm * 10) * swirlMultiplier;

        if (energyProgress >= 1) {
          energyProgress -= 1;
          const unlocked = village.unlockNext();
          if (unlocked) {
            const builtNow = village.getUnlockedCount();
            const newLevel = Math.max(1, Math.ceil(builtNow / STRUCTURES_PER_LEVEL));
            const leveledUp = newLevel > cozyLevel;
            cozyLevel = newLevel;

            score += 100 + (leveledUp ? 250 : 0);

            // Golden sparkle poof right at the newly built structure!
            glassDome.triggerBurst(
              unlocked.milestone.focusX,
              unlocked.milestone.focusY,
              unlocked.milestone.focusZ,
              32,
            );

            musicAudio.playStructureUnlock(leveledUp, audioEnabled, paused);

            if (builtNow === TOTAL_STRUCTURES) {
              hud.showToast(
                `✨ ${unlocked.milestone.name}`,
                'Votre village de Noël est au complet · Niveau Cosy 10 !',
                'level',
              );
            } else if (leveledUp) {
              hud.showToast(
                `✨ ${unlocked.milestone.name}`,
                `Niveau Cosy ${cozyLevel} atteint !`,
                'level',
              );
            } else {
              hud.showToast(
                `✨ ${unlocked.milestone.name}`,
                `Structure ${builtNow}/${TOTAL_STRUCTURES} ajoutée au village`,
                'build',
              );
            }
          } else {
            // Post-30/30 endless cozy féerie celebration waves!
            postCompleteWaves++;
            cozyLevel = 10 + postCompleteWaves;
            score += 300;
            glassDome.triggerBurst(0, GLOBE_CENTER_Y + 0.6, 0, 42);
            musicAudio.playStructureUnlock(true, audioEnabled, paused);
            hud.showToast(
              `✦ Grande Féerie · Niveau Cosy ${cozyLevel}`,
              'Le village scintille sous la neige dorée',
              'level',
            );
          }
        }
      }

      // Update Web Audio music-box melody softly in sync with cadence
      musicAudio.update(dt, cadence, isPedaling, audioEnabled, paused);

      // Update cozy lighting warmth as village grows
      const builtFraction = village.getUnlockedCount() / TOTAL_STRUCTURES;
      hearthLight.intensity =
        21 + Math.sin(elapsed * 4.7) * 2.2 + Math.cos(elapsed * 10.1) * 1.1;
      villageGlowLight.intensity =
        2.0 + builtFraction * 4.2 + smoothSwirlBoost * 2.8 + Math.sin(elapsed * 2.6) * 0.25;

      // Update 3D subsystems
      parlor.update(elapsed, smoothSwirlBoost);
      musicBoxBase.update(dt, cadence, isPedaling, smoothSwirlBoost);
      village.update(dt, elapsed, cadence, isPedaling, smoothSwirlBoost);
      glassDome.update(dt, elapsed, cadence, isPedaling, smoothSwirlBoost);
      updateCamera(dt);

      // Throttled score reporting to host app
      reportTimer += dt;
      const roundedScore = Math.floor(score);
      if (reportTimer >= 1.5 && roundedScore !== lastReportedScore) {
        reportTimer = 0;
        lastReportedScore = roundedScore;
        bridge.reportScore(roundedScore, {
          structures: `${village.getUnlockedCount()}/${TOTAL_STRUCTURES}`,
          cozyLevel,
        });
      }

      // Update HUD
      const built = village.getUnlockedCount();
      const nextMilestone = built < TOTAL_STRUCTURES ? VILLAGE_MILESTONES[built] : null;
      hud.update({
        cozyLevel,
        structuresBuilt: built,
        nextMilestoneName: nextMilestone ? nextMilestone.name : null,
        energyProgress,
        powerWatts: telemetry.power,
        cadenceRpm: cadence,
        sparkles: score,
        swirlActive,
        isPedaling,
        cameraMode,
        autoOrbit,
      });
    }

    composer.render();
  };

  rafId = window.requestAnimationFrame(tick);

  return {
    restart() {
      resetGame();
    },
    dispose() {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);

      bridge.setGrade(0, 0);
      musicAudio.dispose();
      hud.dispose();
      parlor.dispose();
      musicBoxBase.dispose();
      village.dispose();
      glassDome.dispose();
      textures.dispose();

      composer.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      container.style.position = prevPosition;
    },
  };
}
