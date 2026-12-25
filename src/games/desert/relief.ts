/**
 * Le relief de la séance : une suite de passages (plaine, dune, nappe profonde, ombre, vent dans le dos)
 * dont chacun règle une pente douce. La résistance raconte le paysage, jamais l'inverse.
 * Aucun accès au home trainer ici : tout se teste avec Node.
 */
export type TypePassage = 'aube' | 'plaine' | 'dune' | 'nappe' | 'ombre' | 'vent' | 'soir';

export interface Passage {
  type: TypePassage;
  /** Bornes en secondes de séance */
  de: number;
  a: number;
  /** Pente (%) au plus fort du passage */
  pente: number;
}

/**
 * Pente (%) par type de passage. On travaille en pente et non en ERG : le cycliste garde la main,
 * plus il pousse, plus il a de watts, et plus la roue tourne.
 */
export const PENTES = {
  depart: -2,
  plaine: 0.5,
  dune: 3,
  nappe: 2,
  ombre: -1,
  vent: -1.5,
  soir: -2.5,
  min: -4,
  max: 6,
} as const;

/** Durée de la transition entre deux passages (s), à peine perceptible. */
const TRANSITION = 45;
export const DUREE_SOIR = 300;
const AUBE = 360;

export const TEXTES: Record<TypePassage, { nom: string; txt: string }> = {
  aube: { nom: 'L’aube', txt: 'L’eau remonte doucement.' },
  plaine: { nom: 'La plaine', txt: 'Le terrain s’aplanit, l’eau coule régulièrement.' },
  dune: { nom: 'Une longue dune', txt: 'La pédale se raffermit peu à peu, puis se relâche après la crête.' },
  nappe: { nom: 'Une nappe profonde', txt: 'L’eau vient de plus bas. Elle est plus lourde, et plus abondante.' },
  ombre: { nom: 'Une ombre fraîche', txt: 'La pédale s’allège. Laissez les jambes tourner.' },
  vent: { nom: 'Le vent dans le dos', txt: 'Il pousse avec vous et disperse les graines.' },
  soir: { nom: 'Le soir', txt: 'La pédale s’allège jusqu’à la nuit.' },
};

const DUREES: Record<'plaine' | 'dune' | 'nappe' | 'ombre' | 'vent', [number, number]> = {
  plaine: [210, 300],
  dune: [200, 270],
  nappe: [220, 300],
  ombre: [120, 170],
  vent: [160, 230],
};

function hasard(graine: number): () => number {
  let a = graine | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Itinéraire d'une séance. `duree` en minutes, 0 = séance libre (quatre heures prêtes d'avance). */
export function itineraire(graine: number, duree = 0): Passage[] {
  const r = hasard(graine * 7919 + 13);
  const fin = duree ? Math.max(8 * 60, duree * 60) - DUREE_SOIR : 4 * 3600;
  const aube = Math.min(AUBE, fin * 0.35);
  const P: Passage[] = [{ type: 'aube', de: 0, a: aube, pente: PENTES.plaine }];
  let t = aube;
  let forts = 0;
  while (t < fin) {
    // un passage plus ferme est toujours suivi d'un passage léger, puis de la plaine
    const n = P[P.length - 1].type;
    let type: keyof typeof DUREES;
    if (n === 'dune' || n === 'nappe') type = r() < 0.5 ? 'ombre' : 'vent';
    else if (n === 'ombre' || n === 'vent') type = 'plaine';
    else type = forts++ % 2 === (graine & 1) ? 'dune' : 'nappe';
    const [m, M] = DUREES[type];
    let a = t + m + (M - m) * r();
    if (fin - a < 100) a = fin;
    P.push({ type, de: t, a: Math.min(a, fin), pente: PENTES[type] });
    t = a;
  }
  if (duree) P.push({ type: 'soir', de: fin, a: fin + DUREE_SOIR, pente: PENTES.soir });
  return P;
}

const adoucir = (x: number) => {
  const u = x < 0 ? 0 : x > 1 ? 1 : x;
  return u * u * (3 - 2 * u);
};

export function passageA(P: Passage[], t: number): Passage {
  return P.find((p) => t < p.a) ?? P[P.length - 1];
}

function brut(p: Passage, t: number, ampleur: number): number {
  const u = Math.min(1, Math.max(0, (t - p.de) / (p.a - p.de)));
  if (p.type === 'aube') return PENTES.depart + (p.pente - PENTES.depart) * adoucir(u);
  // l'aube et le soir gardent leur douceur quel que soit le relief choisi
  if (p.type === 'soir') return p.pente;
  // une dune monte pendant les deux premiers tiers, puis redescend
  if (p.type === 'dune') {
    const k = u < 0.66 ? adoucir(u / 0.66) : 1 - adoucir((u - 0.66) / 0.34);
    return PENTES.plaine + (p.pente - PENTES.plaine) * k * ampleur;
  }
  return PENTES.plaine + (p.pente - PENTES.plaine) * ampleur;
}

/**
 * Pente demandée (%) à l'instant t. `ampleur` règle le relief :
 * 0 = pente constante, 1 = ondulé, 1,4 = vallonné.
 */
export function penteA(P: Passage[], t: number, ampleur = 1): number {
  const i = P.indexOf(passageA(P, t));
  const p = P[i];
  let e = brut(p, t, ampleur);
  if (i > 0 && t - p.de < TRANSITION) {
    const avant = brut(P[i - 1], P[i - 1].a, ampleur);
    e = avant + (e - avant) * adoucir((t - p.de) / TRANSITION);
  }
  return Math.min(PENTES.max, Math.max(PENTES.min, e));
}
