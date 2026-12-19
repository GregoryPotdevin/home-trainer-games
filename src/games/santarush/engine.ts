import * as THREE from 'three';
import type { GameBridge, MountedGame } from '../../core/types';
import { createStage, createToaster, injectStyle } from '../shared/stage';
import {
  CHASE_KID_QUOTES,
  DANGER_GAP_METERS,
  HAPPY_KID_QUOTES,
  MAX_GAP_METERS,
  MAX_SACK_HEARTS,
  RESCUE_DURATION_SEC,
  RUSH_DURATION_SEC,
  SAFE_DURATION_SEC,
  SAFE_KID_QUOTES,
  START_GAP_METERS,
  SURGE_DURATION_SEC,
  SURGE_TRIGGER_ELAPSED_SEC,
  clamp,
  damp,
  ftpRatioToSpeedKmh,
  getWaveConfig,
  pickRandom,
  type GamePhase,
} from './constants';
import { createGiftsSystem } from './gifts';
import { createKidsHordeSystem } from './kidsHorde';
import { createSantaTrikeSystem } from './santaTrike';
import { createSantaRushTextures } from './textures';
import { createVillageSystem } from './village';

const SACK_CAPACITY = 24;

const CSS = `
.sr-hud{position:absolute;inset:0;color:#fff8ec;}
.sr-panel{position:absolute;background:linear-gradient(160deg,rgba(28,38,74,.72),rgba(16,22,48,.62));
  backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(255,214,140,.45);
  border-radius:16px;box-shadow:0 8px 26px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.18);padding:10px 14px;}
.sr-power{left:16px;top:68px;min-width:150px}
.sr-watts{font-size:40px;font-weight:800;line-height:1;letter-spacing:-1px;text-shadow:0 0 14px rgba(120,220,255,.5)}
.sr-watts small{font-size:16px;margin-left:4px;opacity:.8}
.sr-rpm{font-size:15px;font-weight:700;opacity:.85;margin-top:4px}
.sr-target{margin-top:8px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;opacity:.85}
.sr-tbar{position:relative;height:8px;border-radius:5px;background:rgba(255,255,255,.14);margin-top:4px;overflow:hidden}
.sr-tfill{position:absolute;left:0;top:0;bottom:0;border-radius:5px;background:linear-gradient(90deg,#4be38f,#ffe066,#ff6b6b)}
.sr-tmark{position:absolute;top:-2px;bottom:-2px;width:3px;background:#fff;border-radius:2px;box-shadow:0 0 6px #fff}
.sr-zone{left:50%;top:66px;transform:translateX(-50%);text-align:center;padding:8px 18px}
.sr-zone-title{font-size:20px;font-weight:900;letter-spacing:.06em;text-transform:uppercase}
.sr-zone-sub{font-size:12px;opacity:.85;margin-top:2px}
.sr-zone.rush .sr-zone-title{color:#ffb347;text-shadow:0 0 12px rgba(255,120,40,.8)}
.sr-zone.safe .sr-zone-title{color:#7dffb0;text-shadow:0 0 12px rgba(60,255,140,.7)}
.sr-zone.surge .sr-zone-title{color:#ff7aa8;text-shadow:0 0 14px rgba(255,60,120,.9)}
.sr-right{right:16px;top:68px;min-width:220px}
.sr-row{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;opacity:.92}
.sr-hearts{font-size:20px;letter-spacing:2px}
.sr-joy{position:relative;height:12px;border-radius:7px;background:rgba(255,255,255,.14);overflow:hidden;margin:4px 0 8px}
.sr-joy>div{position:absolute;inset:0;width:0;background:linear-gradient(90deg,#ff7ab6,#ffd166,#7dffb0);border-radius:7px;transition:width .25s}
.sr-sack{font-size:22px;font-weight:800}
.sr-score{font-size:22px;font-weight:800;color:#ffd166}
.sr-gap{left:50%;bottom:104px;transform:translateX(-50%);width:min(520px,70vw);padding:8px 14px}
.sr-gapbar{position:relative;height:10px;border-radius:6px;background:linear-gradient(90deg,#ff5a5a 0%,#ffb347 22%,#4be38f 55%,#4be38f 100%);opacity:.9}
.sr-gapdot{position:absolute;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:#e53935;border:2px solid #fff;box-shadow:0 0 10px rgba(255,80,80,.8);font-size:12px;line-height:18px;text-align:center}
.sr-gaplabel{display:flex;justify-content:space-between;font-size:11px;letter-spacing:.08em;text-transform:uppercase;margin-bottom:6px;opacity:.9}
.sr-toast{font-size:24px;font-weight:900;padding:8px 18px;border-radius:14px;background:rgba(20,24,52,.7);
  border:1px solid rgba(255,214,140,.5);text-shadow:0 2px 10px rgba(0,0,0,.6);animation:srPop 1.8s ease-out forwards;white-space:nowrap}
.sr-toast.good{color:#7dffb0}.sr-toast.bad{color:#ff8a8a}.sr-toast.gold{color:#ffd166}
@keyframes srPop{0%{transform:scale(.6);opacity:0}12%{transform:scale(1.08);opacity:1}25%{transform:scale(1)}80%{opacity:1}100%{opacity:0;transform:translateY(-18px)}}
.sr-bubble{position:absolute;transform:translate(-50%,-100%);font-size:13px;font-weight:900;color:#2a1a40;background:#fff;
  padding:4px 9px;border-radius:12px;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,.3);animation:srBub 1.6s ease-out forwards}
@keyframes srBub{0%{opacity:0;margin-top:8px}15%{opacity:1;margin-top:0}80%{opacity:1}100%{opacity:0;margin-top:-14px}}
.sr-end{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);text-align:center;padding:24px 34px;pointer-events:auto}
.sr-end h2{margin:0 0 6px;font-size:30px;color:#ffd166}
.sr-end p{margin:4px 0;font-size:15px;opacity:.9}
.sr-end button{margin-top:14px;padding:10px 22px;border-radius:12px;border:0;background:#e53935;color:#fff;font-weight:800;font-size:15px;cursor:pointer}
@media (max-width:720px){.sr-right{top:auto;bottom:170px;min-width:170px}.sr-watts{font-size:30px}.sr-zone{top:150px}}
`;

export function mountSantaRush(container: HTMLElement, bridge: GameBridge): MountedGame {
  const releaseStyle = injectStyle('santarush-hud', CSS);
  const stage = createStage(container, bridge, {
    fov: 52,
    far: 260,
    exposure: 1.02,
    bloom: { strength: 0.42, radius: 0.38, threshold: 0.86 },
  });
  const { scene, camera, overlay } = stage;

  // Twilight festive sky + fog
  scene.background = new THREE.Color(0x1d2a52);
  scene.fog = new THREE.Fog(0x31406e, 38, 150);
  scene.add(new THREE.HemisphereLight(0x9fb8ff, 0x3a3048, 1.0));
  const moon = new THREE.DirectionalLight(0xd2e0ff, 1.0);
  moon.position.set(-20, 30, -30);
  scene.add(moon);
  const warm = new THREE.DirectionalLight(0xffc48a, 0.55);
  warm.position.set(14, 10, 20);
  scene.add(warm);

  // Gradient sky dome with distant glow
  const skyGeo = new THREE.SphereGeometry(200, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {},
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:
      'varying vec3 vP; void main(){ float h = clamp(vP.y*1.4+0.15,0.0,1.0); vec3 top=vec3(0.07,0.10,0.24); vec3 mid=vec3(0.22,0.25,0.48); vec3 hor=vec3(0.62,0.42,0.50); vec3 c = mix(hor, mid, smoothstep(0.0,0.35,h)); c = mix(c, top, smoothstep(0.35,1.0,h)); gl_FragColor = vec4(c,1.0);}',
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  const textures = createSantaRushTextures();
  stage.track(textures);
  const village = createVillageSystem(textures);
  const santa = createSantaTrikeSystem(textures);
  const kids = createKidsHordeSystem();
  const gifts = createGiftsSystem();
  scene.add(village.group, santa.group, kids.group, gifts.group);
  stage.track(village);
  stage.track(santa);
  stage.track(kids);
  stage.track(gifts);

  // Rear 3/4 elevated chase camera: Santa pedals FORWARD/UP the screen into the snowy village!
  camera.position.set(-4.6, 5.0, 12.6);
  const camTarget = new THREE.Vector3(0.3, 1.1, -5.5);
  camera.lookAt(camTarget);

  // ---------------- HUD ----------------
  const hud = document.createElement('div');
  hud.className = 'sr-hud';
  hud.innerHTML = `
    <div class="sr-panel sr-power">
      <div class="sr-watts"><span data-k="w">0</span><small>W</small></div>
      <div class="sr-rpm"><span data-k="rpm">0</span> RPM · <span data-k="kmh">0</span> km/h</div>
      <div class="sr-target">Cible horde : <b data-k="tw">0</b> W</div>
      <div class="sr-tbar"><div class="sr-tfill" data-k="tfill"></div><div class="sr-tmark" data-k="tmark"></div></div>
    </div>
    <div class="sr-panel sr-zone rush" data-k="zone">
      <div class="sr-zone-title" data-k="ztitle">Rush Zone</div>
      <div class="sr-zone-sub" data-k="zsub"></div>
    </div>
    <div class="sr-panel sr-right">
      <div class="sr-row"><span>Hotte</span><span class="sr-hearts" data-k="hearts"></span></div>
      <div class="sr-row" style="margin-top:6px"><span>Joie des enfants</span><span data-k="joyv">0%</span></div>
      <div class="sr-joy"><div data-k="joy"></div></div>
      <div class="sr-row"><span>Cadeaux 🎁</span><span class="sr-sack" data-k="sack">0</span></div>
      <div class="sr-row" style="margin-top:4px"><span>Score</span><span class="sr-score" data-k="score">0</span></div>
    </div>
    <div class="sr-panel sr-gap">
      <div class="sr-gaplabel"><span>👧 Horde</span><span data-k="gapt">Distance : 0 m</span><span>🎅</span></div>
      <div class="sr-gapbar"><div class="sr-gapdot" data-k="gapdot">🎅</div></div>
    </div>`;
  overlay.appendChild(hud);
  const q = (k: string) => hud.querySelector(`[data-k="${k}"]`) as HTMLElement;
  const el = {
    w: q('w'), rpm: q('rpm'), kmh: q('kmh'), tw: q('tw'), tfill: q('tfill'), tmark: q('tmark'),
    zone: q('zone'), ztitle: q('ztitle'), zsub: q('zsub'), hearts: q('hearts'), joy: q('joy'),
    joyv: q('joyv'), sack: q('sack'), score: q('score'), gapt: q('gapt'), gapdot: q('gapdot'),
  };
  const toast = createToaster(overlay, 'sr-toast');

  const bubble = (world: THREE.Vector3, text: string) => {
    const v = world.clone().project(camera);
    if (v.z > 1) return;
    const r = overlay.getBoundingClientRect();
    const x = (v.x * 0.5 + 0.5) * r.width;
    const y = (-v.y * 0.5 + 0.5) * r.height;
    if (y < 120 || y > r.height - 120) return;
    const b = document.createElement('div');
    b.className = 'sr-bubble';
    b.textContent = text;
    b.style.left = `${x}px`;
    b.style.top = `${y}px`;
    overlay.appendChild(b);
    window.setTimeout(() => b.remove(), 1600);
  };

  // ---------------- STATE ----------------
  let phase: GamePhase = 'rush';
  let phaseTime = 0;
  let wave = 0;
  let gap = START_GAP_METERS;
  let hearts = MAX_SACK_HEARTS;
  let sack = SACK_CAPACITY;
  let joy = 0;
  let score = 0;
  let delivered = 0;
  let speed = 0;
  let hordeSpeed = 8;
  let dropAccum = 0;
  let refillAccum = 0;
  let quoteTimer = 3;
  let dangerTime = 0;
  let rescueTimer = 0;
  let over = false;
  let surgeAnnounced = false;
  let endEl: HTMLDivElement | null = null;
  let hudTimer = 0;

  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();

  const announceRush = () => {
    const cfg = getWaveConfig(wave);
    toast(wave === 0 ? `${cfg.title} · Échauffement 10s` : cfg.title, 'gold', 2800);
    bridge.audio.playCountdown(true);
  };

  const reset = () => {
    phase = 'rush'; phaseTime = 0; wave = 0; gap = START_GAP_METERS; hearts = MAX_SACK_HEARTS;
    sack = SACK_CAPACITY; joy = 0; score = 0; delivered = 0; dropAccum = 0; refillAccum = 0;
    dangerTime = 0; rescueTimer = 0; over = false; surgeAnnounced = false;
    village.reset(); kids.reset(); gifts.reset();
    endEl?.remove(); endEl = null;
    announceRush();
  };

  const endGame = () => {
    over = true;
    bridge.reportScore(Math.round(score), { vagues: wave, cadeaux: delivered, joie: Math.round(joy) });
    bridge.setGrade(0, 0);
    endEl = document.createElement('div');
    endEl.className = 'sr-panel sr-end';
    endEl.innerHTML = `<h2>🎅 Hotte dévalisée !</h2>
      <p>Les enfants ont tout récupéré… et ils sont ravis.</p>
      <p><b>${delivered}</b> cadeaux distribués · <b>${wave}</b> vague(s) survécue(s)</p>
      <p>Score : <b>${Math.round(score)}</b></p><button type="button">Rejouer la tournée</button>`;
    endEl.querySelector('button')?.addEventListener('click', reset);
    overlay.appendChild(endEl);
  };

  announceRush();

  stage.start((dt, time) => {
    const t = bridge.getTelemetry();
    const cfg = getWaveConfig(wave);
    phaseTime += dt;

    const isSurge =
      phase === 'rush' && phaseTime >= SURGE_TRIGGER_ELAPSED_SEC && phaseTime < SURGE_TRIGGER_ELAPSED_SEC + SURGE_DURATION_SEC;
    const targetRatio = phase === 'rush' ? cfg.baseFtpRatio + (isSurge ? cfg.surgeBonusFtpRatio : 0) : 0.5;
    const ratio = t.ftpRatio;

    // Santa speed (safe zone: gentle roll)
    const kmh = ftpRatioToSpeedKmh(ratio, t.isPedaling);
    const targetSpeed = phase === 'safe' ? Math.min(kmh, 14) / 3.6 : kmh / 3.6;
    speed = damp(speed, over ? 0 : targetSpeed, 2.5, dt);

    // Horde speed tracks target power
    const hordeKmh = ftpRatioToSpeedKmh(targetRatio, true);
    hordeSpeed = damp(hordeSpeed, hordeKmh / 3.6, 1.5, dt);

    if (!over) {
      if (phase === 'rush') {
        if (isSurge && !surgeAnnounced) {
          surgeAnnounced = true;
          toast("🍭 SPRINT SUCRE D'ORGE !", 'bad', 2400);
          bridge.audio.playBoost();
        }
        // Gap dynamics: diff in speed, but excess power past +25% gives diminishing returns
        const diff = speed - hordeSpeed;
        const eff = diff > 0 ? Math.min(diff, 1.6) * 0.75 : diff * 1.1;
        if (rescueTimer > 0) {
          rescueTimer -= dt;
          gap = damp(gap, START_GAP_METERS, 1.8, dt);
        } else if (wave === 0 && phaseTime < 10) {
          gap = Math.max(START_GAP_METERS, clamp(gap + Math.max(0, eff) * dt, 1.2, MAX_GAP_METERS));
        } else {
          gap = clamp(gap + eff * dt, 1.2, MAX_GAP_METERS);
        }

        // Gift rain: faster than the horde = more gifts tumble out of the sack
        const excess = ratio - targetRatio;
        if (excess > 0.04 && sack > 0) {
          dropAccum += dt * clamp(0.5 + excess * 7, 0.5, 3.2);
          if (dropAccum >= 1) {
            dropAccum = 0;
            const golden = isSurge && Math.random() < 0.4;
            const kidId = kids.pickTargetKidId(true);
            santa.getSackWorldPos(tmpA);
            kids.getKidWorldPos(kidId, tmpB);
            gifts.launchToKid(tmpA, kidId, tmpB, golden);
            sack -= 1;
            santa.triggerWobble(0.4);
          }
        }

        // Danger: kids catch the sack
        if (gap < DANGER_GAP_METERS && rescueTimer <= 0) {
          dangerTime += dt;
          if (dangerTime > 2.2) {
            dangerTime = 0;
            hearts -= 1;
            const stolen = Math.min(sack, 5);
            sack -= stolen;
            for (let i = 0; i < Math.min(stolen, 4); i++) {
              const kidId = kids.pickTargetKidId(true);
              santa.getSackWorldPos(tmpA);
              kids.getKidWorldPos(kidId, tmpB);
              gifts.launchToKid(tmpA, kidId, tmpB, false);
            }
            santa.triggerWobble(1.4);
            bridge.audio.playImpact();
            toast(hearts > 0 ? '😱 ILS ONT ATTRAPÉ LA HOTTE !' : '🎁 HOTTE VIDÉE !', 'bad', 2200);
            rescueTimer = RESCUE_DURATION_SEC;
            if (hearts <= 0) endGame();
          }
        } else {
          dangerTime = Math.max(0, dangerTime - dt * 2);
        }

        quoteTimer -= dt;
        if (quoteTimer <= 0) {
          quoteTimer = 2.2 + Math.random() * 2;
          if (kids.getFrontChaserHeadPos(tmpA)) bubble(tmpA, pickRandom(CHASE_KID_QUOTES));
        }

        if (phaseTime >= RUSH_DURATION_SEC && !over) {
          phase = 'safe';
          phaseTime = 0;
          wave += 1;
          score += 250 * wave;
          toast('🧝 ZONE SÛRE · Les lutins remplissent la hotte !', 'good', 2600);
          bridge.audio.playLevelUp();
        }
      } else {
        // SAFE zone: elves refill, recovery spin
        gap = damp(gap, START_GAP_METERS, 0.8, dt);
        refillAccum += dt;
        if (refillAccum > 0.55 && sack < SACK_CAPACITY) {
          refillAccum = 0;
          village.triggerElfToss(tmpA);
          santa.getSackWorldPos(tmpB);
          gifts.launchElfRefill(tmpA, tmpB);
        }
        quoteTimer -= dt;
        if (quoteTimer <= 0) {
          quoteTimer = 2.5 + Math.random() * 2;
          if (kids.getRandomSafeKidHeadPos(tmpA)) bubble(tmpA, pickRandom(SAFE_KID_QUOTES));
        }
        if (phaseTime >= SAFE_DURATION_SEC) {
          phase = 'rush';
          phaseTime = 0;
          surgeAnnounced = false;
          rescueTimer = 0;
          announceRush();
        }
      }

      // FTMS resistance
      const grade = phase === 'rush' ? cfg.baseGrade + (isSurge ? 0.8 : 0) : 0.4;
      bridge.setGrade(grade, 0);
    }

    const danger = phase === 'rush' ? clamp(1 - (gap - DANGER_GAP_METERS) / 8, 0, 1) : 0;

    // Map real gap (meters) into a compact visual gap so both Santa and the horde stay framed nicely!
    const visualGap = phase === 'safe' ? 6.2 : clamp(2.1 + (gap / MAX_GAP_METERS) * 6.8, 2.1, 8.9);

    village.update(dt, speed, phase, phase === 'rush' ? RUSH_DURATION_SEC - phaseTime : SAFE_DURATION_SEC - phaseTime);
    santa.update(dt, speed, t.isPedaling ? 55 + speed * 4 : 0, ratio, sack / SACK_CAPACITY + 0.3, danger, t.isSurging || isSurge);
    kids.update(dt, visualGap, hordeSpeed, phase === 'safe', isSurge, danger, village.getSafeArchZ());
    gifts.update(
      dt,
      (id, out) => kids.getKidWorldPos(id, out),
      (out) => santa.getSackWorldPos(out),
      (ev) => {
        if (ev.kind === 'to_kid') {
          const res = kids.celebrateCatch(ev.kidId, ev.isGolden);
          gifts.spawnCatchBurst(ev.worldPos, ev.isGolden);
          if (res.doveInSnow) gifts.spawnSnowPuff(res.worldPos);
          delivered += 1;
          const pts = ev.isGolden ? 60 : 20;
          score += pts;
          joy = Math.min(100, joy + (ev.isGolden ? 5 : 2));
          bridge.audio.playRing(Math.min(8, Math.floor(joy / 12)));
          if (Math.random() < 0.45) bubble(res.worldPos, pickRandom(HAPPY_KID_QUOTES));
        } else {
          sack = Math.min(SACK_CAPACITY, sack + 1);
          bridge.audio.playPowerup();
        }
      },
    );

    if (!over) {
      score += speed * dt * 0.8;
      joy = Math.max(0, joy - dt * 0.6);
    }

    // Elevated rear 3/4 chase camera looking UP/FORWARD down the snowy street (-Z)
    const isPortrait = (camera.aspect || 1) < 1.0;
    const camX = (isPortrait ? -1.8 : -4.6) + Math.sin(time * 0.4) * 0.25;
    const camY = (isPortrait ? 6.4 : 5.0) + danger * 0.35;
    const camZ = (isPortrait ? 15.2 : 12.6) + danger * 0.6;
    camera.position.x = damp(camera.position.x, camX, 2.5, dt);
    camera.position.y = damp(camera.position.y, camY, 2.5, dt);
    camera.position.z = damp(camera.position.z, camZ, 2.5, dt);
    camTarget.x = damp(camTarget.x, 0.2, 2.5, dt);
    camTarget.y = damp(camTarget.y, 1.1, 2.5, dt);
    camTarget.z = damp(camTarget.z, phase === 'safe' ? -2.0 : -5.5 + (danger * 2.0), 2.5, dt);
    camera.lookAt(camTarget);

    // HUD (throttled)
    hudTimer -= dt;
    if (hudTimer <= 0) {
      hudTimer = 0.1;
      const ftp = bridge.getProfile().ftp;
      el.w.textContent = String(Math.round(t.fastPower));
      el.rpm.textContent = String(Math.round(t.cadence));
      el.kmh.textContent = (speed * 3.6).toFixed(1);
      el.tw.textContent = String(Math.round(targetRatio * ftp));
      el.tfill.style.width = `${clamp((ratio / 1.6) * 100, 0, 100)}%`;
      el.tmark.style.left = `${clamp((targetRatio / 1.6) * 100, 0, 100)}%`;
      el.zone.className = `sr-panel sr-zone ${phase === 'safe' ? 'safe' : isSurge ? 'surge' : 'rush'}`;
      el.ztitle.textContent =
        phase === 'safe' ? '🧝 Zone Sûre · Ravitaillement' : isSurge ? "🍭 Sprint Sucre d'Orge !" : `🔥 Rush Zone · Vague ${cfg.waveNumber}`;
      const remain = Math.max(0, Math.ceil((phase === 'rush' ? RUSH_DURATION_SEC : SAFE_DURATION_SEC) - phaseTime));
      el.zsub.textContent =
        phase === 'safe' ? `Récupère tranquille · reprise dans ${remain}s` : `${cfg.subtitle} · ${remain}s`;
      el.hearts.textContent = '❤️'.repeat(Math.max(0, hearts)) + '🤍'.repeat(Math.max(0, MAX_SACK_HEARTS - hearts));
      el.joy.style.width = `${joy}%`;
      el.joyv.textContent = `${Math.round(joy)}%`;
      el.sack.textContent = `${sack}/${SACK_CAPACITY}`;
      el.score.textContent = String(Math.round(score));
      el.gapt.textContent = phase === 'safe' ? 'Pause goûter 🍪' : `Distance : ${gap.toFixed(1)} m`;
      el.gapdot.style.left = `${clamp((gap / MAX_GAP_METERS) * 100, 2, 98)}%`;
    }
  });

  return {
    dispose: () => {
      bridge.setGrade(0, 0);
      stage.dispose();
      releaseStyle();
    },
    restart: reset,
  };
}
