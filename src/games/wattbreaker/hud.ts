import { FTP_MAX, FTP_MIN, MAX_SHIELDS, SMASH_CADENCE_THRESHOLD } from './constants';

export interface HudState {
  watts: number;
  cadence: number;
  ftpRatio: number;
  ftp: number;
  isSurging: boolean;
  smashReady: boolean;
  score: number;
  combo: number;
  stageNumber: number;
  stageName: string;
  shields: number;
  appliedGrade: number;
  wideTimer: number;
  fireballTimer: number;
  shieldTimer: number;
  relaunchTimer: number;
  gameOver: boolean;
  maxCombo: number;
  bricksBroken: number;
}

export interface HudController {
  update: (state: HudState) => void;
  showToast: (text: string, accentHex?: string) => void;
  dispose: () => void;
}

const SEGMENT_COUNT = 22;

const HUD_CSS = /* css */ `
.wb-hud {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 6;
  font-family: 'Outfit', system-ui, -apple-system, sans-serif;
  color: #e9f7ff;
  user-select: none;
  overflow: hidden;
}

.wb-top-bar {
  position: absolute;
  top: 56px;
  left: 20px;
  right: 20px;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: start;
  gap: 14px;
}

/* Center Telemetry Cockpit Strip — directly modeled after wattbreaker.jpg */
.wb-telemetry-deck {
  grid-column: 2;
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 9px 24px 10px;
  background: linear-gradient(180deg, rgba(10, 22, 42, 0.84) 0%, rgba(7, 15, 30, 0.72) 100%);
  border: 1px solid rgba(72, 232, 255, 0.36);
  border-top-color: rgba(112, 242, 255, 0.58);
  border-radius: 14px;
  backdrop-filter: blur(10px);
  box-shadow:
    0 10px 30px rgba(0, 0, 0, 0.45),
    inset 0 1px 0 rgba(160, 248, 255, 0.25),
    0 0 22px rgba(42, 225, 255, 0.14);
}

.wb-telemetry-deck.smash-active {
  border-color: rgba(255, 184, 64, 0.72);
  box-shadow:
    0 10px 30px rgba(0, 0, 0, 0.48),
    inset 0 1px 0 rgba(255, 224, 150, 0.35),
    0 0 26px rgba(255, 168, 42, 0.32);
}

.wb-power-block {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  min-width: 78px;
  line-height: 1.08;
}

.wb-watts {
  font-family: 'JetBrains Mono', monospace;
  font-size: 1.24rem;
  font-weight: 800;
  letter-spacing: 0.02em;
  color: #eefbff;
  text-shadow: 0 0 14px rgba(72, 235, 255, 0.65);
}

.wb-rpm {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.82rem;
  font-weight: 700;
  color: #9ed7f0;
  margin-top: 2px;
  transition: color 0.15s ease, text-shadow 0.15s ease;
}

.wb-rpm.smash {
  color: #ffc857;
  text-shadow: 0 0 12px rgba(255, 174, 42, 0.9);
}

.wb-rail-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.wb-rail-bar {
  position: relative;
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 5px 7px;
  background: rgba(5, 13, 28, 0.85);
  border: 1px solid rgba(90, 225, 255, 0.34);
  border-radius: 6px;
  box-shadow: inset 0 0 12px rgba(34, 212, 255, 0.18);
}

.wb-rail-bar::before,
.wb-rail-bar::after {
  content: '';
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  border-left: 4px solid transparent;
  border-right: 4px solid transparent;
}

.wb-rail-bar::before {
  top: -5px;
  border-top: 5px solid rgba(150, 240, 255, 0.85);
}

.wb-rail-bar::after {
  bottom: -5px;
  border-bottom: 5px solid rgba(150, 240, 255, 0.85);
}

.wb-rail-seg {
  width: 9px;
  height: 12px;
  border-radius: 2px;
  background: rgba(65, 165, 215, 0.18);
  transition: background 0.08s ease, box-shadow 0.08s ease;
}

.wb-rail-seg.lit-cyan {
  background: linear-gradient(180deg, #a6faff 0%, #30d8ff 100%);
  box-shadow: 0 0 8px rgba(48, 220, 255, 0.65);
}

.wb-rail-seg.lit-amber {
  background: linear-gradient(180deg, #ffe299 0%, #ff9b2e 100%);
  box-shadow: 0 0 9px rgba(255, 158, 46, 0.72);
}

.wb-rail-marker {
  position: absolute;
  top: -3px;
  bottom: -3px;
  width: 5px;
  border-radius: 3px;
  background: #ffb740;
  box-shadow: 0 0 12px #ff9d22, 0 0 4px #ffffff;
  transform: translateX(-50%);
  pointer-events: none;
}

.wb-rail-labels {
  width: 100%;
  display: flex;
  justify-content: space-between;
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.62rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: rgba(164, 214, 238, 0.72);
}

.wb-smash-tag {
  color: #ffc857;
  text-shadow: 0 0 8px rgba(255, 174, 42, 0.85);
  opacity: 0.45;
  transition: opacity 0.15s ease;
}

.wb-smash-tag.active {
  opacity: 1;
}

.wb-combo-block {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-width: 68px;
  line-height: 1.02;
}

.wb-combo-label {
  font-size: 0.66rem;
  font-weight: 800;
  letter-spacing: 0.12em;
  color: #8fd8f5;
}

.wb-combo-val {
  font-family: 'JetBrains Mono', monospace;
  font-size: 1.4rem;
  font-weight: 900;
  color: #f3fcff;
  text-shadow: 0 0 14px rgba(56, 232, 255, 0.75);
  transition: transform 0.12s ease, color 0.15s ease;
}

.wb-combo-val.hot {
  color: #ffd166;
  text-shadow: 0 0 16px rgba(255, 168, 42, 0.9);
}

/* Top-Right Score & Stage Panel */
.wb-score-deck {
  grid-column: 3;
  justify-self: end;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
}

.wb-score-line {
  font-family: 'Outfit', sans-serif;
  font-size: 1.62rem;
  font-weight: 900;
  letter-spacing: 0.04em;
  color: #e8faff;
  text-shadow:
    0 0 18px rgba(58, 224, 255, 0.75),
    0 2px 10px rgba(0, 0, 0, 0.65);
  white-space: nowrap;
}

.wb-score-num {
  font-family: 'JetBrains Mono', monospace;
}

.wb-meta-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 5px 12px;
  background: rgba(9, 20, 38, 0.74);
  border: 1px solid rgba(72, 220, 255, 0.28);
  border-radius: 10px;
  backdrop-filter: blur(8px);
}

.wb-stage-text {
  font-size: 0.74rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #a4e4ff;
  white-space: nowrap;
}

.wb-shields {
  display: flex;
  align-items: center;
  gap: 5px;
}

.wb-shield-pip {
  width: 12px;
  height: 14px;
  clip-path: polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%);
  background: linear-gradient(180deg, #98fbff 0%, #26d8ff 100%);
  box-shadow: 0 0 10px rgba(42, 232, 255, 0.85);
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.wb-shield-pip.lost {
  background: rgba(90, 120, 150, 0.28);
  box-shadow: none;
  opacity: 0.45;
  transform: scale(0.86);
}

.wb-grade-badge {
  display: none;
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.7rem;
  font-weight: 800;
  padding: 2px 7px;
  border-radius: 6px;
  background: rgba(255, 145, 36, 0.24);
  border: 1px solid rgba(255, 168, 66, 0.65);
  color: #ffd085;
  text-shadow: 0 0 8px rgba(255, 150, 38, 0.7);
}

.wb-grade-badge.visible {
  display: inline-block;
}

.wb-buffs-row {
  display: flex;
  gap: 6px;
  justify-content: flex-end;
  flex-wrap: wrap;
}

.wb-buff-pill {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.7rem;
  font-weight: 800;
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(10, 22, 42, 0.8);
  border: 1px solid currentColor;
  box-shadow: 0 0 12px rgba(0, 0, 0, 0.4);
  display: none;
}

.wb-buff-pill.active {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

/* Bottom Feedback Toast */
.wb-toast {
  position: absolute;
  left: 50%;
  bottom: 94px;
  transform: translate(-50%, 14px) scale(0.92);
  padding: 9px 22px;
  border-radius: 999px;
  background: rgba(8, 18, 36, 0.86);
  border: 1px solid rgba(82, 234, 255, 0.65);
  backdrop-filter: blur(10px);
  font-size: 0.96rem;
  font-weight: 900;
  letter-spacing: 0.12em;
  color: #f3fcff;
  text-shadow: 0 0 14px currentColor;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5), 0 0 22px rgba(48, 228, 255, 0.25);
  opacity: 0;
  transition: opacity 0.22s ease, transform 0.22s ease;
  white-space: nowrap;
}

.wb-toast.show {
  opacity: 1;
  transform: translate(-50%, 0) scale(1);
}

/* Auto-relaunch countdown pill */
.wb-relaunch {
  position: absolute;
  left: 50%;
  bottom: 146px;
  transform: translateX(-50%);
  padding: 6px 16px;
  border-radius: 999px;
  background: rgba(8, 18, 36, 0.82);
  border: 1px solid rgba(255, 186, 74, 0.55);
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.8rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #ffd78a;
  opacity: 0;
  transition: opacity 0.16s ease;
}

.wb-relaunch.show {
  opacity: 1;
}

/* Shields Broken / Pedal to Continue Overlay */
.wb-gameover {
  position: absolute;
  inset: 0;
  display: none;
  align-items: center;
  justify-content: center;
  background: rgba(5, 10, 22, 0.56);
  backdrop-filter: blur(6px);
  pointer-events: auto;
}

.wb-gameover.show {
  display: flex;
}

.wb-gameover-card {
  width: min(420px, 90vw);
  padding: 26px 28px;
  border-radius: 20px;
  background: linear-gradient(180deg, rgba(14, 24, 46, 0.92) 0%, rgba(8, 15, 30, 0.94) 100%);
  border: 1px solid rgba(82, 232, 255, 0.45);
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.72), 0 0 40px rgba(42, 220, 255, 0.18);
  text-align: center;
}

.wb-gameover-title {
  margin: 0;
  font-size: 1.55rem;
  font-weight: 900;
  letter-spacing: 0.08em;
  color: #ffcf70;
  text-shadow: 0 0 18px rgba(255, 168, 42, 0.65);
}

.wb-gameover-sub {
  margin: 6px 0 18px;
  font-size: 0.88rem;
  color: #a6cde3;
}

.wb-gameover-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin-bottom: 20px;
}

.wb-stat-box {
  padding: 10px 8px;
  border-radius: 12px;
  background: rgba(6, 14, 28, 0.72);
  border: 1px solid rgba(90, 215, 255, 0.22);
}

.wb-stat-k {
  font-size: 0.66rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: #82b5d0;
}

.wb-stat-v {
  font-family: 'JetBrains Mono', monospace;
  font-size: 1.15rem;
  font-weight: 800;
  color: #eefbff;
  margin-top: 3px;
}

.wb-continue-btn {
  width: 100%;
  padding: 12px 18px;
  border: none;
  border-radius: 12px;
  background: linear-gradient(90deg, #22d3ee 0%, #38bdf8 48%, #f59e0b 100%);
  color: #06101e;
  font-size: 0.96rem;
  font-weight: 900;
  letter-spacing: 0.08em;
  cursor: pointer;
  box-shadow: 0 8px 24px rgba(42, 218, 255, 0.32);
  transition: transform 0.14s ease, filter 0.14s ease;
}

.wb-continue-btn:hover {
  transform: translateY(-1px);
  filter: brightness(1.08);
}

@media (max-width: 900px) {
  .wb-top-bar {
    grid-template-columns: 1fr;
    justify-items: center;
    gap: 8px;
  }
  .wb-telemetry-deck,
  .wb-score-deck {
    grid-column: 1;
    justify-self: center;
    align-items: center;
  }
  .wb-score-line {
    font-size: 1.28rem;
  }
  .wb-rail-seg {
    width: 6px;
  }
}
`;

export function createHud(container: HTMLElement, onContinue: () => void): HudController {
  const styleEl = document.createElement('style');
  styleEl.textContent = HUD_CSS;
  container.appendChild(styleEl);

  const root = document.createElement('div');
  root.className = 'wb-hud';

  const segHtml = Array.from({ length: SEGMENT_COUNT }, () => '<span class="wb-rail-seg"></span>').join('');
  const shieldHtml = Array.from({ length: MAX_SHIELDS }, () => '<span class="wb-shield-pip"></span>').join('');

  root.innerHTML = `
    <div class="wb-top-bar">
      <div class="wb-telemetry-deck" data-el="deck">
        <div class="wb-power-block">
          <div class="wb-watts" data-el="watts">0 W</div>
          <div class="wb-rpm" data-el="rpm">0 RPM</div>
        </div>
        <div class="wb-rail-wrap">
          <div class="wb-rail-bar">
            ${segHtml}
            <div class="wb-rail-marker" data-el="marker" style="left: 50%"></div>
          </div>
          <div class="wb-rail-labels">
            <span data-el="ftpMin">35%</span>
            <span class="wb-smash-tag" data-el="smashTag">⚡ SMASH ${SMASH_CADENCE_THRESHOLD}+ RPM</span>
            <span data-el="ftpMax">125%</span>
          </div>
        </div>
        <div class="wb-combo-block">
          <div class="wb-combo-label">COMBO</div>
          <div class="wb-combo-val" data-el="combo">x1</div>
        </div>
      </div>

      <div class="wb-score-deck">
        <div class="wb-score-line">SCORE: <span class="wb-score-num" data-el="score">0</span></div>
        <div class="wb-meta-row">
          <span class="wb-stage-text" data-el="stage">STAGE 1 · PRISM CASCADE</span>
          <div class="wb-shields" data-el="shields">${shieldHtml}</div>
          <span class="wb-grade-badge" data-el="grade">+0.0%</span>
        </div>
        <div class="wb-buffs-row">
          <span class="wb-buff-pill" data-el="buffWide" style="color: #22e4ff">WIDE 0s</span>
          <span class="wb-buff-pill" data-el="buffFire" style="color: #ffad3b">FIREBALL 0s</span>
          <span class="wb-buff-pill" data-el="buffShield" style="color: #28f09a">SHIELD 0s</span>
        </div>
      </div>
    </div>

    <div class="wb-relaunch" data-el="relaunch">AUTO-RELAUNCH 1.5s</div>
    <div class="wb-toast" data-el="toast"></div>

    <div class="wb-gameover" data-el="gameover">
      <div class="wb-gameover-card">
        <h2 class="wb-gameover-title">SHIELDS DEPLETED</h2>
        <p class="wb-gameover-sub">Continuez de pédaler pour relancer immédiatement !</p>
        <div class="wb-gameover-stats">
          <div class="wb-stat-box">
            <div class="wb-stat-k">SCORE</div>
            <div class="wb-stat-v" data-el="goScore">0</div>
          </div>
          <div class="wb-stat-box">
            <div class="wb-stat-k">MAX COMBO</div>
            <div class="wb-stat-v" data-el="goCombo">x1</div>
          </div>
          <div class="wb-stat-box">
            <div class="wb-stat-k">BRICKS</div>
            <div class="wb-stat-v" data-el="goBricks">0</div>
          </div>
        </div>
        <button type="button" class="wb-continue-btn" data-el="goBtn">
          PÉDALER OU CLIQUER POUR CONTINUER
        </button>
      </div>
    </div>
  `;

  container.appendChild(root);

  const q = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-el="${name}"]`)!;

  const deckEl = q<HTMLDivElement>('deck');
  const wattsEl = q<HTMLDivElement>('watts');
  const rpmEl = q<HTMLDivElement>('rpm');
  const markerEl = q<HTMLDivElement>('marker');
  const ftpMinEl = q<HTMLSpanElement>('ftpMin');
  const ftpMaxEl = q<HTMLSpanElement>('ftpMax');
  const smashTagEl = q<HTMLSpanElement>('smashTag');
  const comboEl = q<HTMLDivElement>('combo');
  const scoreEl = q<HTMLSpanElement>('score');
  const stageEl = q<HTMLSpanElement>('stage');
  const gradeEl = q<HTMLSpanElement>('grade');
  const buffWideEl = q<HTMLSpanElement>('buffWide');
  const buffFireEl = q<HTMLSpanElement>('buffFire');
  const buffShieldEl = q<HTMLSpanElement>('buffShield');
  const relaunchEl = q<HTMLDivElement>('relaunch');
  const toastEl = q<HTMLDivElement>('toast');
  const gameoverEl = q<HTMLDivElement>('gameover');
  const goScoreEl = q<HTMLDivElement>('goScore');
  const goComboEl = q<HTMLDivElement>('goCombo');
  const goBricksEl = q<HTMLDivElement>('goBricks');
  const goBtnEl = q<HTMLButtonElement>('goBtn');

  const segEls = Array.from(root.querySelectorAll<HTMLSpanElement>('.wb-rail-seg'));
  const shieldEls = Array.from(root.querySelectorAll<HTMLSpanElement>('.wb-shield-pip'));

  const onBtnClick = () => onContinue();
  goBtnEl.addEventListener('click', onBtnClick);

  let toastTimer: number | null = null;
  let lastCombo = 1;
  let lastFtp = -1;

  return {
    update(s) {
      wattsEl.textContent = `${Math.round(s.watts)} W`;
      rpmEl.textContent = `${Math.round(s.cadence)} RPM`;
      rpmEl.classList.toggle('smash', s.smashReady);
      deckEl.classList.toggle('smash-active', s.smashReady);
      smashTagEl.classList.toggle('active', s.smashReady);

      if (s.ftp !== lastFtp) {
        lastFtp = s.ftp;
        ftpMinEl.textContent = `${Math.round(s.ftp * FTP_MIN)}W`;
        ftpMaxEl.textContent = `${Math.round(s.ftp * FTP_MAX)}W`;
      }

      const norm = Math.min(1, Math.max(0, (s.ftpRatio - FTP_MIN) / (FTP_MAX - FTP_MIN)));
      markerEl.style.left = `${(norm * 100).toFixed(1)}%`;

      const litCount = Math.round(norm * SEGMENT_COUNT);
      for (let i = 0; i < SEGMENT_COUNT; i++) {
        const seg = segEls[i];
        const isLit = i < litCount;
        const isAmberZone = i >= Math.floor(SEGMENT_COUNT * 0.62);
        seg.className = isLit
          ? isAmberZone
            ? 'wb-rail-seg lit-amber'
            : 'wb-rail-seg lit-cyan'
          : 'wb-rail-seg';
      }

      comboEl.textContent = `x${Math.max(1, s.combo)}`;
      comboEl.classList.toggle('hot', s.combo >= 5);
      if (s.combo !== lastCombo) {
        lastCombo = s.combo;
        comboEl.style.transform = s.combo > 1 ? 'scale(1.22)' : 'scale(1)';
        window.setTimeout(() => {
          comboEl.style.transform = 'scale(1)';
        }, 120);
      }

      scoreEl.textContent = Math.round(s.score).toLocaleString('en-US');
      stageEl.textContent = `STAGE ${s.stageNumber} · ${s.stageName}`;

      for (let i = 0; i < shieldEls.length; i++) {
        shieldEls[i].classList.toggle('lost', i >= s.shields);
      }

      const showGrade = s.appliedGrade >= 2.0;
      gradeEl.classList.toggle('visible', showGrade);
      if (showGrade) {
        gradeEl.textContent = `+${s.appliedGrade.toFixed(1)}%`;
      }

      buffWideEl.classList.toggle('active', s.wideTimer > 0);
      if (s.wideTimer > 0) buffWideEl.textContent = `WIDE ${Math.ceil(s.wideTimer)}s`;

      buffFireEl.classList.toggle('active', s.fireballTimer > 0);
      if (s.fireballTimer > 0) buffFireEl.textContent = `FIREBALL ${Math.ceil(s.fireballTimer)}s`;

      buffShieldEl.classList.toggle('active', s.shieldTimer > 0);
      if (s.shieldTimer > 0) buffShieldEl.textContent = `SHIELD ${Math.ceil(s.shieldTimer)}s`;

      if (s.relaunchTimer > 0 && !s.gameOver) {
        relaunchEl.textContent = `AUTO-RELAUNCH ${s.relaunchTimer.toFixed(1)}s`;
        relaunchEl.classList.add('show');
      } else {
        relaunchEl.classList.remove('show');
      }

      gameoverEl.classList.toggle('show', s.gameOver);
      if (s.gameOver) {
        goScoreEl.textContent = Math.round(s.score).toLocaleString('en-US');
        goComboEl.textContent = `x${s.maxCombo}`;
        goBricksEl.textContent = `${s.bricksBroken}`;
      }
    },
    showToast(text, accentHex = '#38e8ff') {
      toastEl.textContent = text;
      toastEl.style.color = accentHex;
      toastEl.style.borderColor = accentHex;
      toastEl.classList.add('show');
      if (toastTimer !== null) {
        window.clearTimeout(toastTimer);
      }
      toastTimer = window.setTimeout(() => {
        toastEl.classList.remove('show');
        toastTimer = null;
      }, 1750);
    },
    dispose() {
      if (toastTimer !== null) {
        window.clearTimeout(toastTimer);
        toastTimer = null;
      }
      goBtnEl.removeEventListener('click', onBtnClick);
      root.remove();
      styleEl.remove();
    },
  };
}
