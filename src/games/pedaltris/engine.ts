import * as THREE from 'three';
import type { GameBridge, MountedGame } from '../../core/types';
import { clamp, createStage, createToaster, damp, injectStyle } from '../shared/stage';
import {
  BOARD_COLS,
  BOARD_ROWS,
  CADENCE_HYSTERESIS,
  CADENCE_SLOT_A_MAX,
  CADENCE_SLOT_B_MAX,
  CELL_SIZE,
  CLEAR_ANIMATION_SEC,
  CRYSTAL_PALETTE,
  FLOW_CHARGE_RATE,
  FLOW_DECAY_RATE,
  FLOW_FTP_MAX,
  FLOW_FTP_MIN,
  LINE_CLEAR_SCORES,
  LOCK_DELAY_SEC,
  MAX_FLOW_MULTIPLIER,
  SMART_SLOT_LABELS,
  SURGE_COOLDOWN_SEC,
  SURGE_WATT_DELTA,
  type SmartSlotIndex,
  type TetrominoType,
} from './constants';
import {
  PieceBagQueue,
  computeSmartPlacements,
  createEmptyBoard,
  findCompletedRows,
  getPieceCells,
  getSpawnOrigin,
  getStackHeight,
  isBoardEmpty,
  lockPieceToBoard,
  performCosmicResetWave,
  removeRowsFromBoard,
  type ActivePiece,
  type SmartPlacement,
} from './logic';

const CSS = `
.pt-panel{position:absolute;background:linear-gradient(160deg,rgba(22,14,48,.8),rgba(10,8,28,.74));
 backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(110,242,255,.45);
 border-radius:14px;color:#f4f8ff;box-shadow:0 8px 24px rgba(0,0,0,.45),0 0 18px rgba(80,220,255,.12);padding:10px 14px}
.pt-left{left:16px;top:68px;min-width:176px}
.pt-w{font-size:38px;font-weight:800;line-height:1;color:#7bf4ff;text-shadow:0 0 14px rgba(0,229,255,.65)}
.pt-w small{font-size:15px;opacity:.8;margin-left:3px}
.pt-sub{font-size:13px;font-weight:700;opacity:.9;margin-top:6px;display:flex;gap:10px}
.pt-flow{margin-top:10px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;opacity:.9}
.pt-fbar{height:9px;border-radius:6px;background:rgba(255,255,255,.12);overflow:hidden;margin-top:4px}
.pt-fbar>div{height:100%;width:0;border-radius:6px;background:linear-gradient(90deg,#00e5ff,#b44cff,#ff4db8);transition:width .15s}
.pt-fmult{font-size:20px;font-weight:900;color:#ffcf5c;margin-top:4px}
.pt-right{right:16px;top:68px;min-width:166px;text-align:right}
.pt-sc{font-size:30px;font-weight:900;color:#ffd866;text-shadow:0 0 12px rgba(255,200,80,.5)}
.pt-stat{font-size:12px;opacity:.9;margin-top:3px;letter-spacing:.05em}
.pt-next{display:inline-flex;align-items:center;gap:8px;margin-top:8px;padding:6px 10px;border-radius:10px;
 background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.15);font-size:12px;font-weight:800}
.pt-next-dot{width:14px;height:14px;border-radius:4px;display:inline-block}
.pt-bottom{left:50%;bottom:102px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;padding:8px 14px;white-space:nowrap}
.pt-slot{padding:6px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.22);font-size:12px;font-weight:800;opacity:.62;transition:all .18s}
.pt-slot b{font-size:15px;margin-right:4px}
.pt-slot.on{opacity:1;border-color:#00f0ff;background:rgba(0,220,255,.22);box-shadow:0 0 14px rgba(0,240,255,.55)}
.pt-drop{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#ff8ae2;font-weight:800;margin-left:6px}
.pt-toast{font-size:24px;font-weight:900;padding:8px 18px;border-radius:14px;background:rgba(16,10,40,.82);
 border:1px solid rgba(110,242,255,.6);color:#7bf4ff;text-shadow:0 0 12px rgba(0,229,255,.7);
 animation:ptPop 1.5s ease-out forwards;white-space:nowrap}
.pt-toast.gold{color:#ffd866;border-color:rgba(255,216,102,.65)}
.pt-toast.pink{color:#ff72d6;border-color:rgba(255,114,214,.65)}
@keyframes ptPop{0%{transform:scale(.6);opacity:0}14%{transform:scale(1.08);opacity:1}80%{opacity:1}100%{opacity:0;transform:translateY(-14px)}}
.pt-end{left:50%;top:50%;transform:translate(-50%,-50%);text-align:center;padding:24px 34px;pointer-events:auto}
.pt-end h2{margin:0 0 8px;color:#ffd866;font-size:28px}.pt-end button{margin-top:14px;padding:10px 22px;border:0;border-radius:12px;background:#b44cff;color:#fff;font-weight:800;cursor:pointer}
@media (max-width:720px){.pt-left,.pt-right{min-width:130px;padding:8px 10px}.pt-w{font-size:28px}}
`;

interface ShockRing {
  mesh: THREE.Mesh;
  life: number;
  max: number;
}

export function mountPedalTris(container: HTMLElement, bridge: GameBridge): MountedGame {
  const releaseStyle = injectStyle('pedaltris-hud', CSS);
  const stage = createStage(container, bridge, {
    fov: 45,
    near: 0.5,
    far: 320,
    exposure: 0.98,
    bloom: { strength: 0.48, radius: 0.42, threshold: 0.84 },
  });
  const { scene, camera, overlay } = stage;

  // Synthwave cosmic backdrop
  scene.background = new THREE.Color(0x0b0720);
  scene.fog = new THREE.FogExp2(0x130a32, 0.012);
  scene.add(new THREE.HemisphereLight(0x88b4ff, 0x3b185f, 1.0));
  const keyLight = new THREE.DirectionalLight(0xcdeeff, 1.6);
  keyLight.position.set(10, 22, 18);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0xff4db8, 1.1);
  rimLight.position.set(-14, 10, -12);
  scene.add(rimLight);

  // Retro synthwave horizon sun + floor grid
  const sunGeo = new THREE.CircleGeometry(18, 40);
  const sunMat = new THREE.ShaderMaterial({
    uniforms: {},
    transparent: true,
    depthWrite: false,
    fog: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader:
      'varying vec2 vUv; void main(){ float y = vUv.y; vec3 c = mix(vec3(1.0,0.16,0.55), vec3(1.0,0.82,0.22), y); float stripe = step(0.18, fract(y*11.0)) + step(0.48, y); float a = clamp(stripe,0.0,1.0)*0.75; gl_FragColor = vec4(c, a); }',
  });
  const sunMesh = new THREE.Mesh(sunGeo, sunMat);
  sunMesh.position.set(0, 12, -62);
  scene.add(sunMesh);

  const gridHelper = new THREE.GridHelper(120, 48, 0xff4db8, 0x321c7a);
  gridHelper.position.y = -2.2;
  scene.add(gridHelper);

  // Floating stars
  const starGeo = new THREE.BufferGeometry();
  const starCount = 420;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (Math.random() - 0.5) * 110;
    starPos[i * 3 + 1] = Math.random() * 55 - 4;
    starPos[i * 3 + 2] = -20 - Math.random() * 75;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xcce8ff, size: 0.35, transparent: true, opacity: 0.8 }));
  scene.add(stars);

  // ---------- Glowing glass-framed 3D Tetris well ----------
  const halfW = (BOARD_COLS * CELL_SIZE) / 2;
  const boardH = BOARD_ROWS * CELL_SIZE;
  const cellToWorld = (col: number, row: number): THREE.Vector3 =>
    new THREE.Vector3((col - BOARD_COLS / 2 + 0.5) * CELL_SIZE, (row + 0.5) * CELL_SIZE, 0);

  const frameGroup = new THREE.Group();
  scene.add(frameGroup);
  const railMat = new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x00b8d4, emissiveIntensity: 1.0, metalness: 0.6, roughness: 0.25 });
  const sideGeo = new THREE.BoxGeometry(0.24, boardH + 0.4, 1.35);
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(sideGeo, railMat);
    rail.position.set(s * (halfW + 0.16), boardH / 2, 0);
    frameGroup.add(rail);
  }
  const baseRail = new THREE.Mesh(new THREE.BoxGeometry(BOARD_COLS + 0.6, 0.34, 1.5), railMat);
  baseRail.position.set(0, -0.17, 0);
  frameGroup.add(baseRail);

  const backPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(BOARD_COLS, boardH),
    new THREE.MeshStandardMaterial({ color: 0x0d1030, roughness: 0.85, metalness: 0.2, transparent: true, opacity: 0.72 }),
  );
  backPlate.position.set(0, boardH / 2, -0.58);
  frameGroup.add(backPlate);

  // Subtle internal well grid lines
  const linePts: THREE.Vector3[] = [];
  for (let c = 1; c < BOARD_COLS; c++) {
    const x = -halfW + c * CELL_SIZE;
    linePts.push(new THREE.Vector3(x, 0, -0.55), new THREE.Vector3(x, boardH, -0.55));
  }
  for (let r = 1; r < BOARD_ROWS; r++) {
    const y = r * CELL_SIZE;
    linePts.push(new THREE.Vector3(-halfW, y, -0.55), new THREE.Vector3(halfW, y, -0.55));
  }
  const wellGrid = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(linePts),
    new THREE.LineBasicMaterial({ color: 0x3b4ba8, transparent: true, opacity: 0.35 }),
  );
  frameGroup.add(wellGrid);

  // Crystal materials per tetromino
  const blockGeo = new THREE.BoxGeometry(CELL_SIZE * 0.92, CELL_SIZE * 0.92, CELL_SIZE * 0.92);
  const blockMats: Record<TetrominoType, THREE.MeshStandardMaterial> = {} as Record<TetrominoType, THREE.MeshStandardMaterial>;
  const ghostMats: Record<TetrominoType, THREE.MeshBasicMaterial> = {} as Record<TetrominoType, THREE.MeshBasicMaterial>;
  (Object.keys(CRYSTAL_PALETTE) as TetrominoType[]).forEach((k) => {
    const p = CRYSTAL_PALETTE[k];
    blockMats[k] = new THREE.MeshStandardMaterial({
      color: p.hex,
      emissive: p.coreHex,
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.35,
    });
    ghostMats[k] = new THREE.MeshBasicMaterial({ color: p.hex, transparent: true, opacity: 0.2, wireframe: true });
  });
  const selectedGhostMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, wireframe: false });
  const clearFlashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const boardGroup = new THREE.Group();
  const activeGroup = new THREE.Group();
  const ghostGroup = new THREE.Group();
  const fxGroup = new THREE.Group();
  scene.add(boardGroup, activeGroup, ghostGroup, fxGroup);

  // Reusable pools for board cells
  const boardMeshes: (THREE.Mesh | null)[][] = Array.from({ length: BOARD_ROWS }, () => Array(BOARD_COLS).fill(null));
  const activeMeshes: THREE.Mesh[] = Array.from({ length: 4 }, () => {
    const m = new THREE.Mesh(blockGeo, blockMats.I);
    activeGroup.add(m);
    return m;
  });
  const ghostMeshes: THREE.Mesh[] = Array.from({ length: 12 }, () => {
    const m = new THREE.Mesh(blockGeo, ghostMats.I);
    m.visible = false;
    ghostGroup.add(m);
    return m;
  });

  // ---------- HUD ----------
  const hud = document.createElement('div');
  hud.innerHTML = `
  <div class="pt-panel pt-left">
    <div class="pt-w"><span data-k="w">0</span><small>W</small></div>
    <div class="pt-sub"><span><b data-k="rpm">0</b> RPM</span><span><b data-k="ftp">0</b>% FTP</span></div>
    <div class="pt-flow">Flux Z2–Z3 (<span data-k="fwin">${Math.round(FLOW_FTP_MIN * 100)}–${Math.round(FLOW_FTP_MAX * 100)}%</span>)</div>
    <div class="pt-fbar"><div data-k="fbar"></div></div>
    <div class="pt-fmult">Multiplicateur ×<span data-k="fmult">1</span></div>
  </div>
  <div class="pt-panel pt-right">
    <div class="pt-sc" data-k="score">0</div>
    <div class="pt-stat">Lignes : <b data-k="lines">0</b> · Niv. <b data-k="lvl">1</b></div>
    <div class="pt-stat">Hauteur : <b data-k="h">0</b>/${BOARD_ROWS}</div>
    <div class="pt-next">Suivante : <span class="pt-next-dot" data-k="ndot"></span><b data-k="ntxt">—</b></div>
  </div>
  <div class="pt-panel pt-bottom">
    <span class="pt-slot" data-k="sa"><b>A</b> &lt;${CADENCE_SLOT_A_MAX} RPM</span>
    <span class="pt-slot" data-k="sb"><b>B</b> ${CADENCE_SLOT_A_MAX}–${CADENCE_SLOT_B_MAX}</span>
    <span class="pt-slot" data-k="sc"><b>C</b> ${CADENCE_SLOT_B_MAX}+ RPM</span>
    <span class="pt-drop">⚡ Sprint = Poser</span>
  </div>`;
  overlay.appendChild(hud);
  const q = (k: string) => hud.querySelector(`[data-k="${k}"]`) as HTMLElement;
  const ui = {
    w: q('w'), rpm: q('rpm'), ftp: q('ftp'), fbar: q('fbar'), fmult: q('fmult'),
    score: q('score'), lines: q('lines'), lvl: q('lvl'), h: q('h'),
    ndot: q('ndot'), ntxt: q('ntxt'), sa: q('sa'), sb: q('sb'), sc: q('sc'),
  };
  const toast = createToaster(overlay, 'pt-toast');

  // ---------- Game state ----------
  let grid = createEmptyBoard();
  const queue = new PieceBagQueue();
  let active: ActivePiece = { type: 'T', rotation: 0, col: 3, row: BOARD_ROWS - 3 };
  let smarts: SmartPlacement[] = [];
  let selectedSlot: SmartSlotIndex = 1;
  let score = 0;
  let lines = 0;
  let level = 1;
  let flowProgress = 0; // 0..1 within current tier
  let flowMult = 1;
  let fallAccum = 0;
  let lockTimer = 0;
  let clearingRows: number[] = [];
  let clearTimer = 0;
  let resetsUsed = 0;
  let emaPower = 0;
  let surgeCd = 0;
  let prevSurge = false;
  let over = false;
  let endEl: HTMLDivElement | null = null;
  let hudT = 0;
  const shocks: ShockRing[] = [];

  const syncBoardMeshes = () => {
    for (let r = 0; r < BOARD_ROWS; r++) {
      for (let c = 0; c < BOARD_COLS; c++) {
        const cell = grid[r][c];
        const existing = boardMeshes[r][c];
        if (cell === null) {
          if (existing) {
            boardGroup.remove(existing);
            boardMeshes[r][c] = null;
          }
        } else if (!existing) {
          const m = new THREE.Mesh(blockGeo, blockMats[cell]);
          m.position.copy(cellToWorld(c, r));
          boardGroup.add(m);
          boardMeshes[r][c] = m;
        } else {
          existing.material = clearingRows.includes(r) ? clearFlashMat : blockMats[cell];
          existing.position.copy(cellToWorld(c, r));
        }
      }
    }
  };

  const spawnShock = (y: number, color: number, size: number) => {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.75, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    m.position.set(0, y, 0.8);
    m.userData.size = size;
    fxGroup.add(m);
    shocks.push({ mesh: m, life: 0.5, max: 0.5 });
  };

  const spawnNext = () => {
    const type = queue.pop();
    const origin = getSpawnOrigin(type);
    active = { type, rotation: 0, col: origin.col, row: origin.row };
    smarts = computeSmartPlacements(grid, type, active.row);
    fallAccum = 0;
    lockTimer = 0;
    const h = getStackHeight(grid);
    if (h >= BOARD_ROWS - 1) {
      if (resetsUsed < 2) {
        resetsUsed += 1;
        const { clearedCells } = performCosmicResetWave(grid);
        syncBoardMeshes();
        spawnShock(boardH * 0.5, 0xff4db8, 16);
        toast(`✨ Reset Cosmique ! (${clearedCells.length} blocs)`, 'pink', 2000);
        bridge.audio.playLevelUp();
        smarts = computeSmartPlacements(grid, type, active.row);
      } else {
        over = true;
        bridge.reportScore(score, { lignes: lines, niveau: level, flux: flowMult });
        bridge.setGrade(0, 0);
        endEl = document.createElement('div');
        endEl.className = 'pt-panel pt-end';
        endEl.innerHTML = `<h2>🌟 Puits saturé !</h2><p>Score : <b>${score.toLocaleString('fr-FR')}</b> · <b>${lines}</b> ligne(s)</p>
          <p>Niveau ${level} · Flux max ×${flowMult}</p><button type="button">Nouvelle partie</button>`;
        endEl.querySelector('button')?.addEventListener('click', reset);
        overlay.appendChild(endEl);
      }
    }
  };

  const pickSlotByCadence = (cad: number): SmartSlotIndex => {
    if (selectedSlot === 0 && cad <= CADENCE_SLOT_A_MAX + CADENCE_HYSTERESIS) return 0;
    if (selectedSlot === 2 && cad >= CADENCE_SLOT_B_MAX - CADENCE_HYSTERESIS) return 2;
    if (cad < CADENCE_SLOT_A_MAX) return 0;
    if (cad > CADENCE_SLOT_B_MAX) return 2;
    return 1;
  };

  const lockActive = (hardDrop: boolean) => {
    const slot = smarts[Math.min(selectedSlot, Math.max(0, smarts.length - 1))];
    if (slot) {
      active.col = slot.col;
      active.rotation = slot.rotation;
      active.row = slot.landingRow;
    }
    lockPieceToBoard(grid, active);
    if (hardDrop) {
      const p = cellToWorld(active.col + 1.5, active.row);
      spawnShock(p.y, CRYSTAL_PALETTE[active.type].hex, 7);
      score += 12 * flowMult;
      bridge.audio.playPaddleBounce(true);
    } else {
      bridge.audio.playBrickHit(1, false);
    }
    const full = findCompletedRows(grid);
    if (full.length > 0) {
      clearingRows = full;
      clearTimer = CLEAR_ANIMATION_SEC;
      syncBoardMeshes();
    } else {
      syncBoardMeshes();
      spawnNext();
    }
  };

  const reset = () => {
    for (let r = 0; r < BOARD_ROWS; r++) {
      for (let c = 0; c < BOARD_COLS; c++) {
        const m = boardMeshes[r][c];
        if (m) boardGroup.remove(m);
        boardMeshes[r][c] = null;
      }
    }
    grid = createEmptyBoard();
    queue.reset();
    score = 0;
    lines = 0;
    level = 1;
    flowProgress = 0;
    flowMult = 1;
    clearingRows = [];
    clearTimer = 0;
    resetsUsed = 0;
    over = false;
    endEl?.remove();
    endEl = null;
    spawnNext();
    toast('💎 Pédale en Z2–Z3 pour charger le Flux !', '', 2200);
  };

  spawnNext();
  toast('💎 Pédale en Z2–Z3 pour charger le Flux !', '', 2200);

  camera.position.set(0, boardH * 0.48, 29);
  camera.lookAt(0, boardH * 0.47, 0);

  stage.start((dt, time) => {
    const t = bridge.getTelemetry();
    const r = t.ftpRatio;
    if (emaPower === 0) emaPower = t.fastPower;
    emaPower = damp(emaPower, t.fastPower, 0.35, dt);

    // Selected smart slot from cadence
    selectedSlot = pickSlotByCadence(t.cadence);
    const chosen = smarts[Math.min(selectedSlot, Math.max(0, smarts.length - 1))];

    // Flow multiplier: steady Z2-Z3 charges, brute force decays!
    if (!over) {
      if (r >= FLOW_FTP_MIN && r <= FLOW_FTP_MAX) {
        flowProgress += FLOW_CHARGE_RATE * dt;
        if (flowProgress >= 1) {
          flowProgress = 0;
          if (flowMult < MAX_FLOW_MULTIPLIER) {
            flowMult += 1;
            toast(`🌊 Flux ×${flowMult} !`, 'gold', 1200);
            bridge.audio.playPowerup();
          }
        }
      } else {
        flowProgress -= FLOW_DECAY_RATE * dt * (r > FLOW_FTP_MAX ? 1.8 : 1.0);
        if (flowProgress < 0) {
          if (flowMult > 1) {
            flowMult -= 1;
            flowProgress = 0.7;
          } else flowProgress = 0;
        }
      }
      bridge.setGrade(r > FLOW_FTP_MAX ? 2.5 : 1.0, 0);
    }

    // Handle active line clear animation
    if (clearTimer > 0) {
      clearTimer -= dt;
      if (clearTimer <= 0) {
        const count = clearingRows.length;
        const avgRow = clearingRows.reduce((a, b) => a + b, 0) / count;
        removeRowsFromBoard(grid, clearingRows);
        clearingRows = [];
        lines += count;
        level = 1 + Math.floor(lines / 8);
        const pts = (LINE_CLEAR_SCORES[Math.min(4, count)] ?? 800) * flowMult;
        score += pts + (isBoardEmpty(grid) ? 1000 * flowMult : 0);
        spawnShock((avgRow + 0.5) * CELL_SIZE, count >= 4 ? 0xff4db8 : 0x00f0ff, 10 + count * 3);
        toast(count >= 4 ? `💥 TETRIS ! +${pts}` : `✨ ${count} ligne${count > 1 ? 's' : ''} · +${pts}`, count >= 4 ? 'pink' : 'gold', 1500);
        bridge.audio.playRing(count + 2);
        syncBoardMeshes();
        spawnNext();
      }
    } else if (!over && chosen) {
      // Smoothly glide active piece horizontally to chosen slot
      active.col = chosen.col;
      active.rotation = chosen.rotation;

      // Surge hard-drop
      surgeCd = Math.max(0, surgeCd - dt);
      const surgeEdge = (t.isSurging && !prevSurge) || t.fastPower - emaPower > SURGE_WATT_DELTA;
      prevSurge = t.isSurging;
      if (surgeEdge && surgeCd <= 0) {
        surgeCd = SURGE_COOLDOWN_SEC;
        lockActive(true);
      } else {
        // Gentle fall (easing off slows fall so you can think)
        const slowFactor = r < 0.45 ? 0.55 : r > 1.05 ? 1.5 : 1.0;
        const rowsPerSec = (1.1 + (level - 1) * 0.25) * slowFactor;
        fallAccum += dt * rowsPerSec;
        if (fallAccum >= 1) {
          fallAccum -= 1;
          if (active.row > chosen.landingRow) {
            active.row -= 1;
            lockTimer = 0;
          }
        }
        if (active.row <= chosen.landingRow) {
          active.row = chosen.landingRow;
          lockTimer += dt;
          if (lockTimer >= LOCK_DELAY_SEC) lockActive(false);
        }
      }
    }

    // Render active piece meshes
    const cells = getPieceCells(active.type, active.rotation, active.col, active.row);
    for (let i = 0; i < 4; i++) {
      const m = activeMeshes[i];
      const cell = cells[i];
      m.visible = !over && clearTimer <= 0 && cell.y < BOARD_ROWS;
      if (m.visible) {
        m.material = blockMats[active.type];
        m.position.copy(cellToWorld(cell.x, cell.y));
      }
    }

    // Render up to 3 ghost smart placements
    let gIdx = 0;
    for (let s = 0; s < smarts.length && gIdx < ghostMeshes.length; s++) {
      const sp = smarts[s];
      const isSelected = s === selectedSlot;
      for (const c of sp.cells) {
        const m = ghostMeshes[gIdx++];
        if (!m) break;
        m.visible = !over && clearTimer <= 0 && c.y < BOARD_ROWS;
        m.material = isSelected ? selectedGhostMat : ghostMats[active.type];
        m.position.copy(cellToWorld(c.x, c.y));
      }
    }
    while (gIdx < ghostMeshes.length) ghostMeshes[gIdx++].visible = false;

    // Shockwave FX
    for (let i = shocks.length - 1; i >= 0; i--) {
      const sh = shocks[i];
      sh.life -= dt;
      const k = 1 - sh.life / sh.max;
      sh.mesh.scale.setScalar(1 + k * (sh.mesh.userData.size as number));
      (sh.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - k);
      if (sh.life <= 0) {
        fxGroup.remove(sh.mesh);
        sh.mesh.geometry.dispose();
        (sh.mesh.material as THREE.Material).dispose();
        shocks.splice(i, 1);
      }
    }

    // Subtle camera drift + horizon pulse
    camera.position.x = Math.sin(time * 0.22) * 1.4;
    camera.lookAt(0, boardH * 0.47, 0);
    gridHelper.position.z = (time * 4) % 2.5;

    // HUD
    hudT -= dt;
    if (hudT <= 0) {
      hudT = 0.08;
      ui.w.textContent = String(Math.round(t.fastPower));
      ui.rpm.textContent = String(Math.round(t.cadence));
      ui.ftp.textContent = String(Math.round(r * 100));
      ui.fbar.style.width = `${clamp(flowProgress * 100, 0, 100)}%`;
      ui.fmult.textContent = String(flowMult);
      ui.score.textContent = score.toLocaleString('fr-FR');
      ui.lines.textContent = String(lines);
      ui.lvl.textContent = String(level);
      ui.h.textContent = String(getStackHeight(grid));
      const nxt = queue.peek(1)[0] ?? active.type;
      ui.ndot.style.background = `#${CRYSTAL_PALETTE[nxt].hex.toString(16).padStart(6, '0')}`;
      ui.ntxt.textContent = `${nxt} (${SMART_SLOT_LABELS[selectedSlot]})`;
      ui.sa.classList.toggle('on', selectedSlot === 0);
      ui.sb.classList.toggle('on', selectedSlot === 1);
      ui.sc.classList.toggle('on', selectedSlot === 2);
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
