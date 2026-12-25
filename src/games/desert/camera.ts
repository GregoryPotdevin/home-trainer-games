import { clamp, lerp, smooth, world } from './monde.ts';
import { ANIMAUX, type Bete, type Moteur, type Vec3 } from './moteur.ts';

export type Plan = 'eau' | 'lieu' | 'large' | 'animal' | 'crete';
export interface Vue {
  cam: Vec3;
  cible: Vec3;
}
export const FOV = 0.86;

const HAUTEURS: Record<string, number> = { palmier: 7, cedre: 8, rond: 6, cypres: 7, acacia: 5.5, jacaranda: 5.5, olivier: 4 };
const TOUR = 2 * Math.PI;
const rapprocher = (a: number, ref: number) => {
  while (a - ref > Math.PI) a -= TOUR;
  while (a - ref < -Math.PI) a += TOUR;
  return a;
};

/** Caméra lente et continue : elle choisit elle-même ses points de vue, sans jamais bouger brusquement. */
export class Camera {
  f: Vec3 = [0, 2, 0];
  az = 0.4;
  d = 46;
  h = 14;
  /** Écarts manuels (doigt ou souris), qui s'effacent doucement */
  mz = 0;
  mh = 0;
  manuel = 0;
  /** Vue de dessus, pour le jardin */
  haut = false;
  /** Présence d'un arc-en-ciel (0 à 1), à cadrer dos au soleil */
  arc = 0;
  private T = { f: [0, 2, 0] as Vec3, az: 0.4, d: 46, h: 14, v: 0.008 };
  private reste = 0;
  private suivre: Bete | null = null;
  private y: number | undefined;
  private R: Moteur;
  private taille: () => { w: number; h: number };

  constructor(R: Moteur, taille: () => { w: number; h: number }) {
    this.R = R;
    this.taille = taille;
  }

  /** Coût d'un point de vue : relief devant l'objectif, feuillages trop proches, bord de carte. */
  gene(f: Vec3, az: number, d: number, h: number): number {
    const R = this.R;
    const x = f[0] + Math.sin(az) * d;
    const z = f[2] + Math.cos(az) * d;
    const y = Math.max(h, R.ht(x, z) + 2.4);
    let s = 0;
    for (let k = 1; k < 9; k++) {
      const t = k / 9;
      if (R.ht(lerp(x, f[0], t), lerp(z, f[2], t)) > lerp(y, f[1], t) - 0.3) s += 6;
    }
    for (const p of R.I) {
      const ht = HAUTEURS[p.m];
      if (!ht || p.th < 0 || R.vieEn(p.x, p.z) < p.th) continue;
      const dx = f[0] - x;
      const dz = f[2] - z;
      const t = ((p.x - x) * dx + (p.z - z) * dz) / (d * d);
      if (t < -0.05 || t > 0.75) continue;
      const e = Math.hypot(p.x - x - dx * t, p.z - z - dz * t);
      if (e < 3.5 + d * t * 0.1 && p.y + ht * p.sc > lerp(y, f[1], t) - 1)
        s += (1 - t) * (e < 3 ? 2 : 1) * (t < 0.25 ? 2.2 : 1);
    }
    if (Math.max(Math.abs(x), Math.abs(z)) > 146) s += 4;
    return s;
  }

  /** Vers le soleil quand il est bas, à l'opposé quand il y a un arc-en-ciel. */
  private gout(az: number): number {
    const S = this.R.soleil ?? [-0.6, 0.2, -0.7];
    const vers = (-Math.sin(az) * S[0] - Math.cos(az) * S[2]) / (Math.hypot(S[0], S[2]) || 1);
    if (this.arc > 0.2) return (1 + vers) * 4;
    const bas = 1 - smooth(0.12, 0.5, Math.abs(S[1]));
    return (1 - vers) * 2.2 * bas + (Math.cos(az) < 0 ? 1 : 0) * (1 - bas);
  }

  /** Choisit un nouveau point de vue. `net` : coupe franche (pendant un noir). */
  plan(net = false, type?: Plan, cible?: number | string): void {
    const R = this.R;
    const w = R.w;
    const g = R.g;
    const T = this.T;
    const hasard = Math.random;
    let z = typeof cible === 'number' ? cible : 0;
    if (cible === undefined) {
      const o = [0, 1, 2, 3, 4, 5].filter((i) => g[i] > 0.12);
      if (o.length > 1 && hasard() < 0.5) z = o[(hasard() * o.length) | 0];
    }
    const q = w.def.zones[z];
    const vie = world(R.n).stats(g).vie;
    if (!type) type = vie > 0.12 && hasard() < 0.22 ? 'large' : hasard() < 0.45 || !z ? 'eau' : 'lieu';
    let f: Vec3;
    let d: number;
    let h: number;
    this.suivre = null;
    const troupe = type === 'animal' && typeof cible === 'string' ? R.dyn[cible] : undefined;
    if (troupe?.b.length && typeof cible === 'string') {
      const a = ANIMAUX[cible];
      let b = troupe.b[0];
      if (!a.vol && !a.h) {
        // l'individu le moins caché par la végétation
        let mieux = Infinity;
        for (const c of troupe.b) {
          const n = R.I.filter((p) => p.th >= 0.3 && Math.hypot(p.x - c.x, p.z - c.z) < 11).length;
          if (n < mieux) {
            mieux = n;
            b = c;
          }
        }
      }
      f = [b.x, R.ht(b.x, b.z) + 1.2, b.z];
      d = a.vol ? 46 : a.h ? 11 : clamp(troupe.g.hanche * a.e * 7 + 8, 11, 26);
      h = f[1] + (a.vol ? 6 : d * 0.3);
      if (a.vol) f[1] = 8;
      else this.suivre = b;
    } else if (type === 'large' || type === 'animal') {
      f = [q.x * 0.35, 1, q.z * 0.35];
      d = 82 + hasard() * 26;
      h = 30 + hasard() * 14;
    } else if (type === 'crete') {
      // au ras des crêtes, l'horizon loin devant
      f = [w.pond.x * 0.6, 5, 0];
      d = 104 + hasard() * 16;
      h = 17 + hasard() * 5;
    } else if (type === 'eau' || z === 0) {
      f = [w.pond.x + 2, 3.2, w.pond.z + (hasard() - 0.5) * 10];
      d = 27 + hasard() * 18 + g[0] * 10;
      h = 6 + hasard() * 6 + g[0] * 9;
    } else {
      f = [q.x, 2.2, q.z];
      d = 36 + hasard() * 18;
      h = 12 + hasard() * 9;
    }
    if (this.arc > 0.05 && type !== 'animal') {
      f[1] = 8;
      h *= 0.8;
    }
    // en portrait le champ horizontal est étroit : on recule un peu
    const { w: lw, h: lh } = this.taille();
    if (lw < lh && type !== 'animal') {
      d *= 1.16;
      h *= 1.1;
    }
    let best: { s: number; az: number; h: number } | null = null;
    for (let k = 0; k < (type === 'animal' ? 40 : 16); k++) {
      const az =
        type === 'eau' && k < 10
          ? (hasard() < 0.68 ? 0 : Math.PI) + (hasard() - 0.5) * 1.3
          : hasard() * TOUR;
      const hh = h * (1 + k * 0.02);
      const s = this.gene(f, az, d, hh) + hasard() * 1.2 + this.gout(az);
      if (!best || s < best.s) best = { s, az, h: hh };
    }
    if (!best) return;
    T.f = f;
    T.d = d;
    T.h = best.h;
    if (type === 'animal' && best.s > 4.5) return this.plan(net, 'large');
    T.az = rapprocher(best.az, this.az);
    T.v = (hasard() < 0.5 ? -1 : 1) * 0.0085;
    this.reste = type === 'animal' ? 26 : 58 + hasard() * 26;
    if (net) {
      this.az = T.az;
      this.d = T.d;
      this.h = T.h;
      this.f = T.f.slice();
      this.y = undefined;
    }
  }

  tourner(dx: number, dy: number): void {
    this.mz -= dx * 0.004;
    this.mh = clamp(this.mh + dy * 0.06, -8, 40);
    this.manuel = 10;
  }
  approcher(k: number): void {
    this.T.d = clamp(this.T.d * k, 9, 130);
  }

  pas(dt: number, effort: number): Vue {
    const T = this.T;
    const R = this.R;
    const { w: lw, h: lh } = this.taille();
    if (!this.haut) {
      this.reste -= dt;
      if (this.reste < 0) this.plan();
      T.az += T.v * dt * (0.5 + effort * 1.1);
      if (this.suivre) {
        T.f[0] = this.suivre.x;
        T.f[2] = this.suivre.z;
      }
    }
    const k = 1 - Math.exp(-dt / (this.haut ? 1.1 : 4.8));
    let { az: ta, d: td, h: th, f: tf } = T;
    if (this.haut) {
      tf = [lw > 900 ? 30 : 0, 0, lw < lh ? 60 : 8];
      td = 108;
      th = lw > lh ? 150 : 235;
      ta = rapprocher(0, this.az);
    }
    this.az += (ta - this.az) * k;
    this.d += (td - this.d) * k;
    this.h += (th - this.h) * k;
    for (let i = 0; i < 3; i++) this.f[i] += (tf[i] - this.f[i]) * k;
    if (this.manuel > 0) this.manuel -= dt;
    else {
      this.mz *= Math.exp(-dt / 3);
      this.mh *= Math.exp(-dt / 3);
    }
    const az = this.az + this.mz;
    const x = this.f[0] + Math.sin(az) * this.d;
    const z = this.f[2] + Math.cos(az) * this.d;
    let sol = -9;
    for (let a = 0; a < 6; a++)
      sol = Math.max(sol, R.ht(clamp(x + Math.cos(a) * 3, -149, 149), clamp(z + Math.sin(a) * 3, -149, 149)));
    const y = Math.max(this.h + this.mh, sol + 2.3, (R.eau || 0) + 1.6);
    this.y = this.y === undefined ? y : this.y + (y - this.y) * (1 - Math.exp(-dt / 1.2));
    this.y = Math.max(this.y, sol + 1.1);
    return { cam: [x, this.y, z], cible: this.f };
  }
}

/** Vue fixe autour d'un point, pour l'accéléré et l'avant/après. */
export function vueFixe(R: Moteur, f: Vec3, az: number, d: number, h: number): Vue {
  const x = f[0] + Math.sin(az) * d;
  const z = f[2] + Math.cos(az) * d;
  return { cam: [x, Math.max(h, R.ht(clamp(x, -149, 149), clamp(z, -149, 149)) + 3), z], cible: f };
}
