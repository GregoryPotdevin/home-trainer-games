/**
 * Tous les réglages d'équilibrage de « Trou noir » sont ici, pour être faciles à retoucher.
 */

export type IdUpgrade = 'horizon' | 'attraction' | 'disque' | 'digestion' | 'jets';
export type Intensite = 'douce' | 'normale' | 'costaude';
/** Durée de séance en minutes, 0 = libre. */
export type DureeSeance = 0 | 20 | 40 | 60;

// ---------------------------------------------------------------------------
// Échelles
// ---------------------------------------------------------------------------
export interface Echelle {
  id: string;
  nom: string;
  /** Phrase affichée à l'arrivée. */
  arrivee: string;
  /** Masse du trou noir (kg) à l'entrée et à la sortie de l'échelle. */
  masseDebut: number;
  masseFin: number;
  /**
   * Points de matière nécessaires pour passer à la suivante.
   * Un cycliste à 65 % de sa FTP, sans aucun bonus, gagne 1 point par seconde.
   */
  cout: number;
}

export const ECHELLES: Echelle[] = [
  {
    id: 'jardin', nom: 'Le jardin', masseDebut: 0.001, masseFin: 100, cout: 420,
    arrivee: 'Un trou noir d’un gramme vient d’apparaître entre deux pâquerettes.',
  },
  {
    id: 'rue', nom: 'La rue', masseDebut: 100, masseFin: 1e6, cout: 900,
    arrivee: 'Le jardin est fini. Quelqu’un a laissé une rue entière sans surveillance.',
  },
  {
    id: 'ville', nom: 'La ville', masseDebut: 1e6, masseFin: 1e11, cout: 2100,
    arrivee: 'La ville dort. Elle a tort.',
  },
  {
    id: 'continent', nom: 'Le continent', masseDebut: 1e11, masseFin: 1e19, cout: 5600,
    arrivee: 'Vu d’ici, les montagnes ressemblent à des meringues.',
  },
  {
    id: 'planete', nom: 'La planète', masseDebut: 1e19, masseFin: 1e25, cout: 15500,
    arrivee: 'La Terre est ronde. Pour l’instant.',
  },
  {
    id: 'systeme', nom: 'Le système solaire', masseDebut: 1e25, masseFin: 1e31, cout: 46000,
    arrivee: 'Huit planètes, une étoile, zéro témoin.',
  },
  {
    id: 'galaxie', nom: 'La galaxie', masseDebut: 1e31, masseFin: 1e42, cout: 140000,
    arrivee: 'Deux cents milliards d’étoiles. Il faudra mâcher.',
  },
  {
    id: 'univers', nom: 'L’univers', masseDebut: 1e42, masseFin: 1.5e53, cout: 460000,
    arrivee: 'Il ne reste plus que tout.',
  },
];

// ---------------------------------------------------------------------------
// Upgrades : ils augmentent les gains, jamais ils ne réduisent l'effort demandé.
// ---------------------------------------------------------------------------
export interface Upgrade {
  id: IdUpgrade;
  nom: string;
  effet: string;
  coutBase: number;
  croissance: number;
}

export const UPGRADES: Upgrade[] = [
  { id: 'horizon', nom: 'Horizon', effet: '+20 % de matière avalée', coutBase: 60, croissance: 1.5 },
  { id: 'attraction', nom: 'Attraction', effet: '+12 % de matière, portée plus longue', coutBase: 45, croissance: 1.4 },
  { id: 'disque', nom: 'Disque d’accrétion', effet: '+25 % quand le disque s’emballe', coutBase: 50, croissance: 1.45 },
  { id: 'digestion', nom: 'Digestion', effet: '+20 % pendant la digestion', coutBase: 50, croissance: 1.45 },
  { id: 'jets', nom: 'Jets', effet: '+25 % sur chaque gros morceau', coutBase: 70, croissance: 1.5 },
];

export const EFFET = {
  horizon: 1.2,
  attraction: 1.12,
  disque: 0.25,
  digestion: 0.2,
  jets: 0.25,
} as const;

// ---------------------------------------------------------------------------
// Gains
// ---------------------------------------------------------------------------
export const GAINS = {
  /** Part de FTP qui rapporte exactement 1 point par seconde. */
  ratioReference: 0.65,
  /** Au-delà, pousser plus fort ne rapporte plus : on ne récompense pas la casse. */
  ratioPlafond: 1.4,
  /** Bonus maximal pour une cadence régulière. */
  regulariteMax: 0.25,
  /** Le multiplicateur d'endurance gagne 1 toutes les 60 min, jusqu'à ×2,5. */
  enduranceParMinute: 1 / 60,
  enduranceMax: 2.5,
  digestion: 1.35,
  emballement: 2,
  /** Un gros morceau rapporte autant que ce nombre de secondes de croisière. */
  morceauSecondes: 55,
  /** Miettes gagnées par point de matière. */
  miettesParPoint: 0.3,
  /** Bonus permanent par Big Bang. */
  bonusBigBang: 0.5,
  /** Les univers suivants sont un peu plus gros. */
  croissanceUnivers: 1.3,
} as const;

// ---------------------------------------------------------------------------
// Séance (efforts en part de la FTP)
// ---------------------------------------------------------------------------
export const FACTEUR_INTENSITE: Record<Intensite, number> = { douce: 0.9, normale: 1, costaude: 1.08 };

export const SEANCE = {
  echauffementSec: 300,
  echauffementDebut: 0.4,
  echauffementFin: 0.62,
  calmeSec: 300,
  calmeDebut: 0.55,
  calmeFin: 0.36,
  /** Vitesse maximale de variation de la puissance demandée (part de FTP par seconde). */
  penteErgParSec: 0.022,
  /** Pour un gros morceau, on monte un peu plus franchement. */
  penteErgMorceau: 0.05,
  croisiere: { min: 0.62, max: 0.7, dureeMin: 100, dureeMax: 170 },
  morceau: { debut: 0.8, fin: 0.98, dureeMin: 25, dureeMax: 55 },
  digestion: { ratio: 0.5, dureeMin: 50, dureeMax: 80 },
  emballement: { pente: 2, duree: 35 },
  dezoomSec: 11,
  bigBangSec: 18,
  /** Sous cette cadence, on considère qu'on ne pédale plus. */
  cadenceMin: 25,
} as const;

// ---------------------------------------------------------------------------
// Univers successifs
// ---------------------------------------------------------------------------
export interface Univers {
  nom: string;
  description: string;
  /** Étalonnage : rotation de teinte (rad), saturation, contraste, niveaux de couleur (0 = libre), négatif. */
  teinte: number;
  saturation: number;
  contraste: number;
  niveaux: number;
  negatif: number;
  /** Règle propre à cet univers : multiplicateurs de gains. */
  regle: { digestion: number; emballement: number; morceau: number; miettes: number };
  disque: [number, number, number];
}

export const UNIVERS: Univers[] = [
  {
    nom: 'Univers n° 1', description: 'Le modèle de base, livré sans notice.',
    teinte: 0, saturation: 1.05, contraste: 1, niveaux: 0, negatif: 0,
    regle: { digestion: 1, emballement: 1, morceau: 1, miettes: 1 }, disque: [1, 0.55, 0.2],
  },
  {
    nom: 'Univers bonbon', description: 'Tout est plus rose. Miettes +50 %.',
    teinte: -2.5, saturation: 1.05, contraste: 0.95, niveaux: 0, negatif: 0,
    regle: { digestion: 1, emballement: 1, morceau: 1, miettes: 1.5 }, disque: [1, 0.35, 0.7],
  },
  {
    nom: 'Univers bande dessinée', description: 'Physique à gros traits. Gros morceaux +60 %.',
    teinte: 0.12, saturation: 1.45, contraste: 1.15, niveaux: 7, negatif: 0,
    regle: { digestion: 1, emballement: 1, morceau: 1.6, miettes: 1 }, disque: [1, 0.8, 0.15],
  },
  {
    nom: 'Univers martien', description: 'La gravité y est plus nerveuse. Emballements +50 %.',
    teinte: 2.3, saturation: 1.1, contraste: 1.05, niveaux: 0, negatif: 0,
    regle: { digestion: 1, emballement: 1.5, morceau: 1, miettes: 1 }, disque: [0.35, 1, 0.55],
  },
  {
    nom: 'Univers en noir et blanc', description: 'Muet, avec panache. Digestion +60 %.',
    teinte: 0, saturation: 0.08, contraste: 1.2, niveaux: 0, negatif: 0,
    regle: { digestion: 1.6, emballement: 1, morceau: 1, miettes: 1 }, disque: [1, 0.9, 0.75],
  },
  {
    nom: 'Univers négatif', description: 'Les trous blancs existent, finalement. Tout +15 %.',
    teinte: 0, saturation: 1, contraste: 1, niveaux: 0, negatif: 1,
    regle: { digestion: 1.15, emballement: 1.15, morceau: 1.15, miettes: 1.15 }, disque: [0.3, 0.6, 1],
  },
];

export const universCourant = (numero: number): Univers => UNIVERS[numero % UNIVERS.length];

export const borne = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const mixer = (a: number, b: number, t: number) => a + (b - a) * t;
export const lisser = (a: number, b: number, v: number) => {
  const t = borne((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const amortir = (c: number, t: number, l: number, dt: number) => mixer(c, t, 1 - Math.exp(-l * dt));

/** Générateur pseudo-aléatoire reproductible. */
export function alea(graine: number): () => number {
  let s = graine >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
