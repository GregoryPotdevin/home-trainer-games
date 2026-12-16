import {
  formatLaneWatts,
  LANES,
  type LaneIndex,
} from './constants';
import { SYNTH_TRACKS, type SynthTrack } from './tracks';

export interface HudUpdateState {
  watts: number;
  cadence: number;
  ftp: number;
  activeLane: LaneIndex;
  laneCoord: number;
  nextLane: LaneIndex | null;
  harmonyActive: boolean;
  combo: number;
  score: number;
  accuracyPct: number;
  progress: number;
  track: SynthTrack;
  sectionName: string;
  grade: number;
}

export interface StageSummary {
  track: SynthTrack;
  nextTrack: SynthTrack;
  score: number;
  accuracyPct: number;
  maxCombo: number;
  harmonyPct: number;
  countdownSec: number;
}

export interface SynthHud {
  update: (state: HudUpdateState) => void;
  showCue: (text: string, colorHex: string, subtext?: string) => void;
  showSummary: (summary: StageSummary | null) => void;
  dispose: () => void;
}

const HUD_STYLE_ID = 'synthpedal-hud-styles';

function ensureHudStyles(): void {
  if (document.getElementById(HUD_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = HUD_STYLE_ID;
  style.textContent = `
    .sp-hud-root {
      position: absolute;
      inset: 0;
      pointer-events: none;
      font-family: 'Outfit', system-ui, sans-serif;
      color: #f4f7ff;
      user-select: none;
      overflow: hidden;
      z-index: 10;
    }

    .sp-mono {
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
    }

    /* Top-left telemetry card (respects top: 56px shell bar) */
    .sp-top-left {
      position: absolute;
      top: 62px;
      left: 16px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 196px;
      padding: 10px 14px;
      background: linear-gradient(135deg, rgba(10, 8, 32, 0.72), rgba(20, 12, 48, 0.48));
      border: 1px solid rgba(56, 232, 255, 0.42);
      border-left: 3px solid #00e8ff;
      border-radius: 6px 14px 6px 6px;
      backdrop-filter: blur(6px);
      box-shadow: 0 0 22px rgba(0, 232, 255, 0.16);
    }

    .sp-metric-row {
      display: flex;
      align-items: baseline;
      gap: 6px;
      line-height: 1;
    }

    .sp-watts-val {
      font-size: 32px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: #e8fcff;
      text-shadow: 0 0 14px rgba(0, 232, 255, 0.65);
    }

    .sp-rpm-val {
      font-size: 24px;
      font-weight: 800;
      color: #bfefff;
      text-shadow: 0 0 10px rgba(0, 232, 255, 0.45);
    }

    .sp-unit {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.1em;
      color: rgba(186, 236, 255, 0.78);
    }

    .sp-zone-row {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 2px;
    }

    .sp-zone-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.08em;
      border: 1px solid currentColor;
      background: rgba(8, 6, 24, 0.7);
    }

    .sp-harmony-pill {
      display: inline-flex;
      align-items: center;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.07em;
      color: rgba(200, 220, 255, 0.55);
      border: 1px solid rgba(180, 200, 255, 0.22);
      transition: all 160ms ease;
    }

    .sp-harmony-pill.is-active {
      color: #ffe875;
      border-color: #ffd54a;
      background: rgba(255, 200, 40, 0.18);
      box-shadow: 0 0 14px rgba(255, 208, 60, 0.5);
    }

    .sp-next-target {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.05em;
      color: rgba(235, 244, 255, 0.88);
      padding-top: 5px;
      border-top: 1px solid rgba(255, 255, 255, 0.12);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    /* Top-right combo, score & track progress */
    .sp-top-right {
      position: absolute;
      top: 62px;
      right: 16px;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 6px;
      min-width: 210px;
      padding: 10px 14px;
      background: linear-gradient(225deg, rgba(14, 8, 36, 0.72), rgba(26, 10, 48, 0.48));
      border: 1px solid rgba(217, 70, 239, 0.42);
      border-right: 3px solid #ff24dc;
      border-radius: 14px 6px 6px 6px;
      backdrop-filter: blur(6px);
      box-shadow: 0 0 22px rgba(217, 70, 239, 0.16);
    }

    .sp-progress-wrap {
      width: 100%;
      height: 8px;
      border-radius: 999px;
      background: rgba(14, 24, 52, 0.85);
      border: 1px solid rgba(126, 246, 255, 0.55);
      overflow: hidden;
      box-shadow: 0 0 10px rgba(0, 232, 255, 0.25);
    }

    .sp-progress-fill {
      height: 100%;
      width: 0%;
      background: linear-gradient(90deg, #00e8ff, #7ef6ff 70%, #ff52e2);
      box-shadow: 0 0 12px rgba(0, 232, 255, 0.85);
      transition: width 120ms linear;
    }

    .sp-combo-block {
      display: flex;
      align-items: baseline;
      gap: 8px;
      line-height: 1;
    }

    .sp-combo-val {
      font-size: 36px;
      font-weight: 900;
      letter-spacing: -0.02em;
      color: #a6f4ff;
      text-shadow: 0 0 16px rgba(0, 232, 255, 0.75);
    }

    .sp-combo-lbl {
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.14em;
      color: rgba(186, 236, 255, 0.82);
    }

    .sp-score-row {
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 12px;
      font-weight: 700;
      color: rgba(235, 240, 255, 0.9);
    }

    .sp-track-meta {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: rgba(240, 171, 252, 0.92);
    }

    .sp-track-pills {
      display: flex;
      gap: 4px;
      pointer-events: auto;
      margin-top: 2px;
    }

    .sp-track-btn {
      border: 1px solid rgba(192, 132, 252, 0.35);
      background: rgba(18, 10, 42, 0.75);
      color: rgba(226, 214, 255, 0.76);
      font-family: 'Outfit', system-ui, sans-serif;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.04em;
      padding: 3px 7px;
      border-radius: 999px;
      cursor: pointer;
      transition: all 140ms ease;
    }

    .sp-track-btn:hover {
      border-color: rgba(126, 246, 255, 0.75);
      color: #ffffff;
    }

    .sp-track-btn.is-selected {
      background: linear-gradient(90deg, rgba(0, 232, 255, 0.3), rgba(255, 36, 220, 0.35));
      border-color: #7ef6ff;
      color: #ffffff;
      box-shadow: 0 0 10px rgba(0, 232, 255, 0.4);
    }

    /* Center ephemeral coaching cue */
    .sp-cue-wrap {
      position: absolute;
      left: 50%;
      top: 44%;
      transform: translate(-50%, -50%) scale(0.92);
      text-align: center;
      opacity: 0;
      transition: opacity 160ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
      pointer-events: none;
    }

    .sp-cue-wrap.is-visible {
      opacity: 1;
      transform: translate(-50%, -56%) scale(1);
    }

    .sp-cue-main {
      font-size: 26px;
      font-weight: 900;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      text-shadow: 0 0 18px currentColor, 0 2px 10px rgba(0, 0, 0, 0.85);
    }

    .sp-cue-sub {
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.14em;
      color: #ffffff;
      text-shadow: 0 1px 8px rgba(0, 0, 0, 0.9);
      margin-top: 2px;
    }

    /* Bottom zone legend + power meter (compact strip between hover-chevron and SimulatorBar) */
    .sp-bottom-dock {
      position: absolute;
      left: 50%;
      bottom: 72px;
      transform: translateX(-50%);
      width: min(520px, calc(100% - 28px));
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
    }

    .sp-lane-legend {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 6px;
      width: 100%;
    }

    .sp-lane-tag {
      display: flex;
      flex-direction: row;
      align-items: center;
      justify-content: center;
      gap: 5px;
      padding: 3px 6px;
      border-radius: 7px;
      background: rgba(8, 6, 26, 0.72);
      border: 1px solid rgba(255, 255, 255, 0.16);
      backdrop-filter: blur(4px);
      transition: transform 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
    }

    .sp-lane-tag.is-active {
      transform: translateY(-2px);
      background: rgba(14, 12, 38, 0.88);
    }

    .sp-lane-tag.is-target {
      animation: sp-target-pulse 0.9s ease-in-out infinite alternate;
    }

    @keyframes sp-target-pulse {
      from { filter: brightness(1); }
      to { filter: brightness(1.3); }
    }

    .sp-lane-z {
      font-size: 12px;
      font-weight: 900;
      letter-spacing: 0.08em;
      line-height: 1.1;
    }

    .sp-lane-w {
      font-size: 10px;
      font-weight: 600;
      color: rgba(226, 236, 255, 0.78);
      line-height: 1.2;
    }

    .sp-ftp-bar {
      position: relative;
      width: min(360px, 84%);
      height: 10px;
      border-radius: 999px;
      background: rgba(8, 12, 32, 0.82);
      border: 1px solid rgba(126, 246, 255, 0.55);
      box-shadow: 0 0 12px rgba(0, 232, 255, 0.25);
      overflow: hidden;
    }

    .sp-ftp-zones {
      position: absolute;
      inset: 0;
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      opacity: 0.28;
    }

    .sp-ftp-cursor {
      position: absolute;
      top: 0;
      bottom: 0;
      width: 14px;
      border-radius: 999px;
      background: #ffffff;
      box-shadow: 0 0 12px #7ef6ff, 0 0 6px #ffffff;
      transform: translateX(-50%);
      transition: left 60ms linear;
    }

    /* Track complete overlay */
    .sp-summary-overlay {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(6, 3, 20, 0.62);
      backdrop-filter: blur(8px);
      pointer-events: auto;
      opacity: 0;
      pointer-events: none;
      transition: opacity 220ms ease;
    }

    .sp-summary-overlay.is-open {
      opacity: 1;
      pointer-events: auto;
    }

    .sp-summary-card {
      width: min(410px, calc(100% - 32px));
      padding: 22px 24px;
      border-radius: 16px;
      background: linear-gradient(155deg, rgba(14, 8, 38, 0.94), rgba(32, 10, 56, 0.92));
      border: 1px solid rgba(126, 246, 255, 0.5);
      box-shadow: 0 0 42px rgba(255, 36, 220, 0.28);
      text-align: center;
    }

    .sp-summary-kicker {
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.18em;
      color: #7ef6ff;
      text-transform: uppercase;
    }

    .sp-summary-title {
      font-size: 26px;
      font-weight: 900;
      margin: 4px 0 14px;
      background: linear-gradient(90deg, #7ef6ff, #ffe07d, #ff6ce8);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
    }

    .sp-summary-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
      margin-bottom: 16px;
    }

    .sp-stat-box {
      padding: 10px;
      border-radius: 10px;
      background: rgba(8, 5, 24, 0.65);
      border: 1px solid rgba(255, 255, 255, 0.12);
    }

    .sp-stat-label {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.12em;
      color: rgba(200, 216, 255, 0.72);
    }

    .sp-stat-val {
      font-size: 22px;
      font-weight: 800;
      margin-top: 2px;
      color: #ffffff;
    }

    .sp-summary-actions {
      display: flex;
      gap: 10px;
      justify-content: center;
    }

    .sp-btn-primary {
      border: none;
      padding: 10px 18px;
      border-radius: 999px;
      font-family: 'Outfit', system-ui, sans-serif;
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.06em;
      color: #060414;
      background: linear-gradient(90deg, #00e8ff, #7ef6ff);
      cursor: pointer;
      box-shadow: 0 0 18px rgba(0, 232, 255, 0.45);
    }

    .sp-btn-secondary {
      border: 1px solid rgba(255, 255, 255, 0.28);
      padding: 10px 16px;
      border-radius: 999px;
      font-family: 'Outfit', system-ui, sans-serif;
      font-size: 13px;
      font-weight: 700;
      color: #eef4ff;
      background: rgba(16, 10, 40, 0.7);
      cursor: pointer;
    }

    @media (max-width: 640px) {
      .sp-top-left, .sp-top-right {
        top: 58px;
        min-width: 152px;
        padding: 8px 10px;
      }
      .sp-top-left { left: 10px; }
      .sp-top-right { right: 10px; }
      .sp-watts-val { font-size: 24px; }
      .sp-rpm-val { font-size: 19px; }
      .sp-combo-val { font-size: 28px; }
      .sp-bottom-dock { bottom: 90px; }
      .sp-lane-w { font-size: 9px; }
      .sp-cue-main { font-size: 21px; }
    }
  `;
  document.head.appendChild(style);
}

export function createSynthHud(
  container: HTMLElement,
  callbacks: {
    onSelectTrack: (trackIndex: number) => void;
    onNextTrack: () => void;
    onReplayTrack: () => void;
  }
): SynthHud {
  ensureHudStyles();

  const root = document.createElement('div');
  root.className = 'sp-hud-root';

  // --- Top-Left Panel ---
  const topLeft = document.createElement('div');
  topLeft.className = 'sp-top-left';
  topLeft.innerHTML = `
    <div class="sp-metric-row">
      <span class="sp-watts-val sp-mono" data-el="watts">0</span>
      <span class="sp-unit">W</span>
    </div>
    <div class="sp-metric-row">
      <span class="sp-rpm-val sp-mono" data-el="rpm">0</span>
      <span class="sp-unit">RPM</span>
    </div>
    <div class="sp-zone-row">
      <span class="sp-zone-pill" data-el="zonePill">Z2 ENDURANCE</span>
      <span class="sp-harmony-pill" data-el="harmonyPill">HARMONY x1.5</span>
    </div>
    <div class="sp-next-target">
      <span data-el="nextLabel">NEXT: Z2</span>
      <span class="sp-mono" data-el="nextWatts">—</span>
    </div>
  `;

  // --- Top-Right Panel ---
  const topRight = document.createElement('div');
  topRight.className = 'sp-top-right';
  const trackButtonsHtml = SYNTH_TRACKS.map(
    (t, idx) => `<button type="button" class="sp-track-btn" data-track-idx="${idx}">${idx + 1}. ${t.title.split(' ')[0]}</button>`
  ).join('');

  topRight.innerHTML = `
    <div class="sp-progress-wrap">
      <div class="sp-progress-fill" data-el="progressFill"></div>
    </div>
    <div class="sp-combo-block">
      <span class="sp-combo-val sp-mono" data-el="combo">x0</span>
      <span class="sp-combo-lbl">COMBO</span>
    </div>
    <div class="sp-score-row sp-mono">
      <span>SCORE <strong data-el="score">0</strong></span>
      <span>ACC <strong data-el="acc">100%</strong></span>
    </div>
    <div class="sp-track-meta" data-el="sectionMeta">NEON WARMUP • INTRO</div>
    <div class="sp-track-pills">${trackButtonsHtml}</div>
  `;

  // --- Center Coaching Cue ---
  const cueWrap = document.createElement('div');
  cueWrap.className = 'sp-cue-wrap';
  cueWrap.innerHTML = `
    <div class="sp-cue-main" data-el="cueMain">PERFECT!</div>
    <div class="sp-cue-sub" data-el="cueSub"></div>
  `;

  // --- Bottom Lane Legend & Power Bar ---
  const bottomDock = document.createElement('div');
  bottomDock.className = 'sp-bottom-dock';

  const laneLegendHtml = LANES.map(
    (l) => `
      <div class="sp-lane-tag" data-lane-tag="${l.index}">
        <span class="sp-lane-z" style="color:${l.colorHex}">${l.zoneLabel}</span>
        <span class="sp-lane-w sp-mono" data-lane-watts="${l.index}">—</span>
      </div>
    `
  ).join('');

  const ftpZonesBgHtml = LANES.map(
    (l) => `<div style="background:${l.colorHex}"></div>`
  ).join('');

  bottomDock.innerHTML = `
    <div class="sp-lane-legend">${laneLegendHtml}</div>
    <div class="sp-ftp-bar">
      <div class="sp-ftp-zones">${ftpZonesBgHtml}</div>
      <div class="sp-ftp-cursor" data-el="ftpCursor" style="left:12.5%"></div>
    </div>
  `;

  // --- Stage Summary Overlay ---
  const summaryOverlay = document.createElement('div');
  summaryOverlay.className = 'sp-summary-overlay';
  summaryOverlay.innerHTML = `
    <div class="sp-summary-card">
      <div class="sp-summary-kicker">STAGE COMPLETE</div>
      <div class="sp-summary-title" data-el="sumTitle">Neon Warmup</div>
      <div class="sp-summary-grid">
        <div class="sp-stat-box">
          <div class="sp-stat-label">SCORE</div>
          <div class="sp-stat-val sp-mono" data-el="sumScore">0</div>
        </div>
        <div class="sp-stat-box">
          <div class="sp-stat-label">ACCURACY</div>
          <div class="sp-stat-val sp-mono" data-el="sumAcc">0%</div>
        </div>
        <div class="sp-stat-box">
          <div class="sp-stat-label">MAX COMBO</div>
          <div class="sp-stat-val sp-mono" data-el="sumCombo">x0</div>
        </div>
        <div class="sp-stat-box">
          <div class="sp-stat-label">HARMONY RPM</div>
          <div class="sp-stat-val sp-mono" data-el="sumHarmony">0%</div>
        </div>
      </div>
      <div class="sp-summary-actions">
        <button type="button" class="sp-btn-secondary" data-act="replay">Replay</button>
        <button type="button" class="sp-btn-primary" data-act="next" data-el="sumNextBtn">Next Track</button>
      </div>
    </div>
  `;

  root.append(topLeft, topRight, cueWrap, bottomDock, summaryOverlay);
  container.appendChild(root);

  // Cache DOM refs
  const q = <T extends HTMLElement>(sel: string): T => root.querySelector(sel) as T;
  const elWatts = q<HTMLElement>('[data-el="watts"]');
  const elRpm = q<HTMLElement>('[data-el="rpm"]');
  const elZonePill = q<HTMLElement>('[data-el="zonePill"]');
  const elHarmonyPill = q<HTMLElement>('[data-el="harmonyPill"]');
  const elNextLabel = q<HTMLElement>('[data-el="nextLabel"]');
  const elNextWatts = q<HTMLElement>('[data-el="nextWatts"]');
  const elProgressFill = q<HTMLElement>('[data-el="progressFill"]');
  const elCombo = q<HTMLElement>('[data-el="combo"]');
  const elScore = q<HTMLElement>('[data-el="score"]');
  const elAcc = q<HTMLElement>('[data-el="acc"]');
  const elSectionMeta = q<HTMLElement>('[data-el="sectionMeta"]');
  const elCueMain = q<HTMLElement>('[data-el="cueMain"]');
  const elCueSub = q<HTMLElement>('[data-el="cueSub"]');
  const elFtpCursor = q<HTMLElement>('[data-el="ftpCursor"]');

  const elSumTitle = q<HTMLElement>('[data-el="sumTitle"]');
  const elSumScore = q<HTMLElement>('[data-el="sumScore"]');
  const elSumAcc = q<HTMLElement>('[data-el="sumAcc"]');
  const elSumCombo = q<HTMLElement>('[data-el="sumCombo"]');
  const elSumHarmony = q<HTMLElement>('[data-el="sumHarmony"]');
  const elSumNextBtn = q<HTMLButtonElement>('[data-el="sumNextBtn"]');

  const trackButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-track-idx]'));
  const laneTags = Array.from(root.querySelectorAll<HTMLElement>('[data-lane-tag]'));
  const laneWattsEls = Array.from(root.querySelectorAll<HTMLElement>('[data-lane-watts]'));

  const onTrackClick = (e: Event): void => {
    const btn = e.currentTarget as HTMLButtonElement;
    const idx = Number(btn.dataset.trackIdx);
    if (Number.isFinite(idx)) callbacks.onSelectTrack(idx);
  };
  for (const btn of trackButtons) {
    btn.addEventListener('click', onTrackClick);
  }

  const replayBtn = q<HTMLButtonElement>('[data-act="replay"]');
  const nextBtn = q<HTMLButtonElement>('[data-act="next"]');
  replayBtn.addEventListener('click', callbacks.onReplayTrack);
  nextBtn.addEventListener('click', callbacks.onNextTrack);

  let cueTimeoutId: number | null = null;
  let lastFtp = -1;
  let lastTrackIndex = -1;

  const showCue = (text: string, colorHex: string, subtext = ''): void => {
    elCueMain.textContent = text;
    elCueMain.style.color = colorHex;
    elCueSub.textContent = subtext;
    cueWrap.classList.remove('is-visible');
    // Trigger reflow for clean pop restart
    void cueWrap.offsetWidth;
    cueWrap.classList.add('is-visible');

    if (cueTimeoutId !== null) window.clearTimeout(cueTimeoutId);
    cueTimeoutId = window.setTimeout(() => {
      cueWrap.classList.remove('is-visible');
      cueTimeoutId = null;
    }, 820);
  };

  const update = (state: HudUpdateState): void => {
    elWatts.textContent = String(Math.round(state.watts));
    elRpm.textContent = String(Math.round(state.cadence));

    const activeSpec = LANES[state.activeLane];
    elZonePill.textContent = `${activeSpec.zoneLabel} ${activeSpec.shortName}`;
    elZonePill.style.color = activeSpec.colorHex;
    topLeft.style.borderLeftColor = activeSpec.colorHex;

    elHarmonyPill.classList.toggle('is-active', state.harmonyActive);

    if (state.nextLane !== null) {
      const nextSpec = LANES[state.nextLane];
      elNextLabel.textContent = `NEXT: ${nextSpec.zoneLabel}`;
      elNextLabel.style.color = nextSpec.colorHex;
      elNextWatts.textContent = formatLaneWatts(state.nextLane, state.ftp);
      elNextWatts.style.color = nextSpec.colorHex;
    } else {
      elNextLabel.textContent = 'FINALE';
      elNextLabel.style.color = '#7ef6ff';
      elNextWatts.textContent = 'GLIDE';
      elNextWatts.style.color = '#7ef6ff';
    }

    elProgressFill.style.width = `${Math.round(Math.max(0, Math.min(1, state.progress)) * 100)}%`;
    elCombo.textContent = `x${state.combo}`;
    elCombo.style.color = state.harmonyActive ? '#ffe875' : '#a6f4ff';
    elScore.textContent = state.score.toLocaleString('en-US');
    elAcc.textContent = `${Math.round(state.accuracyPct)}%`;

    const gradeSign = state.grade > 0.05 ? '+' : '';
    elSectionMeta.textContent = `${state.track.title} • ${state.sectionName} (${gradeSign}${state.grade.toFixed(1)}%)`;

    if (state.track.index !== lastTrackIndex) {
      lastTrackIndex = state.track.index;
      trackButtons.forEach((btn, idx) => {
        btn.classList.toggle('is-selected', idx === state.track.index);
      });
    }

    // Update Watt labels only when rider FTP changes
    if (Math.round(state.ftp) !== lastFtp) {
      lastFtp = Math.round(state.ftp);
      for (let i = 0; i < 4; i++) {
        laneWattsEls[i].textContent = formatLaneWatts(i as LaneIndex, state.ftp);
      }
    }

    // Highlight active lane & next target lane on bottom tags
    for (let i = 0; i < 4; i++) {
      const tag = laneTags[i];
      const spec = LANES[i];
      const isActive = i === state.activeLane;
      const isTarget = i === state.nextLane;
      tag.classList.toggle('is-active', isActive);
      tag.classList.toggle('is-target', isTarget);
      tag.style.borderColor = isActive
        ? spec.colorHex
        : isTarget
          ? `${spec.colorHex}88`
          : 'rgba(255, 255, 255, 0.14)';
      tag.style.boxShadow = isActive ? `0 0 14px ${spec.colorHex}55` : 'none';
    }

    // Position live FTP cursor smoothly across the 4-zone bar
    // laneCoord: -0.5..3.5 maps to 0%..100%
    const pct = Math.max(2, Math.min(98, ((state.laneCoord + 0.5) / 4) * 100));
    elFtpCursor.style.left = `${pct.toFixed(1)}%`;
    elFtpCursor.style.background = activeSpec.glowHex;
    elFtpCursor.style.boxShadow = `0 0 12px ${activeSpec.colorHex}, 0 0 6px #ffffff`;
  };

  const showSummary = (summary: StageSummary | null): void => {
    if (!summary) {
      summaryOverlay.classList.remove('is-open');
      return;
    }
    elSumTitle.textContent = `${summary.track.title} — ${summary.track.subtitle}`;
    elSumScore.textContent = summary.score.toLocaleString('en-US');
    elSumAcc.textContent = `${Math.round(summary.accuracyPct)}%`;
    elSumCombo.textContent = `x${summary.maxCombo}`;
    elSumHarmony.textContent = `${Math.round(summary.harmonyPct)}%`;
    elSumNextBtn.textContent = `Next: ${summary.nextTrack.title} (${Math.ceil(summary.countdownSec)}s)`;
    summaryOverlay.classList.add('is-open');
  };

  const dispose = (): void => {
    if (cueTimeoutId !== null) window.clearTimeout(cueTimeoutId);
    for (const btn of trackButtons) {
      btn.removeEventListener('click', onTrackClick);
    }
    replayBtn.removeEventListener('click', callbacks.onReplayTrack);
    nextBtn.removeEventListener('click', callbacks.onNextTrack);
    root.remove();
  };

  return { update, showCue, showSummary, dispose };
}
