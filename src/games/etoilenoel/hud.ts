export interface HudState {
  watts: number;
  rpm: number;
  villageLit: number;
  villageTarget: number;
  chapterName: string;
  magicGlowPct: number; // 0..100
  blessingReady: boolean;
  blessingActive: boolean;
  isCoastingLong: boolean;
}

export interface EtoileNoelHud {
  update: (state: HudState) => void;
  showToast: (text: string) => void;
  dispose: () => void;
}

const STYLE_ID = 'etoilenoel-hud-styles';

const HUD_CSS = `
.en-hud-root {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 10;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  color: #f8f4e8;
  user-select: none;
  overflow: hidden;
}

.en-panel {
  position: relative;
  background: linear-gradient(155deg, rgba(44, 62, 94, 0.62) 0%, rgba(25, 38, 62, 0.54) 100%);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(247, 214, 134, 0.5);
  border-radius: 14px;
  box-shadow:
    0 8px 28px rgba(7, 14, 30, 0.36),
    inset 0 1px 0 rgba(255, 245, 214, 0.28),
    inset 0 0 18px rgba(248, 212, 126, 0.08);
}

.en-filigree-tl,
.en-filigree-br,
.en-filigree-top {
  position: absolute;
  pointer-events: none;
  opacity: 0.92;
  filter: drop-shadow(0 0 4px rgba(255, 212, 118, 0.45));
}

.en-filigree-tl {
  top: -5px;
  left: -5px;
  width: 34px;
  height: 34px;
}

.en-filigree-br {
  bottom: -5px;
  right: -5px;
  width: 32px;
  height: 32px;
  transform: rotate(180deg);
}

.en-filigree-top {
  top: -9px;
  left: 50%;
  transform: translateX(-50%);
  width: 78px;
  height: 16px;
}

/* Top-Left Telemetry Badge (respecting top: 56px shell clearance) */
.en-telemetry {
  position: absolute;
  top: 56px;
  left: 16px;
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 9px 16px 9px 13px;
  min-width: 138px;
}

.en-bike-icon {
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  filter: drop-shadow(0 0 6px rgba(255, 210, 112, 0.4));
}

.en-metrics {
  display: flex;
  flex-direction: column;
  line-height: 1.12;
  gap: 2px;
}

.en-watts {
  font-size: 21px;
  font-weight: 700;
  letter-spacing: 0.01em;
  color: #fffbf0;
  text-shadow: 0 1px 8px rgba(255, 206, 112, 0.3);
  font-variant-numeric: tabular-nums;
}

.en-rpm {
  font-size: 16px;
  font-weight: 600;
  color: rgba(242, 236, 224, 0.9);
  font-variant-numeric: tabular-nums;
}

.en-unit {
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.05em;
  color: rgba(246, 222, 166, 0.85);
  margin-left: 3px;
}

/* Top-Center Village Progress Badge (at top: 56px) */
.en-village {
  position: absolute;
  top: 56px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 8px 20px 8px 14px;
  white-space: nowrap;
}

.en-lantern-icon {
  width: 30px;
  height: 34px;
  flex-shrink: 0;
  filter: drop-shadow(0 0 9px rgba(255, 194, 78, 0.65));
}

.en-village-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.en-village-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.en-village-label {
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0.02em;
  color: rgba(248, 243, 232, 0.92);
}

.en-village-count {
  font-size: 17px;
  font-weight: 700;
  color: #ffe39b;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 0 10px rgba(255, 206, 98, 0.45);
}

.en-chapter-name {
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.04em;
  color: rgba(188, 235, 222, 0.88);
  text-shadow: 0 1px 4px rgba(10, 22, 42, 0.6);
}

/* Poetic Floating French Toast */
.en-toast {
  position: absolute;
  top: 124px;
  left: 50%;
  transform: translate(-50%, -8px);
  padding: 7px 18px;
  border-radius: 999px;
  background: linear-gradient(135deg, rgba(32, 48, 78, 0.72), rgba(20, 34, 58, 0.66));
  border: 1px solid rgba(252, 220, 140, 0.55);
  box-shadow: 0 6px 22px rgba(8, 16, 36, 0.4), 0 0 18px rgba(255, 212, 112, 0.22);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: #fff6dc;
  opacity: 0;
  transition: opacity 0.45s ease, transform 0.45s ease;
  white-space: nowrap;
}

.en-toast.en-visible {
  opacity: 1;
  transform: translate(-50%, 0);
}

/* Bottom-Left Magic Glow Gauge (safely above bottom: 84px mobile SimulatorBar) */
.en-magic-wrap {
  position: absolute;
  bottom: 92px;
  left: 16px;
  width: min(260px, calc(46vw - 20px));
  min-width: 178px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.en-magic-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4px 0 18px;
}

.en-magic-title {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.03em;
  color: #fff4d6;
  text-shadow: 0 1px 8px rgba(10, 18, 36, 0.85), 0 0 10px rgba(255, 212, 118, 0.35);
}

.en-magic-pct {
  font-size: 11px;
  font-weight: 600;
  color: rgba(255, 228, 160, 0.9);
  font-variant-numeric: tabular-nums;
  text-shadow: 0 1px 6px rgba(10, 18, 36, 0.8);
}

.en-magic-frame {
  position: relative;
  display: flex;
  align-items: center;
  padding-left: 14px;
}

.en-magic-swirl {
  position: absolute;
  left: -2px;
  bottom: -6px;
  width: 28px;
  height: 36px;
  pointer-events: none;
  filter: drop-shadow(0 0 6px rgba(255, 210, 110, 0.6));
}

.en-magic-track {
  position: relative;
  width: 100%;
  height: 15px;
  border-radius: 999px;
  background: rgba(20, 32, 56, 0.62);
  border: 1.5px solid rgba(248, 214, 134, 0.72);
  box-shadow:
    0 4px 16px rgba(6, 12, 26, 0.45),
    inset 0 1px 4px rgba(0, 0, 0, 0.45);
  overflow: hidden;
  transition: box-shadow 0.4s ease, border-color 0.4s ease;
}

.en-magic-wrap.en-ready .en-magic-track {
  border-color: rgba(255, 236, 174, 0.95);
  box-shadow:
    0 0 18px rgba(255, 214, 108, 0.55),
    inset 0 1px 4px rgba(0, 0, 0, 0.35);
}

.en-magic-fill {
  position: relative;
  height: 100%;
  width: 0%;
  border-radius: 999px;
  background: linear-gradient(
    90deg,
    #d4952b 0%,
    #f6c758 45%,
    #ffe699 82%,
    #fff9e0 100%
  );
  box-shadow: 0 0 14px rgba(255, 216, 116, 0.85);
  transition: width 0.14s ease-out;
}

.en-magic-fill::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    110deg,
    transparent 20%,
    rgba(255, 255, 255, 0.55) 48%,
    transparent 76%
  );
  background-size: 200% 100%;
  animation: enShimmer 2.8s linear infinite;
}

.en-magic-hint {
  padding-left: 18px;
  font-size: 11px;
  font-weight: 500;
  color: rgba(255, 236, 184, 0.92);
  text-shadow: 0 1px 6px rgba(8, 16, 32, 0.85);
  opacity: 0;
  transform: translateY(3px);
  transition: opacity 0.35s ease, transform 0.35s ease;
  min-height: 14px;
}

.en-magic-hint.en-show {
  opacity: 1;
  transform: translateY(0);
}

/* Gentle Cozy Invitation Pill when completely idle */
.en-idle-pill {
  position: absolute;
  bottom: 152px;
  left: 50%;
  transform: translateX(-50%);
  padding: 7px 16px;
  border-radius: 999px;
  background: rgba(24, 38, 64, 0.62);
  border: 1px solid rgba(246, 214, 140, 0.42);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  font-size: 12.5px;
  color: rgba(255, 246, 224, 0.92);
  letter-spacing: 0.02em;
  opacity: 0;
  transition: opacity 0.5s ease;
  white-space: nowrap;
}

.en-idle-pill.en-show {
  opacity: 1;
}

@keyframes enShimmer {
  0% { background-position: 180% 0; }
  100% { background-position: -180% 0; }
}

@media (max-width: 640px) {
  .en-telemetry {
    left: 10px;
    padding: 7px 11px 7px 9px;
    min-width: 112px;
    gap: 8px;
  }
  .en-bike-icon {
    width: 24px;
    height: 24px;
  }
  .en-watts {
    font-size: 17px;
  }
  .en-rpm {
    font-size: 13px;
  }
  .en-village {
    padding: 6px 13px 6px 10px;
    gap: 8px;
  }
  .en-lantern-icon {
    width: 22px;
    height: 26px;
  }
  .en-village-label {
    font-size: 11.5px;
  }
  .en-village-count {
    font-size: 14.5px;
  }
  .en-chapter-name {
    font-size: 10px;
  }
  .en-magic-wrap {
    left: 10px;
    bottom: 92px;
    min-width: 156px;
  }
  .en-toast {
    top: 116px;
    font-size: 12.5px;
    padding: 6px 14px;
  }
}
`;

const FILIGREE_CORNER_SVG = `
<svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M5 27C5 14 10 7 24 6M8 21C8 14 13 10 20 9.5M4 13C4 8 8 4 13 4C11 7 11 10 14 11" stroke="#f7d686" stroke-width="1.4" stroke-linecap="round"/>
  <circle cx="7" cy="7" r="1.8" fill="#ffe9ad"/>
</svg>
`;

const FILIGREE_TOP_SVG = `
<svg viewBox="0 0 80 18" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M8 13C18 13 28 11 40 4C52 11 62 13 72 13" stroke="#f7d686" stroke-width="1.3" stroke-linecap="round"/>
  <path d="M40 1L43.2 6.5L40 12L36.8 6.5L40 1Z" fill="#ffebae"/>
  <circle cx="24" cy="11.2" r="1.3" fill="#f7d686"/>
  <circle cx="56" cy="11.2" r="1.3" fill="#f7d686"/>
</svg>
`;

const BIKE_ICON_SVG = `
<svg class="en-bike-icon" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
  <circle cx="15" cy="24" r="6.5" stroke="#f6cf78" stroke-width="2.1"/>
  <circle cx="15" cy="24" r="1.8" fill="#ffe9ad"/>
  <path d="M15 24L22 14M10 13.5H17.5M14 13.5L16 17.5M22 14L27.5 10.5H24M24.5 11.5L26 9M8 31H24" stroke="#f6cf78" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
`;

const LANTERN_ICON_SVG = `
<svg class="en-lantern-icon" viewBox="0 0 32 38" fill="none" xmlns="http://www.w3.org/2000/svg">
  <circle cx="16" cy="4.5" r="2.2" stroke="#f7d686" stroke-width="1.5"/>
  <path d="M10 11L16 6.5L22 11H10Z" fill="#d9a141" stroke="#ffe5a3" stroke-width="1.2"/>
  <path d="M11 11.5H21L19.6 28.5H12.4L11 11.5Z" fill="url(#enLanternGlow)" stroke="#f7d686" stroke-width="1.4"/>
  <path d="M16 11.5V28.5" stroke="#c98f32" stroke-width="1"/>
  <ellipse cx="16" cy="20" rx="2.6" ry="4.2" fill="#fff6d4"/>
  <path d="M10.5 29H21.5L19.5 32.5H12.5L10.5 29Z" fill="#d9a141" stroke="#ffe5a3" stroke-width="1.1"/>
  <defs>
    <radialGradient id="enLanternGlow" cx="0.5" cy="0.5" r="0.6">
      <stop offset="0%" stop-color="#fff4c4"/>
      <stop offset="60%" stop-color="#ffbb4d"/>
      <stop offset="100%" stop-color="#c47824"/>
    </radialGradient>
  </defs>
</svg>
`;

const MAGIC_SWIRL_SVG = `
<svg class="en-magic-swirl" viewBox="0 0 32 40" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M18 32C9 32 4 25 6 16C7.5 9 13 5 18 5C21 5 22.5 7.5 20.5 10C18.8 12 15.5 11.5 15 9.2" stroke="#f8d684" stroke-width="1.8" stroke-linecap="round"/>
  <path d="M10 29C7 33 10 37 15 36" stroke="#f8d684" stroke-width="1.3" stroke-linecap="round"/>
  <circle cx="18" cy="5" r="1.6" fill="#fff0be"/>
</svg>
`;

export function createEtoileNoelHud(container: HTMLElement): EtoileNoelHud {
  // Inject scoped stylesheet once
  let styleEl = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  let ownsStyle = false;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    styleEl.textContent = HUD_CSS;
    document.head.appendChild(styleEl);
    ownsStyle = true;
  }

  const root = document.createElement('div');
  root.className = 'en-hud-root';

  root.innerHTML = `
    <div class="en-panel en-telemetry">
      <div class="en-filigree-tl">${FILIGREE_CORNER_SVG}</div>
      ${BIKE_ICON_SVG}
      <div class="en-metrics">
        <div class="en-watts"><span data-en="watts">0</span><span class="en-unit">W</span></div>
        <div class="en-rpm"><span data-en="rpm">0</span><span class="en-unit">RPM</span></div>
      </div>
    </div>

    <div class="en-panel en-village">
      <div class="en-filigree-top">${FILIGREE_TOP_SVG}</div>
      <div class="en-filigree-tl">${FILIGREE_CORNER_SVG}</div>
      <div class="en-filigree-br">${FILIGREE_CORNER_SVG}</div>
      ${LANTERN_ICON_SVG}
      <div class="en-village-text">
        <div class="en-village-row">
          <span class="en-village-label">Village Illuminé</span>
          <span class="en-village-count" data-en="village">00/25</span>
        </div>
        <div class="en-chapter-name" data-en="chapter">Hameau Enneigé</div>
      </div>
    </div>

    <div class="en-toast" data-en="toast"></div>

    <div class="en-idle-pill" data-en="idle">✨ Pédalez doucement pour éveiller la vallée enneigée…</div>

    <div class="en-magic-wrap" data-en="magicWrap">
      <div class="en-magic-header">
        <span class="en-magic-title">Magie de Noël</span>
        <span class="en-magic-pct" data-en="magicPct">0 %</span>
      </div>
      <div class="en-magic-frame">
        ${MAGIC_SWIRL_SVG}
        <div class="en-magic-track">
          <div class="en-magic-fill" data-en="magicFill"></div>
        </div>
      </div>
      <div class="en-magic-hint" data-en="magicHint">✨ Un doux élan réveille la bénédiction</div>
    </div>
  `;

  container.appendChild(root);

  const wattsEl = root.querySelector('[data-en="watts"]') as HTMLElement;
  const rpmEl = root.querySelector('[data-en="rpm"]') as HTMLElement;
  const villageEl = root.querySelector('[data-en="village"]') as HTMLElement;
  const chapterEl = root.querySelector('[data-en="chapter"]') as HTMLElement;
  const toastEl = root.querySelector('[data-en="toast"]') as HTMLElement;
  const idleEl = root.querySelector('[data-en="idle"]') as HTMLElement;
  const magicWrapEl = root.querySelector('[data-en="magicWrap"]') as HTMLElement;
  const magicPctEl = root.querySelector('[data-en="magicPct"]') as HTMLElement;
  const magicFillEl = root.querySelector('[data-en="magicFill"]') as HTMLElement;
  const magicHintEl = root.querySelector('[data-en="magicHint"]') as HTMLElement;

  let toastTimer: number | null = null;
  let lastWatts = -1;
  let lastRpm = -1;
  let lastVillageStr = '';
  let lastChapter = '';
  let lastPct = -1;

  function showToast(text: string): void {
    toastEl.textContent = text;
    toastEl.classList.add('en-visible');
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
    }
    toastTimer = window.setTimeout(() => {
      toastEl.classList.remove('en-visible');
      toastTimer = null;
    }, 3100);
  }

  function update(state: HudState): void {
    const w = Math.round(state.watts);
    if (w !== lastWatts) {
      lastWatts = w;
      wattsEl.textContent = String(w);
    }

    const r = Math.round(state.rpm);
    if (r !== lastRpm) {
      lastRpm = r;
      rpmEl.textContent = String(r);
    }

    const vStr = `${String(state.villageLit).padStart(2, '0')}/${state.villageTarget}`;
    if (vStr !== lastVillageStr) {
      lastVillageStr = vStr;
      villageEl.textContent = vStr;
    }

    if (state.chapterName !== lastChapter) {
      lastChapter = state.chapterName;
      chapterEl.textContent = state.chapterName;
    }

    const pct = Math.max(0, Math.min(100, Math.round(state.magicGlowPct)));
    if (pct !== lastPct) {
      lastPct = pct;
      magicPctEl.textContent = `${pct} %`;
      magicFillEl.style.width = `${pct}%`;
    }

    magicWrapEl.classList.toggle(
      'en-ready',
      state.blessingReady || state.blessingActive,
    );
    magicHintEl.classList.toggle(
      'en-show',
      state.blessingReady && !state.blessingActive,
    );
    idleEl.classList.toggle('en-show', state.isCoastingLong);
  }

  function dispose(): void {
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
      toastTimer = null;
    }
    root.remove();
    if (ownsStyle && styleEl) {
      styleEl.remove();
    }
  }

  return {
    update,
    showToast,
    dispose,
  };
}
