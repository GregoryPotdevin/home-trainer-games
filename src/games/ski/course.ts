import { borne, mixer } from './relief.ts';

/** Ligne d'arrivée, sous la dernière arche. */
export const Z_ARRIVEE = 92;
export const RIVAUX = ['Varga', 'Orsini', 'Kettil'] as const;
/** Avance maximale au départ, gagnée par une montée régulière (s). */
export const AVANCE_MAX = 4;
const PAS = 20;

export interface Rival {
  z: number;
  v: number;
}

/** Meilleur passage d'une piste, depuis une porte de départ donnée. */
export interface Chrono {
  t: number;
  /** Temps à chaque vingtième du parcours. */
  s: number[];
}

export interface Course {
  /** Chronomètre (s). */
  t: number;
  depart: number;
  /** Secondes pendant lesquelles les rivaux restent au portillon. */
  avance: number;
  rivaux: Rival[];
  place: number;
  passages: number[];
  /** Dernier sprint : somme des parts de FTP, et durée. */
  sprint: [number, number];
  fantome: Chrono | null;
  cle: string;
  /** Faux si une avalanche ou un saut dans la démo fausse le temps. */
  valide: boolean;
  /** Vrai une fois la ligne passée. */
  finie: boolean;
}

export const cleCourse = (piste: number, depart: number) => `${piste}:${Math.round(depart)}`;

export function nouvelleCourse(piste: number, depart: number, avance: number, record: Chrono | null): Course {
  return {
    t: 0, depart, avance, rivaux: RIVAUX.map(() => ({ z: depart, v: 0 })), place: 1, passages: [0], sprint: [0, 0], fantome: record,
    cle: cleCourse(piste, depart), valide: true, finie: false,
  };
}

/** Léger : on récupère. Fort : relance ou sprint. Final : après le dernier sprint, l'issue est jouée. */
export type Phase = 'leger' | 'fort' | 'avalanche' | 'final';
const LEGER = [0.42, 0.49, 0.56];
const FORT = [0.84, 0.93, 1.02];

/**
 * Écart visé par un rival, en secondes : positif, il est derrière nous.
 * Hors des relances, le premier s'accroche à portée de vue quoi qu'on fasse ; ce sont les relances
 * qui creusent, et le dernier sprint qui décide.
 */
export function ecartVise(c: Course, i: number, r: number, phase: Phase, victoires: number): number {
  const dur = 0.008 * Math.min(10, victoires);
  const onde = Math.sin(c.t * 0.31 + i * 2.1 + c.depart);
  const force = (f: number, bases: number[]) => Math.tanh((f - bases[i] - dur) / 0.17);
  if (phase === 'final') {
    const m = c.sprint[1] > 1 ? c.sprint[0] / c.sprint[1] : r;
    return 1.3 * force(m, FORT) + 0.35 * force(r, LEGER) + 0.1 * c.avance + 0.12 * Math.sin(c.depart + i * 2.1);
  }
  if (phase === 'fort') return 1.3 * force(r, FORT) + 0.15 * onde;
  const f = force(r, phase === 'avalanche' ? FORT : LEGER);
  const derriere = [1.5, 0.8, 0.05][i];
  return (f < 0 ? [1, 1.2, 1.4][i] : derriere) * f + 0.3 * onde - (i === 2 ? 0.2 : 0);
}

export interface Allure {
  z: number;
  /** Notre vitesse (m/s) et notre part de FTP. */
  v: number;
  r: number;
  phase: Phase;
  victoires: number;
  /** Vitesses possibles d'un rival. */
  vmin: number;
  vmax: number;
}

/** Fait avancer rivaux et chronomètre. */
export function avancerCourse(c: Course, a: Allure, dt: number): void {
  if (c.finie) return;
  const { z, v, r, phase } = a;
  c.t += dt;
  // L'avalanche remplace souvent le dernier sprint : l'effort fourni compte autant
  if ((phase === 'fort' && z < 900) || phase === 'avalanche') {
    c.sprint[0] += r * dt;
    c.sprint[1] += dt;
  }
  c.rivaux.forEach((o, i) => {
    if (c.t < c.avance + i * 0.25) return;
    const ecart = (o.z - z) / Math.max(6, v);
    const but = borne(v * (1 + 0.45 * (ecart - ecartVise(c, i, r, phase, a.victoires))), a.vmin, a.vmax);
    o.v += (but - o.v) * (1 - Math.exp(-dt * 1.6));
    o.z = Math.max(50 + i * 7, o.z - o.v * dt);
  });
  c.place = 1 + c.rivaux.filter((o) => o.z < z).length;
  const u = ((c.depart - z) / (c.depart - Z_ARRIVEE)) * PAS;
  while (c.passages.length <= PAS && u >= c.passages.length) c.passages.push(Math.round(c.t * 100) / 100);
}

/** Position du fantôme à cet instant. */
export function zFantome(c: Course): number | null {
  const s = c.fantome?.s;
  if (!s) return null;
  let k = s.findIndex((t) => t > c.t);
  if (k < 0) return Z_ARRIVEE;
  k = Math.max(1, k);
  const u = (k - 1 + (c.t - s[k - 1]) / Math.max(0.01, s[k] - s[k - 1])) / PAS;
  return mixer(c.depart, Z_ARRIVEE, u);
}

/** Écart avec le meilleur temps, au même endroit : négatif quand on est devant. */
export function ecartFantome(c: Course, z: number): number | null {
  const s = c.fantome?.s;
  if (!s) return null;
  const u = borne((c.depart - z) / (c.depart - Z_ARRIVEE), 0, 1) * PAS;
  const k = Math.min(PAS - 1, Math.floor(u));
  return c.t - mixer(s[k], s[k + 1], u - k);
}

/** Écart en secondes avec le premier ; devant, avec le deuxième (négatif). */
export function ecartRivaux(c: Course, z: number, v: number): number {
  const m = Math.min(...c.rivaux.map((a) => a.z));
  return borne((z - m) / Math.max(6, v), -99, 99);
}

export function chronoValide(x: unknown): x is Chrono {
  const c = x as Chrono;
  return !!c && Number.isFinite(c.t) && c.t > 20 && Array.isArray(c.s) && c.s.length === PAS + 1 && c.s.every((v, i) => Number.isFinite(v) && (!i || v >= c.s[i - 1]));
}
