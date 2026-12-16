import { TOTAL_STRUCTURES, type CameraViewMode } from './constants';

export interface BouleHudState {
  cozyLevel: number;
  structuresBuilt: number;
  nextMilestoneName: string | null;
  energyProgress: number; // 0..1
  powerWatts: number;
  cadenceRpm: number;
  sparkles: number;
  swirlActive: boolean;
  isPedaling: boolean;
  cameraMode: CameraViewMode;
  autoOrbit: boolean;
}

export interface BouleHudCallbacks {
  onToggleCameraMode: () => void;
  onToggleAutoOrbit: () => void;
}

export interface BouleHud {
  update: (state: BouleHudState) => void;
  showToast: (title: string, subtitle?: string, tone?: 'build' | 'level' | 'swirl') => void;
  dispose: () => void;
}

const HUD_CSS = /* css */ `
.ban-hud {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 20;
  font-family: 'Outfit', system-ui, -apple-system, sans-serif;
  color: #fdf2dc;
  user-select: none;
}

/* Warm frosted walnut-glass filigree card inspired by bouleaneige.jpg */
.ban-card {
  position: relative;
  background: linear-gradient(160deg, rgba(36, 22, 14, 0.78), rgba(21, 13, 9, 0.72));
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1.5px solid rgba(232, 194, 122, 0.62);
  border-radius: 16px;
  box-shadow:
    0 12px 32px rgba(10, 5, 2, 0.48),
    inset 0 0 0 3px rgba(232, 194, 122, 0.12),
    inset 0 1px 0 rgba(255, 238, 196, 0.28);
  transition: box-shadow 0.35s ease, border-color 0.35s ease;
}

.ban-card.is-swirl {
  border-color: rgba(255, 222, 138, 0.92);
  box-shadow:
    0 12px 34px rgba(10, 5, 2, 0.52),
    0 0 22px rgba(255, 200, 96, 0.32),
    inset 0 0 0 3px rgba(255, 222, 138, 0.22);
}

.ban-filigree {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  width: 92px;
  height: 12px;
  pointer-events: none;
  opacity: 0.85;
}

.ban-filigree.top {
  top: -7px;
}

.ban-filigree.bottom {
  bottom: -7px;
  transform: translateX(-50%) scaleY(-1);
}

/* Top-Left Village Progress Card */
.ban-village-card {
  position: absolute;
  top: 62px;
  left: 20px;
  width: 244px;
  padding: 13px 15px 12px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.ban-row {
  display: flex;
  align-items: center;
  gap: 11px;
}

.ban-icon-wrap {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  background: radial-gradient(circle at 35% 30%, rgba(255, 214, 136, 0.24), rgba(120, 68, 28, 0.25));
  border: 1px solid rgba(235, 196, 124, 0.34);
}

.ban-title-col {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.ban-village-title {
  font-size: 1.05rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: #fff6e3;
  line-height: 1.15;
}

.ban-village-sub {
  font-size: 0.78rem;
  font-weight: 500;
  color: #e9c98f;
  margin-top: 2px;
}

.ban-divider {
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(232, 194, 122, 0.42), transparent);
}

.ban-struct-label {
  font-size: 0.74rem;
  color: rgba(247, 232, 202, 0.82);
  line-height: 1.2;
}

.ban-struct-value {
  font-size: 1.08rem;
  font-weight: 700;
  color: #fff6e0;
  font-variant-numeric: tabular-nums;
  line-height: 1.15;
  margin-top: 1px;
}

/* Énergie Féerique Next Structure Bar */
.ban-progress-wrap {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding-top: 2px;
}

.ban-progress-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  font-size: 0.7rem;
  color: #ebd09b;
}

.ban-next-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
  color: #ffe8b8;
}

.ban-progress-track {
  position: relative;
  height: 7px;
  border-radius: 999px;
  background: rgba(15, 9, 5, 0.65);
  border: 1px solid rgba(232, 194, 122, 0.32);
  overflow: hidden;
}

.ban-progress-fill {
  height: 100%;
  width: 0%;
  border-radius: 999px;
  background: linear-gradient(90deg, #c98d36 0%, #f5c96b 58%, #fff3c7 100%);
  box-shadow: 0 0 12px rgba(255, 212, 114, 0.75);
  transition: width 0.14s linear;
}

/* Top-Right Controls & Sparkles Card */
.ban-top-right {
  position: absolute;
  top: 62px;
  right: 20px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 11px;
  pointer-events: auto;
}

.ban-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 10px;
  border: 1px solid rgba(232, 194, 122, 0.36);
  background: rgba(68, 42, 24, 0.48);
  color: #fae8c3;
  font-family: inherit;
  font-size: 0.76rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease, transform 0.15s ease;
}

.ban-btn:hover {
  background: rgba(112, 70, 38, 0.65);
  border-color: rgba(255, 222, 148, 0.75);
}

.ban-btn:active {
  transform: scale(0.96);
}

.ban-btn.is-active {
  background: rgba(196, 140, 58, 0.34);
  border-color: rgba(255, 224, 146, 0.78);
  color: #fff6df;
}

.ban-sparkle-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 10px;
  background: rgba(24, 14, 8, 0.56);
  border: 1px solid rgba(232, 194, 122, 0.26);
  font-size: 0.8rem;
  font-weight: 700;
  color: #ffe299;
  font-variant-numeric: tabular-nums;
}

/* Bottom-Left Telemetry Card (Watts & RPM) */
.ban-telemetry-card {
  position: absolute;
  bottom: 24px;
  left: 20px;
  min-width: 146px;
  padding: 11px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ban-metric-row {
  display: flex;
  align-items: baseline;
  gap: 9px;
}

.ban-metric-icon {
  width: 18px;
  height: 18px;
  display: inline-grid;
  place-items: center;
  color: #f3c872;
  flex-shrink: 0;
  transform: translateY(2px);
}

.ban-metric-val {
  font-size: 1.38rem;
  font-weight: 700;
  line-height: 1;
  color: #fff6e2;
  font-variant-numeric: tabular-nums;
}

.ban-metric-unit {
  font-size: 0.8rem;
  font-weight: 600;
  color: #dfbe84;
  letter-spacing: 0.04em;
}

.ban-swirl-badge {
  margin-top: 2px;
  padding: 4px 8px;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(245, 184, 65, 0.28), rgba(255, 224, 130, 0.16));
  border: 1px solid rgba(255, 220, 128, 0.65);
  color: #ffe8a3;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  text-align: center;
  opacity: 0;
  max-height: 0;
  overflow: hidden;
  transition: opacity 0.3s ease, max-height 0.3s ease, margin 0.3s ease, padding 0.3s ease;
}

.ban-swirl-badge.is-visible {
  opacity: 1;
  max-height: 28px;
}

/* Gentle Upper-Center Unlock Toast */
.ban-toast {
  position: absolute;
  top: 64px;
  left: 50%;
  transform: translateX(-50%) translateY(-10px);
  padding: 9px 18px;
  border-radius: 999px;
  background: linear-gradient(135deg, rgba(44, 27, 15, 0.86), rgba(24, 15, 10, 0.82));
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1.5px solid rgba(246, 208, 128, 0.72);
  box-shadow: 0 10px 28px rgba(8, 4, 2, 0.45), 0 0 18px rgba(255, 204, 102, 0.22);
  text-align: center;
  opacity: 0;
  transition: opacity 0.38s ease, transform 0.38s ease;
  max-width: min(86vw, 420px);
}

.ban-toast.is-visible {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}

.ban-toast-title {
  font-size: 0.88rem;
  font-weight: 700;
  color: #fff3d1;
  letter-spacing: 0.02em;
}

.ban-toast-sub {
  font-size: 0.74rem;
  color: #e8c684;
  margin-top: 1px;
}

/* Cozy Idle Welcome Hint */
.ban-hint {
  position: absolute;
  bottom: 96px;
  left: 50%;
  transform: translateX(-50%);
  padding: 8px 16px;
  border-radius: 999px;
  background: rgba(28, 17, 11, 0.64);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid rgba(232, 194, 122, 0.38);
  color: #f6dfad;
  font-size: 0.78rem;
  font-weight: 500;
  white-space: nowrap;
  opacity: 0;
  transition: opacity 0.45s ease;
}

.ban-hint.is-visible {
  opacity: 1;
}

/* Mobile responsiveness — keep bottom-center completely clear above bottom: 84px SimulatorBar */
@media (max-width: 820px) {
  .ban-village-card {
    top: 58px;
    left: 12px;
    width: 196px;
    padding: 10px 11px 9px;
    gap: 6px;
  }

  .ban-icon-wrap {
    width: 28px;
    height: 28px;
  }

  .ban-village-title {
    font-size: 0.9rem;
  }

  .ban-struct-value {
    font-size: 0.95rem;
  }

  .ban-top-right {
    top: 58px;
    right: 12px;
    padding: 5px 8px;
    gap: 5px;
  }

  .ban-btn {
    padding: 5px 8px;
    font-size: 0.7rem;
  }

  .ban-btn-label {
    display: none;
  }

  .ban-telemetry-card {
    bottom: 92px;
    left: 12px;
    min-width: 118px;
    padding: 8px 12px;
  }

  .ban-metric-val {
    font-size: 1.15rem;
  }

  .ban-toast {
    top: 120px;
  }

  .ban-hint {
    bottom: 100px;
    font-size: 0.72rem;
    white-space: normal;
    text-align: center;
    max-width: 82vw;
  }
}
`;

const FILIGREE_SVG = /* html */ `
<svg viewBox="0 0 120 16" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M10 9 C26 9, 34 3, 48 6 C54 7.5, 57 3, 60 2 C63 3, 66 7.5, 72 6 C86 3, 94 9, 110 9"
    stroke="#e8c27a" stroke-width="1.35" stroke-linecap="round"/>
  <circle cx="60" cy="8.5" r="2.2" fill="#f5d590"/>
  <circle cx="42" cy="8.5" r="1.2" fill="#e8c27a"/>
  <circle cx="78" cy="8.5" r="1.2" fill="#e8c27a"/>
</svg>`;

export function createBouleHud(
  container: HTMLElement,
  callbacks: BouleHudCallbacks,
): BouleHud {
  const styleEl = document.createElement('style');
  styleEl.textContent = HUD_CSS;
  document.head.appendChild(styleEl);

  const root = document.createElement('div');
  root.className = 'ban-hud';
  root.innerHTML = /* html */ `
    <div class="ban-card ban-village-card" data-el="villageCard">
      <div class="ban-filigree top">${FILIGREE_SVG}</div>
      <div class="ban-filigree bottom">${FILIGREE_SVG}</div>

      <div class="ban-row">
        <div class="ban-icon-wrap" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="url(#banHeartGrad)">
            <defs>
              <linearGradient id="banHeartGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#ffd588"/>
                <stop offset="100%" stop-color="#e86f4c"/>
              </linearGradient>
            </defs>
            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
          </svg>
        </div>
        <div class="ban-title-col">
          <div class="ban-village-title">Village</div>
          <div class="ban-village-sub" data-el="cozyLevel">Niveau Cosy 1</div>
        </div>
      </div>

      <div class="ban-divider"></div>

      <div class="ban-row">
        <div class="ban-icon-wrap" aria-hidden="true">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#f2ca7d" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 10.5L12 3l9 7.5"/>
            <path d="M5 9.5V20h14V9.5"/>
            <path d="M9.5 20v-5.5h5V20"/>
          </svg>
        </div>
        <div class="ban-title-col">
          <div class="ban-struct-label">Structures construites</div>
          <div class="ban-struct-value" data-el="structCount">0/${TOTAL_STRUCTURES}</div>
        </div>
      </div>

      <div class="ban-progress-wrap">
        <div class="ban-progress-meta">
          <span class="ban-next-name" data-el="nextName">Prochain : Grand Sapin de Noël</span>
          <span data-el="energyPct">0%</span>
        </div>
        <div class="ban-progress-track">
          <div class="ban-progress-fill" data-el="energyFill"></div>
        </div>
      </div>
    </div>

    <div class="ban-card ban-top-right">
      <div class="ban-filigree top">${FILIGREE_SVG}</div>
      <div class="ban-filigree bottom">${FILIGREE_SVG}</div>
      <button type="button" class="ban-btn" data-el="camBtn" title="Changer d’angle de vue">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="11" cy="11" r="7"/>
          <path d="M21 21l-4.35-4.35"/>
        </svg>
        <span class="ban-btn-label" data-el="camLabel">Vue Globale</span>
      </button>
      <button type="button" class="ban-btn is-active" data-el="orbitBtn" title="Activer ou mettre en pause la rotation douce">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 12a9 9 0 1 1-2.64-6.36"/>
          <polyline points="21 3 21 9 15 9"/>
        </svg>
      </button>
      <div class="ban-sparkle-pill" title="Éclats féeriques">
        <span aria-hidden="true">✦</span>
        <span data-el="sparkles">0</span>
      </div>
    </div>

    <div class="ban-card ban-telemetry-card" data-el="teleCard">
      <div class="ban-filigree top">${FILIGREE_SVG}</div>
      <div class="ban-filigree bottom">${FILIGREE_SVG}</div>
      <div class="ban-metric-row">
        <span class="ban-metric-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>
          </svg>
        </span>
        <span class="ban-metric-val" data-el="watts">0</span>
        <span class="ban-metric-unit">W</span>
      </div>
      <div class="ban-metric-row">
        <span class="ban-metric-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="3.5"/>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
          </svg>
        </span>
        <span class="ban-metric-val" data-el="rpm">0</span>
        <span class="ban-metric-unit">RPM</span>
      </div>
      <div class="ban-swirl-badge" data-el="swirlBadge">✦ Tourbillon Doré</div>
    </div>

    <div class="ban-toast" data-el="toast">
      <div class="ban-toast-title" data-el="toastTitle"></div>
      <div class="ban-toast-sub" data-el="toastSub"></div>
    </div>

    <div class="ban-hint is-visible" data-el="hint">
      Pédalez doucement pour remonter la boîte à musique et bâtir votre village de Noël
    </div>
  `;

  container.appendChild(root);

  const q = <T extends HTMLElement>(key: string): T => {
    const el = root.querySelector<T>(`[data-el="${key}"]`);
    if (!el) throw new Error(`Missing HUD element ${key}`);
    return el;
  };

  const villageCard = q<HTMLDivElement>('villageCard');
  const teleCard = q<HTMLDivElement>('teleCard');
  const cozyLevelEl = q<HTMLDivElement>('cozyLevel');
  const structCountEl = q<HTMLDivElement>('structCount');
  const nextNameEl = q<HTMLSpanElement>('nextName');
  const energyPctEl = q<HTMLSpanElement>('energyPct');
  const energyFillEl = q<HTMLDivElement>('energyFill');
  const camBtn = q<HTMLButtonElement>('camBtn');
  const camLabelEl = q<HTMLSpanElement>('camLabel');
  const orbitBtn = q<HTMLButtonElement>('orbitBtn');
  const sparklesEl = q<HTMLSpanElement>('sparkles');
  const wattsEl = q<HTMLSpanElement>('watts');
  const rpmEl = q<HTMLSpanElement>('rpm');
  const swirlBadge = q<HTMLDivElement>('swirlBadge');
  const toastEl = q<HTMLDivElement>('toast');
  const toastTitleEl = q<HTMLDivElement>('toastTitle');
  const toastSubEl = q<HTMLDivElement>('toastSub');
  const hintEl = q<HTMLDivElement>('hint');

  const onCamClick = () => callbacks.onToggleCameraMode();
  const onOrbitClick = () => callbacks.onToggleAutoOrbit();
  camBtn.addEventListener('click', onCamClick);
  orbitBtn.addEventListener('click', onOrbitClick);

  let toastTimer = 0;
  let lastLevel = -1;
  let lastBuilt = -1;
  let lastWatts = -1;
  let lastRpm = -1;
  let lastSparkles = -1;
  let lastCamMode: CameraViewMode | null = null;
  let lastAutoOrbit: boolean | null = null;
  let lastNextName: string | null | undefined = undefined;
  let lastSwirl: boolean | null = null;
  let hasPedaledOnce = false;

  return {
    update(state) {
      if (state.isPedaling) hasPedaledOnce = true;

      if (state.cozyLevel !== lastLevel) {
        lastLevel = state.cozyLevel;
        cozyLevelEl.textContent = `Niveau Cosy ${state.cozyLevel}`;
      }

      if (state.structuresBuilt !== lastBuilt) {
        lastBuilt = state.structuresBuilt;
        structCountEl.textContent = `${state.structuresBuilt}/${TOTAL_STRUCTURES}`;
      }

      if (state.nextMilestoneName !== lastNextName) {
        lastNextName = state.nextMilestoneName;
        nextNameEl.textContent = state.nextMilestoneName
          ? `Prochain : ${state.nextMilestoneName}`
          : 'Village Complet · Féerie Continue';
      }

      const pct = Math.max(0, Math.min(100, Math.round(state.energyProgress * 100)));
      energyPctEl.textContent = `${pct}%`;
      energyFillEl.style.width = `${pct}%`;

      const w = Math.round(state.powerWatts);
      if (w !== lastWatts) {
        lastWatts = w;
        wattsEl.textContent = String(w);
      }

      const r = Math.round(state.cadenceRpm);
      if (r !== lastRpm) {
        lastRpm = r;
        rpmEl.textContent = String(r);
      }

      const sp = Math.floor(state.sparkles);
      if (sp !== lastSparkles) {
        lastSparkles = sp;
        sparklesEl.textContent = sp.toLocaleString('fr-FR');
      }

      if (state.cameraMode !== lastCamMode) {
        lastCamMode = state.cameraMode;
        camLabelEl.textContent = state.cameraMode === 'global' ? 'Vue Globale' : 'Vue Village';
        camBtn.classList.toggle('is-active', state.cameraMode === 'village');
      }

      if (state.autoOrbit !== lastAutoOrbit) {
        lastAutoOrbit = state.autoOrbit;
        orbitBtn.classList.toggle('is-active', state.autoOrbit);
      }

      if (state.swirlActive !== lastSwirl) {
        lastSwirl = state.swirlActive;
        villageCard.classList.toggle('is-swirl', state.swirlActive);
        teleCard.classList.toggle('is-swirl', state.swirlActive);
        swirlBadge.classList.toggle('is-visible', state.swirlActive);
      }

      hintEl.classList.toggle('is-visible', !hasPedaledOnce && state.structuresBuilt === 0);
    },

    showToast(title, subtitle, tone = 'build') {
      toastTitleEl.textContent = title;
      toastSubEl.textContent = subtitle ?? '';
      toastSubEl.style.display = subtitle ? 'block' : 'none';
      toastEl.style.borderColor =
        tone === 'level'
          ? 'rgba(255, 224, 132, 0.95)'
          : tone === 'swirl'
            ? 'rgba(255, 204, 102, 0.9)'
            : 'rgba(246, 208, 128, 0.72)';
      toastEl.classList.add('is-visible');

      if (toastTimer) {
        window.clearTimeout(toastTimer);
      }
      toastTimer = window.setTimeout(() => {
        toastEl.classList.remove('is-visible');
        toastTimer = 0;
      }, 2900);
    },

    dispose() {
      if (toastTimer) {
        window.clearTimeout(toastTimer);
      }
      camBtn.removeEventListener('click', onCamClick);
      orbitBtn.removeEventListener('click', onOrbitClick);
      root.remove();
      styleEl.remove();
    },
  };
}
