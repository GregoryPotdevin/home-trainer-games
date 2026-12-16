import { RINGS_PER_STAGE } from './constants';

export interface HudUpdateState {
  score: number;
  combo: number;
  ringsInStage: number;
  stage: number;
  stageName: string;
  powerWatts: number;
  cadenceRpm: number;
  ftpPercent: number;
  altitudeNorm: number; // 0..1 current glider height
  targetNorm: number; // 0..1 next ring height
  upcomingNorm: number | null; // 0..1 ring after next
  targetFtpPercent: number;
  windMode: 'normal' | 'headwind' | 'tailwind';
  appliedGrade: number;
  cadenceBoost: boolean;
}

export interface AeroGlideHud {
  update: (state: HudUpdateState) => void;
  showPopup: (title: string, subtitle?: string, tone?: 'gold' | 'perfect' | 'stage' | 'warn') => void;
  pulseCombo: () => void;
  dispose: () => void;
}

const HUD_STYLES = /* css */ `
.ag-hud {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 20;
  font-family: 'Outfit', system-ui, -apple-system, sans-serif;
  color: #fff8ec;
  user-select: none;
}

.ag-glass {
  background: rgba(110, 72, 46, 0.34);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 236, 206, 0.36);
  box-shadow: 0 8px 28px rgba(48, 22, 10, 0.24), inset 0 1px 0 rgba(255, 246, 228, 0.22);
}

/* Top-center ring progress matching aeroglide.jpg */
.ag-top-center {
  position: absolute;
  top: 56px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 7px 18px 6px;
  border-radius: 14px;
  background: rgba(58, 30, 14, 0.52);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 232, 195, 0.3);
  box-shadow: 0 8px 24px rgba(42, 18, 6, 0.28);
}

.ag-ring-crest {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 210px;
}

.ag-ring-line {
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(255, 242, 214, 0.72));
}

.ag-ring-line.right {
  background: linear-gradient(90deg, rgba(255, 242, 214, 0.72), transparent);
}

.ag-ring-emblem {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 2px solid #fff5dc;
  box-shadow: 0 0 10px rgba(255, 214, 112, 0.9);
}

.ag-ring-label {
  font-size: 0.94rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-shadow: 0 2px 10px rgba(68, 30, 12, 0.55);
  font-variant-numeric: tabular-nums;
}

.ag-ring-label span {
  font-weight: 500;
  opacity: 0.85;
  margin-right: 4px;
}

.ag-stage-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: rgba(255, 241, 218, 0.88);
  text-shadow: 0 1px 6px rgba(60, 26, 10, 0.6);
}

.ag-wind-pill {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  border: 1px solid rgba(255, 232, 188, 0.45);
  background: rgba(110, 72, 46, 0.44);
  backdrop-filter: blur(8px);
  opacity: 0;
  transform: translateY(-3px);
  transition: opacity 0.25s ease, transform 0.25s ease, background 0.25s ease;
}

.ag-wind-pill.visible {
  opacity: 1;
  transform: translateY(0);
}

.ag-wind-pill.headwind {
  background: rgba(154, 52, 34, 0.65);
  border-color: rgba(255, 178, 138, 0.65);
  color: #ffe3d4;
}

.ag-wind-pill.tailwind {
  background: rgba(202, 138, 28, 0.58);
  border-color: rgba(255, 232, 148, 0.78);
  color: #fff8d6;
}

/* Top-right Score & Combo */
.ag-top-right {
  position: absolute;
  top: 54px;
  right: 22px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
}

.ag-score-card {
  padding: 9px 18px;
  border-radius: 12px;
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-variant-numeric: tabular-nums;
}

.ag-score-prefix {
  font-size: 0.88rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: rgba(255, 240, 214, 0.86);
}

.ag-score-val {
  font-size: 1.5rem;
  font-weight: 800;
  letter-spacing: 0.02em;
  color: #fffaf0;
  text-shadow: 0 2px 10px rgba(72, 32, 12, 0.4);
}

.ag-combo-pill {
  padding: 3px 11px;
  border-radius: 8px;
  font-size: 0.92rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  color: #fff6de;
  transition: transform 0.18s cubic-bezier(0.22, 1.4, 0.36, 1), background 0.2s ease, opacity 0.2s ease;
}

.ag-combo-pill.hot {
  background: rgba(217, 132, 24, 0.68);
  border-color: rgba(255, 230, 142, 0.72);
  box-shadow: 0 0 18px rgba(255, 198, 72, 0.45);
}

.ag-combo-pill.pulse {
  transform: scale(1.26);
}

/* Left-edge vertical FTP altitude gauge */
.ag-ftp-wrap {
  position: absolute;
  left: 22px;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.ag-ftp-title {
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: rgba(255, 244, 224, 0.92);
  text-shadow: 0 1px 6px rgba(64, 28, 12, 0.55);
}

.ag-ftp-body {
  position: relative;
  display: flex;
  align-items: stretch;
  height: min(310px, 46vh);
}

.ag-ftp-rail {
  position: relative;
  width: 14px;
  height: 100%;
  border-radius: 999px;
  background: rgba(92, 56, 36, 0.38);
  border: 1px solid rgba(255, 238, 212, 0.55);
  box-shadow: 0 6px 20px rgba(48, 20, 8, 0.25), inset 0 0 8px rgba(40, 18, 8, 0.35);
  overflow: hidden;
}

.ag-ftp-fill {
  position: absolute;
  left: 2px;
  right: 2px;
  bottom: 2px;
  height: 45%;
  border-radius: 999px;
  background: linear-gradient(180deg, #fffdf5 0%, #ffe6a3 36%, #f4b254 100%);
  box-shadow: 0 0 14px rgba(255, 220, 130, 0.85);
  transition: height 0.06s linear;
}

.ag-ftp-ticks {
  position: relative;
  width: 16px;
  height: 100%;
  margin-left: 6px;
}

.ag-ftp-tick {
  position: absolute;
  left: 0;
  height: 1.5px;
  width: 6px;
  background: rgba(255, 240, 214, 0.65);
  border-radius: 2px;
}

.ag-ftp-tick.major {
  width: 11px;
  height: 2px;
  background: rgba(255, 246, 226, 0.92);
}

.ag-ftp-target {
  position: absolute;
  left: -5px;
  width: 24px;
  height: 16px;
  transform: translateY(50%);
  display: flex;
  align-items: center;
  gap: 5px;
  transition: bottom 0.22s ease-out;
}

.ag-ftp-target-ring {
  width: 22px;
  height: 10px;
  border-radius: 999px;
  border: 2px solid #ffe482;
  background: rgba(255, 218, 96, 0.22);
  box-shadow: 0 0 12px rgba(255, 212, 92, 0.95);
  flex-shrink: 0;
}

.ag-ftp-target-label {
  margin-left: 16px;
  padding: 1px 6px;
  border-radius: 6px;
  background: rgba(96, 56, 28, 0.55);
  border: 1px solid rgba(255, 226, 148, 0.55);
  font-size: 0.64rem;
  font-weight: 700;
  color: #ffedb0;
  white-space: nowrap;
  font-family: 'JetBrains Mono', monospace;
}

.ag-ftp-upcoming {
  position: absolute;
  left: 3px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 1.5px solid rgba(255, 232, 168, 0.65);
  transform: translateY(50%);
  transition: bottom 0.25s ease-out, opacity 0.2s ease;
}

.ag-ftp-readout {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.72rem;
  font-weight: 700;
  color: rgba(255, 242, 216, 0.9);
  text-shadow: 0 1px 6px rgba(64, 28, 12, 0.6);
}

/* Bottom-left Power & Cadence card matching aeroglide.jpg */
.ag-bottom-left {
  position: absolute;
  left: 22px;
  bottom: 22px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ag-telemetry-card {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 18px;
  border-radius: 13px;
}

.ag-metric {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 78px;
}

.ag-metric-val {
  display: flex;
  align-items: baseline;
  gap: 4px;
  font-variant-numeric: tabular-nums;
}

.ag-metric-num {
  font-size: 1.62rem;
  font-weight: 800;
  line-height: 1.05;
  color: #fffaf0;
  text-shadow: 0 2px 8px rgba(60, 26, 10, 0.42);
}

.ag-metric-unit {
  font-size: 0.85rem;
  font-weight: 700;
  color: rgba(255, 240, 216, 0.86);
}

.ag-metric-sub {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 0.66rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: rgba(255, 236, 206, 0.8);
}

.ag-metric-divider {
  width: 1px;
  height: 36px;
  background: rgba(255, 236, 206, 0.34);
}

.ag-cadence-boost {
  align-self: flex-start;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 0.68rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #fff6cc;
  background: rgba(212, 140, 24, 0.56);
  border: 1px solid rgba(255, 232, 138, 0.7);
  box-shadow: 0 0 14px rgba(255, 204, 72, 0.42);
  opacity: 0;
  transform: translateY(4px);
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.ag-cadence-boost.visible {
  opacity: 1;
  transform: translateY(0);
}

/* Ephemeral center popup callouts */
.ag-popup {
  position: absolute;
  top: 26%;
  left: 50%;
  transform: translate(-50%, -50%) scale(0.9);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.22s ease, transform 0.26s cubic-bezier(0.2, 1.35, 0.36, 1);
  text-align: center;
}

.ag-popup.show {
  opacity: 1;
  transform: translate(-50%, -50%) scale(1);
}

.ag-popup-title {
  font-size: 2rem;
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #fff8de;
  text-shadow: 0 4px 20px rgba(120, 56, 14, 0.72), 0 0 28px rgba(255, 212, 92, 0.68);
}

.ag-popup.perfect .ag-popup-title {
  color: #fff5b8;
  font-size: 2.25rem;
}

.ag-popup.warn .ag-popup-title {
  color: #ffd0bc;
  text-shadow: 0 4px 18px rgba(120, 24, 14, 0.82);
}

.ag-popup-sub {
  font-size: 0.88rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: rgba(255, 244, 218, 0.92);
  text-shadow: 0 2px 10px rgba(68, 28, 10, 0.7);
}

@media (max-width: 780px) {
  .ag-bottom-left {
    bottom: 72px;
    left: 12px;
  }
  .ag-ftp-wrap {
    left: 12px;
  }
  .ag-top-right {
    right: 12px;
  }
  .ag-ftp-target-label {
    display: none;
  }
}
`;

export function createAeroGlideHud(container: HTMLElement): AeroGlideHud {
  const styleEl = document.createElement('style');
  styleEl.textContent = HUD_STYLES;
  document.head.appendChild(styleEl);

  const root = document.createElement('div');
  root.className = 'ag-hud';

  // Generate tick marks HTML for vertical FTP bar
  let ticksHtml = '';
  const totalTicks = 16;
  for (let i = 0; i <= totalTicks; i++) {
    const pct = (i / totalTicks) * 100;
    const isMajor = i % 4 === 0;
    ticksHtml += `<div class="ag-ftp-tick ${isMajor ? 'major' : ''}" style="bottom:${pct.toFixed(1)}%"></div>`;
  }

  root.innerHTML = `
    <div class="ag-top-center">
      <div class="ag-ring-crest">
        <div class="ag-ring-line"></div>
        <div class="ag-ring-emblem"></div>
        <div class="ag-ring-line right"></div>
      </div>
      <div class="ag-ring-label"><span>RING</span><strong class="ag-ring-num">00/${RINGS_PER_STAGE}</strong></div>
      <div class="ag-stage-meta">
        <span class="ag-stage-text">STAGE 1 · GOLDEN CANYON</span>
      </div>
      <div class="ag-wind-pill"></div>
    </div>

    <div class="ag-top-right">
      <div class="ag-score-card ag-glass">
        <span class="ag-score-prefix">SCORE:</span>
        <span class="ag-score-val">0</span>
      </div>
      <div class="ag-combo-pill ag-glass">x1</div>
    </div>

    <div class="ag-ftp-wrap">
      <div class="ag-ftp-title">FTP</div>
      <div class="ag-ftp-body">
        <div class="ag-ftp-rail">
          <div class="ag-ftp-fill"></div>
        </div>
        <div class="ag-ftp-ticks">${ticksHtml}</div>
        <div class="ag-ftp-upcoming"></div>
        <div class="ag-ftp-target">
          <div class="ag-ftp-target-ring"></div>
          <span class="ag-ftp-target-label">75%</span>
        </div>
      </div>
      <div class="ag-ftp-readout">75%</div>
    </div>

    <div class="ag-bottom-left">
      <div class="ag-cadence-boost">✦ CADENCE BOOST · +20%</div>
      <div class="ag-telemetry-card ag-glass">
        <div class="ag-metric">
          <div class="ag-metric-val">
            <span class="ag-metric-num ag-power-val">0</span>
            <span class="ag-metric-unit">W</span>
          </div>
          <div class="ag-metric-sub">⚡ POWER</div>
        </div>
        <div class="ag-metric-divider"></div>
        <div class="ag-metric">
          <div class="ag-metric-val">
            <span class="ag-metric-num ag-cadence-val">0</span>
            <span class="ag-metric-unit">RPM</span>
          </div>
          <div class="ag-metric-sub">◌ CADENCE</div>
        </div>
      </div>
    </div>

    <div class="ag-popup">
      <div class="ag-popup-title"></div>
      <div class="ag-popup-sub"></div>
    </div>
  `;

  container.appendChild(root);

  const ringNumEl = root.querySelector('.ag-ring-num') as HTMLElement;
  const stageTextEl = root.querySelector('.ag-stage-text') as HTMLElement;
  const windPillEl = root.querySelector('.ag-wind-pill') as HTMLElement;
  const scoreValEl = root.querySelector('.ag-score-val') as HTMLElement;
  const comboPillEl = root.querySelector('.ag-combo-pill') as HTMLElement;
  const ftpFillEl = root.querySelector('.ag-ftp-fill') as HTMLElement;
  const ftpTargetEl = root.querySelector('.ag-ftp-target') as HTMLElement;
  const ftpTargetLabelEl = root.querySelector('.ag-ftp-target-label') as HTMLElement;
  const ftpUpcomingEl = root.querySelector('.ag-ftp-upcoming') as HTMLElement;
  const ftpReadoutEl = root.querySelector('.ag-ftp-readout') as HTMLElement;
  const powerValEl = root.querySelector('.ag-power-val') as HTMLElement;
  const cadenceValEl = root.querySelector('.ag-cadence-val') as HTMLElement;
  const cadenceBoostEl = root.querySelector('.ag-cadence-boost') as HTMLElement;
  const popupEl = root.querySelector('.ag-popup') as HTMLElement;
  const popupTitleEl = root.querySelector('.ag-popup-title') as HTMLElement;
  const popupSubEl = root.querySelector('.ag-popup-sub') as HTMLElement;

  let popupTimer: number | null = null;
  let comboTimer: number | null = null;
  let lastScore = -1;
  let lastCombo = -1;
  let lastRings = -1;
  let lastStage = -1;
  let lastPower = -1;
  let lastCadence = -1;
  let lastFtpPct = -1;

  function update(state: HudUpdateState): void {
    if (state.score !== lastScore) {
      lastScore = state.score;
      scoreValEl.textContent = state.score.toLocaleString('en-US');
    }

    if (state.combo !== lastCombo) {
      lastCombo = state.combo;
      comboPillEl.textContent = `x${state.combo}`;
      comboPillEl.classList.toggle('hot', state.combo >= 3);
      comboPillEl.style.opacity = state.combo > 1 ? '1' : '0.72';
    }

    if (state.ringsInStage !== lastRings) {
      lastRings = state.ringsInStage;
      const padded = String(state.ringsInStage).padStart(2, '0');
      ringNumEl.textContent = `${padded}/${RINGS_PER_STAGE}`;
    }

    if (state.stage !== lastStage) {
      lastStage = state.stage;
      stageTextEl.textContent = `STAGE ${state.stage} · ${state.stageName}`;
    }

    if (state.powerWatts !== lastPower) {
      lastPower = state.powerWatts;
      powerValEl.textContent = String(state.powerWatts);
    }

    if (state.cadenceRpm !== lastCadence) {
      lastCadence = state.cadenceRpm;
      cadenceValEl.textContent = String(state.cadenceRpm);
    }

    if (state.ftpPercent !== lastFtpPct) {
      lastFtpPct = state.ftpPercent;
      ftpReadoutEl.textContent = `${state.ftpPercent}%`;
    }

    // Smooth vertical FTP altitude bar + next ring target marker
    const fillPct = Math.max(4, Math.min(98, state.altitudeNorm * 100));
    ftpFillEl.style.height = `${fillPct.toFixed(1)}%`;

    const targetPct = Math.max(4, Math.min(96, state.targetNorm * 100));
    ftpTargetEl.style.bottom = `${targetPct.toFixed(1)}%`;
    ftpTargetLabelEl.textContent = `${Math.round(state.targetFtpPercent)}%`;

    if (state.upcomingNorm !== null) {
      ftpUpcomingEl.style.opacity = '0.75';
      ftpUpcomingEl.style.bottom = `${(state.upcomingNorm * 100).toFixed(1)}%`;
    } else {
      ftpUpcomingEl.style.opacity = '0';
    }

    // Wind / FTMS feedback pill
    if (state.windMode === 'headwind') {
      windPillEl.textContent = `▲ HEADWIND · +${Math.max(1, Math.round(state.appliedGrade))}% FTMS`;
      windPillEl.className = 'ag-wind-pill visible headwind';
    } else if (state.windMode === 'tailwind') {
      windPillEl.textContent = `✦ TAILWIND GLIDE · ${Math.round(state.appliedGrade)}%`;
      windPillEl.className = 'ag-wind-pill visible tailwind';
    } else {
      windPillEl.className = 'ag-wind-pill';
    }

    cadenceBoostEl.classList.toggle('visible', state.cadenceBoost);
  }

  function showPopup(
    title: string,
    subtitle = '',
    tone: 'gold' | 'perfect' | 'stage' | 'warn' = 'gold',
  ): void {
    if (popupTimer !== null) {
      window.clearTimeout(popupTimer);
    }
    popupTitleEl.textContent = title;
    popupSubEl.textContent = subtitle;
    popupEl.className = `ag-popup ${tone} show`;
    popupTimer = window.setTimeout(() => {
      popupEl.classList.remove('show');
      popupTimer = null;
    }, tone === 'stage' ? 2100 : 1050);
  }

  function pulseCombo(): void {
    if (comboTimer !== null) {
      window.clearTimeout(comboTimer);
    }
    comboPillEl.classList.add('pulse');
    comboTimer = window.setTimeout(() => {
      comboPillEl.classList.remove('pulse');
      comboTimer = null;
    }, 220);
  }

  function dispose(): void {
    if (popupTimer !== null) window.clearTimeout(popupTimer);
    if (comboTimer !== null) window.clearTimeout(comboTimer);
    root.remove();
    styleEl.remove();
  }

  return { update, showPopup, pulseCombo, dispose };
}
