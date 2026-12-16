import { LOCK_CADENCE_MIN_RPM, LOCK_CADENCE_OPT_MAX, LOCK_CADENCE_OPT_MIN } from './constants';

export interface ProjectedLockReticle {
  x: number; // screen px
  y: number; // screen px
  visible: boolean;
  isPriority: boolean; // gold vs cyan
  hpRatio: number;
  label: string;
}

export interface StarWattHudState {
  watts: number;
  ftpRatio: number;
  cadence: number;
  cadenceLocked: boolean;
  cadenceOptimal: boolean;
  shield: number; // 0..100
  shieldRecharging: boolean;
  shieldRebooting: boolean;
  missileCharge: number; // 0..1
  missileReady: boolean;
  barrelRollActive: boolean;
  altitudeNorm: number; // 0..1
  safeMinNorm: number | null;
  safeMaxNorm: number | null;
  score: number;
  combo: number;
  sector: number;
  bossActive: boolean;
  bossName: string;
  bossHpRatio: number;
  bossShieldPodsLeft: number;
  appliedGrade: number;
  warningText: string | null;
  warningTone: 'up' | 'down' | 'mid' | 'boss' | null;
  calloutText: string | null;
  calloutTone: 'cyan' | 'gold' | 'red';
  damageFlash: number; // 0..1
  boostFlash: number; // 0..1
  reticles: ProjectedLockReticle[];
}

export interface StarWattHud {
  update: (state: StarWattHudState) => void;
  dispose: () => void;
}

const MAX_RETICLE_NODES = 6;
const SHIELD_SEGMENTS = 10;
const POWER_SEGMENTS = 8;
const RPM_ARC_SEGMENTS = 18;

const HUD_STYLES = /* css */ `
.sw-hud {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  font-family: 'Outfit', system-ui, sans-serif;
  color: #e6f8ff;
  user-select: none;
}

.sw-vignette-dmg {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 50%, transparent 45%, rgba(255, 42, 42, 0.58) 100%);
  opacity: 0;
  transition: opacity 80ms linear;
}

.sw-vignette-boost {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 50%, transparent 52%, rgba(56, 232, 255, 0.42) 100%);
  opacity: 0;
  transition: opacity 90ms linear;
}

/* Subtle tactical center crosshair & curved brackets matching starwatt.jpg */
.sw-center-sight {
  position: absolute;
  left: 50%;
  top: 47%;
  width: 240px;
  height: 150px;
  transform: translate(-50%, -50%);
  opacity: 0.48;
  transition: opacity 180ms ease;
}
.sw-center-sight.locked {
  opacity: 0.82;
}

/* Dynamic 3D-projected Hexagonal LOCK-ON Reticles */
.sw-reticle-layer {
  position: absolute;
  inset: 0;
}
.sw-reticle {
  position: absolute;
  left: 0;
  top: 0;
  width: 82px;
  height: 92px;
  margin-left: -41px;
  margin-top: -41px;
  display: flex;
  flex-direction: column;
  align-items: center;
  will-change: transform, opacity;
  opacity: 0;
}
.sw-reticle-svg {
  width: 74px;
  height: 74px;
  filter: drop-shadow(0 0 8px rgba(56, 232, 255, 0.75));
}
.sw-reticle.priority .sw-reticle-svg {
  filter: drop-shadow(0 0 10px rgba(255, 196, 56, 0.85));
}
.sw-reticle-outer {
  transform-origin: 50% 50%;
  animation: sw-hex-spin 7s linear infinite;
}
@keyframes sw-hex-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
.sw-reticle-label {
  margin-top: -3px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #67e8f9;
  text-shadow: 0 0 6px rgba(56, 232, 255, 0.85), 0 1px 2px rgba(0, 0, 0, 0.9);
  white-space: nowrap;
}
.sw-reticle.priority .sw-reticle-label {
  color: #ffd166;
  text-shadow: 0 0 8px rgba(255, 180, 32, 0.9), 0 1px 2px rgba(0, 0, 0, 0.9);
}
.sw-reticle-hp {
  width: 44px;
  height: 3px;
  margin-top: 2px;
  background: rgba(8, 22, 36, 0.72);
  border-radius: 2px;
  overflow: hidden;
}
.sw-reticle-hp-fill {
  height: 100%;
  background: #38e8ff;
  transition: width 80ms linear;
}
.sw-reticle.priority .sw-reticle-hp-fill {
  background: #ffb703;
}

/* Top-Right Status Cluster (clears top: 56px shell bar) */
.sw-top-right {
  position: absolute;
  top: 62px;
  right: 16px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
}
.sw-score-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 7px 14px;
  background: linear-gradient(135deg, rgba(8, 24, 42, 0.72), rgba(10, 36, 58, 0.56));
  border: 1px solid rgba(56, 232, 255, 0.45);
  border-radius: 10px 4px 10px 4px;
  backdrop-filter: blur(8px);
  box-shadow: 0 0 18px rgba(14, 165, 233, 0.18), inset 0 0 12px rgba(56, 232, 255, 0.08);
}
.sw-stat {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}
.sw-stat-label {
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: rgba(148, 224, 245, 0.75);
}
.sw-stat-val {
  font-family: 'JetBrains Mono', monospace;
  font-size: 18px;
  font-weight: 800;
  line-height: 1.1;
  color: #f0fdff;
  text-shadow: 0 0 10px rgba(56, 232, 255, 0.45);
}
.sw-combo-val {
  color: #ffd166;
  text-shadow: 0 0 10px rgba(255, 196, 56, 0.6);
}
.sw-sector-pill {
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.12em;
  padding: 3px 8px;
  border-radius: 4px;
  background: rgba(56, 232, 255, 0.14);
  border: 1px solid rgba(56, 232, 255, 0.42);
  color: #7ef9ff;
}

/* Boss Integrity Bar (Top Center below 56px shell bar) */
.sw-boss-panel {
  position: absolute;
  top: 62px;
  left: 50%;
  transform: translateX(-50%);
  width: min(360px, 56vw);
  padding: 7px 14px;
  background: linear-gradient(180deg, rgba(42, 10, 18, 0.82), rgba(20, 8, 16, 0.72));
  border: 1px solid rgba(255, 77, 58, 0.65);
  border-radius: 8px;
  backdrop-filter: blur(8px);
  box-shadow: 0 0 22px rgba(255, 59, 48, 0.28);
  opacity: 0;
  transition: opacity 220ms ease;
}
.sw-boss-panel.visible {
  opacity: 1;
}
.sw-boss-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 5px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.12em;
  color: #ff9c8a;
}
.sw-boss-grade {
  color: #ffd166;
  background: rgba(255, 160, 28, 0.18);
  border: 1px solid rgba(255, 180, 40, 0.5);
  padding: 1px 6px;
  border-radius: 4px;
}
.sw-boss-track {
  width: 100%;
  height: 8px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 4px;
  overflow: hidden;
}
.sw-boss-fill {
  height: 100%;
  background: linear-gradient(90deg, #ff3b30, #ff9500);
  box-shadow: 0 0 10px rgba(255, 92, 48, 0.8);
  transition: width 100ms linear;
}

/* Hazard Warning & Action Callout Banner */
.sw-warning-banner {
  position: absolute;
  top: 122px;
  left: 50%;
  transform: translateX(-50%);
  padding: 6px 16px;
  border-radius: 6px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.12em;
  white-space: nowrap;
  background: rgba(12, 24, 38, 0.78);
  border: 1px solid rgba(255, 179, 71, 0.75);
  color: #ffe08a;
  box-shadow: 0 0 18px rgba(255, 155, 36, 0.3);
  opacity: 0;
  transition: opacity 150ms ease;
}
.sw-warning-banner.visible {
  opacity: 1;
}
.sw-warning-banner.tone-up {
  border-color: rgba(56, 232, 255, 0.85);
  color: #7ef9ff;
}
.sw-warning-banner.tone-boss {
  border-color: rgba(255, 72, 56, 0.85);
  color: #ff9c8a;
}

.sw-callout {
  position: absolute;
  top: 158px;
  left: 50%;
  transform: translateX(-50%);
  padding: 5px 14px;
  border-radius: 999px;
  background: rgba(8, 16, 28, 0.72);
  border: 1px solid rgba(56, 232, 255, 0.36);
  backdrop-filter: blur(8px);
  font-family: 'JetBrains Mono', monospace;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  white-space: nowrap;
  text-shadow: 0 0 10px rgba(56, 232, 255, 0.75), 0 1px 3px rgba(0, 0, 0, 0.9);
  opacity: 0;
  transition: opacity 160ms ease;
}
.sw-callout.visible {
  opacity: 1;
}
.sw-callout.gold {
  color: #ffd166;
  text-shadow: 0 0 14px rgba(255, 196, 56, 0.9), 0 2px 4px rgba(0, 0, 0, 0.9);
}
.sw-callout.red {
  color: #ff6b6b;
  text-shadow: 0 0 14px rgba(255, 59, 48, 0.9), 0 2px 4px rgba(0, 0, 0, 0.9);
}

/* Bottom-Left Angled Sci-Fi Cyan Glass Card (Watts, Shield & Altitude — clears bottom: 84px!) */
.sw-bottom-left {
  position: absolute;
  left: 16px;
  bottom: 92px;
  display: flex;
  align-items: flex-end;
  gap: 10px;
}
.sw-alt-rail {
  position: relative;
  width: 14px;
  height: 92px;
  background: rgba(8, 24, 42, 0.72);
  border: 1px solid rgba(56, 232, 255, 0.45);
  border-radius: 6px;
  overflow: hidden;
}
.sw-alt-safe {
  position: absolute;
  left: 2px;
  right: 2px;
  background: rgba(56, 232, 255, 0.28);
  border-top: 1px solid rgba(126, 249, 255, 0.8);
  border-bottom: 1px solid rgba(126, 249, 255, 0.8);
  opacity: 0;
  transition: opacity 120ms ease;
}
.sw-alt-marker {
  position: absolute;
  left: 1px;
  right: 1px;
  height: 5px;
  border-radius: 3px;
  background: #7ef9ff;
  box-shadow: 0 0 8px #38e8ff;
}

.sw-power-card {
  position: relative;
  min-width: 224px;
  padding: 10px 14px 11px;
  background: linear-gradient(125deg, rgba(7, 26, 46, 0.8), rgba(9, 42, 66, 0.62));
  border: 1.5px solid rgba(56, 232, 255, 0.68);
  clip-path: polygon(12px 0, 100% 0, calc(100% - 12px) 100%, 0 100%);
  backdrop-filter: blur(8px);
  box-shadow: 0 0 20px rgba(14, 165, 233, 0.25), inset 0 0 16px rgba(56, 232, 255, 0.14);
}
.sw-power-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 6px;
}
.sw-watts-readout {
  display: flex;
  align-items: baseline;
  gap: 4px;
}
.sw-watts-num {
  font-family: 'JetBrains Mono', monospace;
  font-size: 26px;
  font-weight: 800;
  line-height: 1;
  color: #f0fdff;
  text-shadow: 0 0 12px rgba(56, 232, 255, 0.65);
}
.sw-watts-unit {
  font-family: 'JetBrains Mono', monospace;
  font-size: 13px;
  font-weight: 700;
  color: #67e8f9;
}
.sw-shield-wrap {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
}
.sw-shield-caption {
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: #7ef9ff;
}
.sw-shield-segs {
  display: flex;
  gap: 2px;
}
.sw-shield-seg {
  width: 8px;
  height: 7px;
  transform: skewX(-16deg);
  background: rgba(56, 232, 255, 0.16);
  border: 1px solid rgba(56, 232, 255, 0.35);
}
.sw-shield-seg.on {
  background: #4ef5ff;
  box-shadow: 0 0 6px rgba(78, 245, 255, 0.8);
}
.sw-shield-seg.low {
  background: #ff4d4d;
  border-color: #ff8080;
  box-shadow: 0 0 7px rgba(255, 77, 77, 0.85);
}

.sw-power-chevrons {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 4px;
}
.sw-bolt-icon {
  font-size: 13px;
  color: #67e8f9;
  margin-right: 3px;
  text-shadow: 0 0 8px rgba(56, 232, 255, 0.8);
}
.sw-pseg {
  flex: 1;
  height: 10px;
  transform: skewX(-22deg);
  background: rgba(56, 232, 255, 0.14);
  border: 1px solid rgba(56, 232, 255, 0.3);
}
.sw-pseg.on {
  background: linear-gradient(90deg, #22d3ee, #7ef9ff);
  box-shadow: 0 0 8px rgba(56, 232, 255, 0.65);
}
.sw-pseg.surge {
  background: linear-gradient(90deg, #ff9f1c, #ffe066);
  border-color: #ffd166;
  box-shadow: 0 0 10px rgba(255, 196, 56, 0.8);
}

/* Right-Mid / Bottom-Right Curved RPM Cadence Lock Dial + Sprint Missile Bar */
.sw-bottom-right {
  position: absolute;
  right: 16px;
  bottom: 92px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}
.sw-rpm-cluster {
  display: flex;
  align-items: center;
  gap: 8px;
}
.sw-rpm-arc-svg {
  width: 58px;
  height: 138px;
  overflow: visible;
  filter: drop-shadow(0 0 6px rgba(56, 232, 255, 0.45));
}
.sw-rpm-hub {
  position: relative;
  width: 82px;
  height: 82px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(8, 28, 48, 0.86) 56%, rgba(12, 46, 72, 0.72) 100%);
  border: 2px solid rgba(56, 232, 255, 0.55);
  box-shadow: 0 0 18px rgba(14, 165, 233, 0.28);
}
.sw-rpm-hub.locked {
  border-color: #ffb703;
  box-shadow: 0 0 22px rgba(255, 183, 3, 0.45);
}
.sw-rpm-ring {
  position: absolute;
  inset: -6px;
  width: 94px;
  height: 94px;
}
.sw-rpm-num {
  font-family: 'JetBrains Mono', monospace;
  font-size: 25px;
  font-weight: 800;
  line-height: 1;
  color: #f4feff;
}
.sw-rpm-unit {
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #7ef9ff;
}
.sw-lock-pill {
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.1em;
  margin-top: 2px;
  color: rgba(160, 225, 245, 0.7);
}
.sw-rpm-hub.locked .sw-lock-pill {
  color: #ffd166;
}

/* SPRINT MISSILE — CHARGE READY bar matching starwatt.jpg */
.sw-missile-box {
  width: 214px;
  padding: 7px 12px 8px;
  background: linear-gradient(135deg, rgba(8, 24, 42, 0.78), rgba(12, 36, 58, 0.62));
  border: 1.5px solid rgba(56, 232, 255, 0.55);
  clip-path: polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%);
  backdrop-filter: blur(8px);
}
.sw-missile-box.ready {
  border-color: rgba(255, 209, 102, 0.9);
  box-shadow: 0 0 20px rgba(255, 196, 56, 0.35), inset 0 0 14px rgba(255, 209, 102, 0.15);
}
.sw-missile-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.12em;
  color: #e6f9ff;
  margin-bottom: 5px;
}
.sw-missile-track {
  width: 100%;
  height: 11px;
  background: rgba(4, 16, 28, 0.85);
  border: 1px solid rgba(56, 232, 255, 0.45);
  transform: skewX(-18deg);
  overflow: hidden;
}
.sw-missile-fill {
  height: 100%;
  width: 0%;
  background: linear-gradient(90deg, #38e8ff, #9df9ff);
  box-shadow: 0 0 10px rgba(56, 232, 255, 0.75);
  transition: width 80ms linear;
}
.sw-missile-box.ready .sw-missile-fill {
  background: linear-gradient(90deg, #38e8ff 0%, #8ef7ff 45%, #ffd166 100%);
  box-shadow: 0 0 14px rgba(255, 209, 102, 0.9);
}
.sw-missile-status {
  margin-top: 4px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.12em;
  color: rgba(148, 224, 245, 0.78);
}
.sw-missile-box.ready .sw-missile-status {
  color: #ffd166;
  text-shadow: 0 0 8px rgba(255, 196, 56, 0.85);
  animation: sw-pulse-ready 0.9s ease-in-out infinite alternate;
}
@keyframes sw-pulse-ready {
  from { opacity: 0.72; }
  to { opacity: 1; }
}

@media (max-width: 640px) {
  .sw-power-card {
    min-width: 168px;
    padding: 8px 10px;
  }
  .sw-watts-num {
    font-size: 20px;
  }
  .sw-missile-box {
    width: 166px;
    padding: 6px 9px;
  }
  .sw-rpm-arc-svg {
    display: none;
  }
  .sw-rpm-hub {
    width: 68px;
    height: 68px;
  }
  .sw-rpm-ring {
    width: 80px;
    height: 80px;
  }
  .sw-rpm-num {
    font-size: 20px;
  }
  .sw-bottom-left,
  .sw-bottom-right {
    bottom: 94px;
  }
}
`;

function createHexReticleElement(): {
  root: HTMLDivElement;
  label: HTMLDivElement;
  hpFill: HTMLDivElement;
  hexOuter: SVGPolygonElement;
  hexInner: SVGPolygonElement;
} {
  const root = document.createElement('div');
  root.className = 'sw-reticle';

  root.innerHTML = `
    <svg class="sw-reticle-svg" viewBox="0 0 100 100" fill="none">
      <polygon class="sw-reticle-outer" points="50,6 88,28 88,72 50,94 12,72 12,28" stroke="#38e8ff" stroke-width="2.6" stroke-dasharray="16 8" />
      <polygon class="sw-reticle-inner" points="50,15 80,32.5 80,67.5 50,85 20,67.5 20,32.5" stroke="#7ef9ff" stroke-width="1.8" opacity="0.9" />
      <line x1="50" y1="22" x2="50" y2="33" stroke="#ffffff" stroke-width="1.8" opacity="0.85" />
      <line x1="50" y1="67" x2="50" y2="78" stroke="#ffffff" stroke-width="1.8" opacity="0.85" />
      <line x1="25" y1="50" x2="35" y2="50" stroke="#ffffff" stroke-width="1.8" opacity="0.85" />
      <line x1="65" y1="50" x2="75" y2="50" stroke="#ffffff" stroke-width="1.8" opacity="0.85" />
    </svg>
    <div class="sw-reticle-label">LOCK-ON</div>
    <div class="sw-reticle-hp"><div class="sw-reticle-hp-fill" style="width:100%"></div></div>
  `;

  return {
    root,
    label: root.querySelector('.sw-reticle-label') as HTMLDivElement,
    hpFill: root.querySelector('.sw-reticle-hp-fill') as HTMLDivElement,
    hexOuter: root.querySelector('.sw-reticle-outer') as SVGPolygonElement,
    hexInner: root.querySelector('.sw-reticle-inner') as SVGPolygonElement,
  };
}

export function createStarWattHud(container: HTMLElement): StarWattHud {
  const styleEl = document.createElement('style');
  styleEl.textContent = HUD_STYLES;
  document.head.appendChild(styleEl);

  const root = document.createElement('div');
  root.className = 'sw-hud';

  // Build segmented RPM vertical curve SVG markup
  const rpmSegPaths: string[] = [];
  for (let i = 0; i < RPM_ARC_SEGMENTS; i++) {
    const t0 = i / RPM_ARC_SEGMENTS;
    const t1 = (i + 0.72) / RPM_ARC_SEGMENTS;
    const a0 = (-58 + t0 * 116) * (Math.PI / 180);
    const a1 = (-58 + t1 * 116) * (Math.PI / 180);
    const rOuter = 74;
    const rInner = 62;
    const cx = -18;
    const cy = 69;

    const x1 = (cx + Math.cos(a0) * rOuter).toFixed(1);
    const y1 = (cy - Math.sin(a0) * rOuter).toFixed(1);
    const x2 = (cx + Math.cos(a1) * rOuter).toFixed(1);
    const y2 = (cy - Math.sin(a1) * rOuter).toFixed(1);
    const x3 = (cx + Math.cos(a1) * rInner).toFixed(1);
    const y3 = (cy - Math.sin(a1) * rInner).toFixed(1);
    const x4 = (cx + Math.cos(a0) * rInner).toFixed(1);
    const y4 = (cy - Math.sin(a0) * rInner).toFixed(1);

    rpmSegPaths.push(
      `<polygon class="sw-rpm-arc-seg" data-idx="${i}" points="${x1},${y1} ${x2},${y2} ${x3},${y3} ${x4},${y4}" fill="rgba(56,232,255,0.16)" stroke="rgba(56,232,255,0.3)" stroke-width="0.6" />`,
    );
  }

  root.innerHTML = `
    <div class="sw-vignette-dmg"></div>
    <div class="sw-vignette-boost"></div>

    <svg class="sw-center-sight" viewBox="0 0 240 150" fill="none">
      <circle cx="120" cy="75" r="22" stroke="#38e8ff" stroke-width="1.3" stroke-dasharray="14 8" />
      <circle cx="120" cy="75" r="3" fill="#7ef9ff" />
      <line x1="120" y1="44" x2="120" y2="56" stroke="#7ef9ff" stroke-width="1.3" />
      <line x1="120" y1="94" x2="120" y2="106" stroke="#7ef9ff" stroke-width="1.3" />
      <line x1="88" y1="75" x2="101" y2="75" stroke="#7ef9ff" stroke-width="1.3" />
      <line x1="139" y1="75" x2="152" y2="75" stroke="#7ef9ff" stroke-width="1.3" />
      <path d="M 48 34 A 62 62 0 0 0 48 116" stroke="#38e8ff" stroke-width="2" opacity="0.65" />
      <path d="M 192 34 A 62 62 0 0 1 192 116" stroke="#38e8ff" stroke-width="2" opacity="0.65" />
    </svg>

    <div class="sw-reticle-layer"></div>

    <div class="sw-boss-panel">
      <div class="sw-boss-head">
        <span class="sw-boss-name">ORBITAL DREADNOUGHT</span>
        <span class="sw-boss-grade">GRAVITY +5.0%</span>
      </div>
      <div class="sw-boss-track"><div class="sw-boss-fill" style="width:100%"></div></div>
    </div>

    <div class="sw-warning-banner"></div>
    <div class="sw-callout"></div>

    <div class="sw-top-right">
      <div class="sw-score-card">
        <div class="sw-sector-pill">SECTOR 01</div>
        <div class="sw-stat">
          <span class="sw-stat-label">SCORE</span>
          <span class="sw-stat-val sw-score-val">0</span>
        </div>
        <div class="sw-stat">
          <span class="sw-stat-label">COMBO</span>
          <span class="sw-stat-val sw-combo-val">x1</span>
        </div>
      </div>
    </div>

    <div class="sw-bottom-left">
      <div class="sw-alt-rail" title="Altitude trench">
        <div class="sw-alt-safe"></div>
        <div class="sw-alt-marker"></div>
      </div>
      <div class="sw-power-card">
        <div class="sw-power-top">
          <div class="sw-watts-readout">
            <span class="sw-watts-num">0</span>
            <span class="sw-watts-unit">W</span>
          </div>
          <div class="sw-shield-wrap">
            <span class="sw-shield-caption">SHIELD 100%</span>
            <div class="sw-shield-segs">
              ${Array.from({ length: SHIELD_SEGMENTS }, () => '<div class="sw-shield-seg on"></div>').join('')}
            </div>
          </div>
        </div>
        <div class="sw-power-chevrons">
          <span class="sw-bolt-icon">⚡</span>
          ${Array.from({ length: POWER_SEGMENTS }, () => '<div class="sw-pseg"></div>').join('')}
        </div>
      </div>
    </div>

    <div class="sw-bottom-right">
      <div class="sw-rpm-cluster">
        <svg class="sw-rpm-arc-svg" viewBox="0 0 64 138">
          ${rpmSegPaths.join('')}
        </svg>
        <div class="sw-rpm-hub">
          <svg class="sw-rpm-ring" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(56,232,255,0.22)" stroke-width="5" />
            <circle class="sw-rpm-progress" cx="50" cy="50" r="44" fill="none" stroke="#ffb703" stroke-width="5" stroke-linecap="round" stroke-dasharray="276.4" stroke-dashoffset="276.4" transform="rotate(-90 50 50)" />
          </svg>
          <span class="sw-rpm-num">0</span>
          <span class="sw-rpm-unit">RPM</span>
          <span class="sw-lock-pill">SCAN</span>
        </div>
      </div>
      <div class="sw-missile-box">
        <div class="sw-missile-title">
          <span>SPRINT MISSILE</span>
          <span class="sw-missile-pct">0%</span>
        </div>
        <div class="sw-missile-track"><div class="sw-missile-fill"></div></div>
        <div class="sw-missile-status">CHARGING...</div>
      </div>
    </div>
  `;

  container.appendChild(root);

  // Cache DOM refs for zero-GC 60fps updates
  const dmgVignette = root.querySelector('.sw-vignette-dmg') as HTMLDivElement;
  const boostVignette = root.querySelector('.sw-vignette-boost') as HTMLDivElement;
  const centerSight = root.querySelector('.sw-center-sight') as SVGSVGElement;
  const reticleLayer = root.querySelector('.sw-reticle-layer') as HTMLDivElement;

  const bossPanel = root.querySelector('.sw-boss-panel') as HTMLDivElement;
  const bossNameEl = root.querySelector('.sw-boss-name') as HTMLSpanElement;
  const bossGradeEl = root.querySelector('.sw-boss-grade') as HTMLSpanElement;
  const bossFillEl = root.querySelector('.sw-boss-fill') as HTMLDivElement;

  const warningBanner = root.querySelector('.sw-warning-banner') as HTMLDivElement;
  const calloutEl = root.querySelector('.sw-callout') as HTMLDivElement;

  const sectorPill = root.querySelector('.sw-sector-pill') as HTMLDivElement;
  const scoreVal = root.querySelector('.sw-score-val') as HTMLSpanElement;
  const comboVal = root.querySelector('.sw-combo-val') as HTMLSpanElement;

  const altSafe = root.querySelector('.sw-alt-safe') as HTMLDivElement;
  const altMarker = root.querySelector('.sw-alt-marker') as HTMLDivElement;
  const wattsNum = root.querySelector('.sw-watts-num') as HTMLSpanElement;
  const shieldCaption = root.querySelector('.sw-shield-caption') as HTMLSpanElement;
  const shieldSegs = Array.from(root.querySelectorAll('.sw-shield-seg')) as HTMLDivElement[];
  const powerSegs = Array.from(root.querySelectorAll('.sw-pseg')) as HTMLDivElement[];

  const rpmArcSegs = Array.from(root.querySelectorAll('.sw-rpm-arc-seg')) as SVGPolygonElement[];
  const rpmHub = root.querySelector('.sw-rpm-hub') as HTMLDivElement;
  const rpmProgress = root.querySelector('.sw-rpm-progress') as SVGCircleElement;
  const rpmNum = root.querySelector('.sw-rpm-num') as HTMLSpanElement;
  const lockPill = root.querySelector('.sw-lock-pill') as HTMLSpanElement;

  const missileBox = root.querySelector('.sw-missile-box') as HTMLDivElement;
  const missilePct = root.querySelector('.sw-missile-pct') as HTMLSpanElement;
  const missileFill = root.querySelector('.sw-missile-fill') as HTMLDivElement;
  const missileStatus = root.querySelector('.sw-missile-status') as HTMLDivElement;

  // Create pooled reticle elements
  const reticlePool = Array.from({ length: MAX_RETICLE_NODES }, () => {
    const r = createHexReticleElement();
    reticleLayer.appendChild(r.root);
    return r;
  });

  return {
    update(state: StarWattHudState) {
      // Vignette flashes
      dmgVignette.style.opacity = state.damageFlash.toFixed(2);
      boostVignette.style.opacity = state.boostFlash.toFixed(2);
      centerSight.classList.toggle('locked', state.cadenceLocked);

      // Top-right score / sector / combo
      sectorPill.textContent = `SECTOR ${String(state.sector).padStart(2, '0')}`;
      scoreVal.textContent = Math.round(state.score).toLocaleString('fr-FR');
      comboVal.textContent = `x${state.combo}`;

      // Boss panel
      bossPanel.classList.toggle('visible', state.bossActive);
      if (state.bossActive) {
        const podsTag = state.bossShieldPodsLeft > 0 ? ` · ${state.bossShieldPodsLeft} GÉN.` : ' · CŒUR EXPOSÉ';
        bossNameEl.textContent = `${state.bossName}${podsTag}`;
        bossGradeEl.textContent = `GRAVITY +${state.appliedGrade.toFixed(1)}%`;
        bossFillEl.style.width = `${Math.max(0, Math.min(100, state.bossHpRatio * 100)).toFixed(1)}%`;
      }

      // Warning banner
      if (state.warningText) {
        warningBanner.textContent = state.warningText;
        warningBanner.className = `sw-warning-banner visible${
          state.warningTone ? ` tone-${state.warningTone}` : ''
        }`;
      } else {
        warningBanner.className = 'sw-warning-banner';
      }

      // Action callout
      if (state.calloutText) {
        calloutEl.textContent = state.calloutText;
        calloutEl.className = `sw-callout visible ${state.calloutTone}`;
      } else {
        calloutEl.className = 'sw-callout';
      }

      // Altitude rail & safe corridor hint
      const clampedAlt = Math.max(0, Math.min(1, state.altitudeNorm));
      altMarker.style.bottom = `${(clampedAlt * 84 + 3).toFixed(1)}%`;
      if (state.safeMinNorm !== null && state.safeMaxNorm !== null) {
        const lo = Math.max(0, Math.min(1, state.safeMinNorm));
        const hi = Math.max(lo, Math.min(1, state.safeMaxNorm));
        altSafe.style.bottom = `${(lo * 100).toFixed(1)}%`;
        altSafe.style.height = `${Math.max(8, (hi - lo) * 100).toFixed(1)}%`;
        altSafe.style.opacity = '1';
      } else {
        altSafe.style.opacity = '0';
      }

      // Watts & Shield card
      wattsNum.textContent = String(Math.round(state.watts));
      const shieldPct = Math.round(Math.max(0, Math.min(100, state.shield)));
      shieldCaption.textContent = state.shieldRebooting
        ? 'REBOOTING...'
        : state.shieldRecharging
          ? `SHIELD ${shieldPct}% ▲`
          : `SHIELD ${shieldPct}%`;

      const litShield = Math.ceil((shieldPct / 100) * SHIELD_SEGMENTS);
      const isLowShield = shieldPct <= 30;
      for (let i = 0; i < SHIELD_SEGMENTS; i++) {
        const on = i < litShield;
        shieldSegs[i].className = on
          ? isLowShield
            ? 'sw-shield-seg low'
            : 'sw-shield-seg on'
          : 'sw-shield-seg';
      }

      const powerFillRatio = Math.max(0, Math.min(1.25, state.ftpRatio / 1.15));
      const litPower = Math.round(powerFillRatio * POWER_SEGMENTS);
      for (let i = 0; i < POWER_SEGMENTS; i++) {
        const on = i < litPower;
        const surge = on && (state.ftpRatio >= 1.12 || i >= POWER_SEGMENTS - 2);
        powerSegs[i].className = on ? (surge ? 'sw-pseg surge' : 'sw-pseg on') : 'sw-pseg';
      }

      // RPM Cadence Lock Dial
      rpmNum.textContent = String(Math.round(state.cadence));
      rpmHub.classList.toggle('locked', state.cadenceLocked);
      lockPill.textContent = state.cadenceOptimal
        ? 'LOCK MAX'
        : state.cadenceLocked
          ? 'LOCK-ON'
          : `≥${LOCK_CADENCE_MIN_RPM}`;

      const rpmNorm = Math.max(0, Math.min(1, state.cadence / 115));
      const dashTotal = 276.4;
      rpmProgress.setAttribute('stroke-dashoffset', (dashTotal * (1 - rpmNorm)).toFixed(1));
      rpmProgress.setAttribute('stroke', state.cadenceLocked ? '#ffb703' : '#38e8ff');

      const litArc = Math.round(rpmNorm * RPM_ARC_SEGMENTS);
      for (let i = 0; i < RPM_ARC_SEGMENTS; i++) {
        const segRpm = ((i + 0.5) / RPM_ARC_SEGMENTS) * 115;
        const inOptBand = segRpm >= LOCK_CADENCE_OPT_MIN && segRpm <= LOCK_CADENCE_OPT_MAX;
        if (i < litArc) {
          rpmArcSegs[i].setAttribute('fill', inOptBand ? '#ffb703' : '#38e8ff');
        } else {
          rpmArcSegs[i].setAttribute(
            'fill',
            inOptBand ? 'rgba(255, 183, 3, 0.24)' : 'rgba(56, 232, 255, 0.14)',
          );
        }
      }

      // Sprint Missile Bar
      const chargePct = Math.round(Math.max(0, Math.min(100, state.missileCharge * 100)));
      missileBox.classList.toggle('ready', state.missileReady);
      missilePct.textContent = `${chargePct}%`;
      missileFill.style.width = `${chargePct}%`;
      missileStatus.textContent = state.barrelRollActive
        ? 'BARREL ROLL + SALVO!'
        : state.missileReady
          ? 'CHARGE READY · SPRINT!'
          : 'CHARGING...';

      // Dynamic 3D-projected Hexagonal LOCK-ON Reticles
      for (let i = 0; i < MAX_RETICLE_NODES; i++) {
        const node = reticlePool[i];
        const data = state.reticles[i];
        if (!data || !data.visible) {
          node.root.style.opacity = '0';
          continue;
        }
        node.root.style.opacity = '1';
        node.root.style.transform = `translate3d(${data.x.toFixed(1)}px, ${data.y.toFixed(1)}px, 0)`;
        node.root.classList.toggle('priority', data.isPriority);
        node.label.textContent = data.label;
        node.hpFill.style.width = `${Math.max(0, Math.min(100, data.hpRatio * 100)).toFixed(0)}%`;

        const strokeOuter = data.isPriority ? '#ffb703' : '#38e8ff';
        const strokeInner = data.isPriority ? '#ffe082' : '#8ef7ff';
        node.hexOuter.setAttribute('stroke', strokeOuter);
        node.hexInner.setAttribute('stroke', strokeInner);
      }
    },
    dispose() {
      root.remove();
      styleEl.remove();
    },
  };
}
