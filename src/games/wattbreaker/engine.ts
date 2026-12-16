import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { GameBridge, MountedGame } from '../../core/types';
import { createArena } from './arena';
import {
  BALL_BASE_SPEED,
  BALL_MAX_SPEED,
  BALL_RADIUS,
  BALL_SMASH_SPEED_MULT,
  FTP_MAX,
  FTP_MIN,
  MAX_SHIELDS,
  PADDLE_BASE_HALF_W,
  PADDLE_HALF_H,
  PADDLE_LERP_60HZ,
  PADDLE_WIDE_HALF_W,
  PADDLE_Y,
  PLAYFIELD_BOTTOM,
  PLAYFIELD_HALF_W,
  PLAYFIELD_TOP,
  POWERUP_SPECS,
  RELAUNCH_DELAY_SEC,
  SMASH_CADENCE_THRESHOLD,
  type PowerupKind,
} from './constants';
import {
  createBrickGeometry,
  createCrystalBrick,
  createEffectsManager,
  createGlowTexture,
  createHoverPaddle,
  createPlasmaBall,
  createPowerupCapsule,
  type CrystalBrick,
  type PlasmaBall,
  type PowerupCapsule,
} from './entities';
import { createHud } from './hud';
import { buildStage, type StageDefinition } from './levels';

const POWERUP_KINDS: PowerupKind[] = ['wide', 'multiball', 'fireball', 'shield'];

export function mountWattBreaker(container: HTMLElement, bridge: GameBridge): MountedGame {
  container.style.position = 'relative';
  container.style.width = '100%';
  container.style.height = '100%';
  container.style.overflow = 'hidden';
  container.style.background = '#040814';

  // --- Renderer & Scene ---
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x040814);

  const camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.5, 90);
  let baseCamZ = 18.6;
  camera.position.set(0, -0.35, baseCamZ);
  camera.lookAt(0, 0.15, 0);

  // --- Post-Processing Pipeline (ACESFilmic + UnrealBloomPass + OutputPass) ---
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(640, 360), 0.42, 0.35, 0.88);
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  // --- Arena, Shared Glow Texture, HoverPaddle & Effects ---
  const arena = createArena(renderer);
  scene.add(arena.group);

  const glowTex = createGlowTexture();
  const paddleVisual = createHoverPaddle(arena.envMap, glowTex);
  scene.add(paddleVisual.group);

  const effects = createEffectsManager(arena.envMap);
  scene.add(effects.group);

  const bricksGroup = new THREE.Group();
  const ballsGroup = new THREE.Group();
  const capsulesGroup = new THREE.Group();
  scene.add(bricksGroup, ballsGroup, capsulesGroup);

  // --- Game State ---
  let stageNumber = 1;
  let currentStage: StageDefinition = buildStage(stageNumber);
  let bricks: CrystalBrick[] = [];
  let sharedBrickGeo: THREE.BufferGeometry | null = null;
  let balls: PlasmaBall[] = [];
  let capsules: PowerupCapsule[] = [];

  let score = 0;
  let lastReportedScore = 0;
  let combo = 1;
  let maxCombo = 1;
  let bricksBroken = 0;
  let shields = MAX_SHIELDS;
  let gameOver = false;
  let gameOverGraceTimer = 0;

  let paddleX = 0;
  let paddleVx = 0;
  let paddleHalfW = PADDLE_BASE_HALF_W;
  let paddleHitPulse = 0;

  let wideTimer = 0;
  let fireballTimer = 0;
  let shieldTimer = 0;
  let relaunchTimer = 0;
  let stageClearTimer = 0;

  let shakeIntensity = 0;
  let elapsed = 0;
  let lastFrameMs = performance.now();
  let disposed = false;
  let rafId = 0;

  let appliedGrade = 0;
  let lastSentGrade = -999;
  let gradeSendCooldown = 0;
  let bossSurgePulse = 0;

  // --- Resize Handler (keeps full octagonal cockpit cleanly framed on every aspect ratio) ---
  const updateSize = () => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    const aspect = w / h;

    camera.aspect = aspect;
    // Ensure horizontal span (-12.8..+12.8) and vertical span (-8.0..+8.4) always fit comfortably
    const vFovRad = THREE.MathUtils.degToRad(camera.fov);
    const distForHeight = 8.7 / Math.tan(vFovRad / 2);
    const distForWidth = 13.6 / (Math.tan(vFovRad / 2) * Math.max(0.65, aspect));
    baseCamZ = Math.max(distForHeight, distForWidth);
    camera.updateProjectionMatrix();

    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloomPass.resolution.set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
  };

  const resizeObserver = new ResizeObserver(updateSize);
  resizeObserver.observe(container);
  updateSize();

  // --- HUD ---
  const hud = createHud(container, () => {
    restartGame();
  });

  // --- Helpers ---
  const clearBricks = () => {
    for (const b of bricks) {
      bricksGroup.remove(b.mesh);
      b.material.dispose();
    }
    bricks = [];
    if (sharedBrickGeo) {
      sharedBrickGeo.dispose();
      sharedBrickGeo = null;
    }
  };

  const clearBalls = () => {
    for (const ball of balls) {
      ballsGroup.remove(ball.meshGroup, ball.trailMesh, ball.lightningLine);
      ball.dispose();
    }
    balls = [];
  };

  const clearCapsules = () => {
    for (const cap of capsules) {
      capsulesGroup.remove(cap.group);
      cap.dispose();
    }
    capsules = [];
  };

  const spawnDockedBall = () => {
    const bx = paddleX;
    const by = PADDLE_Y + PADDLE_HALF_H + BALL_RADIUS + 0.16;
    const ball = createPlasmaBall(bx, by, glowTex, balls.length === 0);
    ball.docked = true;
    ball.resetTrail(bx, by);
    ballsGroup.add(ball.meshGroup, ball.trailMesh, ball.lightningLine);
    balls.push(ball);
    relaunchTimer = RELAUNCH_DELAY_SEC;
  };

  const launchDockedBalls = () => {
    const stageSpeed = Math.min(BALL_MAX_SPEED - 2.0, BALL_BASE_SPEED + (stageNumber - 1) * 0.55);
    for (const ball of balls) {
      if (!ball.docked) continue;
      ball.docked = false;
      // Launch slightly toward arena center so the opening shot hits the heart of the formation
      const aimOffset = THREE.MathUtils.clamp(-paddleX * 0.04, -0.35, 0.35) + (Math.random() - 0.5) * 0.22;
      const angle = Math.PI / 2 + aimOffset;
      ball.vx = Math.cos(angle) * stageSpeed;
      ball.vy = Math.sin(angle) * stageSpeed;
      ball.resetTrail(ball.x, ball.y);
      if (fireballTimer > 0) {
        ball.smashTimer = Math.max(ball.smashTimer, fireballTimer);
      }
      bridge.audio.playPaddleBounce(false);
      effects.spawnHitSparks(ball.x, ball.y - 0.2, 0x36eeff, 10, false);
    }
  };

  const loadStage = (num: number, announce: boolean) => {
    clearBricks();
    clearCapsules();
    stageNumber = num;
    currentStage = buildStage(stageNumber);

    if (currentStage.bricks.length > 0) {
      const sample = currentStage.bricks[0];
      sharedBrickGeo = createBrickGeometry(sample.width, sample.height, sample.depth);
      for (const bp of currentStage.bricks) {
        const delay = bp.row * 0.055 + Math.abs(bp.col - 5) * 0.032;
        const brick = createCrystalBrick(bp, sharedBrickGeo, delay);
        bricksGroup.add(brick.mesh);
        bricks.push(brick);
      }
    }

    clearBalls();
    spawnDockedBall();
    stageClearTimer = 0;

    if (announce) {
      if (currentStage.isBossWave) {
        hud.showToast(`BOSS WAVE · ${currentStage.name} (+${currentStage.bossGradeBonus.toFixed(1)}% GRADE)`, '#ffad3b');
      } else {
        hud.showToast(`STAGE ${stageNumber} · ${currentStage.name}`, '#38e8ff');
      }
    }
  };

  const reportProgress = (force = false) => {
    const rounded = Math.round(score);
    if (force || rounded - lastReportedScore >= 500) {
      lastReportedScore = rounded;
      bridge.reportScore(rounded, {
        stage: stageNumber,
        maxCombo,
        bricksBroken,
      });
    }
  };

  const restartGame = () => {
    score = 0;
    lastReportedScore = 0;
    combo = 1;
    maxCombo = 1;
    bricksBroken = 0;
    shields = MAX_SHIELDS;
    gameOver = false;
    gameOverGraceTimer = 0;
    wideTimer = 0;
    fireballTimer = 0;
    shieldTimer = 0;
    bossSurgePulse = 0;
    paddleHitPulse = 0;
    effects.clear();
    loadStage(1, true);
    bridge.audio.playCountdown(true);
  };

  const maybeDropPowerup = (x: number, y: number, isArmored: boolean) => {
    if (capsules.length >= 4) return;
    const chance = isArmored ? 0.42 : 0.19;
    if (Math.random() > chance) return;

    // Slight smart weighting so players experience all 4 powerups often
    let kind: PowerupKind;
    if (balls.length === 1 && Math.random() < 0.34) {
      kind = 'multiball';
    } else {
      kind = POWERUP_KINDS[Math.floor(Math.random() * POWERUP_KINDS.length)];
    }

    const cap = createPowerupCapsule(kind, x, y, glowTex);
    capsulesGroup.add(cap.group);
    capsules.push(cap);
  };

  const activatePowerup = (kind: PowerupKind) => {
    const spec = POWERUP_SPECS[kind];
    bridge.audio.playPowerup();
    hud.showToast(spec.label, spec.hex);
    effects.spawnHitSparks(paddleX, PADDLE_Y + 0.35, spec.color, 14, true);

    if (kind === 'wide') {
      wideTimer = Math.max(wideTimer, spec.durationSec);
    } else if (kind === 'shield') {
      shieldTimer = Math.max(shieldTimer, spec.durationSec);
    } else if (kind === 'fireball') {
      fireballTimer = Math.max(fireballTimer, spec.durationSec);
      for (const b of balls) {
        b.smashTimer = Math.max(b.smashTimer, spec.durationSec);
      }
      bridge.audio.playBoost();
    } else if (kind === 'multiball') {
      const source = balls.find((b) => !b.docked) ?? balls[0];
      if (source) {
        const baseSpeed = Math.max(BALL_BASE_SPEED, Math.hypot(source.vx, source.vy));
        const baseAngle = source.docked ? Math.PI / 2 : Math.atan2(source.vy, source.vx);
        const offsets = [-0.36, 0.36];
        for (const deltaAngle of offsets) {
          if (balls.length >= 5) break;
          const extra = createPlasmaBall(source.x, source.y, glowTex, false);
          const ang = baseAngle + deltaAngle;
          extra.vx = Math.cos(ang) * baseSpeed;
          extra.vy = Math.sin(ang) * baseSpeed;
          if (Math.abs(extra.vy) < baseSpeed * 0.3) {
            extra.vy = Math.sign(extra.vy || 1) * baseSpeed * 0.45;
          }
          extra.smashTimer = Math.max(source.smashTimer, fireballTimer);
          extra.resetTrail(extra.x, extra.y);
          ballsGroup.add(extra.meshGroup, extra.trailMesh, extra.lightningLine);
          balls.push(extra);
        }
      }
    }
  };

  const normalizeBallSpeed = (ball: PlasmaBall, targetSpeed: number) => {
    const clamped = THREE.MathUtils.clamp(targetSpeed, BALL_BASE_SPEED * 0.9, BALL_MAX_SPEED);
    let len = Math.hypot(ball.vx, ball.vy);
    if (len < 0.001) {
      ball.vx = 0;
      ball.vy = clamped;
      return;
    }
    // Enforce minimum vertical speed so the ball never stalls bouncing horizontally
    const minVy = clamped * 0.25;
    if (Math.abs(ball.vy) < minVy) {
      const signY = ball.vy >= 0 ? 1 : -1;
      const signX = ball.vx >= 0 ? 1 : -1;
      ball.vy = signY * minVy;
      ball.vx = signX * Math.sqrt(Math.max(0.01, clamped * clamped - minVy * minVy));
      len = Math.hypot(ball.vx, ball.vy);
    }
    ball.vx = (ball.vx / len) * clamped;
    ball.vy = (ball.vy / len) * clamped;
  };

  // --- Physics Step ---
  const stepPhysics = (dt: number, smashReady: boolean) => {
    const substeps = 3;
    const subDt = dt / substeps;
    const stageSpeed = Math.min(BALL_MAX_SPEED - 2.2, BALL_BASE_SPEED + (stageNumber - 1) * 0.55);

    for (let step = 0; step < substeps; step++) {
      for (let bi = balls.length - 1; bi >= 0; bi--) {
        const ball = balls[bi];

        if (ball.docked) {
          ball.x = paddleX;
          ball.y = PADDLE_Y + PADDLE_HALF_H + ball.radius + 0.16;
          continue;
        }

        const isSmash = ball.smashTimer > 0 || fireballTimer > 0;
        const desiredSpeed = stageSpeed * (isSmash ? BALL_SMASH_SPEED_MULT : 1.0);
        normalizeBallSpeed(ball, desiredSpeed);

        ball.x += ball.vx * subDt;
        ball.y += ball.vy * subDt;

        // Left / Right walls
        const wallLimitX = PLAYFIELD_HALF_W - ball.radius;
        if (ball.x < -wallLimitX) {
          ball.x = -wallLimitX;
          ball.vx = Math.abs(ball.vx);
          arena.pulseWall('left');
          effects.spawnHitSparks(ball.x - ball.radius * 0.5, ball.y, 0x36eeff, 7, false);
          bridge.audio.playBrickHit(1, false);
        } else if (ball.x > wallLimitX) {
          ball.x = wallLimitX;
          ball.vx = -Math.abs(ball.vx);
          arena.pulseWall('right');
          effects.spawnHitSparks(ball.x + ball.radius * 0.5, ball.y, 0xff9f38, 7, false);
          bridge.audio.playBrickHit(1, false);
        }

        // Top wall
        const wallLimitTop = PLAYFIELD_TOP - ball.radius;
        if (ball.y > wallLimitTop) {
          ball.y = wallLimitTop;
          ball.vy = -Math.abs(ball.vy);
          arena.pulseWall('top');
          effects.spawnHitSparks(ball.x, ball.y + ball.radius * 0.5, 0x72f0ff, 7, false);
          bridge.audio.playBrickHit(1, false);
        }

        // Shield barrier bounce
        if (shieldTimer > 0 && ball.vy < 0 && ball.y - ball.radius <= -6.08) {
          ball.y = -6.08 + ball.radius;
          ball.vy = Math.abs(ball.vy);
          effects.spawnHitSparks(ball.x, -6.15, 0x28f09a, 12, true);
          bridge.audio.playPaddleBounce(false);
        }

        // Hovercraft Paddle collision
        const padTop = PADDLE_Y + PADDLE_HALF_H;
        const padBot = PADDLE_Y - PADDLE_HALF_H * 0.9;
        if (
          ball.vy < 0 &&
          ball.y - ball.radius <= padTop &&
          ball.y + ball.radius >= padBot &&
          ball.x >= paddleX - paddleHalfW - ball.radius * 0.85 &&
          ball.x <= paddleX + paddleHalfW + ball.radius * 0.85
        ) {
          ball.y = padTop + ball.radius;

          // Offset [-1..+1] across paddle surface determines bounce angle
          const relX = THREE.MathUtils.clamp((ball.x - paddleX) / paddleHalfW, -1, 1);
          const maxAngle = THREE.MathUtils.degToRad(58);
          const bounceAngle = relX * maxAngle;

          // Subtle directional influence from paddle motion
          const speed = stageSpeed * (smashReady || fireballTimer > 0 ? BALL_SMASH_SPEED_MULT : 1.0);
          ball.vx = Math.sin(bounceAngle) * speed + THREE.MathUtils.clamp(paddleVx * 0.18, -2.5, 2.5);
          ball.vy = Math.cos(bounceAngle) * speed;
          normalizeBallSpeed(ball, speed);

          paddleHitPulse = 1.0;

          if (smashReady) {
            ball.smashTimer = Math.max(ball.smashTimer, 4.8);
            bridge.audio.playPaddleBounce(true);
            bridge.audio.playBoost();
            effects.spawnHitSparks(ball.x, padTop + 0.1, 0xffbe3d, 18, true);
            shakeIntensity = Math.max(shakeIntensity, 0.28);
            hud.showToast('SMASH OVERDRIVE!', '#ffc857');
          } else {
            bridge.audio.playPaddleBounce(false);
            effects.spawnHitSparks(ball.x, padTop + 0.08, 0x36efff, 10, false);
          }
        }

        // Crystal Brick collisions
        for (let k = 0; k < bricks.length; k++) {
          const brick = bricks[k];
          if (!brick.alive) continue;

          const bp = brick.blueprint;
          const halfW = bp.width * 0.5;
          const halfH = bp.height * 0.5;

          const closestX = THREE.MathUtils.clamp(ball.x, bp.x - halfW, bp.x + halfW);
          const closestY = THREE.MathUtils.clamp(ball.y, bp.y - halfH, bp.y + halfH);
          const dx = ball.x - closestX;
          const dy = ball.y - closestY;
          const distSq = dx * dx + dy * dy;

          if (distSq <= ball.radius * ball.radius) {
            const piercing = ball.smashTimer > 0 || fireballTimer > 0;
            const damage = piercing ? 2 : 1;
            const willBreak = brick.hp <= damage;

            // Bounce unless piercing cleanly through a shattered brick
            if (!piercing || !willBreak) {
              const overlapX = halfW + ball.radius - Math.abs(ball.x - bp.x);
              const overlapY = halfH + ball.radius - Math.abs(ball.y - bp.y);
              if (overlapX < overlapY) {
                ball.vx = ball.x < bp.x ? -Math.abs(ball.vx) : Math.abs(ball.vx);
                ball.x += ball.x < bp.x ? -overlapX : overlapX;
              } else {
                ball.vy = ball.y < bp.y ? -Math.abs(ball.vy) : Math.abs(ball.vy);
                ball.y += ball.y < bp.y ? -overlapY : overlapY;
              }
            }

            brick.hp -= damage;
            brick.hitFlash = 1.0;

            if (brick.hp <= 0) {
              brick.alive = false;
              bricksGroup.remove(brick.mesh);
              brick.material.dispose();

              bricksBroken += 1;
              combo = Math.min(25, combo + 1);
              if (combo > maxCombo) maxCombo = combo;

              const stageMult = 1 + (stageNumber - 1) * 0.25;
              score += Math.round(bp.points * combo * stageMult);

              effects.spawnBrickShatter(bp.x, bp.y, bp.color, ball.vx, ball.vy);
              bridge.audio.playBrickHit(combo, bp.maxHp > 1);
              shakeIntensity = Math.max(shakeIntensity, bp.isBossArmor ? 0.34 : 0.16);

              maybeDropPowerup(bp.x, bp.y, bp.maxHp > 1);
              reportProgress(false);
            } else {
              // Armored brick cracked!
              brick.material.uniforms.uDamage.value = 1 - brick.hp / brick.maxHp;
              score += Math.round(60 * combo);
              effects.spawnHitSparks(closestX, closestY, bp.color, 12, false);
              bridge.audio.playBrickHit(combo, true);
              shakeIntensity = Math.max(shakeIntensity, 0.14);
              if (bp.isBossArmor) {
                bossSurgePulse = Math.max(bossSurgePulse, 2.2);
              }
            }

            // Only collide one brick per substep unless piercing
            if (!piercing) break;
          }
        }

        // Bottom miss check
        if (ball.y < PLAYFIELD_BOTTOM - 0.85) {
          ballsGroup.remove(ball.meshGroup, ball.trailMesh, ball.lightningLine);
          ball.dispose();
          balls.splice(bi, 1);

          if (balls.length === 0) {
            shields = Math.max(0, shields - 1);
            combo = 1;
            bridge.audio.playImpact();
            shakeIntensity = Math.max(shakeIntensity, 0.42);
            reportProgress(true);

            if (shields > 0) {
              hud.showToast(`SHIELD HIT · ${shields} REMAINING`, '#ff7b54');
              spawnDockedBall();
            } else {
              gameOver = true;
              gameOverGraceTimer = 1.8;
              hud.showToast('SHIELDS DEPLETED', '#ff6464');
            }
          }
        }
      }
    }

    // Update falling powerup capsules
    for (let i = capsules.length - 1; i >= 0; i--) {
      const cap = capsules[i];
      cap.y += cap.vy * dt;
      cap.group.position.set(cap.x, cap.y, 0.22);
      cap.group.rotation.y += dt * 3.1;
      cap.group.rotation.z = Math.sin(elapsed * 4 + i) * 0.28;

      // Catch check with hovercraft paddle
      if (
        Math.abs(cap.y - PADDLE_Y) <= 0.72 &&
        Math.abs(cap.x - paddleX) <= paddleHalfW + 0.48
      ) {
        const kind = cap.kind;
        capsulesGroup.remove(cap.group);
        cap.dispose();
        capsules.splice(i, 1);
        activatePowerup(kind);
        continue;
      }

      if (cap.y < PLAYFIELD_BOTTOM - 1.2) {
        capsulesGroup.remove(cap.group);
        cap.dispose();
        capsules.splice(i, 1);
      }
    }
  };

  // --- FTMS Grade Update ---
  const updateResistance = (dt: number) => {
    bossSurgePulse = Math.max(0, bossSurgePulse - dt);

    let bossArmorCount = 0;
    let aliveCount = 0;
    for (const b of bricks) {
      if (!b.alive) continue;
      aliveCount += 1;
      if (b.blueprint.isBossArmor) bossArmorCount += 1;
    }

    let targetGrade = currentStage.baseGrade;
    if (gameOver || stageClearTimer > 0 || aliveCount === 0) {
      targetGrade = 0;
    } else if (currentStage.isBossWave && bossArmorCount > 0) {
      // Heavy fortress resistance while boss rows stand (+4.5% to +6%)
      targetGrade = currentStage.baseGrade + currentStage.bossGradeBonus * 0.72;
    } else if (bossSurgePulse > 0) {
      // Heavy impact tension surge when hammering armored crystal blocks
      targetGrade = currentStage.baseGrade + currentStage.bossGradeBonus;
    } else if (bossArmorCount > 0 && aliveCount <= 18) {
      // Final armored stand adds motivating climb tension
      targetGrade = currentStage.baseGrade + 4.0;
    }

    targetGrade = THREE.MathUtils.clamp(targetGrade, 0, 8.0);
    appliedGrade += (targetGrade - appliedGrade) * Math.min(1, dt * 2.4);

    gradeSendCooldown -= dt;
    if (gradeSendCooldown <= 0 && Math.abs(appliedGrade - lastSentGrade) >= 0.2) {
      lastSentGrade = appliedGrade;
      gradeSendCooldown = 0.35;
      bridge.setGrade(Number(appliedGrade.toFixed(1)));
    }
  };

  // --- Main 60 FPS Animation Loop ---
  const animate = (nowMs: number) => {
    if (disposed) return;
    rafId = window.requestAnimationFrame(animate);

    const rawDt = (nowMs - lastFrameMs) / 1000;
    lastFrameMs = nowMs;

    if (bridge.isPaused()) {
      composer.render();
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    elapsed += dt;

    const telemetry = bridge.getTelemetry();
    const profile = bridge.getProfile();
    const smashReady = telemetry.cadence >= SMASH_CADENCE_THRESHOLD || telemetry.isSurging;

    // Powerup timers
    wideTimer = Math.max(0, wideTimer - dt);
    fireballTimer = Math.max(0, fireballTimer - dt);
    shieldTimer = Math.max(0, shieldTimer - dt);
    paddleHitPulse = Math.max(0, paddleHitPulse - dt * 4.5);

    const targetHalfW = wideTimer > 0 ? PADDLE_WIDE_HALF_W : PADDLE_BASE_HALF_W;
    paddleHalfW += (targetHalfW - paddleHalfW) * Math.min(1, dt * 8);

    // Calibrated Wattage Rail -> Paddle Position (0.35 FTP left .. 1.25 FTP right)
    const ftpNorm = THREE.MathUtils.clamp((telemetry.ftpRatio - FTP_MIN) / (FTP_MAX - FTP_MIN), 0, 1);
    const maxPaddleX = PLAYFIELD_HALF_W - paddleHalfW - 0.15;
    const targetPaddleX = THREE.MathUtils.lerp(-maxPaddleX, maxPaddleX, ftpNorm);
    const smoothAlpha = 1 - Math.pow(1 - PADDLE_LERP_60HZ, dt * 60);
    const prevX = paddleX;
    paddleX += (targetPaddleX - paddleX) * smoothAlpha;
    paddleVx = (paddleX - prevX) / dt;

    // Handle Game Over pedal-to-continue
    if (gameOver) {
      gameOverGraceTimer = Math.max(0, gameOverGraceTimer - dt);
      if (gameOverGraceTimer <= 0 && telemetry.isPedaling && telemetry.fastPower >= 45) {
        restartGame();
      }
    } else {
      // Auto-relaunch countdown when ball is docked
      if (relaunchTimer > 0) {
        relaunchTimer = Math.max(0, relaunchTimer - dt);
        if (relaunchTimer <= 0) {
          launchDockedBalls();
        }
      }

      // Check stage clear
      let remainingBricks = 0;
      for (const b of bricks) {
        if (!b.alive) continue;
        remainingBricks += 1;

        // Brick materialize animation & subtle shimmer
        b.material.uniforms.uTime.value = elapsed;
        if (b.hitFlash > 0) {
          b.hitFlash = Math.max(0, b.hitFlash - dt * 5.2);
          b.material.uniforms.uHitFlash.value = b.hitFlash;
        }
        if (b.spawnDelay > 0) {
          b.spawnDelay -= dt;
        } else if (b.spawnProgress < 1) {
          b.spawnProgress = Math.min(1, b.spawnProgress + dt * 3.6);
          const eased = 1 - Math.pow(1 - b.spawnProgress, 3);
          b.mesh.scale.setScalar(eased);
          b.mesh.position.y = b.baseY + (1 - eased) * 0.45;
          b.material.uniforms.uOpacity.value = eased;
        }
      }

      if (remainingBricks === 0 && stageClearTimer <= 0) {
        stageClearTimer = 2.0;
        const stageBonus = 2500 * stageNumber;
        score += stageBonus;
        shields = Math.min(MAX_SHIELDS, shields + 1);
        bridge.audio.playLevelUp();
        hud.showToast(`STAGE ${stageNumber} CLEAR! +${stageBonus.toLocaleString('en-US')}`, '#28f09a');
        reportProgress(true);
      }

      if (stageClearTimer > 0) {
        stageClearTimer -= dt;
        if (stageClearTimer <= 0) {
          loadStage(stageNumber + 1, true);
        }
      } else {
        for (const ball of balls) {
          if (ball.smashTimer > 0) {
            ball.smashTimer = Math.max(0, ball.smashTimer - dt);
          }
        }
        stepPhysics(dt, smashReady);
      }
    }

    // Update Visuals
    paddleVisual.update(elapsed, dt, paddleX, paddleVx, paddleHalfW, smashReady, paddleHitPulse);
    for (const ball of balls) {
      ball.updateVisuals(elapsed);
    }

    const bossVisualActive = currentStage.isBossWave || bossSurgePulse > 0;
    arena.update(elapsed, dt, paddleX, combo, shieldTimer, bossVisualActive);
    effects.update(dt);
    updateResistance(dt);

    // Dynamic Perspective Camera Parallax & Screen Shake
    shakeIntensity = Math.max(0, shakeIntensity - dt * 1.9);
    const shakeX = (Math.random() - 0.5) * shakeIntensity * 0.65;
    const shakeY = (Math.random() - 0.5) * shakeIntensity * 0.55;

    const targetCamX = paddleX * 0.135;
    const targetCamY = -0.35 + Math.sin(elapsed * 0.65) * 0.06;
    camera.position.x += (targetCamX - camera.position.x) * Math.min(1, dt * 6.5) + shakeX;
    camera.position.y += (targetCamY - camera.position.y) * Math.min(1, dt * 6.5) + shakeY;
    camera.position.z = baseCamZ - Math.min(0.45, shakeIntensity * 0.4);
    camera.lookAt(paddleX * 0.045, 0.15, 0);
    camera.rotation.z += -paddleX * 0.0032;

    // Update HUD
    hud.update({
      watts: telemetry.fastPower,
      cadence: telemetry.cadence,
      ftpRatio: telemetry.ftpRatio,
      ftp: profile.ftp,
      isSurging: telemetry.isSurging,
      smashReady,
      score,
      combo,
      stageNumber,
      stageName: currentStage.name,
      shields,
      appliedGrade,
      wideTimer,
      fireballTimer,
      shieldTimer,
      relaunchTimer,
      gameOver,
      maxCombo,
      bricksBroken,
    });

    composer.render();
  };

  // Start Stage 1 immediately
  loadStage(1, true);
  rafId = window.requestAnimationFrame(animate);

  return {
    restart() {
      restartGame();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      reportProgress(true);
      bridge.setGrade(0);

      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();

      clearBricks();
      clearBalls();
      clearCapsules();
      effects.dispose();
      paddleVisual.dispose();
      arena.dispose();
      glowTex.dispose();
      hud.dispose();

      bloomPass.dispose();
      outputPass.dispose();
      composer.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
