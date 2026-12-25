import { migrate, newState, type Etat, type Seance } from './monde.ts';

/** Le vrai désert et le terrain d'essai du simulateur sont séparés : essayer ne change rien au vrai. */
export type Terrain = 'reel' | 'sim';

const memoire = new Map<string, string>();
/** Vrai si le navigateur refuse de garder les données. */
export let stockageRefuse = false;

const lire = (k: string) => {
  try {
    return localStorage.getItem(k) ?? memoire.get(k) ?? null;
  } catch {
    return memoire.get(k) ?? null;
  }
};
const ecrire = (k: string, v: string) => {
  memoire.set(k, v);
  try {
    localStorage.setItem(k, v);
  } catch {
    stockageRefuse = true;
  }
};
const oter = (k: string) => {
  memoire.delete(k);
  try {
    localStorage.removeItem(k);
  } catch {
    stockageRefuse = true;
  }
};
const cle = (t: Terrain) => `htg.desert.${t}`;
const cleSeance = (t: Terrain) => `htg.desert.seance.${t}`;

export function lireEtat(t: Terrain): Etat {
  const brut = lire(cle(t));
  if (brut) {
    try {
      return migrate(JSON.parse(brut));
    } catch {
      // on garde une copie de ce qu'on ne sait pas relire
      ecrire(`${cle(t)}.abime`, brut);
    }
  }
  return newState();
}

/** Sans séance (`se` nul), une séance interrompue reste en attente de reprise. */
export function ecrireEtat(t: Terrain, st: Etat, se: Seance | null): void {
  ecrire(cle(t), JSON.stringify(st));
  if (se?.parti && !se.close) ecrire(cleSeance(t), JSON.stringify({ date: Date.now(), se }));
  else if (se) oter(cleSeance(t));
}

export const oublierSeance = (t: Terrain) => oter(cleSeance(t));

export function seanceEnAttente(t: Terrain): { date: number; se: Seance } | null {
  try {
    const o = JSON.parse(lire(cleSeance(t)) ?? 'null');
    if (o?.se?.t > 5 && Array.isArray(o.se.snaps)) return o;
  } catch {
    // séance illisible : l'état principal, lui, est intact
  }
  return null;
}
