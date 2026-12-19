import * as THREE from 'three';
import type { GameBridge, MountedGame } from '../../core/types';
import { createStage, createToaster, damp, injectStyle } from '../shared/stage';
import {
  ADRENALINE_RECOVERY_SEC,
  BOULDER_MAX_DIST,
  BOULDER_RADIUS,
  BOULDER_START_DIST,
  BRIDGE_WIDTH,
  CRUISE_RUN_SPEED,
  JUMP_COOLDOWN_SEC,
  JUMP_FTP_THRESHOLD,
  JUMP_GRAVITY,
  JUMP_SURGE_WATTS,
  JUMP_VELOCITY,
  MAX_BOULDER_HITS,
  MAX_COMBO,
  MAX_RUN_SPEED,
  MIN_RUN_SPEED,
  OBSTACLE_MAX_GAP,
  OBSTACLE_MIN_GAP,
  OBSTACLE_TELEGRAPH_DIST,
  RECYCLE_Z_BEHIND,
  SEGMENT_COUNT,
  SEGMENT_LENGTH,
  SLIDE_ENTER_FTP,
  SLIDE_EXIT_FTP,
  SLIDE_MIN_HOLD_SEC,
  clamp,
  getZoneForDistance,
  lerp,
  type ObstacleKind,
} from './constants';
import { createExplorer } from './explorer';
import { createRelicTextures } from './textures';

const CSS = `
.rr-pill{position:absolute;background:rgba(24,28,22,.72);backdrop-filter:blur(9px);-webkit-backdrop-filter:blur(9px);
 border:1px solid rgba(232,196,120,.52);border-radius:999px;color:#fbf3df;
 box-shadow:0 6px 20px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.14);pointer-events:none}
.rr-top{left:50%;top:56px;transform:translateX(-50%);display:flex;align-items:center;gap:12px;padding:6px 14px;
 font-size:12px;font-weight:800;white-space:nowrap;max-width:calc(100vw - 16px);overflow:hidden}
.rr-top b{font-size:14px;color:#fff7e4}
.rr-sep{width:1px;height:15px;background:rgba(232,196,120,.3)}
.rr-boulder{display:flex;align-items:center;gap:7px}
.rr-bbar{position:relative;width:110px;height:8px;border-radius:5px;background:rgba(255,255,255,.14);overflow:hidden}
.rr-bfill{position:absolute;left:0;top:0;bottom:0;border-radius:5px;background:linear-gradient(90deg,#ff3b3b,#ff9a3b 40%,#ffe066 70%,#5fe38a)}
.rr-sc{color:#ffd166;text-shadow:0 0 8px rgba(255,190,60,.45)}
.rr-zone{font-size:10px;opacity:.82;letter-spacing:.06em;text-transform:uppercase}
.rr-action{left:50%;bottom:98px;transform:translateX(-50%);display:flex;align-items:center;gap:12px;padding:8px 18px;
 white-space:nowrap;max-width:calc(100vw - 16px);justify-content:center}
.rr-action-t{font-size:17px;font-weight:900;letter-spacing:.05em;text-transform:uppercase}
.rr-action.jump .rr-action-t{color:#7fe8ff;text-shadow:0 0 12px rgba(80,220,255,.8)}
.rr-action.slide .rr-action-t{color:#ffcf6b;text-shadow:0 0 12px rgba(255,180,60,.8)}
.rr-action.now{border-color:#fff;box-shadow:0 0 22px rgba(255,255,255,.45)}
.rr-cd{width:96px;height:7px;border-radius:5px;background:rgba(255,255,255,.15);overflow:hidden}
.rr-cd>div{height:100%;background:#fff;border-radius:5px}
.rr-toast{font-size:21px;font-weight:900;padding:7px 16px;border-radius:999px;background:rgba(24,20,12,.8);color:#ffe7a8;
 border:1px solid rgba(232,196,120,.55);animation:rrPop 1.8s ease-out forwards;white-space:nowrap}
.rr-toast.bad{color:#ff8a7a}.rr-toast.good{color:#8dffb5}
@keyframes rrPop{0%{transform:scale(.6);opacity:0}15%{transform:scale(1.06);opacity:1}80%{opacity:1}100%{opacity:0;transform:translateY(-14px)}}
.rr-end{left:50%;top:50%;transform:translate(-50%,-50%);text-align:center;padding:24px 34px;pointer-events:auto;border-radius:16px}
.rr-end h2{margin:0 0 8px;color:#ffd166;font-size:28px}.rr-end p{margin:4px 0}
.rr-end button{margin-top:14px;padding:10px 22px;border:0;border-radius:12px;background:#d98a2b;color:#fff;font-weight:800;cursor:pointer}
.rr-vign{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 160px rgba(255,30,0,0);transition:box-shadow .2s}
@media (max-width:760px){
 .rr-top{top:52px;gap:7px;padding:5px 10px;font-size:11px}
 .rr-top b{font-size:12px}
 .rr-bbar{width:56px}
 .rr-zone{display:none}
 .rr-action{bottom:120px;padding:6px 14px}
 .rr-action-t{font-size:14px}
 .rr-cd{width:64px}
}
`;

interface Obstacle {
  kind: ObstacleKind;
  group: THREE.Group;
  z: number;
  resolved: boolean;
}
interface Coin {
  mesh: THREE.Mesh;
  z: number;
  y: number;
  taken: boolean;
}

export function mountRelicRun(container: HTMLElement, bridge: GameBridge): MountedGame {
  const releaseStyle = injectStyle('relicrun-hud', CSS);
  const stage = createStage(container, bridge, {
    fov: 55,
    far: 320,
    exposure: 1.0,
    bloom: { strength: 0.36, radius: 0.4, threshold: 0.88 },
  });
  const { scene, camera, overlay } = stage;
  const tex = createRelicTextures();
  stage.track(tex);

  scene.background = new THREE.Color(0x7fd4e6);
  const fog = new THREE.Fog(0x8fc9b8, 40, 190);
  scene.fog = fog;
  const hemi = new THREE.HemisphereLight(0xd8f4ff, 0x3c4a22, 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0c8, 2.3);
  sun.position.set(-30, 60, -40);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0x9fe0c0, 0.4);
  fill.position.set(20, 10, 30);
  scene.add(fill);

  // ---------- Materials ----------
  tex.stoneColor.wrapS = tex.stoneColor.wrapT = THREE.RepeatWrapping;
  tex.stoneBump.wrapS = tex.stoneBump.wrapT = THREE.RepeatWrapping;
  tex.cliffColor.wrapS = tex.cliffColor.wrapT = THREE.RepeatWrapping;
  tex.waterfallMap.wrapS = tex.waterfallMap.wrapT = THREE.RepeatWrapping;
  const stoneMat = new THREE.MeshStandardMaterial({ map: tex.stoneColor, bumpMap: tex.stoneBump, bumpScale: 2.2, roughness: 0.9 });
  const parapetMat = new THREE.MeshStandardMaterial({ map: tex.stoneColor, bumpMap: tex.stoneBump, bumpScale: 1.5, roughness: 0.92, color: 0xd9d2bd });
  const cliffMat = new THREE.MeshStandardMaterial({ map: tex.cliffColor, roughness: 1, color: 0xbfc4a4 });
  const leafMats = [0x2f7d3a, 0x3d9447, 0x26693a, 0x4f9e3c].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, flatShading: true }));
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 1 });
  const statueMat = new THREE.MeshStandardMaterial({ map: tex.statueReliefMap, roughness: 0.9, color: 0xcfc8b0 });
  const woodMat = new THREE.MeshStandardMaterial({ map: tex.woodBarricadeMap, roughness: 0.85 });
  const spikeMat = new THREE.MeshStandardMaterial({ color: 0x8a8f96, metalness: 0.6, roughness: 0.35 });
  const goldMat = new THREE.MeshStandardMaterial({ map: tex.coinFaceMap, color: 0xffd166, metalness: 0.85, roughness: 0.28, emissive: 0x8a5a00, emissiveIntensity: 0.55 });
  const flameMat = new THREE.MeshBasicMaterial({ map: tex.softParticleMap, color: 0xffa040, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const waterMat = new THREE.MeshStandardMaterial({ map: tex.waterfallMap, transparent: true, opacity: 0.88, roughness: 0.2, emissive: 0x9fe8ff, emissiveIntensity: 0.25 });
  const beamMat = new THREE.MeshBasicMaterial({ map: tex.sunbeamMap, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const mistMat = new THREE.MeshBasicMaterial({ color: 0xd8f2ee, transparent: true, opacity: 0.55, depthWrite: false });

  // Chasm floor mist
  const mist = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), mistMat);
  mist.rotation.x = -Math.PI / 2;
  mist.position.y = -26;
  scene.add(mist);

  // ---------- Recycling world segments ----------
  const world = new THREE.Group();
  scene.add(world);
  const deckGeo = new THREE.BoxGeometry(BRIDGE_WIDTH, 1.2, SEGMENT_LENGTH);
  const deckUV = deckGeo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < deckUV.count; i++) deckUV.setXY(i, deckUV.getX(i) * 1.2, deckUV.getY(i) * 2.2);
  const parapetGeo = new THREE.BoxGeometry(0.5, 0.7, SEGMENT_LENGTH * 0.96);
  const archGeo = new THREE.TorusGeometry(3.4, 0.9, 6, 14, Math.PI);
  const pillarGeo = new THREE.BoxGeometry(3.2, 18, 2.2);
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.55, 9, 6);
  const leafGeo = new THREE.IcosahedronGeometry(2.6, 0);
  const cliffGeo = new THREE.BoxGeometry(16, 50, SEGMENT_LENGTH);
  const statueGeo = new THREE.BoxGeometry(1.4, 3.6, 1.2);
  const statueHeadGeo = new THREE.BoxGeometry(1.7, 1.4, 1.5);
  const torchPoleGeo = new THREE.CylinderGeometry(0.07, 0.09, 1.6, 6);
  const flameGeo = new THREE.PlaneGeometry(0.9, 1.2);

  interface Segment { group: THREE.Group; deck: THREE.Group; flames: THREE.Mesh[] }
  const segments: Segment[] = [];
  const rand = (a: number, b: number) => a + Math.random() * (b - a);

  for (let i = 0; i < SEGMENT_COUNT; i++) {
    const g = new THREE.Group();
    const deck = new THREE.Group();
    const d = new THREE.Mesh(deckGeo, stoneMat);
    d.position.y = -0.6;
    deck.add(d);
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(parapetGeo, parapetMat);
      p.position.set(s * (BRIDGE_WIDTH / 2 - 0.25), 0.35, 0);
      deck.add(p);
    }
    if (i % 2 === 0) {
      const arch = new THREE.Mesh(archGeo, parapetMat);
      arch.rotation.y = Math.PI / 2;
      arch.rotation.z = Math.PI;
      arch.position.set(0, -4.6, 0);
      arch.scale.set(1, 1, 1.6);
      deck.add(arch);
      for (const s of [-1, 1]) {
        const pil = new THREE.Mesh(pillarGeo, parapetMat);
        pil.position.set(0, -10.5, s * 4.3);
        pil.scale.set(1.3, 1, 0.5);
        deck.add(pil);
      }
    }
    g.add(deck);
    const flames: THREE.Mesh[] = [];
    // Jungle cliffs & trees on both sides
    for (const s of [-1, 1]) {
      const c = new THREE.Mesh(cliffGeo, cliffMat);
      c.position.set(s * rand(26, 34), rand(-14, -4), 0);
      g.add(c);
      for (let k = 0; k < 2; k++) {
        const tree = new THREE.Group();
        const tr = new THREE.Mesh(trunkGeo, trunkMat);
        tr.position.y = 4.5;
        tree.add(tr);
        for (let l = 0; l < 3; l++) {
          const lf = new THREE.Mesh(leafGeo, leafMats[(i + k + l) % leafMats.length]);
          lf.position.set(rand(-1.6, 1.6), 8.5 + rand(0, 2.5), rand(-1.6, 1.6));
          lf.scale.setScalar(rand(0.8, 1.3));
          tree.add(lf);
        }
        tree.position.set(s * rand(20, 30), c.position.y + 25, rand(-4, 4));
        tree.scale.setScalar(rand(0.9, 1.5));
        g.add(tree);
      }
      if (i % 4 === 1) {
        const st = new THREE.Group();
        const body = new THREE.Mesh(statueGeo, statueMat);
        body.position.y = 1.8;
        const head = new THREE.Mesh(statueHeadGeo, statueMat);
        head.position.y = 4.3;
        st.add(body, head);
        st.position.set(s * (BRIDGE_WIDTH / 2 + 2.6), -0.2, rand(-3, 3));
        st.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
        g.add(st);
        // pedestal
        const ped = new THREE.Mesh(new THREE.BoxGeometry(3, 1.2, 3), parapetMat);
        ped.position.set(st.position.x, -0.8, st.position.z);
        g.add(ped);
      }
      if (i % 2 === 1) {
        const pole = new THREE.Mesh(torchPoleGeo, trunkMat);
        pole.position.set(s * (BRIDGE_WIDTH / 2 - 0.25), 1.5, -SEGMENT_LENGTH / 2 + 0.5);
        g.add(pole);
        const fl = new THREE.Mesh(flameGeo, flameMat);
        fl.position.set(pole.position.x, 2.6, pole.position.z);
        g.add(fl);
        flames.push(fl);
      }
    }
    g.position.z = RECYCLE_Z_BEHIND - i * SEGMENT_LENGTH;
    world.add(g);
    segments.push({ group: g, deck, flames });
  }

  // Waterfalls & sun beams (far scenery that drifts slowly)
  const scenery = new THREE.Group();
  scene.add(scenery);
  const falls: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const s = i % 2 === 0 ? -1 : 1;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(7, 46), waterMat);
    f.position.set(s * rand(22, 28), 4, -30 - i * 45);
    f.rotation.y = -s * 0.9;
    scenery.add(f);
    falls.push(f);
  }
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(10, 60), beamMat);
    b.position.set(rand(-14, 14), 18, -20 - i * 40);
    b.rotation.z = 0.35;
    b.rotation.y = rand(-0.4, 0.4);
    scenery.add(b);
  }
  const sceneryWrap = 6 * 45;

  // ---------- Sculpted Explorer ----------
  const explorer = createExplorer();
  scene.add(explorer.root);

  // Shadow blob
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.6, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  scene.add(shadow);

  // ---------- Boulder ----------
  const boulder = new THREE.Mesh(
    new THREE.IcosahedronGeometry(BOULDER_RADIUS, 2),
    new THREE.MeshStandardMaterial({ map: tex.boulderColor, bumpMap: tex.boulderBump, bumpScale: 4, roughness: 0.95, flatShading: true }),
  );
  scene.add(boulder);
  const dustGeo = new THREE.BufferGeometry();
  const DUST = 140;
  const dustPos = new Float32Array(DUST * 3);
  const dustVel = new Float32Array(DUST * 3);
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({ map: tex.softParticleMap, color: 0xd8c9a4, size: 0.9, transparent: true, opacity: 0.6, depthWrite: false }),
  );
  scene.add(dust);
  let dustIdx = 0;

  // ---------- Obstacles & coins ----------
  const obstacles: Obstacle[] = [];
  const coins: Coin[] = [];
  const coinGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.07, 20);
  coinGeo.rotateX(Math.PI / 2);
  const spikeGeo = new THREE.ConeGeometry(0.16, 0.7, 6);
  const barGeo = new THREE.BoxGeometry(BRIDGE_WIDTH - 0.6, 0.9, 0.35);
  const lintelGeo = new THREE.BoxGeometry(BRIDGE_WIDTH + 1.4, 0.9, 1.0);
  const lintelPostGeo = new THREE.BoxGeometry(0.8, 3.2, 0.9);

  const makeObstacle = (kind: ObstacleKind, z: number): Obstacle => {
    const g = new THREE.Group();
    if (kind === 'chasm') {
      // A gap in the deck: dark void plate + broken rim stones
      const hole = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE_WIDTH - 0.4, 0.05, 4.2), new THREE.MeshBasicMaterial({ color: 0x0b0f0a }));
      hole.position.y = 0.03;
      g.add(hole);
      for (const dz of [-2.2, 2.2]) {
        for (let k = 0; k < 5; k++) {
          const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), parapetMat);
          rock.position.set(-2 + k, 0.1, dz + rand(-0.15, 0.15));
          g.add(rock);
        }
      }
    } else if (kind === 'spikes') {
      for (let x = -2.2; x <= 2.2; x += 0.45) {
        for (const dz of [-0.4, 0.4]) {
          const sp = new THREE.Mesh(spikeGeo, spikeMat);
          sp.position.set(x, 0.35, dz);
          g.add(sp);
        }
      }
    } else if (kind === 'barricade') {
      const b = new THREE.Mesh(barGeo, woodMat);
      b.position.y = 0.45;
      g.add(b);
    } else {
      const top = new THREE.Mesh(lintelGeo, statueMat);
      top.position.y = 1.75;
      g.add(top);
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(lintelPostGeo, parapetMat);
        post.position.set(s * (BRIDGE_WIDTH / 2 + 0.3), 1.6, 0);
        g.add(post);
      }
      const glyph = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.9 }));
      glyph.position.set(0, 1.75, 0.51);
      g.add(glyph);
    }
    g.position.z = z;
    scene.add(g);
    return { kind, group: g, z, resolved: false };
  };

  const spawnCoins = (z: number, overObstacle: ObstacleKind | null) => {
    for (let i = 0; i < 6; i++) {
      const cz = z + 8 + i * 1.6;
      let y = 1.0;
      if (overObstacle && overObstacle !== 'lintel') {
        // Arc over jump obstacles (reward clean jumps)
        const tt = (i - 2.5) / 2.5;
        y = 1.0 + (1 - tt * tt) * 1.8;
      }
      const m = new THREE.Mesh(coinGeo, goldMat);
      m.position.set(0, y, overObstacle ? z - 6 + i * 2.4 : cz);
      scene.add(m);
      coins.push({ mesh: m, z: m.position.z, y, taken: false });
    }
  };

  let nextObstacleZ = -90;
  const kinds: ObstacleKind[] = ['chasm', 'lintel', 'spikes', 'barricade', 'lintel', 'chasm'];
  let kindIdx = 0;

  // ---------- HUD (1 sleek top pill — zero overlap!) ----------
  const hud = document.createElement('div');
  hud.innerHTML = `
  <div class="rr-vign" data-k="vign"></div>
  <div class="rr-pill rr-top">
    <span>⚡ <b data-k="w">0</b>W</span>
    <span><b data-k="ftp">0</b>%</span>
    <span>↗ <b data-k="grade">0</b>%</span>
    <span class="rr-sep"></span>
    <span class="rr-boulder"><span data-k="bi">🧭</span> <b data-k="bd">Tuto 30s</b><span class="rr-bbar"><span class="rr-bfill" data-k="bf"></span></span></span>
    <span class="rr-sep"></span>
    <span class="rr-sc"><b data-k="sc">0</b> 🪙</span>
    <span data-k="lives"></span>
    <span class="rr-zone" data-k="zone"></span>
  </div>
  <div class="rr-pill rr-action" data-k="act"><div class="rr-action-t" data-k="actt">Cours !</div><div class="rr-cd"><div data-k="cd"></div></div></div>`;
  overlay.appendChild(hud);
  const q = (k: string) => hud.querySelector(`[data-k="${k}"]`) as HTMLElement;
  const ui = { w: q('w'), ftp: q('ftp'), grade: q('grade'), bi: q('bi'), bd: q('bd'), bf: q('bf'), sc: q('sc'), lives: q('lives'), zone: q('zone'), act: q('act'), actt: q('actt'), cd: q('cd'), vign: q('vign') };
  const toast = createToaster(overlay, 'rr-toast');

  // ---------- State ----------
  const TUTORIAL_DURATION_SEC = 30;
  let elapsed = 0;
  let boulderAwake = false;
  let tutoStep = 0;
  let distance = 0;
  let speed = MIN_RUN_SPEED;
  let boulderDist = BOULDER_START_DIST;
  let hits = 0;
  let score = 0;
  let coinCount = 0;
  let combo = 0;
  let y = 0;
  let vy = 0;
  let jumpCd = 0;
  let sliding = false;
  let lowTime = 0;
  let slowAvg = 0;
  let prevSurge = false;
  let prevHigh = false;
  let adrenaline = 0;
  let stumble = 0;
  let over = false;
  let endEl: HTMLDivElement | null = null;
  let hudT = 0;
  let wakeShake = 0;

  boulder.visible = false;
  dust.visible = false;

  const clearObstacles = () => {
    for (const o of obstacles) scene.remove(o.group);
    obstacles.length = 0;
    for (const c of coins) scene.remove(c.mesh);
    coins.length = 0;
  };

  const reset = () => {
    clearObstacles();
    elapsed = 0; boulderAwake = false; tutoStep = 0; wakeShake = 0;
    boulder.visible = false; dust.visible = false;
    distance = 0; speed = MIN_RUN_SPEED; boulderDist = BOULDER_START_DIST; hits = 0; score = 0; coinCount = 0; combo = 0;
    y = 0; vy = 0; jumpCd = 0; sliding = false; lowTime = 0; adrenaline = 0; stumble = 0; over = false;
    nextObstacleZ = -90; kindIdx = 0;
    endEl?.remove(); endEl = null;
    toast('🧭 Tuto 30s · Trouve ton allure !', 'good', 2800);
  };

  const fail = (msg: string) => {
    combo = 0;
    stumble = 0.9;
    boulderDist -= 5.5;
    bridge.audio.playImpact();
    toast(msg, 'bad');
  };

  const endGame = () => {
    over = true;
    bridge.reportScore(Math.round(score), { distance: Math.round(distance), pieces: coinCount });
    bridge.setGrade(0, 0);
    endEl = document.createElement('div');
    endEl.className = 'rr-pill rr-end';
    endEl.innerHTML = `<h2>🪨 Écrasé par le rocher !</h2><p>Distance : <b>${Math.round(distance)} m</b> · Pièces : <b>${coinCount}</b> 🪙</p>
      <p>Score : <b>${Math.round(score)}</b></p><button type="button">Retenter l’expédition</button>`;
    endEl.querySelector('button')?.addEventListener('click', reset);
    overlay.appendChild(endEl);
  };

  toast('🧭 Tuto 30s · Trouve ton allure !', 'good', 2800);

  stage.start((dt, time) => {
    const t = bridge.getTelemetry();
    const ratio = t.ftpRatio;
    slowAvg = slowAvg === 0 ? t.fastPower : damp(slowAvg, t.fastPower, 0.35, dt);

    if (!over) {
      elapsed += dt;
      if (!boulderAwake) {
        if (elapsed >= 10 && tutoStep < 1) {
          tutoStep = 1;
          toast('⬆ Essaye un SAUT : sprint / pic de watts !', 'good', 2800);
          obstacles.push(makeObstacle('barricade', -110));
          spawnCoins(-110, 'barricade');
        } else if (elapsed >= 20 && tutoStep < 2) {
          tutoStep = 2;
          toast('⬇ Essaye une GLISSADE : relâche ≤ 62 % FTP !', 'good', 2800);
          obstacles.push(makeObstacle('lintel', -110));
          spawnCoins(-110, 'lintel');
        } else if (elapsed >= TUTORIAL_DURATION_SEC) {
          boulderAwake = true;
          boulderDist = BOULDER_MAX_DIST * 0.72; // Generous starting gap
          boulder.visible = true;
          dust.visible = true;
          wakeShake = 0.8;
          bridge.audio.playImpact();
          toast('🪨 Le rocher s’éveille ! COURS !', 'bad', 2800);
        }
      }
    }

    const zoneInfo = getZoneForDistance(boulderAwake ? distance : 0);

    // ---- Actions ----
    jumpCd = Math.max(0, jumpCd - dt);
    const high = ratio >= JUMP_FTP_THRESHOLD || t.fastPower - slowAvg > JUMP_SURGE_WATTS;
    const surgeEdge = (t.isSurging && !prevSurge) || (high && !prevHigh);
    prevSurge = t.isSurging;
    prevHigh = high;
    if (!over && surgeEdge && y <= 0.001 && jumpCd <= 0 && !sliding) {
      vy = JUMP_VELOCITY;
      jumpCd = JUMP_COOLDOWN_SEC;
      bridge.audio.playBoost();
    }
    if (ratio <= SLIDE_ENTER_FTP) lowTime += dt;
    else lowTime = 0;
    if (!sliding && lowTime >= SLIDE_MIN_HOLD_SEC * 0.5 && y <= 0.001) sliding = true;
    if (sliding && ratio >= SLIDE_EXIT_FTP) sliding = false;

    vy -= JUMP_GRAVITY * dt;
    y = Math.max(0, y + vy * dt);
    if (y <= 0) vy = 0;

    // ---- Speed & boulder ----
    const powerSpeed = lerp(MIN_RUN_SPEED, MAX_RUN_SPEED, clamp((ratio - 0.45) / 0.85, 0, 1));
    const target = over ? 0 : sliding ? Math.max(MIN_RUN_SPEED, speed * 0.995) : powerSpeed * (stumble > 0 ? 0.6 : 1);
    speed = damp(speed, target, sliding ? 0.6 : 1.8, dt);
    stumble = Math.max(0, stumble - dt);
    wakeShake = Math.max(0, wakeShake - dt);
    const ds = speed * dt;
    distance += ds;

    const boulderSpeed = CRUISE_RUN_SPEED * (0.86 + Math.min(0.14, distance / 9000)) - zoneInfo.grade * 0.18;
    if (!over && boulderAwake) {
      adrenaline = Math.max(0, adrenaline - dt);
      const rel = (speed - boulderSpeed) * 0.55;
      boulderDist = clamp(boulderDist + (rel > 0 ? Math.min(rel, 2.2) : rel) * dt, 0, BOULDER_MAX_DIST);
      if (adrenaline > 0) boulderDist = Math.max(boulderDist, 6);
      if (boulderDist <= BOULDER_RADIUS * 0.6 && adrenaline <= 0) {
        hits += 1;
        adrenaline = ADRENALINE_RECOVERY_SEC;
        boulderDist = BOULDER_START_DIST * 0.75;
        bridge.audio.playImpact();
        if (hits >= MAX_BOULDER_HITS) endGame();
        else toast('💥 Le rocher te frôle ! Adrénaline !', 'bad');
      }
      bridge.setGrade(zoneInfo.grade, 0);
    } else if (!over) {
      // Flat gentle warm-up during tutorial
      bridge.setGrade(0, 0);
    }

    // ---- Scroll world ----
    for (const s of segments) {
      s.group.position.z += ds;
      if (s.group.position.z > RECYCLE_Z_BEHIND + SEGMENT_LENGTH) s.group.position.z -= SEGMENT_COUNT * SEGMENT_LENGTH;
      for (const f of s.flames) {
        f.lookAt(camera.position);
        f.scale.set(1 + Math.sin(time * 13 + f.id) * 0.12, 1 + Math.sin(time * 17 + f.id) * 0.18, 1);
      }
    }
    for (const c of scenery.children) {
      c.position.z += ds * 0.35;
      if (c.position.z > 30) c.position.z -= sceneryWrap;
    }
    tex.waterfallMap.offset.y = (tex.waterfallMap.offset.y + dt * 0.9) % 1;
    tex.stoneColor.offset.y = 0;

    // Spawn obstacles (only real hazards once boulder is awake; coins flow during tutorial!)
    nextObstacleZ += ds;
    if (!over && boulderAwake && nextObstacleZ > -130 + 0.001 && nextObstacleZ > -125) {
      const kind = kinds[kindIdx % kinds.length];
      kindIdx += Math.random() < 0.3 ? 2 : 1;
      obstacles.push(makeObstacle(kind, -128));
      spawnCoins(-128, Math.random() < 0.6 ? kind : null);
      nextObstacleZ = -128 - rand(OBSTACLE_MIN_GAP, OBSTACLE_MAX_GAP) - Math.max(0, 14 - distance / 120);
    } else if (!over && !boulderAwake && nextObstacleZ > -100) {
      spawnCoins(-110, null);
      nextObstacleZ = -142;
    }

    // Move & resolve obstacles
    let nearest: Obstacle | null = null;
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i];
      o.z += ds;
      o.group.position.z = o.z;
      if (!o.resolved && o.z >= 0) {
        o.resolved = true;
        const ok = o.kind === 'lintel' ? sliding : y > 0.45;
        if (over) continue;
        if (ok) {
          combo = Math.min(MAX_COMBO, combo + 1);
          score += 50 * combo;
          bridge.audio.playRing(combo);
          if (!boulderAwake) toast('👍 Nickel ! Tu gères !', 'good', 1500);
          else if (combo % 3 === 0) toast(`🔥 Combo x${combo} !`, 'good', 1200);
        } else if (!boulderAwake) {
          // Practice mode: zero penalty, friendly reminder
          toast(o.kind === 'lintel' ? '💡 Tuto : relâche ≤ 62 % FTP pour glisser' : '💡 Tuto : un pic de watts pour sauter', '', 2000);
        } else {
          fail(o.kind === 'lintel' ? '🤕 Bam ! Fallait relâcher (glisse)' : o.kind === 'chasm' ? '😵 Rattrapé de justesse au bord !' : '🤕 Aïe ! Fallait sprinter (saut)');
        }
      }
      if (!o.resolved && o.z < 0 && (!nearest || o.z > nearest.z)) nearest = o;
      if (o.z > RECYCLE_Z_BEHIND + 10) {
        scene.remove(o.group);
        obstacles.splice(i, 1);
      }
    }
    for (let i = coins.length - 1; i >= 0; i--) {
      const c = coins[i];
      c.z += ds;
      c.mesh.position.z = c.z;
      c.mesh.rotation.y = time * 3 + i;
      if (!c.taken && Math.abs(c.z) < 0.9 && Math.abs(c.y - (y + 1.0)) < 1.15) {
        c.taken = true;
        c.mesh.visible = false;
        coinCount += 1;
        score += 10 * Math.max(1, combo);
        bridge.audio.playRing(2);
      }
      if (c.z > RECYCLE_Z_BEHIND) {
        scene.remove(c.mesh);
        coins.splice(i, 1);
      }
    }

    // ---- Sculpted Explorer animation ----
    explorer.update(dt, time, speed, y, sliding, stumble);
    shadow.scale.setScalar(1 / (1 + y * 0.4));

    // ---- Boulder ----
    if (boulderAwake) {
      const bz = boulderDist + 0.4;
      boulder.position.set(Math.sin(time * 1.7) * 0.15, BOULDER_RADIUS - 0.1 + Math.abs(Math.sin(time * 6)) * 0.05, bz);
      boulder.rotation.x -= (boulderSpeed * dt) / BOULDER_RADIUS;
      for (let k = 0; k < 2; k++) {
        const i3 = dustIdx * 3;
        dustPos[i3] = rand(-2, 2);
        dustPos[i3 + 1] = 0.2;
        dustPos[i3 + 2] = bz + rand(-0.5, 1.5);
        dustVel[i3] = rand(-1.5, 1.5);
        dustVel[i3 + 1] = rand(0.6, 2.2);
        dustVel[i3 + 2] = rand(1, 4);
        dustIdx = (dustIdx + 1) % DUST;
      }
      for (let i = 0; i < DUST; i++) {
        const i3 = i * 3;
        dustPos[i3] += dustVel[i3] * dt;
        dustPos[i3 + 1] += dustVel[i3 + 1] * dt;
        dustPos[i3 + 2] += (dustVel[i3 + 2] + ds / Math.max(dt, 1e-4) * 0.2) * dt;
      }
      dustGeo.getAttribute('position').needsUpdate = true;
    }

    // ---- Camera (heroic 3/4 rear, boulder + explorer clearly visible) ----
    const danger = boulderAwake ? clamp(1 - boulderDist / 10, 0, 1) : 0;
    const isPortrait = (camera.aspect || 1) < 1.0;
    camera.position.set((isPortrait ? -3.4 : -5.1) + Math.sin(time * 0.5) * 0.25, (isPortrait ? 4.4 : 3.8) + y * 0.35, (isPortrait ? 12.2 : 8.8) + danger * 1.4);
    camera.lookAt(0.4, 1.25 + y * 0.38, -5.8);
    if (stumble > 0 || wakeShake > 0) camera.position.x += Math.sin(time * 60) * 0.1 * Math.max(stumble, wakeShake);

    // Zone ambience
    fog.color.lerp(new THREE.Color(zoneInfo.zone.fogColor), dt * 0.5);
    (scene.background as THREE.Color).lerp(new THREE.Color(zoneInfo.zone.skyTint), dt * 0.5);
    sun.intensity = damp(sun.intensity, zoneInfo.zone.sunIntensity, 0.5, dt);

    // ---- HUD ----
    hudT -= dt;
    if (hudT <= 0) {
      hudT = 0.08;
      ui.w.textContent = String(Math.round(t.fastPower));
      ui.ftp.textContent = String(Math.round(ratio * 100));
      ui.grade.textContent = (zoneInfo.grade >= 0 ? '+' : '') + zoneInfo.grade.toFixed(0);
      if (!boulderAwake) {
        const remain = Math.max(0, Math.ceil(TUTORIAL_DURATION_SEC - elapsed));
        ui.bi.textContent = '🧭';
        ui.bd.textContent = `Tuto ${remain}s`;
        ui.bf.style.width = `${clamp((elapsed / TUTORIAL_DURATION_SEC) * 100, 0, 100)}%`;
        ui.bf.style.background = 'linear-gradient(90deg,#38bdf8,#5fe38a)';
      } else {
        ui.bi.textContent = '🪨';
        ui.bd.textContent = `${boulderDist.toFixed(0)}m`;
        ui.bf.style.width = `${clamp((boulderDist / BOULDER_MAX_DIST) * 100, 0, 100)}%`;
        ui.bf.style.background = 'linear-gradient(90deg,#ff3b3b,#ff9a3b 40%,#ffe066 70%,#5fe38a)';
      }
      ui.sc.textContent = coinCount.toLocaleString('fr-FR');
      ui.lives.textContent = '❤️'.repeat(MAX_BOULDER_HITS - hits) + '🖤'.repeat(hits) + (combo > 1 ? ` ×${combo}` : '');
      ui.zone.textContent = boulderAwake ? zoneInfo.zone.name : 'Échauffement';
      ui.vign.style.boxShadow = `inset 0 0 160px rgba(255,40,0,${(danger * 0.55).toFixed(2)})`;
      if (nearest && -nearest.z < OBSTACLE_TELEGRAPH_DIST) {
        const tta = -nearest.z / Math.max(speed, 1);
        const isJump = nearest.kind !== 'lintel';
        const now = isJump ? tta < 0.8 : tta < 1.3;
        ui.act.className = `rr-pill rr-action ${isJump ? 'jump' : 'slide'}${now ? ' now' : ''}`;
        ui.actt.textContent = isJump
          ? now ? '⬆ SPRINT ! SAUTE !' : `⬆ Saut dans ${(-nearest.z).toFixed(0)} m`
          : now ? '⬇ RELÂCHE ! GLISSE !' : `⬇ Glissade dans ${(-nearest.z).toFixed(0)} m`;
        ui.cd.style.width = `${clamp((1 - -nearest.z / OBSTACLE_TELEGRAPH_DIST) * 100, 0, 100)}%`;
      } else if (!boulderAwake) {
        ui.act.className = 'rr-pill rr-action';
        ui.actt.textContent =
          tutoStep === 0
            ? '🧭 Tuto : cale ton allure (65–85 %)'
            : tutoStep === 1
              ? '⬆ Tuto : essaye un saut (pic de W)'
              : '⬇ Tuto : glisse (≤ 62 % FTP)';
        ui.cd.style.width = '0%';
      } else {
        ui.act.className = 'rr-pill rr-action';
        ui.actt.textContent = sliding ? '⬇ Glissade…' : y > 0 ? '⬆ En l’air !' : '🏃 Cours !';
        ui.cd.style.width = '0%';
      }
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
