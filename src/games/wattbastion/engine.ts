import * as THREE from 'three';
import type { GameBridge, MountedGame } from '../../core/types';
import { clamp, createStage, createToaster, damp, injectStyle } from '../shared/stage';
import { createBastionTextures } from './textures';
import {
  AUTO_CHOICE_DURATION_SEC,
  BROWNOUT_WATTS,
  CADENCE_TESLA_THRESHOLD,
  ENEMY_SPECS,
  FORTRESS_MAX_HP,
  LEFT_LANE_WAYPOINTS,
  RIGHT_LANE_WAYPOINTS,
  STARTING_COINS,
  TOTAL_CAMPAIGN_WAVES,
  TOWER_PADS,
  TOWER_SPECS,
  WAVE_PREP_SEC,
  buildWaveDefinition,
  type EnemyType,
  type PowerZoneState,
  type TowerType,
  type Waypoint,
} from './types';

const CSS = `
.wb-pill{position:absolute;background:rgba(28,20,12,.68);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);
 border:1px solid rgba(214,164,82,.55);border-radius:999px;color:#fbecd0;box-shadow:0 4px 16px rgba(0,0,0,.38);pointer-events:none}
.wb-top{left:50%;top:56px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;padding:5px 12px;
 font-size:12px;font-weight:800;white-space:nowrap;max-width:calc(100vw - 16px);overflow:hidden}
.wb-top b{font-size:13px;color:#fff7e4}
.wb-sep{width:1px;height:14px;background:rgba(255,220,150,.28)}
.wb-pw{display:flex;align-items:center;gap:6px}
.wb-pbar{position:relative;width:64px;height:7px;border-radius:5px;background:rgba(0,0,0,.5);overflow:hidden}
.wb-pbar>div{position:absolute;inset:0;width:0;background:linear-gradient(90deg,#3fb5ff,#6ff0ff)}
.wb-opt{position:absolute;top:0;bottom:0;background:rgba(120,255,150,.32);border-left:1px solid #7dff9a;border-right:1px solid #7dff9a}
.wb-state{font-size:10px;letter-spacing:.05em;text-transform:uppercase;padding:1px 6px;border-radius:999px;background:rgba(0,0,0,.4)}
.wb-state.optimal{color:#7dff9a}.wb-state.tempo{color:#ffe066}.wb-state.overcharge{color:#ff8a4a}.wb-state.cooling{color:#7cc8ff}.wb-state.low,.wb-state.brownout{color:#c9b89a}
.wb-bottom{left:50%;bottom:98px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;padding:5px 10px;
 max-width:calc(100vw - 16px);white-space:nowrap}
.wb-slots{display:flex;align-items:center;gap:4px}
.wb-slot{width:28px;height:28px;border-radius:8px;border:1px solid rgba(184,135,63,.5);background:rgba(0,0,0,.35);
 display:grid;place-items:center;font-size:14px;opacity:.55;transition:all .15s}
.wb-slot.on{opacity:1;border-color:#7fe8ff;box-shadow:0 0 10px rgba(120,230,255,.65);background:rgba(36,92,124,.55)}
.wb-next{display:flex;flex-direction:column;gap:2px;min-width:78px;font-size:10px;font-weight:700}
.wb-cbar{height:5px;border-radius:4px;background:rgba(0,0,0,.45);overflow:hidden}
.wb-cbar>div{height:100%;width:0;background:#ffd166}
.wb-sprint{display:flex;flex-direction:column;gap:2px;min-width:108px;font-size:10px;font-weight:900;letter-spacing:.04em;text-transform:uppercase}
.wb-sprint-lbl{display:flex;justify-content:space-between;align-items:center;color:#9fe8ff}
.wb-sbar{height:7px;border-radius:5px;background:rgba(0,0,0,.45);overflow:hidden;border:1px solid rgba(127,232,255,.3)}
.wb-sbar>div{height:100%;width:0;background:linear-gradient(90deg,#2fa8ff,#7fe8ff);transition:width .12s}
.wb-sprint.ready .wb-sprint-lbl{color:#ffe47a;text-shadow:0 0 8px rgba(255,214,102,.85)}
.wb-sprint.ready .wb-sbar{border-color:#ffe066;box-shadow:0 0 12px rgba(100,230,255,.85);animation:wbGlow .55s infinite alternate}
.wb-sprint.overclock .wb-sprint-lbl{color:#7dff9a}
.wb-sprint.overclock .wb-sbar>div{background:linear-gradient(90deg,#4dff9a,#7fe8ff)}
.wb-heat{height:3px;border-radius:3px;background:rgba(0,0,0,.35);overflow:hidden;opacity:0;transition:opacity .2s}
.wb-heat.on{opacity:1}
.wb-heat>div{height:100%;width:0;background:linear-gradient(90deg,#ffd166,#ff4d3a)}
@keyframes wbGlow{from{transform:scale(1)}to{transform:scale(1.04)}}
.wb-toast{font-size:20px;font-weight:900;padding:7px 16px;border-radius:999px;background:rgba(28,20,12,.86);border:1px solid #d6a452;color:#ffe2a0;
 animation:wbPop 2.2s ease-out forwards;white-space:nowrap;text-shadow:0 2px 8px #000}
.wb-toast.boss{color:#ff7a5a}.wb-toast.cool{color:#8fd4ff}.wb-toast.good{color:#8dffb5}
@keyframes wbPop{0%{transform:scale(.6);opacity:0}12%{transform:scale(1.06);opacity:1}80%{opacity:1}100%{opacity:0}}
.wb-end{left:50%;top:50%;transform:translate(-50%,-50%);text-align:center;padding:22px 30px;pointer-events:auto;border-radius:16px}
.wb-end h2{margin:0 0 8px;color:#ffd166}.wb-end button{margin-top:12px;padding:10px 20px;border:0;border-radius:10px;background:#b8873f;color:#fff;font-weight:800;cursor:pointer}
@media (max-width:760px){
 .wb-top{top:52px;gap:6px;padding:4px 9px;font-size:11px}
 .wb-top b{font-size:12px}
 .wb-pbar{width:40px}
 .wb-state,.wb-score-wrap{display:none}
 .wb-bottom{bottom:120px;gap:7px;padding:4px 8px}
 .wb-next{min-width:58px}
 .wb-sprint{min-width:92px}
 .wb-toast{font-size:16px;padding:6px 12px}
}
@media (max-height:480px){
 .wb-top{top:48px;padding:3px 10px;font-size:11px}
 .wb-bottom{bottom:64px;padding:3px 8px}
 .wb-slot{width:24px;height:24px;font-size:13px}
}
`;

interface Enemy {
  type: EnemyType;
  mesh: THREE.Group;
  path: readonly Waypoint[];
  seg: number;
  t: number;
  hp: number;
  maxHp: number;
  slow: number;
  alive: boolean;
  bar: THREE.Mesh;
  legs: THREE.Object3D[];
}
interface Tower {
  type: TowerType;
  level: number;
  padId: number;
  group: THREE.Group;
  head: THREE.Object3D;
  cd: number;
}
interface Shot {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  target: Enemy | null;
  t: number;
  dur: number;
  arc: number;
  type: TowerType;
  damage: number;
}
interface Fx {
  obj: THREE.Object3D;
  life: number;
  max: number;
  kind: 'arc' | 'ring' | 'flash';
}

export function mountWattBastion(container: HTMLElement, bridge: GameBridge): MountedGame {
  const releaseStyle = injectStyle('wattbastion-hud', CSS);
  const stage = createStage(container, bridge, {
    fov: 42,
    far: 400,
    exposure: 1.0,
    bloom: { strength: 0.5, radius: 0.35, threshold: 0.84 },
  });
  const { scene, camera, overlay } = stage;
  const tex = createBastionTextures();
  stage.track(tex);

  scene.background = tex.sky;
  scene.fog = new THREE.Fog(0xbfdcf2, 70, 180);
  scene.add(new THREE.HemisphereLight(0xdff0ff, 0x6a5a3a, 1.2));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sun.position.set(-18, 30, 16);
  scene.add(sun);

  for (const t of [tex.grass, tex.cobble, tex.stone, tex.cliff, tex.timberWall, tex.roofTile, tex.woodPlank]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  }
  const grassMat = new THREE.MeshStandardMaterial({ map: tex.grass, roughness: 0.95 });
  const cliffMat = new THREE.MeshStandardMaterial({ map: tex.cliff, roughness: 1 });
  const cobbleMat = new THREE.MeshStandardMaterial({ map: tex.cobble, roughness: 0.9 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: tex.stone, roughness: 0.9 });
  const wallMat = new THREE.MeshStandardMaterial({ map: tex.timberWall, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ map: tex.roofTile, roughness: 0.75, color: 0xd8826a });
  const woodMat = new THREE.MeshStandardMaterial({ map: tex.woodPlank, roughness: 0.85 });
  const brassMat = new THREE.MeshStandardMaterial({ map: tex.brass, color: 0xd9a14a, metalness: 0.8, roughness: 0.32 });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xb8673a, metalness: 0.85, roughness: 0.3 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x3a3a40, metalness: 0.7, roughness: 0.45 });
  const coilMat = new THREE.MeshStandardMaterial({ color: 0x4fd8ff, emissive: 0x2fb8ff, emissiveIntensity: 1.4, metalness: 0.3, roughness: 0.3 });
  const iceMat = new THREE.MeshStandardMaterial({ color: 0xbfe8ff, emissive: 0x5ab8ff, emissiveIntensity: 0.8, roughness: 0.2 });
  const crystalMat = new THREE.MeshStandardMaterial({ color: 0x7fe8ff, emissive: 0x39c6ff, emissiveIntensity: 1.6, roughness: 0.15, metalness: 0.1 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x4f9a3c, roughness: 0.85, flatShading: true });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 1 });

  // ---------- Floating island ----------
  const island = new THREE.Group();
  scene.add(island);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(19, 17, 1.2, 40), grassMat);
  top.position.y = -0.6;
  island.add(top);
  const under = new THREE.Mesh(new THREE.ConeGeometry(17, 14, 22, 3), cliffMat);
  under.rotation.x = Math.PI;
  under.position.y = -8.2;
  island.add(under);
  // Raised fortress plateau
  const plateau = new THREE.Mesh(new THREE.BoxGeometry(16, 2.66, 9), stoneMat);
  plateau.position.set(0, 1.33, -8);
  island.add(plateau);

  // Paths (flat ribbons along waypoints)
  const buildPath = (pts: readonly Waypoint[]) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = new THREE.Vector3(pts[i].x, pts[i].y, pts[i].z);
      const b = new THREE.Vector3(pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
      const len = a.distanceTo(b);
      const geo = new THREE.BoxGeometry(1.7, 0.12, len + 1.5);
      const m = new THREE.Mesh(geo, cobbleMat);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.lookAt(b);
      island.add(m);
    }
  };
  buildPath(LEFT_LANE_WAYPOINTS);
  buildPath(RIGHT_LANE_WAYPOINTS);

  // Entry bridges
  for (const s of [-1, 1]) {
    const br = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.25, 5), woodMat);
    br.position.set(s * 16.5, 0, 9.8);
    br.rotation.y = s * 0.9;
    island.add(br);
  }

  // Fortress houses & walls
  const fortress = new THREE.Group();
  fortress.position.set(0, 2.66, -8);
  island.add(fortress);
  const house = (x: number, z: number, w: number, h: number, d: number) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h / 2;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, h * 0.7, 4), roofMat);
    roof.position.y = h + h * 0.35;
    roof.rotation.y = Math.PI / 4;
    g.add(body, roof);
    g.position.set(x, 0, z);
    fortress.add(g);
  };
  house(-5.5, -2.5, 3, 3.2, 2.6);
  house(5.5, -2.5, 3, 3.6, 2.6);
  house(-2.8, -3.4, 2.4, 4.4, 2.2);
  house(2.8, -3.4, 2.4, 4.0, 2.2);
  for (const s of [-1, 1]) {
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 6, 12), stoneMat);
    tw.position.set(s * 7.2, 3, 0.8);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2, 12), roofMat);
    cap.position.set(s * 7.2, 7, 0.8);
    fortress.add(tw, cap);
  }
  // Generator: brass wheel + crystal core
  const generator = new THREE.Group();
  generator.position.set(0, 0, -0.6);
  fortress.add(generator);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 0.8, 20), brassMat);
  base.position.y = 0.4;
  generator.add(base);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.22, 10, 32), copperMat);
  wheel.position.y = 2.7;
  generator.add(wheel);
  const spokes = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.9, 0.12), brassMat);
    sp.rotation.z = (i / 8) * Math.PI;
    spokes.add(sp);
  }
  spokes.position.y = 2.7;
  generator.add(spokes);
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), crystalMat);
  crystal.position.y = 2.7;
  crystal.scale.y = 1.5;
  generator.add(crystal);
  const genLight = new THREE.PointLight(0x5fd8ff, 6, 18, 1.6);
  genLight.position.y = 3;
  generator.add(genLight);
  // Coil rings
  const coils: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Mesh(new THREE.TorusGeometry(1.2 + i * 0.25, 0.06, 8, 30), coilMat);
    c.position.y = 1.4 + i * 0.5;
    c.rotation.x = Math.PI / 2;
    generator.add(c);
    coils.push(c);
  }

  // Trees & windmills
  const treeGeo = new THREE.IcosahedronGeometry(1.1, 0);
  const trunkGeo = new THREE.CylinderGeometry(0.15, 0.22, 1.4, 6);
  const treeSpots: Array<[number, number]> = [
    [-16, 0], [-15, -5], [16, 0], [15, -5], [-13, 11], [13, 11], [-4, 10], [4, 10], [0, 9.5],
    [-12, -8], [12, -8], [-8, -12], [8, -12], [-17, 5], [17, 5],
  ];
  for (const [x, z] of treeSpots) {
    const t = new THREE.Group();
    const tr = new THREE.Mesh(trunkGeo, trunkMat);
    tr.position.y = 0.7;
    const lf = new THREE.Mesh(treeGeo, leafMat);
    lf.position.y = 1.9;
    lf.scale.set(1, 1.15, 1);
    t.add(tr, lf);
    t.position.set(x, 0, z);
    t.scale.setScalar(0.8 + Math.random() * 0.6);
    island.add(t);
  }
  const mills: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const m = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.0, 3.2, 8), wallMat);
    body.position.y = 1.6;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.2, 8), roofMat);
    cap.position.y = 3.8;
    const blades = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.6, 0.05), woodMat);
      bl.position.y = 1.3;
      const p = new THREE.Group();
      p.rotation.z = (i / 4) * Math.PI * 2;
      p.add(bl);
      blades.add(p);
    }
    blades.position.set(0, 3.2, 1.0);
    m.add(body, cap, blades);
    m.position.set(s * 14, 0, -10);
    island.add(m);
    mills.push(blades);
  }

  // Tower pads
  const padGeo = new THREE.CylinderGeometry(0.95, 1.05, 0.25, 16);
  for (const p of TOWER_PADS) {
    const pad = new THREE.Mesh(padGeo, stoneMat);
    pad.position.set(p.x, 0.12, p.z);
    island.add(pad);
  }

  // Drifting clouds below
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.85 });
  const clouds: THREE.Group[] = [];
  for (let i = 0; i < 10; i++) {
    const c = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(2 + Math.random() * 2, 10, 8), cloudMat);
      s.position.set(k * 2.5, Math.random(), Math.random() * 2);
      c.add(s);
    }
    c.position.set(-60 + Math.random() * 120, -10 - Math.random() * 14, -40 + Math.random() * 70);
    scene.add(c);
    clouds.push(c);
  }

  // ---------- Enemies ----------
  const enemyGroup = new THREE.Group();
  scene.add(enemyGroup);
  const barGeo = new THREE.PlaneGeometry(1, 0.12);
  const makeEnemyMesh = (type: EnemyType): { g: THREE.Group; legs: THREE.Object3D[]; bar: THREE.Mesh } => {
    const g = new THREE.Group();
    const legs: THREE.Object3D[] = [];
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xff5a2a, emissive: 0xff3a00, emissiveIntensity: 2 });
    if (type === 'spider') {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), copperMat);
      b.position.y = 0.45;
      g.add(b);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), eyeMat);
      eye.position.set(0, 0.5, 0.36);
      g.add(eye);
      for (let i = 0; i < 6; i++) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.7), darkMetal);
        const pv = new THREE.Group();
        pv.position.y = 0.4;
        pv.rotation.y = (i / 6) * Math.PI * 2;
        l.position.z = 0.4;
        l.rotation.x = 0.5;
        pv.add(l);
        g.add(pv);
        legs.push(pv);
      }
    } else {
      const big = type === 'golem' ? 1.5 : type === 'boss' ? 2.6 : 1;
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.55 * big, 0.7 * big, 0.4 * big), type === 'trooper' ? brassMat : darkMetal);
      body.position.y = 0.85 * big;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.36 * big, 0.3 * big, 0.32 * big), brassMat);
      head.position.y = 1.38 * big;
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.22 * big, 0.06 * big, 0.04), eyeMat);
      eye.position.set(0, 1.4 * big, 0.17 * big);
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * big, 0.06 * big, 0.4 * big, 8), copperMat);
      stack.position.set(0.15 * big, 1.25 * big, -0.2 * big);
      g.add(body, head, eye, stack);
      for (const s of [-1, 1]) {
        const lp = new THREE.Group();
        lp.position.set(s * 0.15 * big, 0.5 * big, 0);
        const l = new THREE.Mesh(new THREE.BoxGeometry(0.16 * big, 0.5 * big, 0.16 * big), darkMetal);
        l.position.y = -0.25 * big;
        lp.add(l);
        g.add(lp);
        legs.push(lp);
      }
    }
    const bar = new THREE.Mesh(barGeo, new THREE.MeshBasicMaterial({ color: 0x5fff7a, depthTest: false }));
    bar.position.y = type === 'boss' ? 4.4 : type === 'golem' ? 2.6 : 1.9;
    bar.renderOrder = 10;
    g.add(bar);
    return { g, legs, bar };
  };

  // ---------- State ----------
  let enemies: Enemy[] = [];
  let towers: Tower[] = [];
  let shots: Shot[] = [];
  let fx: Fx[] = [];
  let wave = 0;
  let waveTime = 0;
  let prep = WAVE_PREP_SEC;
  let spawnQueue: Array<{ at: number; type: EnemyType; lane: 0 | 1 }> = [];
  let fortressHp = FORTRESS_MAX_HP;
  let coins = STARTING_COINS;
  let score = 0;
  let kills = 0;
  let overMeter = 0;
  let heat = 0;
  let cooling = 0;
  let choiceT = 0;
  let over = false;
  let endEl: HTMLDivElement | null = null;
  let hudT = 0;
  let efficiency = 1;
  let zoneState: PowerZoneState = 'low';
  let prevSurge = false;

  const effFor = (r: number): number => {
    if (r < 0.35) return 0.18;
    if (r < 0.65) return 0.18 + ((r - 0.35) / 0.3) * 0.62;
    if (r <= 1.05) return 0.8 + ((r - 0.65) / 0.4) * 0.45; // optimal grows up to 1.25
    if (r <= 1.2) return 1.25;
    return Math.max(0.6, 1.25 - (r - 1.2) * 2.2); // overdrive penalty
  };

  const startWave = () => {
    wave += 1;
    waveTime = 0;
    const def = buildWaveDefinition(wave);
    spawnQueue = [];
    let alt = 0;
    for (const g of def.groups) {
      for (let i = 0; i < g.count; i++) {
        const lane = g.lane === 'alternate' ? ((alt++ % 2) as 0 | 1) : g.lane;
        spawnQueue.push({ at: g.delay + i * g.interval, type: g.type, lane });
      }
    }
    spawnQueue.sort((a, b) => a.at - b.at);
    toast(`Vague ${wave} · ${def.title}`, def.isBoss ? 'boss' : '', 2400);
    bridge.audio.playCountdown(true);
  };

  const spawnEnemy = (type: EnemyType, lane: 0 | 1) => {
    const spec = ENEMY_SPECS[type];
    const { g, legs, bar } = makeEnemyMesh(type);
    const path = lane === 0 ? LEFT_LANE_WAYPOINTS : RIGHT_LANE_WAYPOINTS;
    g.position.set(path[0].x, path[0].y, path[0].z);
    enemyGroup.add(g);
    const hp = spec.baseHp * (1 + (wave - 1) * 0.16);
    enemies.push({ type, mesh: g, path, seg: 0, t: 0, hp, maxHp: hp, slow: 0, alive: true, bar, legs });
  };

  const disposeObj = (o: THREE.Object3D) => {
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      if (m.geometry && m.geometry !== barGeo && m.geometry !== padGeo) m.geometry.dispose();
    });
    o.removeFromParent();
  };

  const damage = (e: Enemy, dmg: number, pierce: boolean) => {
    if (!e.alive) return;
    const spec = ENEMY_SPECS[e.type];
    e.hp -= dmg * (pierce ? 1 : 1 - spec.armor);
    if (e.hp <= 0) {
      e.alive = false;
      kills += 1;
      coins += spec.reward;
      score += spec.scoreValue;
      addFlash(e.mesh.position, 0xffb347, 1.2);
      disposeObj(e.mesh);
      if (e.type === 'boss') toast('🏆 Boss détruit !', 'good');
    }
  };

  const addFlash = (pos: THREE.Vector3, color: number, size: number) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(size, 12, 10),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    m.position.copy(pos).setY(pos.y + 0.6);
    scene.add(m);
    fx.push({ obj: m, life: 0.35, max: 0.35, kind: 'flash' });
  };

  const addRing = (pos: THREE.Vector3, color: number, radius: number) => {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1, 40),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.copy(pos).setY(0.3);
    m.userData.r = radius;
    scene.add(m);
    fx.push({ obj: m, life: 0.6, max: 0.6, kind: 'ring' });
  };

  const addArc = (a: THREE.Vector3, b: THREE.Vector3) => {
    const pts: THREE.Vector3[] = [];
    const n = 9;
    for (let i = 0; i <= n; i++) {
      const p = a.clone().lerp(b, i / n);
      if (i > 0 && i < n) p.add(new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6));
      pts.push(p);
    }
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0xaef4ff, transparent: true, blending: THREE.AdditiveBlending }),
    );
    scene.add(line);
    fx.push({ obj: line, life: 0.16, max: 0.16, kind: 'arc' });
  };

  const buildTowerMesh = (type: TowerType, level: number): { g: THREE.Group; head: THREE.Object3D } => {
    const g = new THREE.Group();
    const s = 1 + level * 0.14;
    const baseH = 1.0 + level * 0.4;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, baseH, 8), stoneMat);
    body.position.y = 0.25 + baseH / 2;
    g.add(body);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.07, 6, 16), brassMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.25 + baseH;
    g.add(ring);
    const head = new THREE.Group();
    head.position.y = 0.25 + baseH;
    g.add(head);
    if (type === 'tesla') {
      for (let i = 0; i < 3 + level; i++) {
        const c = new THREE.Mesh(new THREE.TorusGeometry(0.42 - i * 0.06, 0.05, 6, 18), coilMat);
        c.rotation.x = Math.PI / 2;
        c.position.y = 0.2 + i * 0.22;
        head.add(c);
      }
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), copperMat);
      orb.position.y = 0.4 + (3 + level) * 0.22;
      head.add(orb);
    } else if (type === 'cannon') {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.7), brassMat);
      housing.position.y = 0.25;
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.9 + level * 0.15, 10), darkMetal);
      barrel.rotation.x = Math.PI / 2 - 0.25;
      barrel.position.set(0, 0.35, 0.4);
      head.add(housing, barrel);
    } else {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.55, 12, 1, true), brassMat);
      bowl.position.y = 0.3;
      const ice = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0), iceMat);
      ice.position.y = 0.45;
      head.add(bowl, ice);
    }
    g.scale.setScalar(s);
    return { g, head };
  };

  const placeTower = (type: TowerType, padId: number) => {
    const pad = TOWER_PADS.find((p) => p.id === padId);
    if (!pad) return;
    const { g, head } = buildTowerMesh(type, 0);
    g.position.set(pad.x, 0, pad.z);
    island.add(g);
    towers.push({ type, level: 0, padId, group: g, head, cd: 0.5 });
    addRing(g.position, 0xffd166, 2);
    bridge.audio.playPowerup();
  };

  const upgradeTower = (tw: Tower) => {
    tw.level += 1;
    disposeObj(tw.group);
    const pad = TOWER_PADS.find((p) => p.id === tw.padId)!;
    const { g, head } = buildTowerMesh(tw.type, tw.level);
    g.position.set(pad.x, 0, pad.z);
    island.add(g);
    tw.group = g;
    tw.head = head;
    addRing(g.position, 0x7fe8ff, 2);
    bridge.audio.playLevelUp();
  };

  const desiredType = (cadence: number): TowerType =>
    cadence >= CADENCE_TESLA_THRESHOLD ? 'tesla' : cadence >= 76 ? 'cannon' : 'mortar';

  /** Next automatic build/upgrade action (cadence picks the tower family). */
  const nextAction = (cadence: number): { kind: 'build' | 'upgrade'; type: TowerType; padId: number; cost: number } | null => {
    const type = desiredType(cadence);
    const used = new Set(towers.map((t) => t.padId));
    const free = [...TOWER_PADS].filter((p) => !used.has(p.id)).sort((a, b) => b.priority - a.priority);
    if (free.length > 0 && towers.length < 6 + wave) {
      return { kind: 'build', type, padId: free[0].id, cost: TOWER_SPECS[type].cost };
    }
    const up = towers.filter((t) => t.level < 2).sort((a, b) => a.level - b.level)[0];
    if (up) return { kind: 'upgrade', type: up.type, padId: up.padId, cost: TOWER_SPECS[up.type].upgradeCosts[up.level] };
    if (free.length > 0) return { kind: 'build', type, padId: free[0].id, cost: TOWER_SPECS[type].cost };
    return null;
  };

  // ---------- HUD (2 slim pills — zero side panels!) ----------
  const hud = document.createElement('div');
  hud.innerHTML = `
  <div class="wb-pill wb-top">
    <span>V<b data-k="wave">1</b>/${TOTAL_CAMPAIGN_WAVES}</span>
    <span class="wb-sep"></span>
    <span class="wb-pw"><b data-k="w">0</b>W<span class="wb-pbar"><span class="wb-opt" data-k="opt"></span><div data-k="pbar"></div></span></span>
    <span><b data-k="rpm">0</b> rpm</span>
    <span class="wb-state" data-k="state">—</span>
    <span class="wb-sep"></span>
    <span>❤️ <b data-k="hp">${FORTRESS_MAX_HP}</b></span>
    <span>🪙 <b data-k="coins">0</b></span>
    <span class="wb-score-wrap">⭐ <b data-k="score">0</b></span>
  </div>
  <div class="wb-pill wb-bottom">
    <div class="wb-slots">
      <div class="wb-slot" data-k="s-mortar" title="Mortier Cryo (<76 RPM)">❄️</div>
      <div class="wb-slot" data-k="s-cannon" title="Canon Laiton (76–87 RPM)">💣</div>
      <div class="wb-slot" data-k="s-tesla" title="Tour Tesla (88+ RPM)">⚡</div>
    </div>
    <div class="wb-next"><span data-k="nexts">0/0</span><div class="wb-cbar"><div data-k="cbar"></div></div></div>
    <span class="wb-sep"></span>
    <div class="wb-sprint" data-k="sprint">
      <div class="wb-sprint-lbl"><span data-k="slbl">⚡ Frappe</span><span data-k="spct">0%</span></div>
      <div class="wb-sbar"><div data-k="sbar"></div></div>
      <div class="wb-heat" data-k="heatw"><div data-k="heat"></div></div>
    </div>
  </div>`;
  overlay.appendChild(hud);
  const q = (k: string) => hud.querySelector(`[data-k="${k}"]`) as HTMLElement;
  const ui = {
    wave: q('wave'), w: q('w'), opt: q('opt'), pbar: q('pbar'), rpm: q('rpm'), state: q('state'),
    hp: q('hp'), coins: q('coins'), score: q('score'), nexts: q('nexts'), cbar: q('cbar'),
    sprint: q('sprint'), slbl: q('slbl'), spct: q('spct'), sbar: q('sbar'),
    heatw: q('heatw'), heat: q('heat'), sm: q('s-mortar'), sc: q('s-cannon'), st: q('s-tesla'),
  };
  const toast = createToaster(overlay, 'wb-toast');

  let overclockTimer = 0;
  let sprintGrace = 0;
  let surgeCd = 0;
  let emaPower = 0;
  let readyNotified = false;
  overMeter = 55;

  const reset = () => {
    for (const e of enemies) disposeObj(e.mesh);
    for (const t of towers) disposeObj(t.group);
    for (const s of shots) disposeObj(s.mesh);
    for (const f of fx) disposeObj(f.obj);
    enemies = []; towers = []; shots = []; fx = [];
    wave = 0; waveTime = 0; prep = WAVE_PREP_SEC; spawnQueue = []; fortressHp = FORTRESS_MAX_HP; coins = STARTING_COINS;
    score = 0; kills = 0; overMeter = 55; heat = 0; cooling = 0; choiceT = 0; over = false;
    overclockTimer = 0; sprintGrace = 0; surgeCd = 0; emaPower = 0; readyNotified = false;
    endEl?.remove(); endEl = null;
    toast('🏰 Pédale + sprinte pour foudroyer !', '', 2400);
  };

  const endGame = (victory: boolean) => {
    over = true;
    bridge.reportScore(score, { vagues: wave, ennemis: kills });
    bridge.setGrade(0, 0);
    endEl = document.createElement('div');
    endEl.className = 'wb-pill wb-end';
    endEl.innerHTML = `<h2>${victory ? '🏆 Bastion sauvé !' : '💥 Le bastion est tombé'}</h2>
      <p>Vagues : <b>${victory ? wave : wave - 1}</b> · Ennemis : <b>${kills}</b></p><p>Score : <b>${score}</b></p>
      <button type="button">Nouvelle défense</button>`;
    endEl.querySelector('button')?.addEventListener('click', reset);
    overlay.appendChild(endEl);
  };

  toast('🏰 Pédale + sprinte pour foudroyer !', '', 2400);

  camera.position.set(0, 26, 33);
  camera.lookAt(0, -0.5, -1);

  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();

  stage.start((dt, time) => {
    const t = bridge.getTelemetry();
    const r = t.ftpRatio;
    if (emaPower === 0) emaPower = t.fastPower;
    emaPower = damp(emaPower, t.fastPower, 0.45, dt);

    // ---- Power economy ----
    overclockTimer = Math.max(0, overclockTimer - dt);
    sprintGrace = Math.max(0, sprintGrace - dt);
    surgeCd = Math.max(0, surgeCd - dt);
    if (cooling > 0) {
      cooling -= dt;
      zoneState = 'cooling';
      efficiency = 0.25;
      heat = Math.max(0, heat - dt * 22);
    } else {
      efficiency = t.fastPower < BROWNOUT_WATTS ? 0.1 : effFor(r);
      zoneState = t.fastPower < BROWNOUT_WATTS ? 'brownout' : r < 0.65 ? 'low' : r <= 1.05 ? 'optimal' : r <= 1.25 ? 'tempo' : 'overcharge';
      // Short sprints get a grace window; only *sustained* camping above 128% FTP overheats
      if (r > 1.28 && sprintGrace <= 0) heat += dt * (r - 1.28) * 42 + dt * 4;
      else heat = Math.max(0, heat - dt * 11);
      if (heat >= 100 && !over) {
        cooling = 4.5;
        heat = 100;
        toast('🥵 Surchauffe ! Relâche 4 s', 'cool');
        bridge.audio.playImpact();
      }
    }
    if (!over) coins += efficiency * 4.2 * dt;

    // Arcane Strike charges ~3× faster (and 1.5× faster when enemies pass halfway)
    const enemyDanger = enemies.some((e) => e.seg >= 4);
    if (!over && r >= 0.65 && cooling <= 0) {
      const baseRate = r >= 0.9 ? 9.0 : 5.5;
      overMeter = Math.min(100, overMeter + dt * baseRate * (enemyDanger ? 1.5 : 1.0));
      if (overMeter >= 100 && !readyNotified) {
        readyNotified = true;
        toast('⚡ Frappe prête — SPRINT !', 'good', 2200);
      }
    }
    const rawSpike = t.rawPower - emaPower >= 60 && t.rawPower >= 140;
    const fastSpike = t.fastPower - emaPower >= 38 && t.fastPower >= 130;
    const surgeEdge = ((t.isSurging && !prevSurge) || rawSpike || fastSpike) && surgeCd <= 0;
    prevSurge = t.isSurging;
    if (!over && surgeEdge) {
      surgeCd = 1.4;
      sprintGrace = 3.2; // Never punish a punchy sprint with coil heat
      if (overMeter >= 100) {
        overMeter = 0;
        readyNotified = false;
        overclockTimer = 4.0;
        toast('⚡ FRAPPE ARCANIQUE ! +Overclock', 'good', 2200);
        bridge.audio.playBoost();
        for (const e of enemies) {
          if (!e.alive) continue;
          addArc(new THREE.Vector3(0, 6.5, -8.6), e.mesh.position.clone().setY(e.mesh.position.y + 0.8));
          damage(e, 180 + wave * 15, true);
        }
        addRing(new THREE.Vector3(0, 0, -2), 0x7fe8ff, 20);
      } else {
        // Mini-burst even before 100%: encourages frequent interval sprints!
        overMeter = Math.min(100, overMeter + 20);
        overclockTimer = Math.max(overclockTimer, 2.5);
        addRing(new THREE.Vector3(0, 2.7, -8.6), 0x7fe8ff, 7);
        bridge.audio.playPowerup();
        toast('⚡ Surplus éclair ! +20% Frappe', '', 2000);
      }
    }

    // ---- Auto build ----
    const act = nextAction(t.cadence);
    if (!over && act && coins >= act.cost) {
      choiceT += dt;
      if (choiceT >= AUTO_CHOICE_DURATION_SEC) {
        choiceT = 0;
        const fresh = nextAction(t.cadence);
        if (fresh && coins >= fresh.cost) {
          coins -= fresh.cost;
          if (fresh.kind === 'build') {
            placeTower(fresh.type, fresh.padId);
            toast(`🔨 ${TOWER_SPECS[fresh.type].label} construite`, '', 1400);
          } else {
            const tw = towers.find((x) => x.padId === fresh.padId);
            if (tw) upgradeTower(tw);
            toast(`⬆ ${TOWER_SPECS[fresh.type].label} niveau ${(tw?.level ?? 0) + 1}`, '', 1400);
          }
        }
      }
    } else choiceT = 0;

    // ---- Waves ----
    if (!over) {
      if (prep > 0) {
        prep -= dt;
        if (prep <= 0) startWave();
      } else {
        waveTime += dt;
        while (spawnQueue.length && spawnQueue[0].at <= waveTime) {
          const s = spawnQueue.shift()!;
          spawnEnemy(s.type, s.lane);
        }
        if (spawnQueue.length === 0 && enemies.every((e) => !e.alive)) {
          const def = buildWaveDefinition(wave);
          coins += def.bonusCoins;
          score += 100 * wave;
          if (wave >= TOTAL_CAMPAIGN_WAVES) endGame(true);
          else {
            prep = WAVE_PREP_SEC + 3;
            toast(`✅ Vague ${wave} repoussée · +${def.bonusCoins} 🪙`, 'good');
            bridge.audio.playLevelUp();
          }
        }
      }
      const grade = prep > 0 ? 1 : buildWaveDefinition(Math.max(1, wave)).isBoss ? 4.5 : 2.5 + Math.min(1.5, wave * 0.1);
      bridge.setGrade(grade, 0);
    }

    // ---- Enemies move ----
    for (const e of enemies) {
      if (!e.alive) continue;
      const spec = ENEMY_SPECS[e.type];
      e.slow = Math.max(0, e.slow - dt);
      let move = spec.speed * (e.slow > 0 ? 0.58 : 1) * dt;
      while (move > 0 && e.seg < e.path.length - 1) {
        const a = e.path[e.seg];
        const b = e.path[e.seg + 1];
        tmp.set(a.x, a.y, a.z);
        tmp2.set(b.x, b.y, b.z);
        const len = tmp.distanceTo(tmp2);
        const remain = (1 - e.t) * len;
        if (move < remain) {
          e.t += move / len;
          move = 0;
        } else {
          move -= remain;
          e.seg += 1;
          e.t = 0;
        }
      }
      if (e.seg >= e.path.length - 1) {
        e.alive = false;
        fortressHp -= spec.fortressDamage;
        addFlash(e.mesh.position, 0xff4a2a, 1.5);
        disposeObj(e.mesh);
        bridge.audio.playImpact();
        if (fortressHp <= 0 && !over) endGame(false);
        continue;
      }
      const a = e.path[e.seg];
      const b = e.path[e.seg + 1];
      tmp.set(a.x, a.y, a.z);
      tmp2.set(b.x, b.y, b.z);
      e.mesh.position.lerpVectors(tmp, tmp2, e.t);
      e.mesh.lookAt(tmp2.x, e.mesh.position.y, tmp2.z);
      const step = time * spec.speed * 4;
      e.legs.forEach((l, i) => {
        l.rotation.x = Math.sin(step + i * Math.PI) * 0.6;
      });
      e.bar.scale.x = Math.max(0.01, e.hp / e.maxHp);
      e.bar.quaternion.copy(camera.quaternion);
      (e.bar.material as THREE.MeshBasicMaterial).color.setHSL(0.33 * (e.hp / e.maxHp), 0.9, 0.55);
    }
    enemies = enemies.filter((e) => e.alive);

    // ---- Towers fire ----
    const fireMult = efficiency * (overclockTimer > 0 ? 1.55 : 1.0);
    for (const tw of towers) {
      const spec = TOWER_SPECS[tw.type];
      tw.cd -= dt * fireMult;
      const range = spec.range * (1 + tw.level * 0.12);
      let target: Enemy | null = null;
      let best = Infinity;
      for (const e of enemies) {
        const d = e.mesh.position.distanceTo(tw.group.position);
        // prefer the one furthest along the path inside range
        const prog = -(e.seg + e.t);
        if (d <= range && prog < best) {
          best = prog;
          target = e;
        }
      }
      if (target) {
        tw.head.lookAt(target.mesh.position.x, tw.head.getWorldPosition(tmp).y, target.mesh.position.z);
        if (tw.cd <= 0) {
          tw.cd = 1 / spec.fireRate;
          const dmg = spec.damage * (1 + tw.level * 0.55);
          const from = tw.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.6, 0));
          if (tw.type === 'tesla') {
            let prev = from;
            let cur: Enemy | null = target;
            const hit = new Set<Enemy>();
            for (let c = 0; c <= spec.chainCount + tw.level && cur; c++) {
              const to = cur.mesh.position.clone().setY(cur.mesh.position.y + 0.7);
              addArc(prev, to);
              damage(cur, dmg * Math.pow(0.75, c), true);
              hit.add(cur);
              prev = to;
              let nx: Enemy | null = null;
              let nd = 3.5;
              for (const e of enemies) {
                if (!e.alive || hit.has(e)) continue;
                const d = e.mesh.position.distanceTo(to);
                if (d < nd) {
                  nd = d;
                  nx = e;
                }
              }
              cur = nx;
            }
            bridge.audio.playPaddleBounce(false);
          } else {
            const ball = new THREE.Mesh(
              new THREE.SphereGeometry(tw.type === 'mortar' ? 0.28 : 0.2, 10, 8),
              tw.type === 'mortar' ? iceMat : darkMetal,
            );
            ball.position.copy(from);
            scene.add(ball);
            shots.push({
              mesh: ball, from, to: target.mesh.position.clone(), target, t: 0,
              dur: tw.type === 'mortar' ? 1.0 : 0.45, arc: tw.type === 'mortar' ? 5 : 1.2, type: tw.type, damage: dmg,
            });
          }
        }
      }
    }

    // ---- Projectiles ----
    for (const s of shots) {
      s.t += dt / s.dur;
      if (s.target?.alive) s.to.copy(s.target.mesh.position);
      const k = Math.min(1, s.t);
      s.mesh.position.lerpVectors(s.from, s.to, k);
      s.mesh.position.y += Math.sin(k * Math.PI) * s.arc;
      if (s.t >= 1) {
        const spec = TOWER_SPECS[s.type];
        if (spec.splashRadius > 0) {
          for (const e of enemies) {
            if (e.mesh.position.distanceTo(s.to) <= spec.splashRadius) {
              damage(e, s.damage, false);
              if (spec.slowDuration > 0) e.slow = spec.slowDuration;
            }
          }
        } else if (s.target) damage(s.target, s.damage, false);
        if (s.type === 'mortar') addRing(s.to, 0x9fdcff, spec.splashRadius * 1.4);
        else addFlash(s.to, 0xffa040, 0.5);
        disposeObj(s.mesh);
      }
    }
    shots = shots.filter((s) => s.t < 1);

    // ---- FX ----
    for (const f of fx) {
      f.life -= dt;
      const k = 1 - f.life / f.max;
      const mat = (f.obj as THREE.Mesh).material as THREE.Material & { opacity: number };
      mat.opacity = Math.max(0, 1 - k);
      if (f.kind === 'ring') f.obj.scale.setScalar(0.5 + k * (f.obj.userData.r as number));
      if (f.kind === 'flash') f.obj.scale.setScalar(1 + k * 1.5);
      if (f.life <= 0) {
        mat.dispose();
        disposeObj(f.obj);
      }
    }
    fx = fx.filter((f) => f.life > 0);

    // ---- Ambient animation ----
    const spin = 0.4 + efficiency * 2.4;
    wheel.rotation.z += dt * spin;
    spokes.rotation.z += dt * spin;
    crystal.rotation.y += dt * (0.6 + efficiency);
    crystalMat.emissiveIntensity = damp(crystalMat.emissiveIntensity, 0.6 + efficiency * 1.1 + (overMeter >= 100 ? Math.sin(time * 8) * 0.4 : 0), 4, dt);
    genLight.intensity = 2 + efficiency * 5;
    coils.forEach((c, i) => {
      c.rotation.z += dt * (1 + i) * efficiency;
      c.position.y = 1.4 + i * 0.5 + Math.sin(time * 2 + i) * 0.08;
    });
    coilMat.emissiveIntensity = cooling > 0 ? 0.3 : 0.9 + efficiency * 0.6;
    for (const m of mills) m.rotation.z += dt * 0.8;
    for (const c of clouds) {
      c.position.x += dt * 1.2;
      if (c.position.x > 70) c.position.x = -70;
    }
    // Responsive camera: true FOV framing so the entire island fits BOTH portrait & landscape
    const aspect = camera.aspect || 1;
    const isPortrait = aspect < 1.0;
    const halfTanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const halfTanH = halfTanV * aspect;
    // Ensure island width (±20.5) AND height/depth (±14.5) fit comfortably inside the safe frame
    const distForWidth = 20.5 / Math.max(0.14, halfTanH);
    const distForHeight = 15.5 / halfTanV;
    const targetDist = Math.max(distForWidth, distForHeight) * 1.04;
    const pitchRad = isPortrait ? 0.88 : 0.68;
    const camZ = Math.cos(pitchRad) * targetDist;
    const camY = Math.sin(pitchRad) * targetDist;
    camera.position.x = Math.sin(time * 0.08) * (isPortrait ? 0.8 : 2.2);
    camera.position.y = damp(camera.position.y, camY, 6, dt);
    camera.position.z = damp(camera.position.z, camZ, 6, dt);
    camera.lookAt(0, isPortrait ? 0.5 : -0.4, -1.2);

    // ---- HUD (2 slim pills) ----
    hudT -= dt;
    if (hudT <= 0) {
      hudT = 0.1;
      ui.wave.textContent = String(Math.max(1, wave));
      ui.w.textContent = String(Math.round(t.fastPower));
      ui.rpm.textContent = String(Math.round(t.cadence));
      ui.pbar.style.width = `${clamp((r / 1.5) * 100, 0, 100)}%`;
      ui.opt.style.left = `${(0.65 / 1.5) * 100}%`;
      ui.opt.style.width = `${((1.28 - 0.65) / 1.5) * 100}%`;
      const labels: Record<PowerZoneState, string> = {
        brownout: 'Panne', low: 'Doux', optimal: 'Opti', tempo: 'Tempo', overcharge: 'Max', cooling: 'Chaud',
      };
      ui.state.className = `wb-state ${zoneState}`;
      ui.state.textContent = labels[zoneState];
      ui.hp.textContent = String(Math.max(0, fortressHp));
      ui.coins.textContent = String(Math.floor(coins));
      ui.score.textContent = String(score);

      const dt2 = desiredType(t.cadence);
      ui.sm.classList.toggle('on', dt2 === 'mortar');
      ui.sc.classList.toggle('on', dt2 === 'cannon');
      ui.st.classList.toggle('on', dt2 === 'tesla');
      if (act) {
        ui.nexts.textContent = `${TOWER_SPECS[act.type].shortLabel} ${Math.floor(Math.min(coins, act.cost))}/${act.cost}`;
        ui.cbar.style.width = `${clamp((coins / act.cost) * 100, 0, 100)}%`;
      } else {
        ui.nexts.textContent = 'Max';
        ui.cbar.style.width = '100%';
      }

      const pct = Math.round(overMeter);
      const isReady = pct >= 100;
      ui.sprint.classList.toggle('ready', isReady);
      ui.sprint.classList.toggle('overclock', overclockTimer > 0 && !isReady);
      ui.slbl.textContent = isReady ? '⚡ SPRINT !' : overclockTimer > 0 ? '⚡ BOOST' : '⚡ Frappe';
      ui.spct.textContent = isReady ? 'PRÊT' : overclockTimer > 0 ? `${overclockTimer.toFixed(1)}s` : `${pct}%`;
      ui.sbar.style.width = `${overclockTimer > 0 && !isReady ? 100 : pct}%`;
      ui.heatw.classList.toggle('on', heat > 10);
      ui.heat.style.width = `${clamp(heat, 0, 100)}%`;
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
