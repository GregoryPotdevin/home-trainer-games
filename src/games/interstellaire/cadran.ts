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

export interface EtatRuban {
  /** bornes de l'échelle, bande visée, valeur : même unité */
  min: number; max: number; lo: number; hi: number; val: number;
  couleur: string;
  /** progression de l'événement, 0 à 1 */
  avance: number;
}
/** Ruban fin : bande visée, curseur, et la progression de l'événement en filet dessous. */
export function dessinerRuban(cv: HTMLCanvasElement, e: EtatRuban): void {
  const p = prep(cv); if (!p) return;
  const [x, w, h] = p, m = h * 0.4, ep = h * 0.36, y = h * 0.52, X = (v: number) => m + (w - 2 * m) * clamp((v - e.min) / (e.max - e.min), 0, 1);
  const barre = (a: number, b: number, yy: number, g: number, c: string) => { x.fillStyle = c; x.beginPath(); x.roundRect(a, yy - g / 2, Math.max(g, b - a), g, g / 2); x.fill(); };
  barre(m - 2, w - m + 2, y, ep * 0.7 + 4, 'rgba(6,20,22,.6)'); barre(m, w - m, y, ep * 0.5, 'rgba(243,232,210,.34)');
  barre(X(e.lo), X(e.hi), y, ep, e.couleur);
  barre(m, w - m, h - 2, 3, 'rgba(243,232,210,.2)'); if (e.avance > 0.01) barre(m, m + (w - 2 * m) * e.avance, h - 2, 3, '#f2b872');
  const n = X(e.val), q = h * 0.24;
  x.fillStyle = '#fff'; x.strokeStyle = '#061416'; x.lineWidth = 3; x.lineJoin = 'round'; x.beginPath(); x.moveTo(n, y + ep * 0.35); x.lineTo(n - q, 2); x.lineTo(n + q, 2); x.closePath(); x.stroke(); x.fill();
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
