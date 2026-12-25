/* Instruments dessinés : arc de cadence et profil de la route. */
import { clamp, somme, type Segment } from './logique.ts';

function prep(cv: HTMLCanvasElement): [CanvasRenderingContext2D, number, number] | null {
  const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return null;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const x = cv.getContext('2d')!;
  x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
  return [x, w, h];
}

export interface EtatCadran {
  /** bornes de l'échelle, bande visée, valeur : même unité */
  min: number; max: number; lo: number; hi: number; val: number;
  /** repère affiché au-dessus de la bande */
  repere: string;
  couleur: string;
  /** progression de l'événement, 0 à 1 */
  avance: number;
  temps: string; sous: string;
}
/** Demi-cercle : bande visée épaisse, aiguille, et graduations intérieures pour la progression. */
export function dessinerCadran(cv: HTMLCanvasElement, e: EtatCadran): void {
  const p = prep(cv); if (!p) return;
  const [x, w, h] = p, ep = Math.max(9, h * 0.1), r = Math.min(w / 2 - ep - 4, h - ep - h * 0.13), cx = w / 2, cy = h - 6;
  const A = (v: number) => Math.PI * (1.04 + 0.92 * clamp((v - e.min) / (e.max - e.min), 0, 1));
  x.lineCap = 'butt';
  x.strokeStyle = 'rgba(6,20,22,.55)'; x.lineWidth = ep + 6; x.beginPath(); x.arc(cx, cy, r, A(e.min), A(e.max)); x.stroke();
  x.strokeStyle = 'rgba(243,232,210,.3)'; x.lineWidth = ep * 0.42; x.beginPath(); x.arc(cx, cy, r, A(e.min), A(e.max)); x.stroke();
  const a = A(e.lo), b = Math.max(a + 0.05, A(e.hi));
  x.strokeStyle = e.couleur; x.lineWidth = ep; x.beginPath(); x.arc(cx, cy, r, a, b); x.stroke();
  // progression : 40 traits
  const ri = r - ep * 1.55;
  for (let i = 0; i < 40; i++) {
    const t = Math.PI * (1.04 + (0.92 * (i + 0.5)) / 40), on = i / 40 < e.avance;
    x.strokeStyle = on ? '#f2b872' : 'rgba(243,232,210,.22)'; x.lineWidth = Math.max(2, (r * 2.89) / 40 * 0.42);
    x.beginPath(); x.moveTo(cx + Math.cos(t) * ri, cy + Math.sin(t) * ri); x.lineTo(cx + Math.cos(t) * (ri - ep * 0.7), cy + Math.sin(t) * (ri - ep * 0.7)); x.stroke();
  }
  // aiguille : une flèche qui mord sur la bande
  const n = A(e.val), c = Math.cos(n), s = Math.sin(n), q = ep * 0.62;
  x.fillStyle = '#fff'; x.strokeStyle = '#061416'; x.lineWidth = 3; x.lineJoin = 'round'; x.beginPath();
  x.moveTo(cx + c * (r - ep * 0.75), cy + s * (r - ep * 0.75)); x.lineTo(cx + c * (r + ep * 1.05) - s * q, cy + s * (r + ep * 1.05) + c * q); x.lineTo(cx + c * (r + ep * 1.05) + s * q, cy + s * (r + ep * 1.05) - c * q); x.closePath(); x.stroke(); x.fill();
  x.textAlign = 'center'; x.shadowColor = '#04100f'; x.shadowBlur = 10; x.fillStyle = '#f3e8d2';
  const f = (t: number, g: number, l = 80) => { x.font = `${g} ${t}px Saira, sans-serif`; x.fontStretch = l < 80 ? 'condensed' : 'semi-condensed'; };
  const tt = Math.min(h * 0.43, r * 0.62); f(tt, 800, 70); x.fillText(e.temps, cx, cy - h * 0.19);
  f(Math.max(14, h * 0.115), 700); x.fillText(e.sous, cx, cy - h * 0.03, r * 1.5);
  if (e.repere && Math.abs(e.val - (e.lo + Math.min(e.hi, e.max)) / 2) > (e.max - e.min) * 0.07) {
    const m = (a + b) / 2; f(Math.max(13, h * 0.115), 800); x.fillStyle = e.couleur; x.fillText(e.repere, cx + Math.cos(m) * (r + ep * 1.05), cy + Math.sin(m) * (r + ep * 1.05) + 2);
  }
  x.shadowBlur = 0;
}

/** Profil de la route, comme un fond marin. pos en secondes, -1 pour un aperçu sur papier. */
export function dessinerProfil(cv: HTMLCanvasElement, plan: Segment[], pos = -1): void {
  const p = prep(cv); if (!p) return;
  const [x, w, h] = p, tot = somme(plan), nuit = pos >= 0, Y = (q: number) => h - (h - 7) * clamp((q - 0.25) / 0.95, 0.08, 1);
  let t = 0;
  for (const s of plan) for (const e of s.steps) {
    const a = (t / tot) * w, b = ((t + e.d) / tot) * w, m = (e.p0 + e.p1) / 2;
    x.fillStyle = m > 0.88 ? '#ff5b38' : s.k === 'asteroides' ? '#d49a4a' : s.k === 'nebuleuse' || s.k === 'anomalie' ? '#b0718b' : nuit ? '#4f7f7a' : '#4d6f6d';
    x.globalAlpha = nuit && t + e.d <= pos ? 0.35 : 1;
    x.beginPath(); x.moveTo(a, h); x.lineTo(a, Y(e.p0)); x.lineTo(Math.max(b - 0.7, a + 0.6), Y(e.p1)); x.lineTo(Math.max(b - 0.7, a + 0.6), h); x.fill();
    t += e.d;
  }
  x.globalAlpha = 1;
  if (nuit) { const a = clamp((pos / tot) * w, 6, w - 6); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(a, 9); x.lineTo(a - 6, 0); x.lineTo(a + 6, 0); x.fill(); x.fillRect(a - 1, 6, 2, h - 6); }
}

export const POS: [number, number][] = [[-0.8, 0.36], [-0.55, -0.5], [0.34, -0.84], [0.82, -0.26], [0.42, 0.62], [0, 0.06]]; // des bords vers le cœur
