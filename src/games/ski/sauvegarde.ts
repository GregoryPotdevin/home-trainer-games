import { migrer, stationNeuve, type Seance, type Station } from './logique.ts';

/** La vraie station, celle du simulateur et celle de la démo ne se mélangent jamais. */
export type Terrain = 'reel' | 'sim' | 'demo';

/** Une séance interrompue se reprend pendant ce délai. */
const REPRISE_MAX = 3 * 3600e3;
const VERSION_SEANCE = 1;
const memoire = new Map<string, string>();
/** Vrai si le navigateur refuse de garder les données. */
export let stockageRefuse = false;

const cle = (t: Terrain) => `htg.ski.${t}`;
const cleSeance = (t: Terrain) => `htg.ski.seance.${t}`;

function lire(k: string): string | null {
  try {
    return localStorage.getItem(k) ?? memoire.get(k) ?? null;
  } catch {
    return memoire.get(k) ?? null;
  }
}
function ecrire(k: string, v: string | null): void {
  if (v === null) memoire.delete(k);
  else memoire.set(k, v);
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    stockageRefuse = true;
  }
}

export function lireStation(t: Terrain): Station {
  const brut = lire(cle(t));
  if (!brut) return stationNeuve();
  try {
    return migrer(JSON.parse(brut));
  } catch {
    // On garde une copie de ce qu'on ne sait pas relire
    ecrire(`${cle(t)}.abime`, brut);
    return stationNeuve();
  }
}

export function ecrireStation(t: Terrain, st: Station, se: Seance | null): void {
  ecrire(cle(t), JSON.stringify(st));
  if (!se) return;
  const garder = t !== 'demo' && !se.finie && se.t > 20;
  ecrire(cleSeance(t), garder ? JSON.stringify({ v: VERSION_SEANCE, date: Date.now(), se }) : null);
}

export const oublierSeance = (t: Terrain) => ecrire(cleSeance(t), null);

export function seanceEnAttente(t: Terrain): Seance | null {
  try {
    const o = JSON.parse(lire(cleSeance(t)) ?? 'null');
    if (o?.v === VERSION_SEANCE && Date.now() - o.date < REPRISE_MAX && o.se?.etape?.duree > 0 && !o.se.finie) return o.se;
  } catch {
    // Séance illisible : la station, elle, est intacte
  }
  return null;
}
