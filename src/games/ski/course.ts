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
    t: 0, depart, avance, rivaux: RIVAUX.map(() => ({ z: depart, v: 0 })), place: 1, passages: [0], fantome: record,
    cle: cleCourse(piste, depart), valide: true, finie: false,
  };
}

/** Part de FTP que tient un rival. Il attend ou s'accroche un peu : la course reste serrée. */
export function forceRival(i: number, t: number, fort: boolean, retard: number, victoires: number): number {
  const base = fort ? [0.84, 0.93, 1.02][i] : [0.42, 0.49, 0.56][i];
  return base + 0.008 * Math.min(10, victoires) + 0.05 * Math.sin(t * 0.17 + i * 2.1) + borne(retard / 160, -0.15, 0.15);
}

/** Fait avancer rivaux et chronomètre ; `vitesse` donne la vitesse voulue pour une part de FTP. */
export function avancerCourse(c: Course, z: number, dt: number, fort: boolean, victoires: number, vitesse: (r: number) => number): void {
  if (c.finie) return;
  c.t += dt;
  c.rivaux.forEach((a, i) => {
    if (c.t < c.avance + i * 0.25) return;
    const but = vitesse(forceRival(i, c.t, fort, a.z - z, victoires));
    a.v += (but - a.v) * (1 - Math.exp(-dt * 0.9));
    a.z = Math.max(50 + i * 7, a.z - a.v * dt);
  });
  c.place = 1 + c.rivaux.filter((a) => a.z < z).length;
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
