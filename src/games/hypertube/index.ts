import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { GameBridge, GameModule, MountedGame } from '../../core/types';
import { createMegacity } from './city';
import {
  createHyperTubeHud,
  type FinishSummary,
  type MinimapRacerDot,
  type StandingEntry,
} from './hud';
import {
  createHeroVfx,
  createHovercraftMesh,
  createRivalField,
  HERO_PALETTE,
  placeHovercraftOnTrack,
} from './racer';
import {
  createHyperTubeTrack,
  deltaU,
  TRACK_WIDTH,
  type TrackFrame,
  wrapU,
} from './track';

const TOTAL_LAPS = 3;
const BOOST_CADENCE_THRESHOLD = 90;
const BOOST_DURATION_SEC = 2.65;
const FINISH_AUTONEXT_SEC = 8.0;

/** Convert virtual Wipeout km/h into world units/sec along our ~3050-unit circuit */
function kmhToUnitsPerSec(kmh: number): number {
  // At 780 km/h => ~118 units/sec => ~26s per lap => ~78s per 3-lap Grand Prix
  return kmh * 0.152;
}

/** Map cycling FTP ratio into virtual Wipeout base cruise speed (km/h) */
function ftpRatioToTargetKmh(ftpRatio: number, isPedaling: boolean): number {
  if (!isPedaling && ftpRatio < 0.08) {
    return 275; // smooth anti-gravity coasting glide
  }
  const r = THREE.MathUtils.clamp(ftpRatio, 0, 1.85);
  if (r < 0.5) {
    return THREE.MathUtils.lerp(310, 505, r / 0.5);
  }
  if (r < 1.0) {
    return THREE.MathUtils.lerp(505, 795, (r - 0.5) / 0.5);
  }
  return THREE.MathUtils.lerp(795, 965, Math.min(1, (r - 1.0) / 0.65));
}

export const hypertubeGame: GameModule = {
  meta: {
    id: 'hypertube',
    title: 'HyperTube 3D',
    subtitle: 'Course anti-gravité futuriste dans un tube de verre',
    classicInspiration: 'Wipeout / F-Zero GX',
    description:
      'Fonce à plus de 800 km/h dans un tube de verre suspendu au-dessus d’une mégapole cyberpunk. Tes watts propulsent le vaisseau, une cadence ≥ 90 RPM déclenche les pads Hyper Boost orange, et les montées appliquent du dénivelé FTMS dans les pédales.',
    previewImage: './previews/hypertube.jpg',
    workoutType: 'Seuil & Cadence (≥ 90 RPM)',
    accentColor: '#38bdf8',
    controlsSummary: {
      power: 'Propulsion & vitesse de pointe (350 → 950+ km/h) + charge du condensateur Hyper Boost',
      cadence: 'Zone ≥ 90 RPM (ou sprint) : active l’Hyper Boost (+220 km/h) sur chaque portique orange',
      resistance: 'Montées & virages relevés à forts G envoyés au Direto XR-T (-2 % à +9 %)',
    },
  },

  mount(container: HTMLElement, bridge: GameBridge): MountedGame {
    container.style.position = 'relative';
    container.style.overflow = 'hidden';

    const initWidth = Math.max(container.clientWidth, 320);
    const initHeight = Math.max(container.clientHeight, 240);

    // 1. Renderer & Scene Setup
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(initWidth, initHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c1428);
    scene.fog = new THREE.FogExp2(0x1b2742, 0.00078);

    const camera = new THREE.PerspectiveCamera(64, initWidth / initHeight, 0.4, 2800);

    // 2. Post-Processing: RenderPass + half-res UnrealBloomPass + OutputPass
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(initWidth / 2)), Math.max(1, Math.floor(initHeight / 2))),
      0.52,
      0.4,
      0.72
    );
    const outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    // 3. Build 3D World: HyperTube Track + Twilight Megacity + Lighting
    const track = createHyperTubeTrack();
    scene.add(track.group);

    const city = createMegacity(renderer, track);
    scene.add(city.group);
    scene.environment = city.envMap;

    const hemiLight = new THREE.HemisphereLight(0x98c4f4, 0x201d36, 1.15);
    scene.add(hemiLight);

    const sunsetDirLight = new THREE.DirectionalLight(0xffb57a, 1.9);
    sunsetDirLight.position.set(-280, 190, -340);
    scene.add(sunsetDirLight);

    const cyanRimLight = new THREE.DirectionalLight(0x52e0ff, 1.15);
    cyanRimLight.position.set(220, 140, 260);
    scene.add(cyanRimLight);

    // Pooled warm-orange point lights snapped to nearest boost chevron zones for wet road reflections
    const boostLights: THREE.PointLight[] = [
      new THREE.PointLight(0xff7d22, 65, 58, 1.45),
      new THREE.PointLight(0xff7d22, 65, 58, 1.45),
    ];
    for (const bl of boostLights) scene.add(bl);

    // 4. Hero Hovercraft, 11 AI Rivals, and Thruster/Warp/Slipstream VFX
    const hero = createHovercraftMesh(HERO_PALETTE, { isHero: true, variant: 0 });
    scene.add(hero.root);

    const rivalField = createRivalField(track);
    scene.add(rivalField.group);

    const heroVfx = createHeroVfx();
    scene.add(heroVfx.group);

    // 5. Race State
    let grandPrixNumber = 1;
    let playerProgress = 0.004;
    let playerSpeedKmh = 460;
    let playerLaneOffset = 0;
    let playerBankVisual = 0;
    let boostTimer = 0;
    let boostCharge = 0.35;
    let slipstreamIntensity = 0;
    let lastZoneTriggerId = -1;
    let lastZoneCooldown = 0;
    let lastHintTime = -999;

    let currentLap = 1;
    let currentRank = 8;
    let bestRankThisLap = 8;
    let raceElapsedSec = 0;
    let score = 0;
    let topSpeedKmh = 0;
    let boostCount = 0;
    let overtakeCount = 0;
    let wattSamplesSum = 0;
    let wattSamplesCount = 0;

    let finishSummary: FinishSummary | null = null;
    let finishCountdownSec = FINISH_AUTONEXT_SEC;
    let lastReportedScore = 0;
    let scoreReportTimer = 0;

    let appliedGrade = 0;
    let gradeSendTimer = 0;

    // Camera smoothed state
    const camPos = new THREE.Vector3();
    const camLookAt = new THREE.Vector3();
    const camUp = new THREE.Vector3(0, 1, 0);
    let camInitialized = false;
    let currentFov = 64;

    // Reusable scratch objects (zero per-frame GC churn!)
    const heroFrame: TrackFrame = {
      u: 0,
      position: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      bankAngle: 0,
      slope: 0,
      curvature: 0,
      inTube: false,
    };
    const lookFrame: TrackFrame = {
      u: 0,
      position: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      bankAngle: 0,
      slope: 0,
      curvature: 0,
      inTube: false,
    };
    const heroWorldPos = new THREE.Vector3();
    const desiredCamPos = new THREE.Vector3();
    const desiredCamLook = new THREE.Vector3();
    const desiredCamUp = new THREE.Vector3();
    const worldUpVec = new THREE.Vector3(0, 1, 0);
    const minimapDots: MinimapRacerDot[] = [];

    const startNewRace = (advanceGp: boolean) => {
      if (advanceGp) {
        grandPrixNumber += 1;
      } else {
        grandPrixNumber = 1;
        score = 0;
      }

      playerProgress = 0.004;
      playerSpeedKmh = 480;
      playerLaneOffset = 0;
      playerBankVisual = 0;
      boostTimer = 0;
      boostCharge = 0.35;
      slipstreamIntensity = 0;
      lastZoneTriggerId = -1;
      lastZoneCooldown = 0;

      currentLap = 1;
      currentRank = 8;
      bestRankThisLap = 8;
      raceElapsedSec = 0;
      topSpeedKmh = 0;
      boostCount = 0;
      overtakeCount = 0;
      wattSamplesSum = 0;
      wattSamplesCount = 0;
      finishSummary = null;
      finishCountdownSec = FINISH_AUTONEXT_SEC;
      camInitialized = false;

      rivalField.resetGrid(track);
      heroVfx.reset();
      bridge.audio.playCountdown(true);
      hud.showBanner(
        grandPrixNumber > 1 ? `GRAND PRIX #${grandPrixNumber}` : 'HYPERTUBE GP',
        'SPIN ≥ 90 RPM ON ORANGE CHEVRONS FOR HYPER BOOST!',
        'lap',
        2600
      );
    };

    // 6. HUD Overlay
    const hud = createHyperTubeHud(container, track.minimapPoints, () => {
      startNewRace(true);
    });

    startNewRace(false);

    // 7. ResizeObserver for crisp responsive viewport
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

    // 8. Main 60 FPS Animation Loop
    let rafId = 0;
    let lastTs = performance.now();
    let simTimeSec = 0;
    let disposed = false;

    const triggerHyperBoost = (label: string, subLabel: string) => {
      boostTimer = BOOST_DURATION_SEC;
      boostCharge = 0;
      boostCount += 1;
      score += 250;
      bridge.audio.playBoost();
      hud.showBanner(label, subLabel, 'boost', 1800);
    };

    const tick = (now: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(tick);

      const rawDt = (now - lastTs) / 1000;
      lastTs = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      if (bridge.isPaused()) {
        composer.render();
        return;
      }

      simTimeSec += dt;
      const telemetry = bridge.getTelemetry();
      const inBoostCadence = telemetry.cadence >= BOOST_CADENCE_THRESHOLD || telemetry.isSurging;

      // Update environment & track animations
      track.update(simTimeSec);
      city.update(simTimeSec, dt);

      // Accumulate average watts during active race
      if (!finishSummary) {
        raceElapsedSec += dt;
        wattSamplesSum += telemetry.power;
        wattSamplesCount += 1;
      } else {
        finishCountdownSec -= dt;
        finishSummary.nextRaceCountdownSec = Math.max(0, finishCountdownSec);
        if (finishCountdownSec <= 0) {
          startNewRace(true);
        }
      }

      // Compute Slipstream & Smart Hands-Free Racing Line / Overtaking
      const playerU = wrapU(playerProgress);
      let draftingFactor = 0;
      let avoidShift = 0;
      let closestAheadDist = Infinity;

      for (let i = 0; i < rivalField.rivals.length; i++) {
        const r = rivalField.rivals[i];
        const du = deltaU(playerU, wrapU(r.totalProgress));
        const distAhead = du * track.length;

        if (distAhead > 10 && distAhead < 88) {
          const latDiff = Math.abs(r.laneOffset - playerLaneOffset);
          if (latDiff < 5.4) {
            const prox = 1 - (distAhead - 10) / 78;
            const align = 1 - latDiff / 5.4;
            const draft = prox * align;
            if (draft > draftingFactor) draftingFactor = draft;
          }
          // Smooth hands-free overtaking steer when closing fast behind a rival
          if (distAhead < 42 && latDiff < 4.4 && distAhead < closestAheadDist) {
            closestAheadDist = distAhead;
            // Pick the wider open side of the track
            const passSide = r.laneOffset > 0 ? -1 : 1;
            avoidShift = passSide * (4.6 - latDiff) * 1.15;
          }
        }
      }

      slipstreamIntensity += (draftingFactor - slipstreamIntensity) * Math.min(1, dt * 4.5);

      // Sample track at current player position
      track.sample(playerU, heroFrame);

      // Desired lane: smoothly carve subtle racing apex into corners + overtake shift
      const maxLane = TRACK_WIDTH * 0.34;
      const apexLine = THREE.MathUtils.clamp(heroFrame.curvature * 190, -maxLane * 0.65, maxLane * 0.65);
      const desiredLane = THREE.MathUtils.clamp(apexLine + avoidShift, -maxLane, maxLane);
      const prevLane = playerLaneOffset;
      playerLaneOffset += (desiredLane - playerLaneOffset) * Math.min(1, dt * 3.1);
      const laneVel = (playerLaneOffset - prevLane) / Math.max(dt, 0.001);

      // Check Boost Chevron Pads
      if (lastZoneCooldown > 0) lastZoneCooldown -= dt;
      for (let z = 0; z < track.boostZones.length; z++) {
        const bz = track.boostZones[z];
        const distU = Math.abs(deltaU(playerU, bz.u));
        if (distU < 0.011 && (bz.id !== lastZoneTriggerId || lastZoneCooldown <= 0)) {
          lastZoneTriggerId = bz.id;
          lastZoneCooldown = 2.4;

          if (!finishSummary) {
            if (inBoostCadence) {
              triggerHyperBoost('HYPER BOOST!', '+220 KM/H · BOOST CADENCE LOCK');
            } else {
              // Small consolation surge + friendly cadence tip
              playerSpeedKmh = Math.min(playerSpeedKmh + 58, 920);
              bridge.audio.playPowerup();
              score += 60;
              if (simTimeSec - lastHintTime > 10) {
                lastHintTime = simTimeSec;
                hud.showBanner('MINI BOOST', 'SPIN ≥ 90 RPM ON ORANGE PADS FOR HYPER BOOST!', 'hint', 2100);
              }
            }
          }
          break;
        }
      }

      // Charge Hyper Capacitor from watts & auto-trigger Overdrive at 100% in Boost Cadence Zone
      if (boostTimer > 0) {
        boostTimer = Math.max(0, boostTimer - dt);
      } else if (!finishSummary) {
        const chargeRate =
          (Math.max(0, telemetry.ftpRatio - 0.35) * 0.075 + slipstreamIntensity * 0.09) *
          (inBoostCadence ? 1.45 : 0.75);
        boostCharge = Math.min(1, boostCharge + chargeRate * dt);

        if (boostCharge >= 1 && inBoostCadence && telemetry.ftpRatio >= 0.75) {
          triggerHyperBoost('OVERDRIVE SURGE!', 'CAPACITOR 100% · +220 KM/H');
        }
      }

      // Compute Target Speed & Smooth Acceleration Physics
      const boostNorm = boostTimer > 0 ? Math.min(1, boostTimer / (BOOST_DURATION_SEC * 0.65)) : 0;
      const baseTargetKmh = finishSummary
        ? 620
        : ftpRatioToTargetKmh(telemetry.ftpRatio, telemetry.isPedaling);
      const slipBonusKmh = slipstreamIntensity * 88;
      const boostBonusKmh = boostNorm * 225;
      // Uphill slightly resists virtual speed unless pushing watts, downhill adds exhilarating speed!
      const slopeSpeedDelta = -heroFrame.slope * 135;

      const targetSpeedKmh = THREE.MathUtils.clamp(
        baseTargetKmh + slipBonusKmh + boostBonusKmh + slopeSpeedDelta,
        240,
        1180
      );
      const accelRate = targetSpeedKmh > playerSpeedKmh ? 3.2 : 1.9;
      playerSpeedKmh += (targetSpeedKmh - playerSpeedKmh) * Math.min(1, dt * accelRate);

      if (!finishSummary && playerSpeedKmh > topSpeedKmh) {
        topSpeedKmh = playerSpeedKmh;
      }

      // Advance Player along Closed Spline
      const prevLapCount = Math.floor(playerProgress);
      const unitsPerSec = kmhToUnitsPerSec(playerSpeedKmh);
      playerProgress += (unitsPerSec * dt) / track.length;
      const newLapCount = Math.floor(playerProgress);

      // Distance score accumulation
      if (!finishSummary) {
        score += (playerSpeedKmh * dt) * 0.095;
      }

      // Update 11 AI Rivals
      rivalField.update(dt, simTimeSec, track, playerProgress, kmhToUnitsPerSec);

      // Compute Live Standings & Rank
      interface RankEntry {
        progress: number;
        name: string;
        isPlayer: boolean;
      }
      const allRacers: RankEntry[] = [
        { progress: playerProgress, name: 'YOU', isPlayer: true },
        ...rivalField.rivals.map((r) => ({
          progress: r.totalProgress,
          name: r.name,
          isPlayer: false,
        })),
      ];
      allRacers.sort((a, b) => b.progress - a.progress);

      const newRank = allRacers.findIndex((r) => r.isPlayer) + 1;
      if (!finishSummary && newRank < currentRank && simTimeSec > 2.5) {
        overtakeCount += currentRank - newRank;
        score += (currentRank - newRank) * 140;
        if (newRank < bestRankThisLap) {
          bestRankThisLap = newRank;
          bridge.audio.playRing(Math.max(1, 13 - newRank));
        }
      }
      currentRank = newRank;

      // Lap Completion & Grand Prix Finish Check
      if (!finishSummary && newLapCount > prevLapCount && newLapCount >= 1) {
        if (newLapCount < TOTAL_LAPS) {
          currentLap = newLapCount + 1;
          bestRankThisLap = currentRank;
          score += 500;
          bridge.audio.playLevelUp();
          bridge.reportScore(Math.round(score), {
            lap: currentLap,
            rank: currentRank,
            topSpeedKmh: Math.round(topSpeedKmh),
          });
          lastReportedScore = score;
          if (currentLap === TOTAL_LAPS) {
            hud.showBanner('FINAL LAP!', `POS ${currentRank}/12 · PUSH TO THE LINE!`, 'lap', 2400);
          } else {
            hud.showBanner(`LAP ${currentLap} / ${TOTAL_LAPS}`, `CURRENT POSITION: ${currentRank}/12`, 'lap', 2100);
          }
        } else {
          // Race Complete!
          const podiumBonuses = [2500, 1800, 1300, 950, 700, 500, 380, 300, 240, 180, 140, 100];
          const podiumBonus = podiumBonuses[Math.min(currentRank - 1, podiumBonuses.length - 1)];
          score += podiumBonus;
          bridge.audio.playLevelUp();

          const avgWatts = wattSamplesCount > 0 ? wattSamplesSum / wattSamplesCount : telemetry.power;
          finishCountdownSec = FINISH_AUTONEXT_SEC;
          finishSummary = {
            rank: currentRank,
            totalRacers: allRacers.length,
            grandPrixNumber,
            raceTimeSec: raceElapsedSec,
            topSpeedKmh,
            boostCount,
            overtakeCount,
            avgWatts,
            score,
            nextRaceCountdownSec: finishCountdownSec,
          };

          bridge.reportScore(Math.round(score), {
            grandPrix: grandPrixNumber,
            rank: currentRank,
            topSpeedKmh: Math.round(topSpeedKmh),
            boostCount,
            overtakeCount,
          });
          lastReportedScore = score;
        }
      }

      // Periodically report score so mid-race sessions still record progress
      scoreReportTimer += dt;
      if (scoreReportTimer >= 5.0) {
        scoreReportTimer = 0;
        if (score - lastReportedScore >= 100) {
          bridge.reportScore(Math.round(score), {
            rank: currentRank,
            lap: currentLap,
            topSpeedKmh: Math.round(topSpeedKmh),
          });
          lastReportedScore = score;
        }
      }

      // Place Hero Hovercraft with smooth hover bob, corner banking, and pitch
      track.sample(wrapU(playerProgress), heroFrame);
      const hoverBob = 1.48 + Math.sin(simTimeSec * 4.8) * 0.14;
      const targetBank = THREE.MathUtils.clamp(
        -laneVel * 0.052 - heroFrame.curvature * 24,
        -0.46,
        0.46
      );
      playerBankVisual += (targetBank - playerBankVisual) * Math.min(1, dt * 7.5);
      const heroPitch = THREE.MathUtils.clamp(
        heroFrame.slope * 0.22 + boostNorm * 0.045,
        -0.18,
        0.2
      );

      placeHovercraftOnTrack(
        hero,
        heroFrame,
        playerLaneOffset,
        hoverBob,
        playerBankVisual,
        heroPitch,
        heroWorldPos
      );

      // Animate Hero Exhaust Flames & Underglow Light
      const flamePower = 0.72 + (playerSpeedKmh / 850) * 0.85 + boostNorm * 1.15;
      const flicker = 0.92 + Math.sin(simTimeSec * 42) * 0.12;
      hero.leftCenterFlame.scale.set(1 + boostNorm * 0.28, 1 + boostNorm * 0.28, flamePower * flicker);
      hero.rightCenterFlame.scale.set(1 + boostNorm * 0.28, 1 + boostNorm * 0.28, flamePower * (1.9 - flicker));
      hero.leftSidePlume.scale.set(1, 1, (0.75 + boostNorm * 0.9) * flicker);
      hero.rightSidePlume.scale.set(1, 1, (0.75 + boostNorm * 0.9) * flicker);

      if (hero.underglowLight) {
        hero.underglowLight.intensity = 20 + boostNorm * 28;
        hero.underglowLight.color.setHex(boostNorm > 0.2 ? 0xff9b3d : 0x4bf0ff);
      }

      // Update Pooled Boost Chevron Lights to closest 2 boost zones for glossy road reflections
      let b1Idx = 0;
      let b2Idx = 1;
      let b1Dist = Infinity;
      let b2Dist = Infinity;
      const curU = wrapU(playerProgress);
      for (let z = 0; z < track.boostZones.length; z++) {
        const d = Math.abs(deltaU(curU, track.boostZones[z].u));
        if (d < b1Dist) {
          b2Dist = b1Dist;
          b2Idx = b1Idx;
          b1Dist = d;
          b1Idx = z;
        } else if (d < b2Dist) {
          b2Dist = d;
          b2Idx = z;
        }
      }
      boostLights[0].position.copy(track.boostZones[b1Idx].centerPos);
      boostLights[1].position.copy(track.boostZones[b2Idx].centerPos);

      // Update Hero VFX (sparks, high-speed warp lines, slipstream streaks)
      heroVfx.update(
        dt,
        simTimeSec,
        heroWorldPos,
        heroFrame,
        playerSpeedKmh,
        boostNorm,
        slipstreamIntensity
      );

      // Update FTMS Smart Trainer Resistance (Elevation Slope + Banked Corner G-Force Load)
      const rawSlopeGrade = heroFrame.slope * 58; // up to ~+8% on climbs, ~-2% on drops
      const cornerGLoad = Math.abs(heroFrame.curvature) * (playerSpeedKmh / 750) * 140;
      const targetGrade = THREE.MathUtils.clamp(rawSlopeGrade + cornerGLoad, -2.0, 9.0);
      appliedGrade += (targetGrade - appliedGrade) * Math.min(1, dt * 2.2);

      gradeSendTimer += dt;
      if (gradeSendTimer >= 0.25) {
        gradeSendTimer = 0;
        bridge.setGrade(Number(appliedGrade.toFixed(1)), playerSpeedKmh / 100);
      }

      // Update Cinematic Wipeout Chase Camera
      const lookAheadU = wrapU(playerProgress + 28 / track.length);
      track.sample(lookAheadU, lookFrame);

      const camBackDist = 9.4 + boostNorm * 1.45;
      const camHeight = 3.55 - boostNorm * 0.22;
      const shakeAmp = boostNorm * 0.085 + Math.max(0, (playerSpeedKmh - 820) / 360) * 0.03;
      const shakeX = shakeAmp > 0 ? Math.sin(simTimeSec * 67) * shakeAmp : 0;
      const shakeY = shakeAmp > 0 ? Math.cos(simTimeSec * 53) * shakeAmp * 0.7 : 0;

      desiredCamPos
        .copy(heroFrame.position)
        .addScaledVector(heroFrame.right, playerLaneOffset * 0.74 + shakeX)
        .addScaledVector(heroFrame.up, camHeight + shakeY)
        .addScaledVector(heroFrame.tangent, -camBackDist);

      desiredCamLook
        .copy(lookFrame.position)
        .addScaledVector(lookFrame.right, playerLaneOffset * 0.35)
        .addScaledVector(lookFrame.up, 2.3);

      // Blend worldUp with track banked up so high-G turns tilt cinematically without dizziness
      desiredCamUp.copy(worldUpVec).lerp(heroFrame.up, 0.72).normalize();

      if (!camInitialized) {
        camPos.copy(desiredCamPos);
        camLookAt.copy(desiredCamLook);
        camUp.copy(desiredCamUp);
        camInitialized = true;
      } else {
        const posLerp = Math.min(1, dt * 11.5);
        const lookLerp = Math.min(1, dt * 13.5);
        camPos.lerp(desiredCamPos, posLerp);
        camLookAt.lerp(desiredCamLook, lookLerp);
        camUp.lerp(desiredCamUp, Math.min(1, dt * 6.5)).normalize();
      }

      const targetFov = THREE.MathUtils.clamp(
        61 + ((playerSpeedKmh - 400) / 550) * 11 + boostNorm * 13,
        60,
        85
      );
      currentFov += (targetFov - currentFov) * Math.min(1, dt * 6.5);
      if (Math.abs(camera.fov - currentFov) > 0.05) {
        camera.fov = currentFov;
        camera.updateProjectionMatrix();
      }

      camera.position.copy(camPos);
      camera.up.copy(camUp);
      camera.lookAt(camLookAt);

      // Build Standings Window (3 rows centered around player / top 3, just like hypertube.jpg)
      const playerIdx = currentRank - 1;
      const startIdx = Math.max(0, Math.min(allRacers.length - 3, playerIdx - 1));
      const standings: StandingEntry[] = [];
      const refUnitsPerSec = Math.max(35, kmhToUnitsPerSec(Math.max(playerSpeedKmh, 520)));

      for (let i = startIdx; i < Math.min(allRacers.length, startIdx + 3); i++) {
        const entry = allRacers[i];
        let gapLabel: string;
        if (entry.isPlayer) {
          gapLabel = 'YOU';
        } else {
          const gapUnits = (entry.progress - playerProgress) * track.length;
          const gapSec = Math.abs(gapUnits / refUnitsPerSec);
          const sign = gapUnits >= 0 ? '-' : '+';
          gapLabel = `${sign}${gapSec.toFixed(3)}s`;
        }
        standings.push({
          rank: i + 1,
          name: entry.name,
          isPlayer: entry.isPlayer,
          gapLabel,
        });
      }

      // Build Minimap Dots
      minimapDots.length = 0;
      for (let i = 0; i < rivalField.rivals.length; i++) {
        const r = rivalField.rivals[i];
        const pt = track.toMinimap(wrapU(r.totalProgress));
        minimapDots.push({
          x: pt.x,
          y: pt.y,
          color: r.colorHex,
          isPlayer: false,
        });
      }
      const pMapPt = track.toMinimap(curU);
      const pAheadPt = track.toMinimap(wrapU(curU + 0.01));
      const headingRad = Math.atan2(pAheadPt.y - pMapPt.y, pAheadPt.x - pMapPt.x) + Math.PI * 0.5;
      minimapDots.push({
        x: pMapPt.x,
        y: pMapPt.y,
        color: '#ff9636',
        isPlayer: true,
        headingRad,
      });

      // Update HUD
      hud.update({
        lap: currentLap,
        totalLaps: TOTAL_LAPS,
        grandPrixNumber,
        rank: currentRank,
        totalRacers: allRacers.length,
        speedKmh: playerSpeedKmh,
        powerWatts: telemetry.power,
        cadenceRpm: telemetry.cadence,
        ftpRatio: telemetry.ftpRatio,
        appliedGrade,
        boostCharge,
        boostActive: boostNorm,
        slipstreamActive: slipstreamIntensity,
        inBoostCadenceZone: inBoostCadence,
        standings,
        minimapDots,
        score,
        finishSummary,
      });

      composer.render();
    };

    rafId = window.requestAnimationFrame(tick);

    return {
      restart: () => {
        startNewRace(false);
      },
      dispose: () => {
        disposed = true;
        window.cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        bridge.setGrade(0, 0);

        hud.dispose();
        heroVfx.dispose();
        rivalField.dispose();
        hero.dispose();
        city.dispose();
        track.dispose();

        composer.dispose();
        renderer.dispose();
        if (renderer.domElement.parentElement === container) {
          container.removeChild(renderer.domElement);
        }
      },
    };
  },
};
