import * as THREE from 'three';
import type { GameBridge, MountedGame } from '../../core/types';
import { clamp, createStage, createToaster, damp, injectStyle, lerp } from '../shared/stage';
import { createBicycleSystem } from './bicycle';
import {
  ALT_DEFAULT,
  ALT_MAX,
  ALT_MIN,
  BASE_SPEED,
  BOOST_SPEED_BONUS,
  CADENCE_SPLIT_RPM,
  DELIVERIES_PER_TOUR,
  DELIVERY_TIME_EXPRESS,
  DELIVERY_TIME_NORMAL,
  INITIAL_TIMER_SEC,
  MAX_SPEED,
  MAX_TIMER_SEC,
  PALETTE,
  RING_CHECKPOINT_SPACING,
  RING_RADIUS_DELIVERY,
  RING_RADIUS_NORMAL,
  SPLIT_APPROACH_DIST,
  SPLIT_LATERAL_OFFSET,
  TOUR_CLEAR_TIME_BONUS,
  altitudeToFtpPercent,
  altitudeToNorm,
  ftpToAltitude,
  seededRandom,
  skyCenterX,
  skySlopeX,
} from './constants';
import { createSkySystem } from './sky';
import { createSkyCourierTextures } from './textures';

const CSS = `
.sc-panel{position:absolute;background:linear-gradient(160deg,rgba(42,60,92,.72),rgba(24,38,64,.62));
 backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(255,218,136,.52);
 border-radius:14px;color:#fff8ea;box-shadow:0 8px 24px rgba(10,24,48,.32),inset 0 1px 0 rgba(255,255,255,.22);padding:10px 14px}
.sc-power{left:16px;top:68px;min-width:160px}
.sc-w{font-size:38px;font-weight:800;line-height:1;letter-spacing:-1px;text-shadow:0 0 12px rgba(255,214,102,.45)}
.sc-w small{font-size:15px;opacity:.8;margin-left:3px}
.sc-sub{font-size:13px;font-weight:700;opacity:.9;margin-top:6px;display:flex;gap:10px}
.sc-top{left:50%;top:66px;transform:translateX(-50%);display:flex;align-items:center;gap:18px;white-space:nowrap}
.sc-timer{font-size:26px;font-weight:900;color:#ffe082;min-width:68px;text-align:center}
.sc-timer.low{color:#ff7b7b;animation:scPulse .7s infinite alternate}
@keyframes scPulse{from{opacity:.7}to{opacity:1;transform:scale(1.06)}}
.sc-del{font-size:14px;font-weight:800;letter-spacing:.04em}
.sc-del b{font-size:20px;color:#80f0ff}
.sc-right{right:16px;top:68px;text-align:right;min-width:160px}
.sc-score{font-size:28px;font-weight:900;color:#ffd666;line-height:1.05}
.sc-combo{font-size:12px;font-weight:700;opacity:.88;margin-top:4px}
.sc-alt{right:16px;top:50%;transform:translateY(-50%);width:54px;height:210px;padding:8px 6px;display:flex;flex-direction:column;align-items:center;gap:4px}
.sc-alt-lbl{font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;opacity:.85}
.sc-alt-track{position:relative;flex:1;width:14px;border-radius:8px;background:rgba(255,255,255,.16);overflow:visible}
.sc-alt-band{position:absolute;left:-3px;right:-3px;border-radius:5px;background:rgba(255,214,102,.32);border:1px solid #ffd666}
.sc-alt-me{position:absolute;left:50%;width:22px;height:8px;margin-left:-11px;margin-bottom:-4px;border-radius:4px;background:#55f0ff;box-shadow:0 0 10px #55f0ff}
.sc-alt-hint{font-size:11px;font-weight:800;color:#ffd666;white-space:nowrap}
.sc-split{left:50%;bottom:104px;transform:translateX(-50%);display:flex;gap:12px;align-items:center;padding:8px 16px;font-size:13px;font-weight:800;white-space:nowrap}
.sc-pill{padding:5px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.2);opacity:.6;transition:all .2s}
.sc-pill.scenic.on{opacity:1;border-color:#5fe392;background:rgba(40,140,86,.45);box-shadow:0 0 12px rgba(95,227,146,.5)}
.sc-pill.express.on{opacity:1;border-color:#ffae34;background:rgba(160,96,20,.5);box-shadow:0 0 12px rgba(255,174,52,.5)}
.sc-toast{font-size:22px;font-weight:900;padding:8px 18px;border-radius:14px;background:rgba(26,42,72,.78);
 border:1px solid rgba(255,218,136,.58);color:#fff6dc;animation:scPop 1.7s ease-out forwards;white-space:nowrap;text-shadow:0 2px 8px rgba(0,0,0,.4)}
.sc-toast.gold{color:#ffd666}.sc-toast.good{color:#8dffb5}.sc-toast.bad{color:#ff9482}
@keyframes scPop{0%{transform:scale(.6);opacity:0}14%{transform:scale(1.06);opacity:1}80%{opacity:1}100%{opacity:0;transform:translateY(-14px)}}
.sc-end{left:50%;top:50%;transform:translate(-50%,-50%);text-align:center;padding:24px 34px;pointer-events:auto}
.sc-end h2{margin:0 0 8px;color:#ffd666;font-size:28px}
.sc-end p{margin:4px 0;font-size:15px}
.sc-end button{margin-top:14px;padding:10px 22px;border:0;border-radius:12px;background:#e09a2b;color:#fff;font-weight:800;font-size:15px;cursor:pointer}
@media (max-width:720px){.sc-alt{display:none}.sc-w{font-size:28px}.sc-top{top:144px;gap:10px}}
`;

interface RingGate {
  group: THREE.Group;
  mesh: THREE.Mesh;
  z: number;
  x: number;
  y: number;
  radius: number;
  kind: 'normal' | 'delivery' | 'express' | 'scenic';
  islandTarget: THREE.Vector3 | null;
  pairId: number | null;
  resolved: boolean;
}

interface FloatingIsland {
  group: THREE.Group;
  z: number;
  sideOffset: number;
  heightOffset: number;
  mill: THREE.Object3D | null;
}

interface Balloon {
  group: THREE.Group;
  baseX: number;
  baseY: number;
  z: number;
  phase: number;
}

export function mountSkyCourier(container: HTMLElement, bridge: GameBridge): MountedGame {
  const releaseStyle = injectStyle('skycourier-hud', CSS);
  const stage = createStage(container, bridge, {
    fov: 54,
    near: 0.5,
    far: 900,
    exposure: 1.0,
    bloom: { strength: 0.28, radius: 0.36, threshold: 0.92 },
  });
  const { scene, camera, overlay } = stage;
  const tex = createSkyCourierTextures();
  stage.track(tex);

  scene.fog = new THREE.Fog(PALETTE.fogColor, 140, 560);
  scene.add(new THREE.HemisphereLight(PALETTE.hemiSky, PALETTE.hemiGround, 1.15));
  const sun = new THREE.DirectionalLight(PALETTE.sunColor, 2.0);
  sun.position.set(160, 120, -240);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xaedcff, 0.5);
  fill.position.set(-80, 40, 120);
  scene.add(fill);

  const sky = createSkySystem();
  scene.add(sky.root);
  stage.track(sky);

  const bicycle = createBicycleSystem(tex);
  scene.add(bicycle.root);
  scene.add(bicycle.effectsGroup);
  stage.track(bicycle);

  // ---------- Materials ----------
  const grassMat = new THREE.MeshStandardMaterial({ map: tex.grass, roughness: 0.9 });
  const cliffMat = new THREE.MeshStandardMaterial({ map: tex.cliff, roughness: 0.98 });
  const plasterMat = new THREE.MeshStandardMaterial({ map: tex.plaster, roughness: 0.88 });
  const roofMat = new THREE.MeshStandardMaterial({ map: tex.roofTile, roughness: 0.78 });
  const woodMat = new THREE.MeshStandardMaterial({ map: tex.wood, roughness: 0.85 });
  const waterMat = new THREE.MeshStandardMaterial({ map: tex.waterfall, transparent: true, opacity: 0.88, roughness: 0.25, emissive: 0x7fd8f5, emissiveIntensity: 0.18 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x5aa643, roughness: 0.85, flatShading: true });
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xffd666, emissive: 0xffb347, emissiveIntensity: 1.5, roughness: 0.3 });

  const rand = seededRandom(4207);

  // ---------- Island builder ----------
  const buildIsland = (scale: number, hasHouse: boolean, hasWaterfall: boolean): { g: THREE.Group; mill: THREE.Object3D | null } => {
    const g = new THREE.Group();
    const topGeo = new THREE.CylinderGeometry(11 * scale, 9.5 * scale, 2.2 * scale, 18);
    const top = new THREE.Mesh(topGeo, grassMat);
    top.position.y = -1.1 * scale;
    g.add(top);

    const underGeo = new THREE.ConeGeometry(9.6 * scale, 18 * scale, 12, 2);
    const under = new THREE.Mesh(underGeo, cliffMat);
    under.rotation.x = Math.PI;
    under.position.y = -11 * scale;
    g.add(under);

    // Trees
    const treeCount = 2 + Math.floor(rand() * 3);
    for (let i = 0; i < treeCount; i++) {
      const a = rand() * Math.PI * 2;
      const r = (4.5 + rand() * 4) * scale;
      const t = new THREE.Group();
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * scale, 0.4 * scale, 2.2 * scale, 6), woodMat);
      tr.position.y = 1.1 * scale;
      const lf = new THREE.Mesh(new THREE.IcosahedronGeometry(1.9 * scale, 0), leafMat);
      lf.position.y = 3.2 * scale;
      t.add(tr, lf);
      t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      g.add(t);
    }

    let mill: THREE.Object3D | null = null;
    if (hasHouse) {
      const h = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(5.2 * scale, 4.0 * scale, 4.4 * scale), plasterMat);
      body.position.y = 2.0 * scale;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4 * scale, 2.6 * scale, 4), roofMat);
      roof.position.y = 5.2 * scale;
      roof.rotation.y = Math.PI / 4;
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.55 * scale, 10, 8), beaconMat);
      lantern.position.set(0, 6.8 * scale, 0);
      h.add(body, roof, lantern);
      g.add(h);

      if (rand() < 0.55) {
        const mw = new THREE.Group();
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.0 * scale, 1.4 * scale, 5.5 * scale, 8), plasterMat);
        tower.position.y = 2.75 * scale;
        const cap = new THREE.Mesh(new THREE.ConeGeometry(1.5 * scale, 1.7 * scale, 8), roofMat);
        cap.position.y = 6.2 * scale;
        const blades = new THREE.Group();
        for (let i = 0; i < 4; i++) {
          const p = new THREE.Group();
          p.rotation.z = (i / 4) * Math.PI * 2;
          const bl = new THREE.Mesh(new THREE.BoxGeometry(0.45 * scale, 4.2 * scale, 0.08 * scale), woodMat);
          bl.position.y = 2.2 * scale;
          p.add(bl);
          blades.add(p);
        }
        blades.position.set(0, 5.2 * scale, 1.4 * scale);
        mw.add(tower, cap, blades);
        mw.position.set(-4.5 * scale, 0, -2.5 * scale);
        g.add(mw);
        mill = blades;
      }
    }

    if (hasWaterfall) {
      const fall = new THREE.Mesh(new THREE.PlaneGeometry(3.2 * scale, 34 * scale), waterMat);
      fall.position.set(0, -17 * scale, 9.2 * scale);
      g.add(fall);
    }

    return { g, mill };
  };

  // ---------- Scenic side islands ----------
  const islands: FloatingIsland[] = [];
  for (let i = 0; i < 18; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const sc = 0.75 + rand() * 1.15;
    const sideOffset = side * (46 + rand() * 58);
    const heightOffset = -14 + rand() * 32;
    const z = -i * 38 - 30;
    const { g, mill } = buildIsland(sc, i % 3 === 0, i % 4 === 1);
    g.position.set(skyCenterX(z) + sideOffset, heightOffset, z);
    scene.add(g);
    islands.push({ group: g, z, sideOffset, heightOffset, mill });
  }

  // ---------- Distant hot air balloons ----------
  const balloons: Balloon[] = [];
  for (let i = 0; i < 8; i++) {
    const bg = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ map: tex.balloons[i % tex.balloons.length], roughness: 0.75 });
    const env = new THREE.Mesh(new THREE.SphereGeometry(5.5, 16, 12), mat);
    env.scale.y = 1.2;
    const basket = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 1.6), woodMat);
    basket.position.y = -8.4;
    bg.add(env, basket);
    const baseX = (i % 2 === 0 ? -1 : 1) * (58 + rand() * 75);
    const baseY = 18 + rand() * 32;
    const z = -60 - i * 82;
    bg.position.set(skyCenterX(z) + baseX, baseY, z);
    scene.add(bg);
    balloons.push({ group: bg, baseX, baseY, z, phase: rand() * Math.PI * 2 });
  }

  // ---------- Ring gates & delivery targets ----------
  const gates: RingGate[] = [];
  const deliveryIslands: THREE.Group[] = [];
  const ringNormalMat = new THREE.MeshStandardMaterial({ color: PALETTE.ringCyan, emissive: PALETTE.ringCyan, emissiveIntensity: 0.92, roughness: 0.2, metalness: 0.4 });
  const ringDeliveryMat = new THREE.MeshStandardMaterial({ color: PALETTE.ringGold, emissive: PALETTE.ringGold, emissiveIntensity: 1.0, roughness: 0.2, metalness: 0.5 });
  const ringExpressMat = new THREE.MeshStandardMaterial({ color: PALETTE.ringExpress, emissive: PALETTE.ringExpress, emissiveIntensity: 1.05, roughness: 0.2, metalness: 0.5 });
  const ringScenicMat = new THREE.MeshStandardMaterial({ color: PALETTE.ringScenic, emissive: PALETTE.ringScenic, emissiveIntensity: 0.92, roughness: 0.2, metalness: 0.4 });

  let nextGateZ = -90;
  let gateIndex = 0;
  let pairSeq = 1;

  const spawnGate = (z: number, xOffset: number, y: number, kind: RingGate['kind'], pairId: number | null) => {
    const r = kind === 'normal' ? RING_RADIUS_NORMAL : RING_RADIUS_DELIVERY;
    const mat = kind === 'delivery' ? ringDeliveryMat : kind === 'express' ? ringExpressMat : kind === 'scenic' ? ringScenicMat : ringNormalMat;
    const g = new THREE.Group();
    const torus = new THREE.Mesh(new THREE.TorusGeometry(r, 0.52, 12, 36), mat);
    g.add(torus);
    // Floating inner chevron markers
    const markerGeo = new THREE.ConeGeometry(0.45, 1.1, 6);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const m = new THREE.Mesh(markerGeo, mat);
      m.position.set(Math.cos(a) * (r + 1.0), Math.sin(a) * (r + 1.0), 0);
      m.rotation.z = a + Math.PI / 2;
      g.add(m);
    }
    const x = skyCenterX(z) + xOffset;
    g.position.set(x, y, z);
    scene.add(g);

    let islandTarget: THREE.Vector3 | null = null;
    if (kind === 'delivery' || kind === 'express' || kind === 'scenic') {
      const { g: isl } = buildIsland(kind === 'express' ? 0.95 : 0.85, true, false);
      const tx = x + (kind === 'express' ? 4 : kind === 'scenic' ? -4 : 0);
      const ty = Math.max(-4, y - 16);
      isl.position.set(tx, ty, z - 8);
      scene.add(isl);
      deliveryIslands.push(isl);
      islandTarget = new THREE.Vector3(tx, ty + 3.2, z - 8);
    }

    gates.push({ group: g, mesh: torus, z, x, y, radius: r, kind, islandTarget, pairId, resolved: false });
  };

  const ensureGatesAhead = (playerZ: number) => {
    while (nextGateZ > playerZ - 540) {
      gateIndex += 1;
      const isSplit = gateIndex % 4 === 0;
      if (isSplit) {
        const pid = pairSeq++;
        // Scenic (low cadence, gentler altitude) vs Express (high cadence, climb!)
        const scenicY = ALT_MIN + 7 + (gateIndex % 3) * 2.5;
        const expressY = Math.min(ALT_MAX - 5, 28 + (gateIndex % 2) * 5);
        spawnGate(nextGateZ, -SPLIT_LATERAL_OFFSET * 0.72, scenicY, 'scenic', pid);
        spawnGate(nextGateZ, SPLIT_LATERAL_OFFSET * 0.72, expressY, 'express', pid);
      } else {
        const isDelivery = gateIndex % 2 === 0;
        const normY = ALT_MIN + 6 + ((gateIndex * 7) % 10) * 2.1;
        spawnGate(nextGateZ, 0, clamp(normY, ALT_MIN + 4, ALT_MAX - 4), isDelivery ? 'delivery' : 'normal', null);
      }
      nextGateZ -= RING_CHECKPOINT_SPACING;
    }
  };

  // ---------- HUD ----------
  const hud = document.createElement('div');
  hud.innerHTML = `
  <div class="sc-panel sc-power">
    <div class="sc-w"><span data-k="w">0</span><small>W</small></div>
    <div class="sc-sub"><span><b data-k="rpm">0</b> RPM</span><span><b data-k="spd">0</b> km/h</span></div>
  </div>
  <div class="sc-panel sc-top">
    <div class="sc-timer" data-k="timer">95s</div>
    <div class="sc-del">📦 Colis : <b data-k="del">0</b>/${DELIVERIES_PER_TOUR}</div>
    <div class="sc-del">Tournée <b data-k="tour">1</b></div>
  </div>
  <div class="sc-panel sc-right">
    <div class="sc-score" data-k="score">0</div>
    <div class="sc-combo" data-k="combo">Précision ×1</div>
  </div>
  <div class="sc-panel sc-alt">
    <div class="sc-alt-lbl">Alt</div>
    <div class="sc-alt-track">
      <div class="sc-alt-band" data-k="band"></div>
      <div class="sc-alt-me" data-k="me"></div>
    </div>
    <div class="sc-alt-hint" data-k="hint">—</div>
  </div>
  <div class="sc-panel sc-split" data-k="split">
    <span class="sc-pill scenic" data-k="ps">🌿 Panoramique &lt;${CADENCE_SPLIT_RPM} RPM</span>
    <span class="sc-pill express" data-k="pe">⚡ Express ${CADENCE_SPLIT_RPM}+ RPM</span>
  </div>`;
  overlay.appendChild(hud);
  const q = (k: string) => hud.querySelector(`[data-k="${k}"]`) as HTMLElement;
  const ui = {
    w: q('w'), rpm: q('rpm'), spd: q('spd'), timer: q('timer'), del: q('del'), tour: q('tour'),
    score: q('score'), combo: q('combo'), band: q('band'), me: q('me'), hint: q('hint'),
    ps: q('ps'), pe: q('pe'), split: q('split'),
  };
  const toast = createToaster(overlay, 'sc-toast');

  // ---------- Game state ----------
  const playerPos = new THREE.Vector3(skyCenterX(0), ALT_DEFAULT, 0);
  let playerXOff = 0;
  let speed = BASE_SPEED;
  let pitch = 0;
  let bank = 0;
  let boost = 0;
  let timer = INITIAL_TIMER_SEC;
  let deliveries = 0;
  let totalDeliveries = 0;
  let tour = 1;
  let score = 0;
  let combo = 1;
  let over = false;
  let endEl: HTMLDivElement | null = null;
  let hudT = 0;
  let appliedGrade = 1.0;

  ensureGatesAhead(0);
  toast('🚲 Livraison aérienne · Vise les anneaux !', 'gold', 2400);

  const reset = () => {
    for (const g of gates) scene.remove(g.group);
    gates.length = 0;
    for (const isl of deliveryIslands) scene.remove(isl);
    deliveryIslands.length = 0;
    bicycle.reset();
    playerPos.set(skyCenterX(0), ALT_DEFAULT, 0);
    playerXOff = 0;
    speed = BASE_SPEED;
    pitch = 0;
    bank = 0;
    boost = 0;
    timer = INITIAL_TIMER_SEC;
    deliveries = 0;
    totalDeliveries = 0;
    tour = 1;
    score = 0;
    combo = 1;
    over = false;
    nextGateZ = -90;
    gateIndex = 0;
    endEl?.remove();
    endEl = null;
    ensureGatesAhead(0);
    toast('🚲 Nouvelle tournée !', 'gold', 2000);
  };

  const endGame = () => {
    over = true;
    bridge.reportScore(Math.round(score), { livraisons: totalDeliveries, tournees: tour });
    bridge.setGrade(0, 0);
    endEl = document.createElement('div');
    endEl.className = 'sc-panel sc-end';
    endEl.innerHTML = `<h2>⏰ Tournée terminée !</h2>
      <p><b>${totalDeliveries}</b> colis livrés · Tournée <b>${tour}</b></p>
      <p>Score : <b>${Math.round(score)}</b></p>
      <button type="button">Reprendre l’envol</button>`;
    endEl.querySelector('button')?.addEventListener('click', reset);
    overlay.appendChild(endEl);
  };

  stage.start((dt, time) => {
    const t = bridge.getTelemetry();
    const ratio = t.ftpRatio;
    const isExpressLane = t.cadence >= CADENCE_SPLIT_RPM;

    // Speed scales with cadence + sprint boost
    boost = damp(boost, t.isSurging ? 1 : 0, t.isSurging ? 5 : 2, dt);
    const cadNorm = clamp((t.cadence - 55) / 50, 0, 1);
    const targetSpeed = over ? 0 : lerp(BASE_SPEED, MAX_SPEED, cadNorm) + boost * BOOST_SPEED_BONUS;
    speed = damp(speed, targetSpeed, 2.2, dt);

    // Move along -Z skyway
    playerPos.z -= speed * dt;

    // Find next unresolved gate ahead (respecting split choice)
    let targetGate: RingGate | null = null;
    for (const g of gates) {
      if (g.resolved || g.z > playerPos.z + 2) continue;
      if (g.pairId !== null) {
        const wantExpress = isExpressLane;
        if ((wantExpress && g.kind === 'express') || (!wantExpress && g.kind === 'scenic')) {
          targetGate = g;
          break;
        }
        continue;
      }
      targetGate = g;
      break;
    }

    const inSplitApproach = Boolean(targetGate && targetGate.pairId !== null && playerPos.z - targetGate.z < SPLIT_APPROACH_DIST);
    const desiredXOff = inSplitApproach ? (isExpressLane ? SPLIT_LATERAL_OFFSET * 0.72 : -SPLIT_LATERAL_OFFSET * 0.72) : 0;
    const prevX = playerPos.x;
    playerXOff = damp(playerXOff, desiredXOff, 2.6, dt);
    playerPos.x = skyCenterX(playerPos.z) + playerXOff;

    // Power controls altitude precisely
    const prevY = playerPos.y;
    const targetAlt = ftpToAltitude(ratio);
    playerPos.y = damp(playerPos.y, targetAlt, 2.4, dt);

    const vy = (playerPos.y - prevY) / Math.max(dt, 1e-4);
    const vx = (playerPos.x - prevX) / Math.max(dt, 1e-4);
    pitch = damp(pitch, clamp(vy * 0.032, -0.32, 0.34), 6, dt);
    bank = damp(bank, clamp(-vx * 0.032 - skySlopeX(playerPos.z) * 1.4, -0.5, 0.5), 5, dt);
    const yaw = clamp(-skySlopeX(playerPos.z) * 1.2 - vx * 0.012, -0.35, 0.35);

    // Update bicycle & sky
    bicycle.update({
      position: playerPos,
      pitch,
      bank,
      yaw,
      ftpRatio: ratio,
      cadenceRpm: t.cadence,
      speed,
      boostIntensity: boost,
      dt,
      elapsed: time,
    });
    sky.update(playerPos, dt, time);

    // Dynamic FTMS climb grade when approaching higher altitude rings
    if (!over && targetGate) {
      const altDelta = targetGate.y - playerPos.y;
      const desiredGrade =
        targetGate.kind === 'express' ? clamp(3.5 + altDelta * 0.2, 2.5, 6.0) : clamp(1.0 + altDelta * 0.14, 0.2, 4.0);
      appliedGrade = damp(appliedGrade, desiredGrade, 1.5, dt);
      bridge.setGrade(appliedGrade, boost * 3);
    }

    // Recycle scenic islands & balloons
    for (const isl of islands) {
      if (isl.z > playerPos.z + 90) {
        isl.z -= 18 * 38;
        isl.group.position.set(skyCenterX(isl.z) + isl.sideOffset, isl.heightOffset, isl.z);
      }
      if (isl.mill) isl.mill.rotation.z += dt * 0.9;
    }
    for (const b of balloons) {
      if (b.z > playerPos.z + 90) {
        b.z -= 8 * 82;
      }
      b.group.position.set(skyCenterX(b.z) + b.baseX, b.baseY + Math.sin(time * 0.7 + b.phase) * 3.0, b.z);
    }
    tex.waterfall.offset.y = (tex.waterfall.offset.y + dt * 0.55) % 1;

    // Resolve gates
    for (const g of gates) {
      g.mesh.rotation.z += dt * (g.kind === 'express' ? 1.4 : 0.6);
      if (!g.resolved && g.z >= playerPos.z - 1.5) {
        const distY = Math.abs(playerPos.y - g.y);
        const distX = Math.abs(playerPos.x - g.x);
        const dist = Math.hypot(distX, distY);
        const passed = dist <= g.radius + 1.8;

        // If this belongs to a split pair, resolve the sibling too when passed
        if (g.pairId !== null) {
          if (passed) {
            for (const other of gates) {
              if (other.pairId === g.pairId) other.resolved = true;
            }
          } else if (distX > 10) {
            // Ignored the unchosen branch
            g.resolved = true;
            continue;
          }
        }
        g.resolved = true;

        if (over) continue;
        if (passed) {
          const precision = clamp(1 - dist / (g.radius + 1.8), 0, 1);
          combo = Math.min(10, combo + 1);
          const pts = Math.round((g.kind === 'express' ? 240 : g.kind === 'delivery' ? 180 : 120) * (1 + precision * 0.6) * (1 + (combo - 1) * 0.12));
          score += pts;
          if (g.islandTarget) {
            bicycle.dropParcel(playerPos.clone().add(new THREE.Vector3(0, -1, 0)), g.islandTarget);
            deliveries += 1;
            totalDeliveries += 1;
            timer = Math.min(MAX_TIMER_SEC, timer + (g.kind === 'express' ? DELIVERY_TIME_EXPRESS : DELIVERY_TIME_NORMAL));
            toast(
              g.kind === 'express' ? `⚡ Express livré ! +${pts}` : `📦 Colis livré ! +${pts}`,
              g.kind === 'express' ? 'gold' : 'good',
              1500,
            );
            if (deliveries >= DELIVERIES_PER_TOUR) {
              deliveries = 0;
              tour += 1;
              timer = Math.min(MAX_TIMER_SEC, timer + TOUR_CLEAR_TIME_BONUS);
              toast(`🏆 Tournée ${tour - 1} bouclée ! +${TOUR_CLEAR_TIME_BONUS}s`, 'gold', 2400);
              bridge.audio.playLevelUp();
            } else {
              bridge.audio.playRing(combo);
            }
          } else {
            timer = Math.min(MAX_TIMER_SEC, timer + 4);
            bridge.audio.playRing(combo);
            if (precision > 0.72) toast(`✨ Centre parfait ! +${pts}`, 'good', 1200);
          }
        } else {
          combo = 1;
          bridge.audio.playImpact();
          const altMsg = playerPos.y > g.y ? 'Trop haut ! Relâche un peu' : 'Trop bas ! Remonte les watts';
          toast(`Anneau manqué · ${altMsg}`, 'bad', 1500);
        }
      }
    }

    // Cleanup old gates & islands
    while (gates.length && gates[0].z > playerPos.z + 40) {
      const old = gates.shift()!;
      scene.remove(old.group);
    }
    while (deliveryIslands.length && deliveryIslands[0].position.z > playerPos.z + 90) {
      scene.remove(deliveryIslands.shift()!);
    }
    ensureGatesAhead(playerPos.z);

    // Timer
    if (!over) {
      timer = Math.max(0, timer - dt);
      score += speed * dt * 0.25;
      if (timer <= 0) endGame();
    }

    // Camera: smooth chase view behind & slightly above
    const camX = skyCenterX(playerPos.z + 18) + playerXOff * 0.75;
    camera.position.x = damp(camera.position.x, camX, 4.5, dt);
    camera.position.y = damp(camera.position.y, playerPos.y + 4.8 + boost * 0.8, 4.5, dt);
    camera.position.z = playerPos.z + 14.5 + boost * 1.4;
    camera.lookAt(playerPos.x, playerPos.y + 0.8, playerPos.z - 28);

    // HUD
    hudT -= dt;
    if (hudT <= 0) {
      hudT = 0.08;
      ui.w.textContent = String(Math.round(t.fastPower));
      ui.rpm.textContent = String(Math.round(t.cadence));
      ui.spd.textContent = String(Math.round(speed * 1.4));
      ui.timer.textContent = `${Math.ceil(timer)}s`;
      ui.timer.classList.toggle('low', timer < 20);
      ui.del.textContent = String(deliveries);
      ui.tour.textContent = String(tour);
      ui.score.textContent = Math.round(score).toLocaleString('fr-FR');
      ui.combo.textContent = `Précision ×${combo} · Pente ${appliedGrade.toFixed(1)}%`;

      const myNorm = altitudeToNorm(playerPos.y) * 100;
      ui.me.style.bottom = `${myNorm}%`;
      if (targetGate) {
        const gNorm = altitudeToNorm(targetGate.y) * 100;
        const hNorm = (RING_RADIUS_DELIVERY / (ALT_MAX - ALT_MIN)) * 100 * 1.5;
        ui.band.style.bottom = `${clamp(gNorm - hNorm / 2, 0, 100 - hNorm)}%`;
        ui.band.style.height = `${hNorm}%`;
        ui.hint.textContent = `${altitudeToFtpPercent(targetGate.y)}% FTP`;
      }
      ui.ps.classList.toggle('on', !isExpressLane);
      ui.pe.classList.toggle('on', isExpressLane);
      ui.split.style.borderColor = inSplitApproach ? '#ffd666' : 'rgba(255,218,136,.35)';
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
