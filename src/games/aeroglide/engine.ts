import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { GameBridge, MountedGame } from '../../core/types';
import { createCanyonSystem } from './canyon';
import {
  ALT_MAX,
  ALT_MIN,
  BASE_SPEED,
  CADENCE_BOOST_RPM,
  MAX_COMBO,
  MAX_SPEED,
  RINGS_PER_STAGE,
  STAGE_THEMES,
  altitudeToNorm,
  canyonCenterX,
  canyonSlopeX,
  ftpToAltitude,
} from './constants';
import { createGliderSystem } from './glider';
import { createAeroGlideHud } from './hud';
import { createRingSystem } from './rings';
import { createSkySystem } from './sky';

export function mountAeroGlide(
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
  // 1. RENDERER, SCENE, CAMERA & POST-PROCESSING (BLOOM)
  // =========================================================================
  const width = Math.max(1, container.clientWidth);
  const height = Math.max(1, container.clientHeight);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const initialTheme = STAGE_THEMES[0];

  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(initialTheme.fogColor, initialTheme.fogDensity);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(56, width / height, 0.5, 950);

  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    0.42, // subtle warm bloom strength
    0.55, // soft atmospheric radius
    0.78, // threshold so only glowing golden rings, sun & bright brass bloom
  );
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  // =========================================================================
  // 2. GOLDEN-HOUR LIGHTING RIG
  // =========================================================================
  const hemiLight = new THREE.HemisphereLight(
    initialTheme.hemiSky,
    initialTheme.hemiGround,
    1.15,
  );
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(
    initialTheme.sunColor,
    initialTheme.dirIntensity,
  );
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 1024;
  sunLight.shadow.mapSize.height = 1024;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 260;
  sunLight.shadow.camera.left = -58;
  sunLight.shadow.camera.right = 58;
  sunLight.shadow.camera.top = 58;
  sunLight.shadow.camera.bottom = -58;
  sunLight.shadow.bias = -0.0007;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Subtle warm rim fill light behind-above glider so wooden grain & brass gleam
  const rimLight = new THREE.DirectionalLight(0xffcf94, 0.55);
  rimLight.position.set(-18, 24, 30);
  scene.add(rimLight);

  // =========================================================================
  // 3. WORLD SYSTEMS & HUD
  // =========================================================================
  const sky = createSkySystem(initialTheme);
  scene.add(sky.mesh);

  const canyon = createCanyonSystem();
  scene.add(canyon.root);

  const rings = createRingSystem();
  scene.add(rings.root);

  const glider = createGliderSystem();
  scene.add(glider.root);
  scene.add(glider.trailGroup);

  const hud = createAeroGlideHud(container);

  // =========================================================================
  // 4. GAMEPLAY & FLIGHT STATE
  // =========================================================================
  const playerPos = new THREE.Vector3(canyonCenterX(0), ftpToAltitude(0.72), 0);
  let prevPlayerZ = 0;
  let altVel = 0;
  let lateralOffset = 0;
  let smoothBank = 0;
  let smoothFov = 56;

  let score = 0;
  let combo = 1;
  let ringsHitTotal = 0;
  let ringsInStage = 0;
  let stage = 1;
  let perfectCount = 0;

  let tailwindTimer = 0;
  let cameraShake = 0;
  let grazeCooldown = 0;
  let elapsed = 0;

  // FTMS smart trainer throttling state
  let lastSentGrade = 0;
  let lastSentWind = 0;
  let ftmsTimer = 0;

  // Reusable scratch objects (zero per-frame GC churn)
  const camTargetPos = new THREE.Vector3();
  const camLookAt = new THREE.Vector3();
  const tmpFogColor = new THREE.Color();
  const tmpHemiSky = new THREE.Color();
  const tmpHemiGround = new THREE.Color();
  const tmpSunColor = new THREE.Color();

  function initRun(): void {
    playerPos.set(canyonCenterX(0), ftpToAltitude(0.72), 0);
    prevPlayerZ = 0;
    altVel = 0;
    lateralOffset = 0;
    smoothBank = 0;
    smoothFov = 56;

    score = 0;
    combo = 1;
    ringsHitTotal = 0;
    ringsInStage = 0;
    stage = 1;
    perfectCount = 0;

    tailwindTimer = 0;
    cameraShake = 0;
    grazeCooldown = 0;

    canyon.reset();
    rings.reset(canyon.getArchCrownNearZ);

    glider.root.position.copy(playerPos);
    glider.resetTrails();

    // Snap camera immediately behind glider
    camera.position.set(playerPos.x - 1.2, playerPos.y + 4.0, playerPos.z + 12.2);
    camera.lookAt(playerPos.x + 1.5, playerPos.y + 0.6, playerPos.z - 36);

    lastSentGrade = 0;
    lastSentWind = 0;
    bridge.setGrade(0, 0);

    hud.showPopup('AEROGLIDE 3D', 'PEDAL TO CLIMB · FLY THROUGH GOLDEN RINGS', 'stage');
  }

  initRun();

  // =========================================================================
  // 5. RESIZE OBSERVER
  // =========================================================================
  const resizeObserver = new ResizeObserver(() => {
    if (disposed) return;
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloomPass.resolution.set(w, h);
  });
  resizeObserver.observe(container);

  // =========================================================================
  // 6. MAIN 60 FPS ANIMATION LOOP
  // =========================================================================
  let lastTime = performance.now();

  function tick(now: number): void {
    if (disposed) return;
    rafId = window.requestAnimationFrame(tick);

    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(rawDt, 0.05);

    const paused = bridge.isPaused();
    if (!paused) {
      stepSimulation(dt);
    }

    composer.render();
  }

  function stepSimulation(dt: number): void {
    elapsed += dt;

    const telemetry = bridge.getTelemetry();
    const theme = STAGE_THEMES[(stage - 1) % STAGE_THEMES.length];

    // 1. Cadence -> forward cruise speed + high-cadence boost
    const cadence = telemetry.cadence;
    const cadenceNorm = THREE.MathUtils.clamp((cadence - 50) / 60, 0, 1);
    const cadenceBoost = cadence >= CADENCE_BOOST_RPM && telemetry.power > 20;
    const inHeadwind = canyon.isInHeadwind(playerPos);

    if (tailwindTimer > 0) {
      tailwindTimer = Math.max(0, tailwindTimer - dt);
    }
    if (grazeCooldown > 0) {
      grazeCooldown = Math.max(0, grazeCooldown - dt);
    }

    const stageSpeedAdd = Math.min(12, (stage - 1) * 2.4);
    const boostSpeed = tailwindTimer > 0 ? 11 * Math.min(1, tailwindTimer * 0.8) : 0;
    const headwindDrag = inHeadwind ? -6.5 : 0;
    const forwardSpeed = Math.max(
      26,
      THREE.MathUtils.lerp(BASE_SPEED, MAX_SPEED, cadenceNorm) +
        stageSpeedAdd +
        boostSpeed +
        headwindDrag,
    );

    prevPlayerZ = playerPos.z;
    playerPos.z -= forwardSpeed * dt;

    // 2. Watts (ftpRatio) -> velvety spring-damped target altitude
    const targetAlt = ftpToAltitude(telemetry.ftpRatio);
    const stiffness = 14.5;
    const damping = 6.6;
    const altForce = (targetAlt - playerPos.y) * stiffness - altVel * damping;
    altVel += altForce * dt;
    playerPos.y = THREE.MathUtils.clamp(
      playerPos.y + altVel * dt,
      ALT_MIN - 1.2,
      ALT_MAX + 2.0,
    );

    // 3. Smooth canyon spline tracking + cadence-assisted ring alignment
    const centerAtZ = canyonCenterX(playerPos.z);
    const nextRingX = rings.getNextRingX();
    const desiredOffset = THREE.MathUtils.clamp(nextRingX - centerAtZ, -8, 8);
    // Higher cadence improves lateral responsiveness and gentle playful weave
    const alignResponsiveness = 1.6 + cadenceNorm * 2.2;
    const subtleWeave = Math.sin(elapsed * 1.15) * (0.65 + cadenceNorm * 0.65);
    lateralOffset = THREE.MathUtils.lerp(
      lateralOffset,
      desiredOffset + subtleWeave,
      Math.min(1, dt * alignResponsiveness),
    );

    const prevX = playerPos.x;
    playerPos.x = centerAtZ + lateralOffset;
    const vx = (playerPos.x - prevX) / Math.max(dt, 0.001);

    // 4. Glider heading, banking & visual articulation
    const slope = canyonSlopeX(playerPos.z);
    const headingYaw = Math.atan(-slope - vx * 0.012);
    const targetBank = THREE.MathUtils.clamp(-vx * 0.028 - slope * 0.45, -0.44, 0.44);
    smoothBank = THREE.MathUtils.lerp(smoothBank, targetBank, Math.min(1, dt * 6));

    glider.root.position.copy(playerPos);
    glider.root.rotation.y = headingYaw;
    glider.update({
      dt,
      elapsed,
      climbRate: altVel,
      bankAngle: smoothBank,
      speedRatio: cadenceNorm,
      boostAmount: Math.min(1, tailwindTimer / 1.5),
      cadenceBoost,
    });

    // 5. Stream procedural canyon & update sky/lighting theme
    canyon.update(playerPos.z, dt, elapsed);
    sky.update(playerPos, theme, dt, elapsed);

    const envLerp = Math.min(1, dt * 0.75);
    tmpFogColor.setHex(theme.fogColor);
    fog.color.lerp(tmpFogColor, envLerp);
    fog.density = THREE.MathUtils.lerp(fog.density, theme.fogDensity, envLerp);

    tmpHemiSky.setHex(theme.hemiSky);
    tmpHemiGround.setHex(theme.hemiGround);
    tmpSunColor.setHex(theme.sunColor);
    hemiLight.color.lerp(tmpHemiSky, envLerp);
    hemiLight.groundColor.lerp(tmpHemiGround, envLerp);
    sunLight.color.lerp(tmpSunColor, envLerp);
    sunLight.intensity = THREE.MathUtils.lerp(
      sunLight.intensity,
      theme.dirIntensity,
      envLerp,
    );

    // Keep shadow frustum anchored around the glider
    sunLight.position
      .copy(playerPos)
      .addScaledVector(sky.sunDirection, 125);
    sunLight.target.position.set(playerPos.x, playerPos.y - 6, playerPos.z - 22);
    sunLight.target.updateMatrixWorld();

    // 6. Golden Ring collisions & scoring
    const ringEvent = rings.update({
      playerPos,
      prevPlayerZ,
      dt,
      elapsed,
      stage,
      cadenceBoost,
      getArchCrownNearZ: canyon.getArchCrownNearZ,
    });

    if (ringEvent.type === 'hit') {
      ringsHitTotal += 1;
      ringsInStage += 1;
      const basePts = ringEvent.perfect ? 500 : 250;
      const cadenceMult = cadenceBoost ? 1.2 : 1.0;
      const gained = Math.round(basePts * combo * cadenceMult);
      score += gained;
      if (ringEvent.perfect) {
        perfectCount += 1;
      }

      bridge.audio.playRing(combo);
      if (tailwindTimer < 0.8) {
        bridge.audio.playBoost();
      }
      tailwindTimer = 2.4;

      combo = Math.min(MAX_COMBO, combo + 1);
      hud.pulseCombo();

      // Check stage progression every 20 rings
      if (ringsInStage >= RINGS_PER_STAGE) {
        stage += 1;
        ringsInStage = 0;
        const stageBonus = 1500;
        score += stageBonus;
        bridge.audio.playLevelUp();
        bridge.reportScore(score, {
          stage,
          rings: ringsHitTotal,
          perfects: perfectCount,
        });
        const nextTheme = STAGE_THEMES[(stage - 1) % STAGE_THEMES.length];
        hud.showPopup(
          `STAGE ${stage} · ${nextTheme.name.toUpperCase()}`,
          `STAGE CLEAR +${stageBonus.toLocaleString('en-US')}`,
          'stage',
        );
      } else {
        hud.showPopup(
          ringEvent.perfect ? 'PERFECT!' : 'RING CLEAR',
          `+${gained.toLocaleString('en-US')}${cadenceBoost ? ' · 90+ RPM' : ''}`,
          ringEvent.perfect ? 'perfect' : 'gold',
        );
        // Report high score periodically so progress is never lost
        if (ringsHitTotal % 5 === 0) {
          bridge.reportScore(score, {
            stage,
            rings: ringsHitTotal,
            perfects: perfectCount,
          });
        }
      }
    } else if (ringEvent.type === 'miss') {
      if (combo > 1) {
        combo = 1;
      }
    }

    // 7. Gentle rock graze detection (non-punishing workout flow)
    if (grazeCooldown <= 0 && canyon.checkGraze(playerPos)) {
      grazeCooldown = 1.4;
      cameraShake = 0.85;
      combo = 1;
      tailwindTimer = 0;
      bridge.audio.playImpact();
      rings.spawnBurst(playerPos, 18, 0.7);
      hud.showPopup('GRAZED!', 'COMBO RESET', 'warn');
    }

    // 8. FTMS smart trainer grade / wind resistance feedback
    let desiredGrade = 0;
    let desiredWind = 0;
    let windMode: 'normal' | 'headwind' | 'tailwind' = 'normal';

    if (inHeadwind) {
      desiredGrade = 5;
      desiredWind = 8;
      windMode = 'headwind';
    } else if (tailwindTimer > 0) {
      desiredGrade = -2;
      desiredWind = -4;
      windMode = 'tailwind';
    } else {
      // Gentle natural climb feel when ascending steeply
      desiredGrade = THREE.MathUtils.clamp(Math.round(altVel * 0.22 * 2) / 2, -1, 2.5);
      desiredWind = 0;
    }

    ftmsTimer += dt;
    if (
      ftmsTimer >= 0.35 &&
      (Math.abs(desiredGrade - lastSentGrade) >= 0.5 ||
        Math.abs(desiredWind - lastSentWind) >= 1)
    ) {
      ftmsTimer = 0;
      lastSentGrade = desiredGrade;
      lastSentWind = desiredWind;
      bridge.setGrade(desiredGrade, desiredWind);
    }

    // 9. Cinematic Third-Person Chase Camera (matching aeroglide.jpg composition!)
    const targetFov = 56 + cadenceNorm * 3.5 + (tailwindTimer > 0 ? 4.5 : 0);
    smoothFov = THREE.MathUtils.lerp(smoothFov, targetFov, Math.min(1, dt * 4));
    if (Math.abs(camera.fov - smoothFov) > 0.05) {
      camera.fov = smoothFov;
      camera.updateProjectionMatrix();
    }

    if (cameraShake > 0) {
      cameraShake = Math.max(0, cameraShake - dt * 2.4);
    }
    const shakeX = (Math.random() - 0.5) * cameraShake * 1.4;
    const shakeY = (Math.random() - 0.5) * cameraShake * 1.1;

    // Slight lower-left glider framing so upcoming canyon arches & golden rings command the vista
    camTargetPos.set(
      playerPos.x - 1.15 - smoothBank * 2.4 + shakeX,
      playerPos.y + 4.15 - altVel * 0.06 + shakeY,
      playerPos.z + 12.2 + (tailwindTimer > 0 ? 1.1 : 0),
    );
    camera.position.lerp(camTargetPos, Math.min(1, dt * 8.5));

    const nextAltInfo = rings.getNextTargetAltitude();
    camLookAt.set(
      playerPos.x + 1.1 - slope * 18,
      THREE.MathUtils.lerp(playerPos.y + 0.8, nextAltInfo.current, 0.22),
      playerPos.z - 42,
    );
    camera.lookAt(camLookAt);

    // 10. Update Warm Frosted-Glass HUD
    hud.update({
      score,
      combo,
      ringsInStage,
      stage,
      stageName: theme.name,
      powerWatts: Math.round(telemetry.power),
      cadenceRpm: Math.round(telemetry.cadence),
      ftpPercent: Math.round(telemetry.ftpRatio * 100),
      altitudeNorm: altitudeToNorm(playerPos.y),
      targetNorm: altitudeToNorm(nextAltInfo.current),
      upcomingNorm:
        nextAltInfo.upcoming !== null
          ? altitudeToNorm(nextAltInfo.upcoming)
          : null,
      targetFtpPercent: nextAltInfo.targetFtp * 100,
      windMode,
      appliedGrade: desiredGrade,
      cadenceBoost,
    });
  }

  rafId = window.requestAnimationFrame(tick);

  // =========================================================================
  // 7. RESTART & CLEAN DISPOSAL
  // =========================================================================
  function restart(): void {
    if (disposed) return;
    if (score > 0) {
      bridge.reportScore(score, {
        stage,
        rings: ringsHitTotal,
        perfects: perfectCount,
      });
    }
    initRun();
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;

    window.cancelAnimationFrame(rafId);
    resizeObserver.disconnect();

    if (score > 0) {
      bridge.reportScore(score, {
        stage,
        rings: ringsHitTotal,
        perfects: perfectCount,
      });
    }
    bridge.setGrade(0, 0);

    hud.dispose();
    glider.dispose();
    rings.dispose();
    canyon.dispose();
    sky.dispose();

    bloomPass.dispose();
    composer.dispose();
    renderer.dispose();

    if (renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
    container.style.position = prevPosition;
  }

  return { dispose, restart };
}
