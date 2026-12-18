import {
  ALL_UPGRADE_IDS,
  UPGRADE_DEFS,
  type HudSnapshot,
} from './types';

export interface WattSurvivorsHud {
  update: (state: HudSnapshot) => void;
  showBanner: (title: string, subtitle: string, tone?: 'gold' | 'cyan' | 'boss' | 'nova', durationMs?: number) => void;
  dispose: () => void;
}

function formatTime(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function createWattSurvivorsHud(
  container: HTMLElement,
  callbacks: {
    onPickUpgrade: (side: 'left' | 'right') => void;
    onRestart: () => void;
  },
): WattSurvivorsHud {
  const styleEl = document.createElement('style');
  styleEl.textContent = `
    .ws-hud-root {
      position: absolute;
      inset: 0;
      pointer-events: none;
      font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif;
      color: #f1f5f9;
      user-select: none;
      overflow: hidden;
      z-index: 12;
    }

    .ws-panel-gold {
      background: linear-gradient(180deg, rgba(16, 23, 39, 0.88), rgba(9, 13, 24, 0.92));
      border: 1.5px solid rgba(212, 168, 86, 0.72);
      box-shadow: 0 4px 18px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 232, 170, 0.25);
      border-radius: 10px;
      backdrop-filter: blur(6px);
    }

    /* TOP LEFT: HP, WATTS, CADENCE RING, SPRINT NOVA */
    .ws-top-left {
      position: absolute;
      top: 64px;
      left: 16px;
      display: flex;
      flex-direction: column;
      gap: 9px;
      width: min(268px, 44vw);
    }

    .ws-vitals-row {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .ws-emblem-diamond {
      width: 44px;
      height: 44px;
      flex-shrink: 0;
      transform: rotate(45deg);
      border-radius: 7px;
      border: 2px solid #e2b862;
      background: radial-gradient(circle at 35% 35%, #23466e, #0c172a);
      box-shadow: 0 0 14px rgba(56, 217, 255, 0.45), inset 0 0 10px rgba(255, 210, 110, 0.28);
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 4px;
    }
    .ws-emblem-diamond > svg {
      transform: rotate(-45deg);
      width: 24px;
      height: 24px;
      color: #7eeeff;
      filter: drop-shadow(0 0 6px rgba(56, 232, 255, 0.9));
    }

    .ws-bars-col {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 5px;
      min-width: 0;
    }

    .ws-bar-frame {
      position: relative;
      height: 15px;
      border-radius: 5px;
      background: rgba(8, 12, 22, 0.9);
      border: 1.5px solid rgba(212, 168, 86, 0.72);
      overflow: hidden;
      box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.75);
    }
    .ws-hp-fill {
      height: 100%;
      background: linear-gradient(90deg, #a61b2b, #e63946 58%, #ff6b6b);
      box-shadow: 0 0 10px rgba(230, 57, 70, 0.65);
      transition: width 0.12s ease-out;
    }
    .ws-hp-label {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 7px;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.04em;
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.95);
    }

    .ws-watts-wrap {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .ws-watts-bar {
      position: relative;
      height: 11px;
      border-radius: 4px;
      background: rgba(8, 14, 28, 0.9);
      border: 1px solid rgba(92, 200, 255, 0.62);
      overflow: hidden;
    }
    .ws-watts-fill {
      height: 100%;
      background: linear-gradient(90deg, #1d64f2, #38d9ff 65%, #c7f9ff);
      box-shadow: 0 0 12px rgba(56, 217, 255, 0.85);
      transition: width 0.1s ease-out;
    }
    .ws-watts-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 11px;
      font-weight: 800;
      color: #dbeafe;
      text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9);
    }
    .ws-watts-num {
      color: #7eeeff;
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.03em;
    }
    .ws-zone-pill {
      font-size: 9px;
      font-weight: 800;
      padding: 1px 5px;
      border-radius: 4px;
      background: rgba(30, 58, 110, 0.82);
      border: 1px solid rgba(126, 238, 255, 0.45);
      color: #bae6fd;
    }

    /* Cadence Ring & Sprint Nova */
    .ws-cadence-sprint-row {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .ws-cadence-ring {
      position: relative;
      width: 58px;
      height: 58px;
      flex-shrink: 0;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(16, 26, 48, 0.92), rgba(7, 11, 20, 0.96));
      box-shadow: 0 3px 12px rgba(0, 0, 0, 0.6);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .ws-cadence-ring.agile {
      box-shadow: 0 0 16px rgba(56, 242, 255, 0.65), 0 3px 12px rgba(0, 0, 0, 0.6);
    }
    .ws-cadence-svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      transform: rotate(-90deg);
    }
    .ws-cadence-text {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      line-height: 1;
    }
    .ws-cadence-val {
      font-size: 16px;
      font-weight: 900;
      font-variant-numeric: tabular-nums;
      color: #ffffff;
    }
    .ws-cadence-unit {
      font-size: 8px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #93c5fd;
      margin-top: 1px;
    }

    .ws-sprint-col {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
    .ws-sprint-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #fde68a;
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.9);
    }
    .ws-sprint-frame {
      position: relative;
      height: 14px;
      border-radius: 6px;
      background: rgba(10, 14, 24, 0.92);
      border: 1.5px solid rgba(226, 184, 98, 0.78);
      overflow: hidden;
    }
    .ws-sprint-fill {
      height: 100%;
      background: linear-gradient(90deg, #1d9bf0, #38e8ff 48%, #ffcf56 88%, #fff7d6);
      box-shadow: 0 0 12px rgba(255, 207, 86, 0.78);
      transition: width 0.12s ease-out;
    }
    .ws-sprint-frame.ready {
      border-color: #fff3b0;
      box-shadow: 0 0 16px rgba(255, 208, 92, 0.85);
      animation: wsPulse 0.85s ease-in-out infinite alternate;
    }
    .ws-cadence-hint {
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.04em;
      color: #94a3b8;
    }
    .ws-cadence-hint.agile {
      color: #67e8f9;
    }

    /* TOP CENTER: TIMER, BOSS/WAVE SKULL BAR, KILLS */
    .ws-top-center {
      position: absolute;
      top: 60px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 5px;
      width: min(300px, 46vw);
    }

    .ws-timer-plaque {
      padding: 4px 20px;
      border-radius: 8px;
      background: linear-gradient(180deg, #1a2438, #0c1220);
      border: 1.5px solid #ddb35d;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 238, 180, 0.35);
      font-size: 18px;
      font-weight: 900;
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.08em;
      color: #fffbeb;
      text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9);
    }

    .ws-boss-bar-wrap {
      position: relative;
      width: 100%;
      height: 15px;
      border-radius: 6px;
      background: rgba(9, 13, 24, 0.92);
      border: 1.5px solid rgba(212, 168, 86, 0.78);
      overflow: visible;
      box-shadow: 0 3px 12px rgba(0, 0, 0, 0.55);
    }
    .ws-boss-bar-inner {
      position: absolute;
      inset: 0;
      border-radius: 5px;
      overflow: hidden;
    }
    .ws-boss-fill {
      height: 100%;
      background: linear-gradient(90deg, #1e5aa8, #38bdf8 65%, #a5f3fc);
      transition: width 0.2s linear;
    }
    .ws-boss-bar-wrap.boss-active {
      border-color: #ff4d6d;
      box-shadow: 0 0 18px rgba(255, 45, 78, 0.72);
    }
    .ws-boss-bar-wrap.boss-active .ws-boss-fill {
      background: linear-gradient(90deg, #881337, #e11d48 55%, #fb7185);
    }
    .ws-skull-badge {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: linear-gradient(180deg, #27324a, #121826);
      border: 1.5px solid #e2b862;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 13px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.7);
    }

    .ws-wave-subrow {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.06em;
      color: #cbd5e1;
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.95);
    }
    .ws-wave-subrow span.gold {
      color: #fde68a;
    }
    .ws-wave-subrow span.boss-tag {
      color: #fda4af;
      background: rgba(136, 19, 55, 0.75);
      border: 1px solid rgba(251, 113, 133, 0.65);
      padding: 1px 6px;
      border-radius: 4px;
    }

    /* TOP RIGHT: LEVEL, SCORE & ACTIVE UPGRADES */
    .ws-top-right {
      position: absolute;
      top: 64px;
      right: 16px;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 7px;
      max-width: min(240px, 34vw);
    }
    .ws-score-card {
      padding: 6px 12px;
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .ws-stat-block {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      line-height: 1.08;
    }
    .ws-stat-label {
      font-size: 9px;
      font-weight: 800;
      letter-spacing: 0.1em;
      color: #d4a856;
    }
    .ws-stat-val {
      font-size: 16px;
      font-weight: 900;
      font-variant-numeric: tabular-nums;
      color: #ffffff;
    }
    .ws-upgrades-grid {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 5px;
    }
    .ws-upg-chip {
      position: relative;
      width: 34px;
      height: 34px;
      border-radius: 7px;
      background: rgba(12, 18, 32, 0.9);
      border: 1.5px solid rgba(212, 168, 86, 0.65);
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.55);
    }
    .ws-upg-chip svg {
      width: 19px;
      height: 19px;
    }
    .ws-upg-lv {
      position: absolute;
      bottom: -4px;
      right: -4px;
      padding: 0 4px;
      border-radius: 4px;
      background: #0f172a;
      border: 1px solid #e2b862;
      font-size: 9px;
      font-weight: 900;
      color: #fef08a;
      line-height: 1.3;
    }

    /* BOTTOM LEFT: XP BAR (leaves bottom-center completely clear above bottom: 84px!) */
    .ws-bottom-left {
      position: absolute;
      bottom: 16px;
      left: 16px;
      display: flex;
      align-items: center;
      gap: 10px;
      width: min(230px, 32vw);
    }
    .ws-xp-box {
      flex: 1;
      padding: 6px 10px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .ws-xp-head {
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #fde68a;
    }
    .ws-xp-track {
      height: 9px;
      border-radius: 4px;
      background: rgba(7, 10, 18, 0.92);
      border: 1px solid rgba(226, 184, 98, 0.72);
      overflow: hidden;
    }
    .ws-xp-fill {
      height: 100%;
      background: linear-gradient(90deg, #b45309, #f59e0b 55%, #fef08a);
      box-shadow: 0 0 10px rgba(245, 158, 11, 0.8);
      transition: width 0.14s ease-out;
    }

    /* BOTTOM RIGHT: TACTICAL STATUS PILLS */
    .ws-bottom-right {
      position: absolute;
      bottom: 16px;
      right: 16px;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 6px;
      max-width: min(210px, 32vw);
    }
    .ws-status-pill {
      padding: 5px 10px;
      border-radius: 7px;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.06em;
      background: rgba(12, 18, 32, 0.88);
      border: 1.5px solid rgba(100, 116, 139, 0.65);
      color: #e2e8f0;
      text-align: right;
    }
    .ws-status-pill.danger {
      border-color: #ff4d6d;
      background: rgba(127, 29, 29, 0.88);
      color: #ffe4e6;
      box-shadow: 0 0 14px rgba(255, 45, 78, 0.65);
      animation: wsPulse 0.45s ease-in-out infinite alternate;
    }
    .ws-status-pill.gravity {
      border-color: #f97316;
      background: rgba(124, 45, 18, 0.88);
      color: #ffedd5;
    }

    /* HANDS-FREE DUAL LEVEL-UP UPGRADE BANNER */
    .ws-upgrade-overlay {
      position: absolute;
      top: 138px;
      left: 50%;
      transform: translateX(-50%);
      width: min(620px, 92vw);
      display: none;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      pointer-events: auto;
      z-index: 20;
    }
    .ws-upgrade-overlay.open {
      display: flex;
    }
    .ws-upgrade-header {
      padding: 5px 16px;
      border-radius: 999px;
      background: linear-gradient(90deg, rgba(16, 24, 44, 0.94), rgba(34, 24, 58, 0.94));
      border: 1.5px solid #f5c96b;
      box-shadow: 0 0 20px rgba(245, 201, 107, 0.4);
      font-size: 12px;
      font-weight: 900;
      letter-spacing: 0.1em;
      color: #fef3c7;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .ws-upgrade-cards {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      width: 100%;
    }
    .ws-upgrade-card {
      pointer-events: auto;
      cursor: pointer;
      padding: 12px 14px;
      border-radius: 12px;
      background: linear-gradient(180deg, rgba(16, 24, 42, 0.94), rgba(10, 14, 26, 0.96));
      border: 2px solid rgba(212, 168, 86, 0.65);
      box-shadow: 0 8px 26px rgba(0, 0, 0, 0.68);
      display: flex;
      flex-direction: column;
      gap: 7px;
      transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
    }
    .ws-upgrade-card:hover {
      transform: translateY(-2px);
    }
    .ws-upgrade-card.active-side {
      border-color: #67e8f9;
      box-shadow: 0 0 24px rgba(56, 232, 255, 0.48), 0 8px 26px rgba(0, 0, 0, 0.72);
      transform: scale(1.02);
    }
    .ws-upgrade-card.right.active-side {
      border-color: #fbbf24;
      box-shadow: 0 0 24px rgba(251, 191, 36, 0.52), 0 8px 26px rgba(0, 0, 0, 0.72);
    }
    .ws-upg-cue {
      font-size: 10px;
      font-weight: 900;
      letter-spacing: 0.08em;
      padding: 3px 8px;
      border-radius: 5px;
      align-self: flex-start;
    }
    .ws-upg-cue.left {
      background: rgba(14, 116, 144, 0.55);
      border: 1px solid rgba(103, 232, 249, 0.65);
      color: #cffafe;
    }
    .ws-upg-cue.right {
      background: rgba(180, 83, 9, 0.55);
      border: 1px solid rgba(251, 191, 36, 0.72);
      color: #fef3c7;
    }
    .ws-upg-title-row {
      display: flex;
      align-items: center;
      gap: 9px;
    }
    .ws-upg-icon-box {
      width: 34px;
      height: 34px;
      border-radius: 8px;
      background: rgba(30, 41, 59, 0.85);
      border: 1px solid rgba(226, 184, 98, 0.55);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .ws-upg-icon-box svg {
      width: 20px;
      height: 20px;
    }
    .ws-upg-name {
      font-size: 14px;
      font-weight: 900;
      color: #ffffff;
      line-height: 1.15;
    }
    .ws-upg-level-tag {
      font-size: 10px;
      font-weight: 800;
      color: #fde68a;
    }
    .ws-upg-desc {
      font-size: 11px;
      line-height: 1.35;
      color: #cbd5e1;
    }
    .ws-upg-progress-track {
      height: 8px;
      border-radius: 4px;
      background: rgba(15, 23, 42, 0.95);
      border: 1px solid rgba(148, 163, 184, 0.45);
      overflow: hidden;
      margin-top: 2px;
    }
    .ws-upg-progress-fill {
      height: 100%;
      width: 0%;
      transition: width 0.08s linear;
    }
    .ws-upg-progress-fill.left {
      background: linear-gradient(90deg, #0284c7, #38e8ff);
    }
    .ws-upg-progress-fill.right {
      background: linear-gradient(90deg, #d97706, #fde047);
    }

    /* EVENT BANNER */
    .ws-event-banner {
      position: absolute;
      top: 130px;
      left: 50%;
      transform: translateX(-50%) scale(0.94);
      opacity: 0;
      padding: 8px 20px;
      border-radius: 10px;
      background: linear-gradient(90deg, rgba(15, 23, 42, 0.92), rgba(30, 41, 72, 0.92));
      border: 1.5px solid #e2b862;
      box-shadow: 0 6px 24px rgba(0, 0, 0, 0.65);
      text-align: center;
      transition: opacity 0.2s ease, transform 0.2s ease;
      pointer-events: none;
      z-index: 16;
    }
    .ws-event-banner.visible {
      opacity: 1;
      transform: translateX(-50%) scale(1);
    }
    .ws-event-banner.boss {
      border-color: #ff4d6d;
      background: linear-gradient(90deg, rgba(76, 5, 25, 0.94), rgba(136, 19, 55, 0.92));
    }
    .ws-event-banner.nova {
      border-color: #7eeeff;
      background: linear-gradient(90deg, rgba(30, 27, 75, 0.94), rgba(14, 116, 144, 0.92));
    }
    .ws-event-title {
      font-size: 15px;
      font-weight: 900;
      letter-spacing: 0.1em;
      color: #fffbeb;
    }
    .ws-event-sub {
      font-size: 11px;
      font-weight: 700;
      color: #cbd5e1;
      margin-top: 2px;
    }

    /* RUN SUMMARY / GAME OVER MODAL */
    .ws-summary-modal {
      position: absolute;
      inset: 0;
      background: rgba(6, 10, 20, 0.72);
      backdrop-filter: blur(5px);
      display: none;
      align-items: center;
      justify-content: center;
      pointer-events: auto;
      z-index: 30;
      padding: 16px;
    }
    .ws-summary-modal.open {
      display: flex;
    }
    .ws-summary-card {
      width: min(440px, 92vw);
      padding: 20px 22px;
      border-radius: 14px;
      background: linear-gradient(180deg, rgba(19, 28, 48, 0.96), rgba(10, 14, 26, 0.98));
      border: 2px solid #e2b862;
      box-shadow: 0 18px 50px rgba(0, 0, 0, 0.78), 0 0 28px rgba(226, 184, 98, 0.25);
      display: flex;
      flex-direction: column;
      gap: 14px;
      text-align: center;
    }
    .ws-summary-title {
      font-size: 22px;
      font-weight: 900;
      letter-spacing: 0.08em;
      color: #fef3c7;
    }
    .ws-summary-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
    }
    .ws-summary-cell {
      padding: 8px 6px;
      border-radius: 8px;
      background: rgba(15, 23, 42, 0.85);
      border: 1px solid rgba(212, 168, 86, 0.35);
    }
    .ws-summary-cell-label {
      font-size: 9px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #94a3b8;
    }
    .ws-summary-cell-val {
      font-size: 16px;
      font-weight: 900;
      color: #f8fafc;
      margin-top: 2px;
      font-variant-numeric: tabular-nums;
    }
    .ws-restart-btn {
      cursor: pointer;
      padding: 11px 18px;
      border-radius: 9px;
      border: 1.5px solid #fde68a;
      background: linear-gradient(90deg, #b45309, #f59e0b);
      color: #0f172a;
      font-size: 13px;
      font-weight: 900;
      letter-spacing: 0.08em;
      box-shadow: 0 4px 18px rgba(245, 158, 11, 0.45);
    }
    .ws-restart-btn:hover {
      filter: brightness(1.08);
    }
    .ws-restart-sub {
      font-size: 11px;
      color: #cbd5e1;
      font-weight: 700;
    }

    @keyframes wsPulse {
      from { transform: scale(1); }
      to { transform: scale(1.03); }
    }

    @media (max-width: 640px) {
      .ws-top-left { width: 190px; left: 10px; top: 60px; }
      .ws-top-right { right: 10px; top: 60px; }
      .ws-top-center { width: 170px; top: 58px; }
      .ws-timer-plaque { font-size: 14px; padding: 3px 12px; }
      .ws-emblem-diamond { width: 34px; height: 34px; }
      .ws-cadence-ring { width: 48px; height: 48px; }
      .ws-cadence-val { font-size: 13px; }
      .ws-bottom-left { width: 155px; left: 10px; bottom: 12px; }
      .ws-bottom-right { right: 10px; bottom: 12px; }
      .ws-upgrade-cards { grid-template-columns: 1fr; gap: 8px; }
      .ws-upgrade-overlay { top: 122px; }
    }
  `;
  document.head.appendChild(styleEl);

  const root = document.createElement('div');
  root.className = 'ws-hud-root';
  root.innerHTML = `
    <!-- TOP LEFT: HP, WATTS, CADENCE RING, SPRINT NOVA -->
    <div class="ws-top-left">
      <div class="ws-vitals-row">
        <div class="ws-emblem-diamond">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14.5 4.5L19.5 9.5L9 20H4V15L14.5 4.5Z" fill="currentColor" fill-opacity="0.28"/>
            <path d="M12 7l5 5"/>
          </svg>
        </div>
        <div class="ws-bars-col">
          <div class="ws-bar-frame">
            <div class="ws-hp-fill" data-el="hp-fill" style="width:100%"></div>
            <div class="ws-hp-label">
              <span>PV</span>
              <span data-el="hp-text">100 / 100</span>
            </div>
          </div>
          <div class="ws-watts-wrap">
            <div class="ws-watts-bar">
              <div class="ws-watts-fill" data-el="watts-fill" style="width:50%"></div>
            </div>
            <div class="ws-watts-meta">
              <span class="ws-watts-num" data-el="watts-text">0 W</span>
              <span class="ws-zone-pill" data-el="zone-pill">Z2 · 70%</span>
            </div>
          </div>
        </div>
      </div>

      <div class="ws-cadence-sprint-row">
        <div class="ws-cadence-ring" data-el="cadence-ring">
          <svg class="ws-cadence-svg" viewBox="0 0 60 60">
            <circle cx="30" cy="30" r="24" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="5"/>
            <circle cx="30" cy="30" r="24" fill="none" stroke="#38e8ff" stroke-width="5" stroke-linecap="round"
              stroke-dasharray="150.8" stroke-dashoffset="75" data-el="cadence-arc"/>
          </svg>
          <div class="ws-cadence-text">
            <span class="ws-cadence-val" data-el="cadence-val">0</span>
            <span class="ws-cadence-unit">RPM</span>
          </div>
        </div>

        <div class="ws-sprint-col">
          <div class="ws-sprint-head">
            <span>SPRINT NOVA</span>
            <span data-el="sprint-pct">0%</span>
          </div>
          <div class="ws-sprint-frame" data-el="sprint-frame">
            <div class="ws-sprint-fill" data-el="sprint-fill" style="width:0%"></div>
          </div>
          <div class="ws-cadence-hint" data-el="cadence-hint">88%+ FTP : Esquive Agile</div>
        </div>
      </div>
    </div>

    <!-- TOP CENTER: SURVIVAL TIMER + WAVE / BOSS SKULL BAR + KILLS -->
    <div class="ws-top-center">
      <div class="ws-timer-plaque" data-el="timer">00:00</div>
      <div class="ws-boss-bar-wrap" data-el="boss-wrap">
        <div class="ws-boss-bar-inner">
          <div class="ws-boss-fill" data-el="boss-fill" style="width:0%"></div>
        </div>
        <div class="ws-skull-badge">💀</div>
      </div>
      <div class="ws-wave-subrow">
        <span class="gold" data-el="wave-text">VAGUE 1</span>
        <span>·</span>
        <span data-el="kills-text">0 KILLS</span>
        <span class="boss-tag" data-el="boss-tag" style="display:none">BOSS +6%</span>
      </div>
    </div>

    <!-- TOP RIGHT: LEVEL, SCORE & ACTIVE UPGRADE ICONS -->
    <div class="ws-top-right">
      <div class="ws-panel-gold ws-score-card">
        <div class="ws-stat-block">
          <span class="ws-stat-label">LEVEL</span>
          <span class="ws-stat-val" data-el="level-val">1</span>
        </div>
        <div class="ws-stat-block">
          <span class="ws-stat-label">SCORE</span>
          <span class="ws-stat-val" data-el="score-val">0</span>
        </div>
      </div>
      <div class="ws-upgrades-grid" data-el="upgrades-grid"></div>
    </div>

    <!-- BOTTOM LEFT: GOLDEN XP BAR -->
    <div class="ws-bottom-left">
      <div class="ws-panel-gold ws-xp-box">
        <div class="ws-xp-head">
          <span>XP ARCANIQUE</span>
          <span data-el="xp-pct">0%</span>
        </div>
        <div class="ws-xp-track">
          <div class="ws-xp-fill" data-el="xp-fill" style="width:0%"></div>
        </div>
      </div>
    </div>

    <!-- BOTTOM RIGHT: TACTICAL STATUS PILLS -->
    <div class="ws-bottom-right">
      <div class="ws-status-pill danger" data-el="hazard-pill" style="display:none">ZONE ROUGE · ACCÉLÈRE !</div>
      <div class="ws-status-pill gravity" data-el="gravity-pill" style="display:none">GRAVITÉ BOSS · +5.0%</div>
    </div>

    <!-- HANDS-FREE DUAL LEVEL-UP BANNER -->
    <div class="ws-upgrade-overlay" data-el="upgrade-overlay">
      <div class="ws-upgrade-header">
        <span>⚡ NIVEAU SUPÉRIEUR · CHOIX SANS MAINS</span>
        <span data-el="upgrade-timer">4.0s</span>
      </div>
      <div class="ws-upgrade-cards">
        <div class="ws-upgrade-card left" data-el="upg-left-card">
          <div class="ws-upg-cue left">RELÂCHER (&lt; 80% FTP)</div>
          <div class="ws-upg-title-row">
            <div class="ws-upg-icon-box" data-el="upg-left-icon"></div>
            <div>
              <div class="ws-upg-name" data-el="upg-left-name"></div>
              <div class="ws-upg-level-tag" data-el="upg-left-lv"></div>
            </div>
          </div>
          <div class="ws-upg-desc" data-el="upg-left-desc"></div>
          <div class="ws-upg-progress-track">
            <div class="ws-upg-progress-fill left" data-el="upg-left-prog"></div>
          </div>
        </div>

        <div class="ws-upgrade-card right" data-el="upg-right-card">
          <div class="ws-upg-cue right">POUSSER (≥ 80% FTP)</div>
          <div class="ws-upg-title-row">
            <div class="ws-upg-icon-box" data-el="upg-right-icon"></div>
            <div>
              <div class="ws-upg-name" data-el="upg-right-name"></div>
              <div class="ws-upg-level-tag" data-el="upg-right-lv"></div>
            </div>
          </div>
          <div class="ws-upg-desc" data-el="upg-right-desc"></div>
          <div class="ws-upg-progress-track">
            <div class="ws-upg-progress-fill right" data-el="upg-right-prog"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- EVENT BANNER -->
    <div class="ws-event-banner" data-el="event-banner">
      <div class="ws-event-title" data-el="event-title"></div>
      <div class="ws-event-sub" data-el="event-sub"></div>
    </div>

    <!-- RUN SUMMARY MODAL -->
    <div class="ws-summary-modal" data-el="summary-modal">
      <div class="ws-summary-card">
        <div class="ws-summary-title">⚔️ FIN DE LA SURVIE</div>
        <div class="ws-summary-grid">
          <div class="ws-summary-cell">
            <div class="ws-summary-cell-label">SCORE</div>
            <div class="ws-summary-cell-val" data-el="sum-score">0</div>
          </div>
          <div class="ws-summary-cell">
            <div class="ws-summary-cell-label">TEMPS</div>
            <div class="ws-summary-cell-val" data-el="sum-time">00:00</div>
          </div>
          <div class="ws-summary-cell">
            <div class="ws-summary-cell-label">KILLS</div>
            <div class="ws-summary-cell-val" data-el="sum-kills">0</div>
          </div>
          <div class="ws-summary-cell">
            <div class="ws-summary-cell-label">NIVEAU</div>
            <div class="ws-summary-cell-val" data-el="sum-level">1</div>
          </div>
          <div class="ws-summary-cell">
            <div class="ws-summary-cell-label">VAGUE / BOSS</div>
            <div class="ws-summary-cell-val" data-el="sum-wave">1 / 0</div>
          </div>
          <div class="ws-summary-cell">
            <div class="ws-summary-cell-label">WATTS MOY.</div>
            <div class="ws-summary-cell-val" data-el="sum-watts">0 W</div>
          </div>
        </div>
        <button class="ws-restart-btn" type="button" data-el="restart-btn">RELANCER LA PARTIE</button>
        <div class="ws-restart-sub" data-el="restart-sub">Pédale pour relancer automatiquement (6s)...</div>
      </div>
    </div>
  `;
  container.appendChild(root);

  const q = <T extends HTMLElement>(key: string): T =>
    root.querySelector(`[data-el="${key}"]`) as T;

  const hpFill = q<HTMLDivElement>('hp-fill');
  const hpText = q<HTMLSpanElement>('hp-text');
  const wattsFill = q<HTMLDivElement>('watts-fill');
  const wattsText = q<HTMLSpanElement>('watts-text');
  const zonePill = q<HTMLSpanElement>('zone-pill');
  const cadenceRing = q<HTMLDivElement>('cadence-ring');
  const cadenceArc = root.querySelector('[data-el="cadence-arc"]') as SVGCircleElement;
  const cadenceVal = q<HTMLSpanElement>('cadence-val');
  const cadenceHint = q<HTMLDivElement>('cadence-hint');
  const sprintPct = q<HTMLSpanElement>('sprint-pct');
  const sprintFrame = q<HTMLDivElement>('sprint-frame');
  const sprintFill = q<HTMLDivElement>('sprint-fill');

  const timerEl = q<HTMLDivElement>('timer');
  const bossWrap = q<HTMLDivElement>('boss-wrap');
  const bossFill = q<HTMLDivElement>('boss-fill');
  const waveText = q<HTMLSpanElement>('wave-text');
  const killsText = q<HTMLSpanElement>('kills-text');
  const bossTag = q<HTMLSpanElement>('boss-tag');

  const levelVal = q<HTMLSpanElement>('level-val');
  const scoreVal = q<HTMLSpanElement>('score-val');
  const upgradesGrid = q<HTMLDivElement>('upgrades-grid');

  const xpPct = q<HTMLSpanElement>('xp-pct');
  const xpFill = q<HTMLDivElement>('xp-fill');
  const hazardPill = q<HTMLDivElement>('hazard-pill');
  const gravityPill = q<HTMLDivElement>('gravity-pill');

  const upgradeOverlay = q<HTMLDivElement>('upgrade-overlay');
  const upgradeTimer = q<HTMLSpanElement>('upgrade-timer');
  const upgLeftCard = q<HTMLDivElement>('upg-left-card');
  const upgRightCard = q<HTMLDivElement>('upg-right-card');
  const upgLeftIcon = q<HTMLDivElement>('upg-left-icon');
  const upgRightIcon = q<HTMLDivElement>('upg-right-icon');
  const upgLeftName = q<HTMLDivElement>('upg-left-name');
  const upgRightName = q<HTMLDivElement>('upg-right-name');
  const upgLeftLv = q<HTMLDivElement>('upg-left-lv');
  const upgRightLv = q<HTMLDivElement>('upg-right-lv');
  const upgLeftDesc = q<HTMLDivElement>('upg-left-desc');
  const upgRightDesc = q<HTMLDivElement>('upg-right-desc');
  const upgLeftProg = q<HTMLDivElement>('upg-left-prog');
  const upgRightProg = q<HTMLDivElement>('upg-right-prog');

  const eventBanner = q<HTMLDivElement>('event-banner');
  const eventTitle = q<HTMLDivElement>('event-title');
  const eventSub = q<HTMLDivElement>('event-sub');

  const summaryModal = q<HTMLDivElement>('summary-modal');
  const sumScore = q<HTMLDivElement>('sum-score');
  const sumTime = q<HTMLDivElement>('sum-time');
  const sumKills = q<HTMLDivElement>('sum-kills');
  const sumLevel = q<HTMLDivElement>('sum-level');
  const sumWave = q<HTMLDivElement>('sum-wave');
  const sumWatts = q<HTMLDivElement>('sum-watts');
  const restartBtn = q<HTMLButtonElement>('restart-btn');
  const restartSub = q<HTMLDivElement>('restart-sub');

  const onLeftClick = () => callbacks.onPickUpgrade('left');
  const onRightClick = () => callbacks.onPickUpgrade('right');
  const onRestartClick = () => callbacks.onRestart();

  upgLeftCard.addEventListener('click', onLeftClick);
  upgRightCard.addEventListener('click', onRightClick);
  restartBtn.addEventListener('click', onRestartClick);

  let bannerTimeout = 0;
  let lastUpgradesSig = '';
  let lastChoiceSig = '';

  const showBanner: WattSurvivorsHud['showBanner'] = (
    title,
    subtitle,
    tone = 'gold',
    durationMs = 2200,
  ) => {
    window.clearTimeout(bannerTimeout);
    eventTitle.textContent = title;
    eventSub.textContent = subtitle;
    eventBanner.className = `ws-event-banner visible ${tone === 'boss' ? 'boss' : tone === 'nova' ? 'nova' : ''}`;
    bannerTimeout = window.setTimeout(() => {
      eventBanner.classList.remove('visible');
    }, durationMs);
  };

  const update = (s: HudSnapshot) => {
    // HP & Watts
    const hpPct = Math.max(0, Math.min(100, (s.hp / Math.max(1, s.maxHp)) * 100));
    hpFill.style.width = `${hpPct.toFixed(1)}%`;
    hpText.textContent = `${Math.ceil(s.hp)} / ${Math.round(s.maxHp)}${s.shieldRegenActive ? ' ✦' : ''}`;

    const wattPct = Math.max(4, Math.min(100, (s.ftpRatio / 1.35) * 100));
    wattsFill.style.width = `${wattPct.toFixed(1)}%`;
    wattsText.textContent = `${Math.round(s.powerWatts)} W`;
    zonePill.textContent = `Z${s.zone} · ${Math.round(s.ftpRatio * 100)}%`;

    // Cadence Ring
    const rpmNorm = Math.max(0, Math.min(1, s.cadenceRpm / 115));
    const circumference = 150.8;
    cadenceArc.setAttribute('stroke-dashoffset', (circumference * (1 - rpmNorm)).toFixed(1));
    cadenceArc.setAttribute('stroke', s.isAgileDodge ? '#fde047' : '#38e8ff');
    cadenceVal.textContent = String(Math.round(s.cadenceRpm));
    cadenceRing.classList.toggle('agile', s.isAgileDodge);
    cadenceHint.classList.toggle('agile', s.isAgileDodge);
    cadenceHint.textContent = s.isAgileDodge
      ? '⚡ ESQUIVE AGILE ACTIVE !'
      : '88%+ FTP : Esquive & Aimant';

    // Sprint Nova
    const spPct = Math.round(Math.max(0, Math.min(1, s.sprintCharge)) * 100);
    sprintFill.style.width = `${spPct}%`;
    sprintFrame.classList.toggle('ready', s.novaReady);
    sprintPct.textContent = s.novaReady ? 'SURGE !' : `${spPct}%`;

    // Top-center Timer, Wave & Boss Skull Bar
    timerEl.textContent = formatTime(s.survivalTimeSec);
    bossWrap.classList.toggle('boss-active', s.bossActive);
    if (s.bossActive) {
      bossFill.style.width = `${Math.max(0, Math.min(100, s.bossHpRatio * 100)).toFixed(1)}%`;
      waveText.textContent = s.bossName;
      bossTag.style.display = 'inline-block';
      bossTag.textContent = `GRAVITÉ +${s.appliedGrade.toFixed(1)}%`;
    } else {
      bossFill.style.width = `${Math.max(0, Math.min(100, s.bossProgress * 100)).toFixed(1)}%`;
      waveText.textContent = `VAGUE ${s.wave}`;
      bossTag.style.display = 'none';
    }
    killsText.textContent = `${s.kills} KILLS`;

    // Top-right Level, Score & Upgrades
    levelVal.textContent = String(s.level);
    scoreVal.textContent = Math.round(s.score).toLocaleString('fr-FR');

    const sig = ALL_UPGRADE_IDS.map((id) => s.upgrades[id]).join(',');
    if (sig !== lastUpgradesSig) {
      lastUpgradesSig = sig;
      upgradesGrid.innerHTML = ALL_UPGRADE_IDS.filter((id) => s.upgrades[id] > 0)
        .map((id) => {
          const def = UPGRADE_DEFS[id];
          const lv = s.upgrades[id];
          return `<div class="ws-upg-chip" title="${def.name} Lv.${lv}" style="color:${def.accentColor}">${def.iconSvg}<span class="ws-upg-lv">${lv}</span></div>`;
        })
        .join('');
    }

    // Bottom-left XP Bar
    const xpP = Math.round(Math.max(0, Math.min(1, s.xpRatio)) * 100);
    xpFill.style.width = `${xpP}%`;
    xpPct.textContent = `${xpP}%`;

    // Bottom-right Tactical Status
    hazardPill.style.display = s.hazardWarning ? 'block' : 'none';
    if (s.bossActive && s.appliedGrade >= 1) {
      gravityPill.style.display = 'block';
      gravityPill.textContent = `GRAVITÉ BOSS · +${s.appliedGrade.toFixed(1)}%`;
    } else {
      gravityPill.style.display = 'none';
    }

    // Dual Hands-Free Level-Up Banner
    if (s.upgradeChoice && !s.runSummary) {
      const uc = s.upgradeChoice;
      upgradeOverlay.classList.add('open');
      upgradeTimer.textContent = `${Math.max(0, uc.timeRemainingSec).toFixed(1)}s`;

      const cSig = `${uc.left.id}:${uc.right.id}:${s.upgrades[uc.left.id]}:${s.upgrades[uc.right.id]}`;
      if (cSig !== lastChoiceSig) {
        lastChoiceSig = cSig;
        upgLeftIcon.innerHTML = uc.left.iconSvg;
        upgLeftIcon.style.color = uc.left.accentColor;
        upgLeftName.textContent = uc.left.name;
        upgLeftLv.textContent = `Lv.${s.upgrades[uc.left.id]} → Lv.${s.upgrades[uc.left.id] + 1}`;
        upgLeftDesc.textContent = uc.left.description;

        upgRightIcon.innerHTML = uc.right.iconSvg;
        upgRightIcon.style.color = uc.right.accentColor;
        upgRightName.textContent = uc.right.name;
        upgRightLv.textContent = `Lv.${s.upgrades[uc.right.id]} → Lv.${s.upgrades[uc.right.id] + 1}`;
        upgRightDesc.textContent = uc.right.description;
      }

      upgLeftProg.style.width = `${Math.round(uc.leftProgress * 100)}%`;
      upgRightProg.style.width = `${Math.round(uc.rightProgress * 100)}%`;
      upgLeftCard.classList.toggle('active-side', uc.recommendedSide === 'left');
      upgRightCard.classList.toggle('active-side', uc.recommendedSide === 'right');
    } else {
      upgradeOverlay.classList.remove('open');
    }

    // Run Summary Modal
    if (s.runSummary) {
      const r = s.runSummary;
      summaryModal.classList.add('open');
      sumScore.textContent = Math.round(r.score).toLocaleString('fr-FR');
      sumTime.textContent = formatTime(r.survivalTimeSec);
      sumKills.textContent = String(r.kills);
      sumLevel.textContent = String(r.level);
      sumWave.textContent = `${r.wave} / ${r.bossesSlain}`;
      sumWatts.textContent = `${Math.round(r.avgWatts)} W`;
      restartSub.textContent = `Pédale pour relancer automatiquement (${Math.ceil(r.restartCountdownSec)}s)...`;
    } else {
      summaryModal.classList.remove('open');
    }
  };

  const dispose = () => {
    window.clearTimeout(bannerTimeout);
    upgLeftCard.removeEventListener('click', onLeftClick);
    upgRightCard.removeEventListener('click', onRightClick);
    restartBtn.removeEventListener('click', onRestartClick);
    root.remove();
    styleEl.remove();
  };

  return { update, showBanner, dispose };
}
