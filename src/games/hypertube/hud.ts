import type { MinimapPoint } from './track';

export interface StandingEntry {
  rank: number;
  name: string;
  isPlayer: boolean;
  /** Gap to player in seconds (negative = ahead, positive = behind) or leader gap */
  gapLabel: string;
}

export interface MinimapRacerDot {
  x: number;
  y: number;
  color: string;
  isPlayer: boolean;
  headingRad?: number;
}

export interface FinishSummary {
  rank: number;
  totalRacers: number;
  grandPrixNumber: number;
  raceTimeSec: number;
  topSpeedKmh: number;
  boostCount: number;
  overtakeCount: number;
  avgWatts: number;
  score: number;
  nextRaceCountdownSec: number;
}

export interface CornerWarningHud {
  active: boolean;
  direction: -1 | 0 | 1;
  severity: 'none' | 'medium' | 'tight';
  safeSpeedKmh: number;
  distanceUnits: number;
  inCorner: boolean;
  overspeed: boolean;
}

export interface HudState {
  lap: number;
  totalLaps: number;
  grandPrixNumber: number;
  rank: number;
  totalRacers: number;
  speedKmh: number;
  powerWatts: number;
  cadenceRpm: number;
  ftpRatio: number;
  appliedGrade: number;
  boostCharge: number; // 0..1
  boostActive: number; // 0..1
  slipstreamActive: number; // 0..1
  inBoostCadenceZone: boolean;
  hullShield: number; // 0..100
  shieldOverloadSec: number; // > 0 during emergency cap
  wallScrapeSide: -1 | 0 | 1;
  wallScrapeIntensity: number; // 0..1
  laneNormalized: number; // -1..+1 relative to wall limit
  cornerWarning: CornerWarningHud;
  standings: StandingEntry[];
  minimapDots: MinimapRacerDot[];
  score: number;
  finishSummary: FinishSummary | null;
}

export type BannerVariant = 'boost' | 'lap' | 'slipstream' | 'hint' | 'apex' | 'danger';

export interface HyperTubeHud {
  update: (state: HudState) => void;
  showBanner: (title: string, subtitle: string, variant: BannerVariant, durationMs?: number) => void;
  dispose: () => void;
}

function ordinalSuffix(rank: number): string {
  const mod100 = rank % 100;
  if (mod100 >= 11 && mod100 <= 13) return 'th';
  switch (rank % 10) {
    case 1:
      return 'st';
    case 2:
      return 'nd';
    case 3:
      return 'rd';
    default:
      return 'th';
  }
}

function formatTime(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec - mins * 60;
  const whole = Math.floor(rem);
  const hundredths = Math.floor((rem - whole) * 100);
  return `${mins}:${String(whole).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

const HUD_STYLES = /* css */ `
  .ht-hud {
    position: absolute;
    inset: 0;
    pointer-events: none;
    user-select: none;
    overflow: hidden;
    font-family: 'Outfit', system-ui, -apple-system, sans-serif;
    color: #e8f8ff;
    z-index: 10;
  }

  .ht-mono {
    font-family: 'JetBrains Mono', monospace;
    font-variant-numeric: tabular-nums;
  }

  /* Top-Left: Standings */
  .ht-standings {
    position: absolute;
    top: 18px;
    left: 22px;
    display: flex;
    flex-direction: column;
    gap: 5px;
    min-width: 158px;
  }

  .ht-standing-row {
    display: flex;
    align-items: center;
    gap: 9px;
    font-size: 13px;
    letter-spacing: 0.04em;
    padding: 3px 10px 3px 4px;
    background: linear-gradient(90deg, rgba(8, 22, 42, 0.72), rgba(8, 22, 42, 0.25));
    border-left: 2px solid rgba(98, 238, 255, 0.35);
    backdrop-filter: blur(4px);
    clip-path: polygon(0 0, 100% 0, 94% 100%, 0 100%);
  }

  .ht-standing-row.is-player {
    background: linear-gradient(90deg, rgba(22, 168, 212, 0.45), rgba(10, 34, 62, 0.35));
    border-left-color: #70f8ff;
    box-shadow: 0 0 16px rgba(80, 235, 255, 0.25);
  }

  .ht-rank-badge {
    width: 22px;
    height: 20px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-weight: 800;
    font-size: 12px;
    background: rgba(16, 40, 68, 0.85);
    color: #bfefff;
    border-radius: 2px;
  }

  .ht-standing-row.is-player .ht-rank-badge {
    background: #88f7ff;
    color: #061829;
    box-shadow: 0 0 10px rgba(120, 248, 255, 0.8);
  }

  .ht-gap-text {
    font-weight: 700;
    color: #d8f4ff;
    text-shadow: 0 0 8px rgba(80, 225, 255, 0.45);
  }

  .ht-standing-row.is-player .ht-gap-text {
    color: #ffffff;
    font-weight: 800;
  }

  .ht-score-pill {
    margin-top: 4px;
    font-size: 11px;
    letter-spacing: 0.12em;
    color: rgba(160, 225, 250, 0.85);
    padding-left: 6px;
    text-shadow: 0 1px 6px rgba(0, 0, 0, 0.8);
  }

  /* Top-Right: LAP & POS */
  .ht-top-right {
    position: absolute;
    top: 16px;
    right: 24px;
    text-align: right;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
  }

  .ht-lap-line {
    display: flex;
    align-items: baseline;
    gap: 10px;
    text-shadow: 0 0 14px rgba(85, 232, 255, 0.65);
  }

  .ht-label-sm {
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.16em;
    color: #9be8ff;
    opacity: 0.9;
  }

  .ht-lap-val {
    font-size: 32px;
    font-weight: 900;
    font-style: italic;
    line-height: 1;
    color: #eafcff;
    letter-spacing: 0.02em;
  }

  .ht-pos-line {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin-top: 2px;
    text-shadow: 0 0 18px rgba(80, 230, 255, 0.72);
  }

  .ht-pos-num {
    font-size: 52px;
    font-weight: 900;
    font-style: italic;
    line-height: 0.92;
    color: #ffffff;
  }

  .ht-pos-meta {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    line-height: 1;
  }

  .ht-pos-ord {
    font-size: 19px;
    font-weight: 800;
    font-style: italic;
    color: #a6f2ff;
  }

  .ht-pos-total {
    font-size: 16px;
    font-weight: 700;
    color: rgba(185, 236, 255, 0.78);
    margin-top: 2px;
  }

  .ht-grade-chip {
    margin-top: 6px;
    padding: 3px 10px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.1em;
    border-radius: 3px;
    background: rgba(9, 24, 44, 0.68);
    border: 1px solid rgba(95, 235, 255, 0.32);
    color: #9ae8ff;
  }

  .ht-grade-chip.climb {
    border-color: rgba(255, 146, 56, 0.68);
    color: #ffb86c;
    box-shadow: 0 0 12px rgba(255, 128, 36, 0.25);
  }

  .ht-grade-chip.drop {
    border-color: rgba(56, 242, 198, 0.58);
    color: #5efce0;
  }

  /* Bottom-Left: Minimap + Telemetry Cluster (clears bottom SimulatorBar cleanly) */
  .ht-bottom-left {
    position: absolute;
    bottom: 86px;
    left: 16px;
    display: flex;
    align-items: flex-end;
    gap: 12px;
  }

  .ht-minimap-box {
    width: 108px;
    height: 108px;
    position: relative;
    background: radial-gradient(circle at center, rgba(10, 28, 52, 0.52), rgba(6, 16, 32, 0.18));
    border: 1px solid rgba(104, 232, 255, 0.26);
    border-radius: 10px;
    backdrop-filter: blur(4px);
    box-shadow: 0 0 22px rgba(14, 165, 233, 0.16);
  }

  .ht-telemetry {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 8px 14px 10px 12px;
    background: linear-gradient(125deg, rgba(7, 20, 38, 0.72), rgba(7, 20, 38, 0.28));
    border-left: 3px solid rgba(90, 235, 255, 0.65);
    backdrop-filter: blur(5px);
    clip-path: polygon(0 0, 96% 0, 100% 100%, 0 100%);
    min-width: 196px;
  }

  .ht-metric-row {
    display: flex;
    align-items: baseline;
    gap: 8px;
    line-height: 1;
  }

  .ht-metric-icon {
    width: 16px;
    text-align: center;
    font-size: 14px;
    color: #70f5ff;
    text-shadow: 0 0 8px rgba(85, 240, 255, 0.8);
  }

  .ht-metric-val {
    font-size: 27px;
    font-weight: 800;
    font-style: italic;
    color: #f4fdff;
    text-shadow: 0 0 12px rgba(72, 224, 255, 0.55);
  }

  .ht-metric-unit {
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: #9adff5;
  }

  .ht-cadence-zone-wrap {
    margin-top: 3px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .ht-cadence-bar-track {
    position: relative;
    height: 10px;
    border-radius: 3px;
    background: rgba(12, 28, 48, 0.85);
    border: 1px solid rgba(110, 225, 255, 0.35);
    overflow: visible;
  }

  .ht-cadence-bar-grad {
    position: absolute;
    inset: 1px;
    border-radius: 2px;
    background: linear-gradient(90deg, #38bdf8 0%, #2dd4bf 38%, #facc15 68%, #fb923c 84%, #ef4444 100%);
    opacity: 0.85;
  }

  .ht-cadence-threshold {
    position: absolute;
    top: -3px;
    bottom: -3px;
    left: 69.2%;
    width: 2px;
    background: #ffffff;
    box-shadow: 0 0 8px #ffffff;
  }

  .ht-cadence-needle {
    position: absolute;
    top: -4px;
    bottom: -4px;
    width: 4px;
    border-radius: 2px;
    background: #ffffff;
    box-shadow: 0 0 10px #70f8ff, 0 0 4px #ffffff;
    transform: translateX(-50%);
    transition: left 80ms linear;
  }

  .ht-cadence-label-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 9.5px;
    font-weight: 800;
    letter-spacing: 0.14em;
    color: rgba(162, 232, 255, 0.82);
  }

  .ht-cadence-zone-wrap.is-ready .ht-cadence-label-row {
    color: #ffbc5e;
    text-shadow: 0 0 10px rgba(255, 146, 40, 0.9);
  }

  .ht-cadence-zone-wrap.is-ready .ht-cadence-bar-track {
    border-color: #ff9d3b;
    box-shadow: 0 0 14px rgba(255, 130, 30, 0.55);
  }

  /* Hull Shield Integrity Bar inside bottom-left telemetry cluster */
  .ht-shield-wrap {
    margin-top: 5px;
    padding-top: 5px;
    border-top: 1px solid rgba(110, 225, 255, 0.18);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .ht-shield-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.14em;
    color: #9ae8ff;
  }

  .ht-shield-pct {
    font-size: 12px;
    font-weight: 800;
    color: #70f8ff;
  }

  .ht-shield-track {
    position: relative;
    height: 9px;
    border-radius: 3px;
    background: rgba(8, 20, 38, 0.9);
    border: 1px solid rgba(90, 225, 255, 0.42);
    overflow: hidden;
  }

  .ht-shield-fill {
    height: 100%;
    width: 100%;
    border-radius: 2px;
    background: linear-gradient(90deg, #0ea5e9, #38bdf8, #70f8ff);
    box-shadow: 0 0 10px rgba(72, 232, 255, 0.65);
    transition: width 70ms linear, background 150ms ease;
  }

  .ht-shield-wrap.state-amber .ht-shield-pct {
    color: #fbbf24;
  }

  .ht-shield-wrap.state-amber .ht-shield-track {
    border-color: rgba(251, 191, 36, 0.65);
  }

  .ht-shield-wrap.state-amber .ht-shield-fill {
    background: linear-gradient(90deg, #d97706, #f59e0b, #fde047);
    box-shadow: 0 0 12px rgba(245, 158, 11, 0.7);
  }

  @keyframes htPulseDanger {
    0%, 100% {
      opacity: 1;
      box-shadow: 0 0 16px rgba(255, 42, 68, 0.85);
    }
    50% {
      opacity: 0.65;
      box-shadow: 0 0 6px rgba(255, 42, 68, 0.35);
    }
  }

  .ht-shield-wrap.state-danger .ht-shield-header,
  .ht-shield-wrap.state-danger .ht-shield-pct {
    color: #ff5b6e;
    text-shadow: 0 0 10px rgba(255, 40, 65, 0.9);
  }

  .ht-shield-wrap.state-danger .ht-shield-track {
    border-color: #ff3b54;
    animation: htPulseDanger 0.55s ease-in-out infinite;
  }

  .ht-shield-wrap.state-danger .ht-shield-fill {
    background: linear-gradient(90deg, #b91c1c, #ef4444, #ff6b6b);
    box-shadow: 0 0 14px rgba(255, 45, 70, 0.95);
  }

  /* Bottom-Right: Kinetic Speedometer + Curved Boost Arc */
  .ht-bottom-right {
    position: absolute;
    bottom: 18px;
    right: 22px;
    width: 245px;
    height: 118px;
    display: flex;
    align-items: flex-end;
    justify-content: flex-end;
  }

  .ht-speed-svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .ht-speed-readout {
    position: relative;
    z-index: 2;
    margin-right: 34px;
    margin-bottom: 24px;
    text-align: right;
  }

  .ht-speed-val {
    font-size: 56px;
    font-weight: 900;
    font-style: italic;
    line-height: 0.88;
    letter-spacing: -0.02em;
    color: #f4fdff;
    text-shadow: 0 0 22px rgba(80, 235, 255, 0.72);
    transition: color 120ms ease, text-shadow 120ms ease;
  }

  .ht-bottom-right.is-boost .ht-speed-val {
    color: #fff2d6;
    text-shadow: 0 0 26px rgba(255, 132, 36, 0.95), 0 0 10px rgba(100, 245, 255, 0.8);
  }

  .ht-bottom-right.is-overload .ht-speed-val {
    color: #ff6b7a;
    text-shadow: 0 0 22px rgba(255, 36, 62, 0.95);
  }

  .ht-speed-unit {
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.2em;
    color: #9de8ff;
    margin-top: 2px;
  }

  .ht-boost-tag {
    position: absolute;
    bottom: 2px;
    left: 26px;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.16em;
    color: rgba(135, 232, 255, 0.78);
  }

  .ht-bottom-right.is-boost .ht-boost-tag {
    color: #ffb156;
    text-shadow: 0 0 10px rgba(255, 130, 30, 0.95);
  }

  .ht-bottom-right.is-overload .ht-boost-tag {
    color: #ff5b6e;
    text-shadow: 0 0 10px rgba(255, 36, 62, 0.95);
  }

  /* Top-Center: Upcoming Corner Warning & Live Grip / Drift Meter (below 52px shell bar) */
  .ht-corner-hud {
    position: absolute;
    top: 64px;
    left: 50%;
    transform: translateX(-50%) translateY(-6px);
    min-width: 310px;
    padding: 8px 16px 9px;
    border-radius: 8px;
    background: linear-gradient(180deg, rgba(8, 20, 40, 0.86), rgba(6, 14, 28, 0.78));
    border: 1px solid rgba(100, 220, 255, 0.42);
    backdrop-filter: blur(8px);
    box-shadow: 0 6px 26px rgba(0, 0, 0, 0.45);
    opacity: 0;
    transition: opacity 150ms ease, transform 180ms ease, border-color 140ms ease, box-shadow 140ms ease;
    pointer-events: none;
  }

  .ht-corner-hud.visible {
    opacity: 1;
    transform: translateX(-50%) translateY(0);
  }

  .ht-corner-hud.is-safe {
    border-color: rgba(52, 211, 153, 0.75);
    box-shadow: 0 0 24px rgba(16, 185, 129, 0.3);
  }

  .ht-corner-hud.is-overspeed {
    border-color: rgba(255, 58, 78, 0.9);
    box-shadow: 0 0 28px rgba(255, 38, 62, 0.5);
  }

  .ht-corner-top-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
  }

  .ht-corner-dir {
    font-size: 14px;
    font-weight: 900;
    font-style: italic;
    letter-spacing: 0.1em;
    color: #fff3d4;
    text-shadow: 0 0 12px rgba(255, 160, 48, 0.75);
    white-space: nowrap;
  }

  .ht-corner-hud.is-overspeed .ht-corner-dir {
    color: #ff6b7a;
    text-shadow: 0 0 14px rgba(255, 42, 68, 0.95);
  }

  .ht-corner-hud.is-safe .ht-corner-dir {
    color: #6ee7b7;
    text-shadow: 0 0 12px rgba(52, 211, 153, 0.8);
  }

  .ht-corner-target {
    font-size: 12px;
    font-weight: 800;
    letter-spacing: 0.08em;
    padding: 2px 8px;
    border-radius: 4px;
    background: rgba(16, 36, 64, 0.85);
    border: 1px solid rgba(120, 220, 255, 0.35);
    color: #d0f4ff;
    white-space: nowrap;
  }

  .ht-corner-hud.is-safe .ht-corner-target {
    background: rgba(6, 78, 59, 0.65);
    border-color: #34d399;
    color: #a7f3d0;
  }

  .ht-corner-hud.is-overspeed .ht-corner-target {
    background: rgba(127, 29, 29, 0.75);
    border-color: #ff4558;
    color: #ffd5da;
  }

  .ht-grip-wrap {
    margin-top: 6px;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .ht-grip-track {
    position: relative;
    height: 9px;
    border-radius: 4px;
    background: rgba(10, 22, 42, 0.92);
    border: 1px solid rgba(110, 210, 255, 0.3);
    overflow: hidden;
  }

  /* Red danger guardrail edges on both ends of the track width */
  .ht-grip-wall-left,
  .ht-grip-wall-right {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 14%;
    background: linear-gradient(90deg, rgba(255, 42, 68, 0.85), rgba(255, 42, 68, 0.12));
  }

  .ht-grip-wall-left {
    left: 0;
  }

  .ht-grip-wall-right {
    right: 0;
    background: linear-gradient(270deg, rgba(255, 42, 68, 0.85), rgba(255, 42, 68, 0.12));
  }

  .ht-grip-apex-zone {
    position: absolute;
    top: 1px;
    bottom: 1px;
    width: 24%;
    left: 38%;
    border-radius: 3px;
    background: rgba(52, 211, 153, 0.32);
    border: 1px solid rgba(52, 211, 153, 0.65);
    transition: left 120ms ease;
  }

  .ht-grip-needle {
    position: absolute;
    top: -1px;
    bottom: -1px;
    width: 6px;
    left: 50%;
    border-radius: 3px;
    background: #70f8ff;
    box-shadow: 0 0 10px #70f8ff, 0 0 4px #ffffff;
    transform: translateX(-50%);
    transition: background 90ms ease, box-shadow 90ms ease;
  }

  .ht-grip-needle.is-drifting {
    background: #fbbf24;
    box-shadow: 0 0 12px #f59e0b;
  }

  .ht-grip-needle.is-scraping {
    background: #ff334b;
    box-shadow: 0 0 16px #ff223a, 0 0 6px #ffffff;
  }

  .ht-grip-labels {
    display: flex;
    justify-content: space-between;
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.14em;
    color: rgba(165, 224, 248, 0.78);
  }

  .ht-grip-status {
    color: #9be8ff;
  }

  .ht-corner-hud.is-overspeed .ht-grip-status {
    color: #ff808e;
  }

  .ht-corner-hud.is-safe .ht-grip-status {
    color: #6ee7b7;
  }

  /* Subtle viewport-edge crimson damage vignette when scraping wall or overloaded */
  .ht-damage-vignette {
    position: absolute;
    inset: 0;
    pointer-events: none;
    opacity: 0;
    background: radial-gradient(ellipse at center, rgba(255, 20, 42, 0) 56%, rgba(255, 24, 48, 0.55) 100%);
    transition: opacity 80ms linear;
  }

  /* Center Dramatic Event Banner (positioned cleanly below the top-center Corner HUD!) */
  .ht-banner {
    position: absolute;
    top: 158px;
    left: 50%;
    transform: translateX(-50%) scale(0.92);
    opacity: 0;
    text-align: center;
    padding: 8px 26px;
    border-radius: 6px;
    backdrop-filter: blur(8px);
    transition: opacity 180ms ease, transform 200ms cubic-bezier(0.2, 0.9, 0.2, 1);
    pointer-events: none;
  }

  .ht-banner.visible {
    opacity: 1;
    transform: translateX(-50%) scale(1);
  }

  .ht-banner.variant-boost {
    background: linear-gradient(90deg, rgba(255, 92, 16, 0.18), rgba(255, 128, 32, 0.42), rgba(255, 92, 16, 0.18));
    border-top: 2px solid #ff9a3c;
    border-bottom: 2px solid #ff9a3c;
    box-shadow: 0 0 32px rgba(255, 118, 28, 0.45);
  }

  .ht-banner.variant-lap {
    background: linear-gradient(90deg, rgba(14, 165, 233, 0.14), rgba(56, 224, 255, 0.34), rgba(14, 165, 233, 0.14));
    border-top: 2px solid #70f8ff;
    border-bottom: 2px solid #70f8ff;
    box-shadow: 0 0 28px rgba(72, 230, 255, 0.42);
  }

  .ht-banner.variant-apex {
    background: linear-gradient(90deg, rgba(16, 185, 129, 0.18), rgba(52, 211, 153, 0.42), rgba(16, 185, 129, 0.18));
    border-top: 2px solid #34d399;
    border-bottom: 2px solid #34d399;
    box-shadow: 0 0 30px rgba(16, 185, 129, 0.5);
  }

  .ht-banner.variant-danger {
    background: linear-gradient(90deg, rgba(185, 28, 28, 0.28), rgba(239, 68, 68, 0.54), rgba(185, 28, 28, 0.28));
    border-top: 2px solid #ff4558;
    border-bottom: 2px solid #ff4558;
    box-shadow: 0 0 34px rgba(255, 36, 62, 0.65);
  }

  .ht-banner.variant-slipstream {
    background: linear-gradient(90deg, rgba(37, 99, 235, 0.16), rgba(56, 189, 248, 0.36), rgba(37, 99, 235, 0.16));
    border-top: 2px solid #60a5fa;
    border-bottom: 2px solid #60a5fa;
  }

  .ht-banner.variant-hint {
    background: rgba(10, 22, 42, 0.72);
    border: 1px solid rgba(255, 165, 70, 0.48);
  }

  .ht-banner-title {
    font-size: 24px;
    font-weight: 900;
    font-style: italic;
    letter-spacing: 0.1em;
    color: #ffffff;
    text-shadow: 0 0 16px rgba(255, 255, 255, 0.6);
  }

  .ht-banner-sub {
    font-size: 11.5px;
    font-weight: 700;
    letter-spacing: 0.18em;
    color: #d0f4ff;
    margin-top: 2px;
  }

  /* Slipstream persistent live edge indicator */
  .ht-slip-pill {
    position: absolute;
    top: 226px;
    left: 50%;
    transform: translateX(-50%);
    padding: 4px 14px;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.18em;
    color: #9ef6ff;
    background: rgba(12, 48, 92, 0.62);
    border: 1px solid rgba(86, 228, 255, 0.65);
    border-radius: 999px;
    box-shadow: 0 0 18px rgba(56, 189, 248, 0.42);
    opacity: 0;
    transition: opacity 150ms ease;
  }

  .ht-slip-pill.visible {
    opacity: 1;
  }

  /* Finish / Grand Prix Podium Overlay */
  .ht-finish-overlay {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: radial-gradient(circle at center, rgba(6, 18, 36, 0.45), rgba(4, 10, 22, 0.72));
    opacity: 0;
    pointer-events: none;
    transition: opacity 260ms ease;
  }

  .ht-finish-overlay.visible {
    opacity: 1;
    pointer-events: auto;
  }

  .ht-finish-card {
    width: min(460px, 90vw);
    padding: 26px 28px;
    background: linear-gradient(155deg, rgba(10, 26, 52, 0.92), rgba(7, 16, 34, 0.95));
    border: 1px solid rgba(104, 240, 255, 0.55);
    border-radius: 14px;
    box-shadow: 0 0 46px rgba(56, 212, 255, 0.28);
    text-align: center;
  }

  .ht-finish-kicker {
    font-size: 12px;
    font-weight: 800;
    letter-spacing: 0.24em;
    color: #79f2ff;
  }

  .ht-finish-title {
    font-size: 36px;
    font-weight: 900;
    font-style: italic;
    margin: 4px 0 16px;
    color: #ffffff;
    text-shadow: 0 0 22px rgba(95, 240, 255, 0.65);
  }

  .ht-finish-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
    margin-bottom: 18px;
  }

  .ht-finish-stat {
    padding: 10px;
    border-radius: 8px;
    background: rgba(16, 38, 68, 0.65);
    border: 1px solid rgba(100, 215, 255, 0.2);
  }

  .ht-finish-stat-label {
    font-size: 10px;
    letter-spacing: 0.14em;
    color: #8fd9f2;
    font-weight: 700;
  }

  .ht-finish-stat-val {
    font-size: 21px;
    font-weight: 800;
    color: #ffffff;
    margin-top: 2px;
  }

  .ht-finish-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-top: 6px;
  }

  .ht-finish-countdown {
    font-size: 12px;
    color: #a4e4fa;
    font-weight: 600;
    text-align: left;
  }

  .ht-finish-btn {
    pointer-events: auto;
    cursor: pointer;
    border: none;
    padding: 10px 18px;
    border-radius: 8px;
    font-family: 'Outfit', sans-serif;
    font-weight: 800;
    font-size: 13px;
    letter-spacing: 0.1em;
    color: #041524;
    background: linear-gradient(90deg, #5ef2ff, #38bdf8);
    box-shadow: 0 0 18px rgba(72, 232, 255, 0.5);
    transition: transform 120ms ease, filter 120ms ease;
  }

  .ht-finish-btn:hover {
    transform: translateY(-1px);
    filter: brightness(1.08);
  }
`;

export function createHyperTubeHud(
  container: HTMLElement,
  minimapPoints: MinimapPoint[],
  onNextRaceClick: () => void
): HyperTubeHud {
  const styleEl = document.createElement('style');
  styleEl.textContent = HUD_STYLES;
  container.appendChild(styleEl);

  const root = document.createElement('div');
  root.className = 'ht-hud';

  const trackPathD =
    minimapPoints
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' ') + ' Z';

  root.innerHTML = `
    <div class="ht-damage-vignette"></div>

    <div class="ht-standings">
      <div class="ht-standings-list"></div>
      <div class="ht-score-pill ht-mono">SCORE <span class="ht-score-val">0</span></div>
    </div>

    <div class="ht-top-right">
      <div class="ht-lap-line">
        <span class="ht-label-sm ht-gp-label">LAP</span>
        <span class="ht-lap-val ht-mono">1/3</span>
      </div>
      <div class="ht-pos-line">
        <span class="ht-label-sm">POS:</span>
        <span class="ht-pos-num ht-mono">8</span>
        <span class="ht-pos-meta">
          <span class="ht-pos-ord">th</span>
          <span class="ht-pos-total ht-mono">/12</span>
        </span>
      </div>
      <div class="ht-grade-chip ht-mono">FLAT 0.0%</div>
    </div>

    <div class="ht-corner-hud">
      <div class="ht-corner-top-row">
        <div class="ht-corner-dir">◀ VIRAGE SERRÉ</div>
        <div class="ht-corner-target ht-mono">CIBLE ≤ 580 KM/H</div>
      </div>
      <div class="ht-grip-wrap">
        <div class="ht-grip-track">
          <div class="ht-grip-wall-left"></div>
          <div class="ht-grip-wall-right"></div>
          <div class="ht-grip-apex-zone"></div>
          <div class="ht-grip-needle"></div>
        </div>
        <div class="ht-grip-labels">
          <span>MUR G</span>
          <span class="ht-grip-status">GRIP / DRIFT</span>
          <span>MUR D</span>
        </div>
      </div>
    </div>

    <div class="ht-banner">
      <div class="ht-banner-title"></div>
      <div class="ht-banner-sub"></div>
    </div>

    <div class="ht-slip-pill">SLIPSTREAM DRAFTING</div>

    <div class="ht-bottom-left">
      <div class="ht-minimap-box">
        <svg viewBox="0 0 100 100" width="108" height="108">
          <path d="${trackPathD}" fill="none" stroke="rgba(120, 232, 255, 0.25)" stroke-width="5" stroke-linejoin="round" />
          <path d="${trackPathD}" fill="none" stroke="rgba(180, 245, 255, 0.85)" stroke-width="2" stroke-linejoin="round" />
          <g class="ht-minimap-rivals"></g>
          <g class="ht-minimap-player" transform="translate(50,50)">
            <polygon points="0,-5.4 4.1,4.6 0,2.2 -4.1,4.6" fill="#ff9636" stroke="#ffffff" stroke-width="1" />
          </g>
        </svg>
      </div>

      <div class="ht-telemetry">
        <div class="ht-metric-row">
          <span class="ht-metric-icon">⚡</span>
          <span class="ht-metric-val ht-mono ht-watts-val">0</span>
          <span class="ht-metric-unit">W</span>
        </div>
        <div class="ht-metric-row">
          <span class="ht-metric-icon">◎</span>
          <span class="ht-metric-val ht-mono ht-rpm-val">0</span>
          <span class="ht-metric-unit">RPM</span>
        </div>
        <div class="ht-cadence-zone-wrap">
          <div class="ht-cadence-bar-track">
            <div class="ht-cadence-bar-grad"></div>
            <div class="ht-cadence-threshold" title="90 RPM Boost Threshold"></div>
            <div class="ht-cadence-needle" style="left: 0%"></div>
          </div>
          <div class="ht-cadence-label-row">
            <span>BOOST POWER ZONE</span>
            <span class="ht-cadence-status">98%+ FTP</span>
          </div>
        </div>
        <div class="ht-shield-wrap">
          <div class="ht-shield-header">
            <span>SHIELD</span>
            <span class="ht-shield-pct ht-mono">100%</span>
          </div>
          <div class="ht-shield-track">
            <div class="ht-shield-fill" style="width: 100%"></div>
          </div>
        </div>
      </div>
    </div>

    <div class="ht-bottom-right">
      <svg class="ht-speed-svg" viewBox="0 0 245 118">
        <defs>
          <linearGradient id="ht-arc-grad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#38bdf8" />
            <stop offset="65%" stop-color="#6cf8ff" />
            <stop offset="100%" stop-color="#ff9b3d" />
          </linearGradient>
        </defs>
        <!-- Track outline path matching curved bottom-right Wipeout gauge -->
        <path
          d="M 24 102 L 178 102 Q 222 102 226 56 L 228 18"
          fill="none"
          stroke="rgba(22, 56, 92, 0.72)"
          stroke-width="12"
          stroke-linecap="round"
        />
        <path
          d="M 24 102 L 178 102 Q 222 102 226 56 L 228 18"
          fill="none"
          stroke="rgba(120, 232, 255, 0.25)"
          stroke-width="14"
          stroke-linecap="round"
        />
        <path
          class="ht-boost-arc-fill"
          d="M 24 102 L 178 102 Q 222 102 226 56 L 228 18"
          fill="none"
          stroke="url(#ht-arc-grad)"
          stroke-width="9"
          stroke-linecap="round"
          stroke-dasharray="280"
          stroke-dashoffset="280"
        />
      </svg>
      <div class="ht-speed-readout">
        <div class="ht-speed-val ht-mono">450</div>
        <div class="ht-speed-unit">KM/H</div>
      </div>
      <div class="ht-boost-tag">HYPER BOOST</div>
    </div>

    <div class="ht-finish-overlay">
      <div class="ht-finish-card">
        <div class="ht-finish-kicker">HYPERTUBE GRAND PRIX COMPLETE</div>
        <div class="ht-finish-title">1ST PLACE!</div>
        <div class="ht-finish-grid">
          <div class="ht-finish-stat">
            <div class="ht-finish-stat-label">RACE TIME</div>
            <div class="ht-finish-stat-val ht-mono ht-fin-time">0:00.00</div>
          </div>
          <div class="ht-finish-stat">
            <div class="ht-finish-stat-label">TOP SPEED</div>
            <div class="ht-finish-stat-val ht-mono ht-fin-speed">0 KM/H</div>
          </div>
          <div class="ht-finish-stat">
            <div class="ht-finish-stat-label">HYPER BOOSTS</div>
            <div class="ht-finish-stat-val ht-mono ht-fin-boosts">0</div>
          </div>
          <div class="ht-finish-stat">
            <div class="ht-finish-stat-label">SCORE</div>
            <div class="ht-finish-stat-val ht-mono ht-fin-score">0</div>
          </div>
        </div>
        <div class="ht-finish-actions">
          <div class="ht-finish-countdown">Next Grand Prix in <strong class="ht-fin-cd">8s</strong></div>
          <button type="button" class="ht-finish-btn">NEXT RACE</button>
        </div>
      </div>
    </div>
  `;

  container.appendChild(root);

  const damageVignetteEl = root.querySelector('.ht-damage-vignette') as HTMLElement;
  const standingsListEl = root.querySelector('.ht-standings-list') as HTMLElement;
  const scoreValEl = root.querySelector('.ht-score-val') as HTMLElement;
  const gpLabelEl = root.querySelector('.ht-gp-label') as HTMLElement;
  const lapValEl = root.querySelector('.ht-lap-val') as HTMLElement;
  const posNumEl = root.querySelector('.ht-pos-num') as HTMLElement;
  const posOrdEl = root.querySelector('.ht-pos-ord') as HTMLElement;
  const posTotalEl = root.querySelector('.ht-pos-total') as HTMLElement;
  const gradeChipEl = root.querySelector('.ht-grade-chip') as HTMLElement;

  const cornerHudEl = root.querySelector('.ht-corner-hud') as HTMLElement;
  const cornerDirEl = root.querySelector('.ht-corner-dir') as HTMLElement;
  const cornerTargetEl = root.querySelector('.ht-corner-target') as HTMLElement;
  const gripApexZoneEl = root.querySelector('.ht-grip-apex-zone') as HTMLElement;
  const gripNeedleEl = root.querySelector('.ht-grip-needle') as HTMLElement;
  const gripStatusEl = root.querySelector('.ht-grip-status') as HTMLElement;

  const wattsValEl = root.querySelector('.ht-watts-val') as HTMLElement;
  const rpmValEl = root.querySelector('.ht-rpm-val') as HTMLElement;
  const cadenceWrapEl = root.querySelector('.ht-cadence-zone-wrap') as HTMLElement;
  const cadenceNeedleEl = root.querySelector('.ht-cadence-needle') as HTMLElement;
  const cadenceStatusEl = root.querySelector('.ht-cadence-status') as HTMLElement;

  const shieldWrapEl = root.querySelector('.ht-shield-wrap') as HTMLElement;
  const shieldPctEl = root.querySelector('.ht-shield-pct') as HTMLElement;
  const shieldFillEl = root.querySelector('.ht-shield-fill') as HTMLElement;

  const bottomRightEl = root.querySelector('.ht-bottom-right') as HTMLElement;
  const speedValEl = root.querySelector('.ht-speed-val') as HTMLElement;
  const boostArcFillEl = root.querySelector('.ht-boost-arc-fill') as SVGPathElement;
  const boostTagEl = root.querySelector('.ht-boost-tag') as HTMLElement;

  const minimapRivalsEl = root.querySelector('.ht-minimap-rivals') as SVGGElement;
  const minimapPlayerEl = root.querySelector('.ht-minimap-player') as SVGGElement;

  const bannerEl = root.querySelector('.ht-banner') as HTMLElement;
  const bannerTitleEl = root.querySelector('.ht-banner-title') as HTMLElement;
  const bannerSubEl = root.querySelector('.ht-banner-sub') as HTMLElement;
  const slipPillEl = root.querySelector('.ht-slip-pill') as HTMLElement;

  const finishOverlayEl = root.querySelector('.ht-finish-overlay') as HTMLElement;
  const finishTitleEl = root.querySelector('.ht-finish-title') as HTMLElement;
  const finishKickerEl = root.querySelector('.ht-finish-kicker') as HTMLElement;
  const finTimeEl = root.querySelector('.ht-fin-time') as HTMLElement;
  const finSpeedEl = root.querySelector('.ht-fin-speed') as HTMLElement;
  const finBoostsEl = root.querySelector('.ht-fin-boosts') as HTMLElement;
  const finScoreEl = root.querySelector('.ht-fin-score') as HTMLElement;
  const finCdEl = root.querySelector('.ht-fin-cd') as HTMLElement;
  const finishBtnEl = root.querySelector('.ht-finish-btn') as HTMLButtonElement;

  const handleBtnClick = () => onNextRaceClick();
  finishBtnEl.addEventListener('click', handleBtnClick);

  // Pre-create SVG circle elements for 11 rivals to avoid DOM churn each frame
  const rivalSvgDots: SVGCircleElement[] = [];
  const SVG_NS = 'http://www.w3.org/2000/svg';
  for (let i = 0; i < 11; i++) {
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('r', '2.4');
    circle.setAttribute('stroke', 'rgba(8, 16, 30, 0.8)');
    circle.setAttribute('stroke-width', '0.6');
    minimapRivalsEl.appendChild(circle);
    rivalSvgDots.push(circle);
  }

  let bannerTimeout: number | null = null;
  let lastStandingsKey = '';

  const showBanner = (
    title: string,
    subtitle: string,
    variant: BannerVariant,
    durationMs = 1900
  ) => {
    if (bannerTimeout !== null) {
      window.clearTimeout(bannerTimeout);
      bannerTimeout = null;
    }
    bannerTitleEl.textContent = title;
    bannerSubEl.textContent = subtitle;
    bannerEl.className = `ht-banner variant-${variant} visible`;
    bannerTimeout = window.setTimeout(() => {
      bannerEl.classList.remove('visible');
      bannerTimeout = null;
    }, durationMs);
  };

  const update = (state: HudState) => {
    // 1. Standings (only rebuild DOM when text/rank actually changes)
    const stKey = state.standings
      .map((s) => `${s.rank}:${s.isPlayer ? 1 : 0}:${s.gapLabel}`)
      .join('|');
    if (stKey !== lastStandingsKey) {
      lastStandingsKey = stKey;
      standingsListEl.innerHTML = state.standings
        .map(
          (s) => `
            <div class="ht-standing-row ${s.isPlayer ? 'is-player' : ''}">
              <span class="ht-rank-badge ht-mono">${s.rank}</span>
              <span class="ht-gap-text ht-mono">${s.gapLabel}</span>
            </div>
          `
        )
        .join('');
    }
    scoreValEl.textContent = Math.round(state.score).toLocaleString();

    // 2. Top-Right LAP / POS / Grade
    gpLabelEl.textContent = state.grandPrixNumber > 1 ? `GP ${state.grandPrixNumber} · LAP` : 'LAP';
    lapValEl.textContent = `${Math.min(state.lap, state.totalLaps)}/${state.totalLaps}`;
    posNumEl.textContent = String(state.rank);
    posOrdEl.textContent = ordinalSuffix(state.rank);
    posTotalEl.textContent = `/${state.totalRacers}`;

    const g = state.appliedGrade;
    if (g >= 1.5) {
      gradeChipEl.textContent = `▲ +${g.toFixed(1)}% CLIMB`;
      gradeChipEl.className = 'ht-grade-chip ht-mono climb';
    } else if (g <= -0.8) {
      gradeChipEl.textContent = `▼ ${g.toFixed(1)}% DROP`;
      gradeChipEl.className = 'ht-grade-chip ht-mono drop';
    } else {
      gradeChipEl.textContent = `● ${g >= 0 ? '+' : ''}${g.toFixed(1)}% G-LOAD`;
      gradeChipEl.className = 'ht-grade-chip ht-mono';
    }

    // 2b. Top-Center Upcoming Corner Warning & Live Grip / Drift Meter
    const cw = state.cornerWarning;
    const isScraping = state.wallScrapeSide !== 0 && state.wallScrapeIntensity > 0.05;
    const showCornerHud = !state.finishSummary && (cw.active || isScraping);

    if (showCornerHud) {
      const isLeft = cw.direction < 0;
      const isTight = cw.severity === 'tight';
      if (isScraping) {
        cornerDirEl.textContent = '⚠ WALL SCRAPE! -SHIELD';
      } else if (isTight) {
        cornerDirEl.textContent = isLeft ? '◀◀ VIRAGE SERRÉ' : 'VIRAGE SERRÉ ▶▶';
      } else {
        cornerDirEl.textContent = isLeft ? '◀ COURBE RAPIDE' : 'COURBE RAPIDE ▶';
      }

      const targetText =
        cw.safeSpeedKmh < 900 ? `CIBLE ≤ ${Math.round(cw.safeSpeedKmh)} KM/H` : 'GRIP';
      cornerTargetEl.textContent = targetText;

      const isOverspeed = cw.overspeed || isScraping;
      cornerHudEl.className = `ht-corner-hud visible ${isOverspeed ? 'is-overspeed' : 'is-safe'}`;

      // Highlight the inner apex target zone on the grip meter (left turn => apex left; right turn => apex right)
      if (cw.direction < 0) {
        gripApexZoneEl.style.left = '18%';
      } else if (cw.direction > 0) {
        gripApexZoneEl.style.left = '58%';
      } else {
        gripApexZoneEl.style.left = '38%';
      }

      // Live needle position (-1..+1 -> 4%..96%)
      const clampedLane = Math.max(-1, Math.min(1, state.laneNormalized));
      const needlePct = 50 + clampedLane * 46;
      gripNeedleEl.style.left = `${needlePct.toFixed(1)}%`;

      if (isScraping) {
        gripNeedleEl.className = 'ht-grip-needle is-scraping';
        gripStatusEl.textContent = 'CONTACT MUR · RALENTIS !';
      } else if (cw.overspeed) {
        gripNeedleEl.className = 'ht-grip-needle is-drifting';
        gripStatusEl.textContent = cw.inCorner ? 'DÉRIVE EXTERNE !' : 'LÈVE LE PIED !';
      } else {
        gripNeedleEl.className = 'ht-grip-needle';
        gripStatusEl.textContent = cw.inCorner ? 'APEX PROPRE ✓' : 'VITESSE OK ✓';
      }
    } else {
      cornerHudEl.classList.remove('visible');
    }

    // 2c. Damage Vignette (wall scrape or shield overload)
    const isOverload = state.shieldOverloadSec > 0;
    const vignetteOpacity = isOverload
      ? 0.62
      : isScraping
        ? Math.min(0.85, 0.38 + state.wallScrapeIntensity * 0.45)
        : 0;
    damageVignetteEl.style.opacity = vignetteOpacity.toFixed(2);

    // 3. Bottom-Left Telemetry + Cadence Boost Zone + Hull Shield Bar
    wattsValEl.textContent = String(Math.round(state.powerWatts));
    rpmValEl.textContent = String(Math.round(state.cadenceRpm));
    const rpmFrac = Math.min(1, Math.max(0, (state.powerWatts / 250) / 1.3));
    cadenceNeedleEl.style.left = `${(rpmFrac * 100).toFixed(1)}%`;

    if (state.inBoostCadenceZone) {
      cadenceWrapEl.classList.add('is-ready');
      cadenceStatusEl.textContent = 'BOOST READY';
    } else {
      cadenceWrapEl.classList.remove('is-ready');
      cadenceStatusEl.textContent = '98%+ FTP';
    }

    const shieldClamped = Math.max(0, Math.min(100, state.hullShield));
    shieldFillEl.style.width = `${shieldClamped.toFixed(1)}%`;
    if (isOverload) {
      shieldPctEl.textContent = `OVERLOAD ${state.shieldOverloadSec.toFixed(1)}s`;
      shieldWrapEl.className = 'ht-shield-wrap state-danger';
    } else {
      shieldPctEl.textContent = `${Math.round(shieldClamped)}%`;
      if (shieldClamped < 35 || isScraping) {
        shieldWrapEl.className = 'ht-shield-wrap state-danger';
      } else if (shieldClamped < 65) {
        shieldWrapEl.className = 'ht-shield-wrap state-amber';
      } else {
        shieldWrapEl.className = 'ht-shield-wrap';
      }
    }

    // 4. Bottom-Left Minimap Dots
    let rIdx = 0;
    for (let i = 0; i < state.minimapDots.length; i++) {
      const dot = state.minimapDots[i];
      if (dot.isPlayer) {
        const deg = ((dot.headingRad ?? 0) * 180) / Math.PI;
        minimapPlayerEl.setAttribute(
          'transform',
          `translate(${dot.x.toFixed(1)},${dot.y.toFixed(1)}) rotate(${deg.toFixed(1)})`
        );
      } else if (rIdx < rivalSvgDots.length) {
        const el = rivalSvgDots[rIdx++];
        el.setAttribute('cx', dot.x.toFixed(1));
        el.setAttribute('cy', dot.y.toFixed(1));
        el.setAttribute('fill', dot.color);
      }
    }

    // 5. Bottom-Right Speedometer + Curved Boost Arc
    speedValEl.textContent = String(Math.round(state.speedKmh));
    const isBoost = state.boostActive > 0.05 && !isOverload;
    bottomRightEl.classList.toggle('is-boost', isBoost);
    bottomRightEl.classList.toggle('is-overload', isOverload);
    if (isOverload) {
      boostTagEl.textContent = 'SHIELD OVERLOAD · CAP 380';
    } else if (isBoost) {
      boostTagEl.textContent = 'HYPER BOOST ACTIVE';
    } else {
      boostTagEl.textContent = 'HYPER BOOST';
    }

    // Arc total dash length ~ 280. Fill combines speed + boost charge cleanly
    const arcFill = isBoost
      ? 0.55 + state.boostActive * 0.45
      : Math.min(1, Math.max(0.08, state.boostCharge * 0.65 + (state.speedKmh / 1000) * 0.35));
    boostArcFillEl.style.strokeDashoffset = (280 * (1 - arcFill)).toFixed(1);

    // 6. Slipstream indicator
    slipPillEl.classList.toggle('visible', state.slipstreamActive > 0.25 && !state.finishSummary);

    // 7. Finish Overlay
    if (state.finishSummary) {
      const f = state.finishSummary;
      finishOverlayEl.classList.add('visible');
      finishKickerEl.textContent = `HYPERTUBE GRAND PRIX #${f.grandPrixNumber} COMPLETE`;
      finishTitleEl.textContent = `FINISH — ${f.rank}${ordinalSuffix(f.rank).toUpperCase()} PLACE!`;
      finTimeEl.textContent = formatTime(f.raceTimeSec);
      finSpeedEl.textContent = `${Math.round(f.topSpeedKmh)} KM/H`;
      finBoostsEl.textContent = `${f.boostCount} (${f.overtakeCount} OVERTAKES)`;
      finScoreEl.textContent = Math.round(f.score).toLocaleString();
      finCdEl.textContent = `${Math.max(1, Math.ceil(f.nextRaceCountdownSec))}s`;
    } else {
      finishOverlayEl.classList.remove('visible');
    }
  };

  const dispose = () => {
    if (bannerTimeout !== null) {
      window.clearTimeout(bannerTimeout);
      bannerTimeout = null;
    }
    finishBtnEl.removeEventListener('click', handleBtnClick);
    root.remove();
    styleEl.remove();
  };

  return { update, showBanner, dispose };
}
