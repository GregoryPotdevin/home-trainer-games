import {
  ECHELLES,
  UPGRADES,
  borne,
  type DureeSeance,
  type IdUpgrade,
  type Intensite,
} from './constantes';

export const CLE_SAUVEGARDE = 'htg_trounoir_v1';
/** Progression séparée pour les essais accélérés, afin de ne jamais gonfler la vraie. */
export const CLE_ESSAI = 'htg_trounoir_essai_v1';
const VERSION = 1;
/** Une séance interrompue peut être reprise pendant ce délai. */
const REPRISE_MAX_MS = 90 * 60 * 1000;

export interface Stats {
  tempsSec: number;
  energieKj: number;
  bouchees: number;
  grosMorceaux: number;
  seances: number;
  bigBangs: number;
}

export interface SeanceSauvee {
  duree: DureeSeance;
  intensite: Intensite;
  ecouleSec: number;
  energieKj: number;
  bouchees: number;
  grosMorceaux: number;
  echauffementFini: boolean;
  quitteeLe: number;
}

export interface Progression {
  version: number;
  /** Numéro d'univers, à partir de 0. */
  univers: number;
  /** Big Bangs réussis : chacun donne un bonus permanent. */
  graines: number;
  echelle: number;
  points: number;
  miettes: number;
  niveaux: Record<IdUpgrade, number>;
  upgradesAuto: boolean;
  duree: DureeSeance;
  intensite: Intensite;
  stats: Stats;
  seance: SeanceSauvee | null;
}

export function progressionNeuve(): Progression {
  return {
    version: VERSION,
    univers: 0,
    graines: 0,
    echelle: 0,
    points: 0,
    miettes: 0,
    niveaux: { horizon: 0, attraction: 0, disque: 0, digestion: 0, jets: 0 },
    upgradesAuto: true,
    duree: 0,
    intensite: 'normale',
    stats: { tempsSec: 0, energieKj: 0, bouchees: 0, grosMorceaux: 0, seances: 0, bigBangs: 0 },
    seance: null,
  };
}

const num = (v: unknown, defaut: number, max = Number.MAX_VALUE): number =>
  typeof v === 'number' && Number.isFinite(v) ? borne(v, 0, max) : defaut;

/** Remet d'équerre une sauvegarde partielle, ancienne ou abîmée. */
export function migrer(brut: unknown): Progression {
  const p = progressionNeuve();
  if (!brut || typeof brut !== 'object') return p;
  const b = brut as Partial<Progression>;
  p.univers = Math.floor(num(b.univers, 0));
  p.graines = Math.floor(num(b.graines, 0));
  p.echelle = Math.floor(num(b.echelle, 0, ECHELLES.length - 1));
  p.points = num(b.points, 0);
  p.miettes = num(b.miettes, 0);
  for (const u of UPGRADES) p.niveaux[u.id] = Math.floor(num(b.niveaux?.[u.id], 0, 200));
  p.upgradesAuto = b.upgradesAuto !== false;
  p.duree = b.duree === 20 || b.duree === 40 || b.duree === 60 ? b.duree : 0;
  p.intensite = b.intensite === 'douce' || b.intensite === 'costaude' ? b.intensite : 'normale';
  for (const k of Object.keys(p.stats) as Array<keyof Stats>) p.stats[k] = num(b.stats?.[k], 0);
  const s = b.seance;
  if (s && typeof s === 'object' && Date.now() - num(s.quitteeLe, 0) < REPRISE_MAX_MS && num(s.ecouleSec, 0) > 20) {
    p.seance = {
      duree: s.duree === 20 || s.duree === 40 || s.duree === 60 ? s.duree : 0,
      intensite: s.intensite === 'douce' || s.intensite === 'costaude' ? s.intensite : 'normale',
      ecouleSec: num(s.ecouleSec, 0),
      energieKj: num(s.energieKj, 0),
      bouchees: num(s.bouchees, 0),
      grosMorceaux: num(s.grosMorceaux, 0),
      echauffementFini: s.echauffementFini === true,
      quitteeLe: num(s.quitteeLe, 0),
    };
  }
  return p;
}

/** Copie en mémoire : si le stockage est refusé, la progression tient au moins jusqu'à la fermeture de la page. */
const secours = new Map<string, string>();

export function charger(cle: string): Progression {
  let brut: string | null | undefined;
  try {
    brut = localStorage.getItem(cle);
  } catch {
    brut = secours.get(cle);
  }
  try {
    return brut ? migrer(JSON.parse(brut)) : progressionNeuve();
  } catch {
    return progressionNeuve();
  }
}

/** Renvoie false si le navigateur refuse d'enregistrer. */
export function enregistrer(cle: string, p: Progression): boolean {
  const texte = JSON.stringify(p);
  secours.set(cle, texte);
  try {
    localStorage.setItem(cle, texte);
    return true;
  } catch {
    return false;
  }
}

export function stockageDisponible(): boolean {
  try {
    localStorage.setItem('htg_trounoir_test', '1');
    localStorage.removeItem('htg_trounoir_test');
    return true;
  } catch {
    return false;
  }
}
