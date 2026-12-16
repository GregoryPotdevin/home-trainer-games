import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { GameBridge, GameModule, MountedGame } from '../../core/types';
import { createSynthAudio } from './audio';
import {
  CADENCE_HARMONY_MAX,
  CADENCE_HARMONY_MIN,
  CADENCE_HARMONY_MULTIPLIER,
  ftpRatioToLaneCoord,
  LANES,
  UNITS_PER_BEAT,
  type HighwayCurveState,
  type LaneIndex,
} from './constants';
import {
  createHoverChevron,
  createNoteVisualPool,
  createSparkVfx,
  type ActiveNoteState,
} from './entities';
import { createSynthHud } from './hud';
import { getSectionAtBeat, SYNTH_TRACKS, type SynthTrack } from './tracks';
import { createSynthWorld } from './world';

const LANE_HIT_TOLERANCE = 0.56;
const HOLD_HIT_TOLERANCE = 0.62;
const SUMMARY_AUTO_ADVANCE_SEC = 8.0;

export const synthpedalGame: GameModule = {
  meta: {
    id: 'synthpedal',
    title: 'SynthPedal 3D',
    subtitle: 'Autoroute néon rythmique guidée par vos zones de puissance',
    classicInspiration: 'Guitar Hero / Audiosurf / Thumper',
    description:
      'Glissez sur une autoroute synthwave à 4 voies colorées (Z2 Cyan, Z3 Vert, Z4 Ambre, Z5 Magenta). Modulez précisément vos watts pour frapper les notes, tenir les rails d’effort et pulvériser les portails néon — appuyer trop fort vous fait dépasser la voie !',
    previewImage: './previews/synthpedal.jpg',
    workoutType: 'Précision de zones (Z2–Z5) & Cadence 82–98 RPM',
    accentColor: '#ff24dc',
    controlsSummary: {
      power: 'Position latérale sur les 4 voies : Z2 (<72% FTP), Z3 (72–90%), Z4 (90–108%), Z5 (≥108%)',
      cadence: 'Zone Harmonie 82–98 RPM : aura Overdrive dorée + multiplicateur x1.5 sur les combos',
      resistance: 'Pente FTMS synchronisée avec la musique (-1 % en pont Cyan jusqu’à +5 % en refrain Magenta)',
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
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x08041c);
    scene.fog = new THREE.FogExp2(0x1b0836, 0.0042);

    const computeAdaptiveFov = (w: number, h: number): number => {
      const aspect = w / Math.max(1, h);
      // Widen FOV gracefully on narrow portrait viewports so all 4 lanes stay cleanly visible
      return aspect < 1.15 ? THREE.MathUtils.clamp(58 + (1.15 - aspect) * 30, 58, 76) : 58;
    };

    const camera = new THREE.PerspectiveCamera(
      computeAdaptiveFov(initWidth, initHeight),
      initWidth / initHeight,
      0.5,
      420
    );
    camera.position.set(0, 7.6, 13.8);
    camera.lookAt(0, 3.2, -36);

    // 2. Post-Processing: RenderPass + half-res UnrealBloomPass + OutputPass
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(
        Math.max(1, Math.floor(initWidth / 2)),
        Math.max(1, Math.floor(initHeight / 2))
      ),
      0.5,
      0.38,
      0.78
    );
    const outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    // 3. Build 3D Synthwave World, Hover-Chevron, Notes Pool & VFX
    const world = createSynthWorld();
    scene.add(world.group);

    const chevron = createHoverChevron();
    scene.add(chevron.group);

    const notePool = createNoteVisualPool();
    scene.add(notePool.group);

    const vfx = createSparkVfx();
    scene.add(vfx.group);

    const synthAudio = createSynthAudio();

    // 4. Gameplay State
    let trackIndex = 0;
    let currentTrack: SynthTrack = SYNTH_TRACKS[trackIndex];
    let activeNotes: ActiveNoteState[] = [];
    let currentBeat = -2.0; // 2-beat musical lead-in
    let lastEighthStep = -1;
    let elapsed = 0;

    let score = 0;
    let combo = 0;
    let maxCombo = 0;
    let hits = 0;
    let misses = 0;
    let totalPlayTime = 0;
    let harmonyTime = 0;

    let laneCoord = 0;
    let laneVelocity = 0;
    let smoothedGrade = 0;
    let lastSentGrade = Number.NaN;
    let gradeSendTimer = 0;
    let cameraPunch = 0;
    let reportedScore = 0;

    let stageComplete = false;
    let summaryTimer = 0;

    const curveState: HighwayCurveState = { phase: 0, grade: 0 };

    const loadTrack = (idx: number, resetScore: boolean): void => {
      trackIndex = ((idx % SYNTH_TRACKS.length) + SYNTH_TRACKS.length) % SYNTH_TRACKS.length;
      currentTrack = SYNTH_TRACKS[trackIndex];
      activeNotes = currentTrack.notes.map((note) => ({
        note,
        status: 'upcoming',
        holdTicksAwarded: 0,
        currentlyHeld: false,
      }));
      currentBeat = -2.0;
      lastEighthStep = -1;
      stageComplete = false;
      summaryTimer = 0;

      if (resetScore) {
        score = 0;
        combo = 0;
        maxCombo = 0;
        hits = 0;
        misses = 0;
        totalPlayTime = 0;
        harmonyTime = 0;
        reportedScore = 0;
      } else {
        // Carry score across consecutive tracks in a session while resetting stage stats
        hits = 0;
        misses = 0;
        totalPlayTime = 0;
        harmonyTime = 0;
      }

      hud.showSummary(null);
      hud.showCue(currentTrack.title.toUpperCase(), '#7ef6ff', currentTrack.subtitle.toUpperCase());
    };

    const hud = createSynthHud(container, {
      onSelectTrack: (idx) => {
        bridge.audio.unlock();
        loadTrack(idx, true);
      },
      onNextTrack: () => {
        bridge.audio.unlock();
        loadTrack(trackIndex + 1, false);
      },
      onReplayTrack: () => {
        bridge.audio.unlock();
        loadTrack(trackIndex, true);
      },
    });

    loadTrack(0, true);

    // ResizeObserver for crisp responsive rendering
    const handleResize = (): void => {
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 240);
      camera.fov = computeAdaptiveFov(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
      bloomPass.resolution.set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const handlePointerUnlock = (): void => {
      bridge.audio.unlock();
      synthAudio.syncState(bridge.audio.isEnabled(), bridge.isPaused());
    };
    container.addEventListener('pointerdown', handlePointerUnlock, { passive: true });

    // Helper for score multipliers
    const awardHitPoints = (basePoints: number, harmonyActive: boolean): number => {
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;
      const comboMult = Math.min(8, 1 + Math.floor(combo / 6));
      const harmonyMult = harmonyActive ? CADENCE_HARMONY_MULTIPLIER : 1.0;
      const gained = Math.round(basePoints * comboMult * harmonyMult);
      score += gained;
      hits += 1;
      return gained;
    };

    const recordMiss = (targetLane: LaneIndex, currentLaneCoord: number): void => {
      combo = 0;
      misses += 1;
      synthAudio.playMiss();
      const targetSpec = LANES[targetLane];
      if (currentLaneCoord > targetLane + 0.45) {
        hud.showCue('TOO HIGH!', '#ff7a59', `EASE OFF TO ${targetSpec.zoneLabel}`);
      } else {
        hud.showCue('TOO LOW!', '#38d9ff', `PUSH TO ${targetSpec.zoneLabel}`);
      }
    };

    // 5. Main Animation Loop
    let rafId = 0;
    let lastTime = performance.now();
    let disposed = false;

    const frame = (now: number): void => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(frame);

      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      const paused = bridge.isPaused();
      const audioEnabled = bridge.audio.isEnabled();
      synthAudio.syncState(audioEnabled, paused);

      const telemetry = bridge.getTelemetry();
      const profile = bridge.getProfile();

      // Always smoothly track hover-chevron to live FTP ratio
      const targetCoord = ftpRatioToLaneCoord(telemetry.ftpRatio);
      const prevCoord = laneCoord;
      if (!paused) {
        const springLerp = 1 - Math.exp(-10.5 * dt);
        laneCoord += (targetCoord - laneCoord) * springLerp;
        laneVelocity = (laneCoord - prevCoord) / dt;
      } else {
        laneVelocity *= 0.85;
      }

      const activeLane = THREE.MathUtils.clamp(Math.round(laneCoord), 0, 3) as LaneIndex;
      const harmonyActive =
        telemetry.cadence >= CADENCE_HARMONY_MIN && telemetry.cadence <= CADENCE_HARMONY_MAX;

      if (!paused) {
        elapsed += dt;
        const beatsPerSec = currentTrack.bpm / 60;

        if (!stageComplete) {
          currentBeat += dt * beatsPerSec;
          totalPlayTime += dt;
          if (harmonyActive) harmonyTime += dt;

          const section = getSectionAtBeat(currentTrack, Math.max(0, currentBeat));

          // Procedural synthwave 8th-note bass & rhythm pulse
          const eighthStep = Math.floor(currentBeat * 2);
          if (eighthStep >= 0 && eighthStep !== lastEighthStep && currentBeat <= currentTrack.totalBeats) {
            lastEighthStep = eighthStep;
            const intensity = section.focusLane / 3;
            synthAudio.triggerEighthStep(eighthStep, currentTrack, intensity);
          }

          // Smooth FTMS trainer grade synchronized to current musical section
          smoothedGrade += (section.grade - smoothedGrade) * (1 - Math.exp(-1.6 * dt));
          gradeSendTimer += dt;
          if (gradeSendTimer >= 0.25 && Math.abs(smoothedGrade - lastSentGrade) > 0.08) {
            gradeSendTimer = 0;
            lastSentGrade = smoothedGrade;
            bridge.setGrade(Number(smoothedGrade.toFixed(2)));
          }

          // Evaluate Notes against Hover-Chevron lane coordinate
          for (let i = 0; i < activeNotes.length; i++) {
            const item = activeNotes[i];
            if (item.status === 'hit' || item.status === 'missed') continue;

            const { note } = item;

            if (note.kind === 'beat' || note.kind === 'gate') {
              const deltaBeat = currentBeat - note.beat;

              // Hit window: [-0.22, +0.26] beats around the receptor line
              if (deltaBeat >= -0.22 && deltaBeat <= 0.26) {
                const dist = Math.abs(laneCoord - note.lane);
                if (dist <= LANE_HIT_TOLERANCE) {
                  item.status = 'hit';
                  const laneSpec = LANES[note.lane];

                  if (note.kind === 'gate') {
                    const pts = awardHitPoints(300, harmonyActive);
                    world.triggerPadFlare(note.lane, 1.35);
                    vfx.burstGateShatter(note.lane);
                    synthAudio.playGateShatter(note.lane, currentTrack, harmonyActive);
                    cameraPunch = 0.72;
                    hud.showCue(
                      'GATE SHATTER!',
                      laneSpec.glowHex,
                      `+${pts}${harmonyActive ? ' • HARMONY x1.5' : ''}`
                    );
                  } else {
                    const pts = awardHitPoints(100, harmonyActive);
                    world.triggerPadFlare(note.lane, 1.0);
                    vfx.burstHit(note.lane, harmonyActive ? 1.25 : 1.0);
                    synthAudio.playNoteHit(note.lane, currentTrack, combo, harmonyActive);
                    if (combo > 0 && combo % 8 === 0) {
                      hud.showCue(
                        `x${combo} FLOW!`,
                        harmonyActive ? '#ffe875' : laneSpec.glowHex,
                        `+${pts}`
                      );
                    } else if (harmonyActive) {
                      hud.showCue('HARMONY!', '#ffe875', `+${pts}`);
                    } else {
                      hud.showCue('PERFECT!', laneSpec.glowHex, `+${pts}`);
                    }
                  }
                }
              } else if (deltaBeat > 0.26) {
                item.status = 'missed';
                recordMiss(note.lane, laneCoord);
              }
            } else if (note.kind === 'hold') {
              const endBeat = note.beat + note.durationBeats;
              if (currentBeat >= note.beat - 0.14 && currentBeat <= endBeat) {
                item.status = 'holding';
                const aligned = Math.abs(laneCoord - note.lane) <= HOLD_HIT_TOLERANCE;
                item.currentlyHeld = aligned;

                if (aligned) {
                  vfx.emitHoldStream(note.lane, dt);
                  world.triggerPadFlare(note.lane, 0.6);
                }

                // Award or miss every 1 beat while riding the Hold Rail
                const expectedTicks = Math.floor(Math.max(0, currentBeat - note.beat)) + 1;
                const maxTicks = Math.max(1, Math.floor(note.durationBeats));
                if (expectedTicks > item.holdTicksAwarded && item.holdTicksAwarded < maxTicks) {
                  item.holdTicksAwarded = expectedTicks;
                  if (aligned) {
                    const pts = awardHitPoints(75, harmonyActive);
                    vfx.burstHit(note.lane, 0.55);
                    synthAudio.playHoldTick(note.lane, currentTrack, harmonyActive);
                    if (expectedTicks === maxTicks) {
                      hud.showCue(
                        'RAIL CLEAR!',
                        LANES[note.lane].glowHex,
                        `+${pts}${harmonyActive ? ' • HARMONY x1.5' : ''}`
                      );
                    }
                  } else {
                    recordMiss(note.lane, laneCoord);
                  }
                }
              } else if (currentBeat > endBeat) {
                item.currentlyHeld = false;
                item.status = 'hit';
              }
            }
          }

          // Report score updates smoothly to the app shell
          if (score > reportedScore) {
            reportedScore = score;
            const totalJudged = hits + misses;
            const acc = totalJudged > 0 ? Math.round((hits / totalJudged) * 100) : 100;
            bridge.reportScore(score, {
              accuracy: `${acc}%`,
              maxCombo: `x${maxCombo}`,
              track: currentTrack.title,
            });
          }

          // Check Track Completion
          if (currentBeat >= currentTrack.totalBeats + 2.5) {
            stageComplete = true;
            summaryTimer = SUMMARY_AUTO_ADVANCE_SEC;
            synthAudio.playTrackComplete();
            bridge.setGrade(0);
            lastSentGrade = 0;
          }
        } else {
          // Stage complete screen countdown (keeps neon world cruising smoothly!)
          currentBeat += dt * beatsPerSec * 0.55;
          summaryTimer = Math.max(0, summaryTimer - dt);
          const totalJudged = hits + misses;
          const accPct = totalJudged > 0 ? (hits / totalJudged) * 100 : 100;
          const harmonyPct = totalPlayTime > 0 ? (harmonyTime / totalPlayTime) * 100 : 0;
          const nextTrack = SYNTH_TRACKS[(trackIndex + 1) % SYNTH_TRACKS.length];

          hud.showSummary({
            track: currentTrack,
            nextTrack,
            score,
            accuracyPct: accPct,
            maxCombo,
            harmonyPct,
            countdownSec: summaryTimer,
          });

          if (summaryTimer <= 0) {
            loadTrack(trackIndex + 1, false);
          }
        }

        // Camera gentle tracking + gate shatter micro-punch
        cameraPunch = Math.max(0, cameraPunch - dt * 3.8);
        const camTargetX = (laneCoord - 1.5) * 0.52;
        camera.position.x += (camTargetX - camera.position.x) * (1 - Math.exp(-5.5 * dt));
        camera.position.y = 7.6 + cameraPunch * 0.24;
        camera.position.z = 13.8 + cameraPunch * 0.65;
        camera.lookAt(camera.position.x * 0.4, 3.15 + smoothedGrade * 0.14, -36);

        // Update 3D world, chevron, notes & sparks
        const scrollZ = currentBeat * UNITS_PER_BEAT;
        const beatPhase = ((currentBeat % 1) + 1) % 1;
        curveState.phase = currentBeat * 0.16;
        curveState.grade = smoothedGrade;

        world.update(dt, elapsed, scrollZ, beatPhase, activeLane, curveState);
        chevron.update(dt, elapsed, laneCoord, laneVelocity, activeLane, harmonyActive);
        notePool.sync(activeNotes, currentBeat, elapsed, curveState);
        vfx.update(dt);
      }

      // Find next upcoming/active note lane for HUD target cue
      let nextLane: LaneIndex | null = null;
      for (let i = 0; i < activeNotes.length; i++) {
        const item = activeNotes[i];
        if (item.status === 'holding' || item.status === 'upcoming') {
          nextLane = item.note.lane;
          break;
        }
      }

      const section = getSectionAtBeat(currentTrack, Math.max(0, currentBeat));
      const totalJudged = hits + misses;
      const accuracyPct = totalJudged > 0 ? (hits / totalJudged) * 100 : 100;

      hud.update({
        watts: telemetry.fastPower,
        cadence: telemetry.cadence,
        ftp: profile.ftp,
        activeLane,
        laneCoord,
        nextLane,
        harmonyActive,
        combo,
        score,
        accuracyPct,
        progress: THREE.MathUtils.clamp(currentBeat / currentTrack.totalBeats, 0, 1),
        track: currentTrack,
        sectionName: section.name,
        grade: smoothedGrade,
      });

      composer.render();
    };

    rafId = window.requestAnimationFrame(frame);

    return {
      restart: () => {
        bridge.audio.unlock();
        loadTrack(trackIndex, true);
      },
      dispose: () => {
        disposed = true;
        window.cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        container.removeEventListener('pointerdown', handlePointerUnlock);
        bridge.setGrade(0);
        synthAudio.dispose();
        hud.dispose();
        world.dispose();
        chevron.dispose();
        notePool.dispose();
        vfx.dispose();
        bloomPass.dispose();
        composer.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      },
    };
  },
};
