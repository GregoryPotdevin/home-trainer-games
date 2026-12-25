/**
 * Règles du jeu, sans affichage ni horloge : on avance d'un pas de temps avec la puissance et la cadence.
 * Le même code sert à la partie et aux simulations d'équilibrage.
 */
import { MENUS, type GrosMorceau } from './catalogue';
import {
  ECHELLES,
  EFFET,
  FACTEUR_INTENSITE,
  GAINS,
  SEANCE,
  UPGRADES,
  borne,
  mixer,
  universCourant,
  type DureeSeance,
  type IdUpgrade,
  type Intensite,
} from './constantes';
import type { Effort } from './effort';
import type { Progression, SeanceSauvee } from './sauvegarde';

export type Phase =
  | 'echauffement'
  | 'croisiere'
  | 'morceau'
  | 'digestion'
  | 'emballement'
  | 'dezoom'
  | 'bigbang'
  | 'calme'
  | 'fini';

export type Evenement =
  | { type: 'phase'; phase: Phase }
  | { type: 'morceauDebut'; morceau: GrosMorceau }
  | { type: 'morceauFin'; morceau: GrosMorceau; gain: number }
  | { type: 'morceauFuite'; morceau: GrosMorceau }
  | { type: 'emballementFin'; gain: number }
  | { type: 'echelle'; de: number; vers: number }
  | { type: 'bigbang'; univers: number }
  | { type: 'upgrade'; id: IdUpgrade; niveau: number }
  | { type: 'reveil' }
  | { type: 'fin' };

export interface Commande {
  /** Puissance en part de la FTP. */
  ratio: number;
  cadence: number;
  watts: number;
  pedale: boolean;
}

export interface Partie {
  prog: Progression;
  phase: Phase;
  phaseT: number;
  phaseDuree: number;
  ecoule: number;
  duree: DureeSeance;
  intensite: Intensite;
  energieKj: number;
  bouchees: number;
  grosMorceaux: number;
  morceau: GrosMorceau | null;
  /** 0 → 1 : résistance vaincue du gros morceau. */
  morceauProgres: number;
  gainPhase: number;
  /** Puissance visée en ERG, lissée (part de FTP). */
  consigne: number;
  /** Position dans le cycle d'événements. */
  cycle: number;
  regularite: number;
  cadenceMoy: number;
  cadenceVar: number;
  arretSec: number;
  /** Matière accumulée depuis la dernière bouchée visible. */
  faim: number;
  debit: number;
  echauffementFini: boolean;
  gagneSeance: number;
  alea: () => number;
}

const ORDRE: Phase[] = [
  'croisiere', 'morceau', 'digestion',
  'croisiere', 'emballement', 'digestion',
];

export function coutEchelle(prog: Progression, i = prog.echelle): number {
  return ECHELLES[i].cout * Math.pow(GAINS.croissanceUnivers, prog.univers);
}

export const progresEchelle = (prog: Progression): number => borne(prog.points / coutEchelle(prog), 0, 1);

/** Masse affichée : exponentielle à l'intérieur de chaque échelle. */
export function masseActuelle(prog: Progression): number {
  const e = ECHELLES[prog.echelle];
  return Math.pow(10, mixer(Math.log10(e.masseDebut), Math.log10(e.masseFin), progresEchelle(prog)));
}

export function coutUpgrade(prog: Progression, id: IdUpgrade): number {
  const u = UPGRADES.find((x) => x.id === id)!;
  return Math.round(u.coutBase * Math.pow(u.croissance, prog.niveaux[id]));
}

export function prochainUpgrade(prog: Progression): IdUpgrade {
  let choix: IdUpgrade = 'horizon';
  let min = Infinity;
  for (const u of UPGRADES) {
    const c = coutUpgrade(prog, u.id);
    if (c < min) {
      min = c;
      choix = u.id;
    }
  }
  return choix;
}

export function acheter(prog: Progression, id: IdUpgrade): boolean {
  const cout = coutUpgrade(prog, id);
  if (prog.miettes < cout) return false;
  prog.miettes -= cout;
  prog.niveaux[id] += 1;
  return true;
}

export const endurance = (ecouleSec: number): number =>
  Math.min(GAINS.enduranceMax, 1 + (ecouleSec / 60) * GAINS.enduranceParMinute);

export const multiplicateurFixe = (prog: Progression): number =>
  Math.pow(EFFET.horizon, prog.niveaux.horizon) *
  Math.pow(EFFET.attraction, prog.niveaux.attraction) *
  (1 + GAINS.bonusBigBang * prog.graines);

export function creerPartie(
  prog: Progression,
  duree: DureeSeance,
  intensite: Intensite,
  hasard: () => number,
  reprise: SeanceSauvee | null = null,
): Partie {
  const p: Partie = {
    prog,
    phase: 'echauffement',
    phaseT: 0,
    phaseDuree: duree === 20 ? SEANCE.echauffementSec * 0.8 : SEANCE.echauffementSec,
    ecoule: 0,
    duree,
    intensite,
    energieKj: 0,
    bouchees: 0,
    grosMorceaux: 0,
    morceau: null,
    morceauProgres: 0,
    gainPhase: 0,
    consigne: SEANCE.echauffementDebut,
    cycle: 0,
    regularite: 0,
    cadenceMoy: 80,
    cadenceVar: 40,
    arretSec: 0,
    faim: 0,
    debit: 0,
    echauffementFini: false,
    gagneSeance: 0,
    alea: hasard,
  };
  if (reprise) {
    p.ecoule = reprise.ecouleSec;
    p.energieKj = reprise.energieKj;
    p.bouchees = reprise.bouchees;
    p.grosMorceaux = reprise.grosMorceaux;
    p.echauffementFini = reprise.echauffementFini;
    // On repart toujours en douceur : consigne basse, phase tranquille.
    if (reprise.echauffementFini) {
      p.phase = 'croisiere';
      p.phaseDuree = SEANCE.croisiere.dureeMin;
    } else {
      p.phaseT = Math.min(reprise.ecouleSec, p.phaseDuree);
    }
  }
  return p;
}

export function versSauvegarde(p: Partie): SeanceSauvee | null {
  if (p.phase === 'fini') return null;
  return {
    duree: p.duree,
    intensite: p.intensite,
    ecouleSec: p.ecoule,
    energieKj: p.energieKj,
    bouchees: p.bouchees,
    grosMorceaux: p.grosMorceaux,
    echauffementFini: p.echauffementFini,
    quitteeLe: Date.now(),
  };
}

const entre = (p: Partie, a: number, b: number) => mixer(a, b, p.alea());

export function choisirMorceau(p: Partie): GrosMorceau {
  const liste = MENUS[p.prog.echelle].morceaux;
  const i = Math.min(liste.length - 1, Math.floor(progresEchelle(p.prog) * liste.length));
  return liste[i];
}

function entrer(p: Partie, phase: Phase, ev: Evenement[]): void {
  p.phase = phase;
  p.phaseT = 0;
  p.gainPhase = 0;
  p.morceau = null;
  switch (phase) {
    case 'croisiere':
      p.phaseDuree = entre(p, SEANCE.croisiere.dureeMin, SEANCE.croisiere.dureeMax);
      break;
    case 'morceau':
      p.phaseDuree = entre(p, SEANCE.morceau.dureeMin, SEANCE.morceau.dureeMax);
      p.morceau = choisirMorceau(p);
      p.morceauProgres = 0;
      ev.push({ type: 'morceauDebut', morceau: p.morceau });
      break;
    case 'digestion':
      p.phaseDuree = entre(p, SEANCE.digestion.dureeMin, SEANCE.digestion.dureeMax);
      break;
    case 'emballement':
      p.phaseDuree = SEANCE.emballement.duree;
      break;
    case 'dezoom':
      p.phaseDuree = SEANCE.dezoomSec;
      break;
    case 'bigbang':
      p.phaseDuree = SEANCE.bigBangSec;
      break;
    case 'calme':
      p.phaseDuree = dureeCalme(p);
      break;
    case 'fini':
      p.phaseDuree = Infinity;
      ev.push({ type: 'fin' });
      break;
    default:
      break;
  }
  ev.push({ type: 'phase', phase });
}

export const dureeCalme = (p: Partie): number => (p.duree === 20 ? SEANCE.calmeSec * 0.6 : SEANCE.calmeSec);

function suivante(p: Partie, ev: Evenement[]): void {
  entrer(p, ORDRE[p.cycle % ORDRE.length], ev);
  p.cycle += 1;
}

/** Le joueur demande à finir : retour au calme, puis bilan. */
export function demanderCalme(p: Partie, ev: Evenement[]): void {
  if (p.phase !== 'calme' && p.phase !== 'fini') entrer(p, 'calme', ev);
}

export function terminer(p: Partie, ev: Evenement[]): void {
  if (p.phase !== 'fini') entrer(p, 'fini', ev);
}

export function passerEchauffement(p: Partie, ev: Evenement[]): void {
  if (p.phase !== 'echauffement') return;
  p.echauffementFini = true;
  ev.push({ type: 'reveil' });
  suivante(p, ev);
}

/** Effort demandé au home trainer dans l'état actuel. */
export function effortVoulu(p: Partie): Effort {
  if (p.phase === 'fini' || p.arretSec > 0.8) return { kind: 'free' };
  if (p.phase === 'emballement') return { kind: 'slope', grade: SEANCE.emballement.pente };
  return { kind: 'erg', ftpRatio: Math.round(p.consigne * 100) / 100 };
}

/** Puissance visée par la phase, avant lissage. */
export function cible(p: Partie): number {
  const k = FACTEUR_INTENSITE[p.intensite];
  const t = borne(p.phaseT / p.phaseDuree, 0, 1);
  switch (p.phase) {
    case 'echauffement':
      return mixer(SEANCE.echauffementDebut, SEANCE.echauffementFin * k, t);
    case 'croisiere':
      // Légère houle, pour que la croisière ne soit pas plate.
      return k * (mixer(SEANCE.croisiere.min, SEANCE.croisiere.max, 0.5 - 0.5 * Math.cos(t * Math.PI * 2)));
    case 'morceau':
      return k * mixer(SEANCE.morceau.debut, SEANCE.morceau.fin, borne(p.morceauProgres, 0, 1));
    case 'emballement':
      return 0.75 * k;
    case 'digestion':
    case 'dezoom':
    case 'bigbang':
      return SEANCE.digestion.ratio;
    case 'calme':
      return mixer(SEANCE.calmeDebut, SEANCE.calmeFin, t);
    default:
      return SEANCE.calmeFin;
  }
}

function gagner(p: Partie, points: number): void {
  p.prog.points += points;
  p.gagneSeance += points;
  p.prog.miettes += points * GAINS.miettesParPoint * universCourant(p.prog.univers).regle.miettes;
}

export function avancer(p: Partie, c: Commande, dt: number, ev: Evenement[]): void {
  if (p.phase === 'fini') return;
  const { prog } = p;

  // --- Arrêt : tout se fige, rien ne se perd ---
  if (!c.pedale) {
    p.arretSec += dt;
    p.debit = 0;
    // Au redémarrage la consigne repart de bas.
    p.consigne = Math.max(0.35, p.consigne - dt * 0.05);
    // Un gros morceau laissé en plan s'échappe : on repartira en récupération.
    if (p.phase === 'morceau' && p.arretSec > 12 && p.morceau) {
      ev.push({ type: 'morceauFuite', morceau: p.morceau });
      entrer(p, 'digestion', ev);
    }
    return;
  }
  p.arretSec = 0;
  p.ecoule += dt;
  p.phaseT += dt;
  p.energieKj += (c.watts * dt) / 1000;
  prog.stats.tempsSec += dt;
  prog.stats.energieKj += (c.watts * dt) / 1000;

  // --- Régularité de la cadence (moyenne et variance glissantes, environ 12 s) ---
  if (c.cadence > 0) {
    const a = 1 - Math.exp(-dt / 12);
    const e = c.cadence - p.cadenceMoy;
    p.cadenceMoy += e * a;
    p.cadenceVar += (e * e - p.cadenceVar) * a;
    p.regularite += (borne(1 - (Math.sqrt(p.cadenceVar) - 2) / 8, 0, 1) - p.regularite) * a;
  }

  // --- Consigne ---
  const visee = cible(p);
  const pente = (p.phase === 'morceau' ? SEANCE.penteErgMorceau : SEANCE.penteErgParSec) * dt;
  // On relâche beaucoup plus vite qu'on ne durcit.
  p.consigne += borne(visee - p.consigne, -0.25 * dt, pente);

  // --- Gains ---
  const regle = universCourant(prog.univers).regle;
  let bonus = 1;
  if (p.phase === 'digestion' || p.phase === 'dezoom') bonus = GAINS.digestion * (1 + EFFET.digestion * prog.niveaux.digestion) * regle.digestion;
  else if (p.phase === 'emballement') bonus = GAINS.emballement * (1 + EFFET.disque * prog.niveaux.disque) * regle.emballement;
  const base =
    (1 + GAINS.regulariteMax * p.regularite) * endurance(p.ecoule) * multiplicateurFixe(prog);
  p.debit = (Math.min(c.ratio, GAINS.ratioPlafond) / GAINS.ratioReference) * base * bonus;
  const enCinematique = p.phase === 'dezoom' || p.phase === 'bigbang';
  if (!enCinematique) {
    const g = p.debit * dt;
    gagner(p, g);
    p.gainPhase += g;
    p.faim += dt * borne(c.ratio / GAINS.ratioReference, 0.2, 2);
  }

  // --- Upgrades automatiques ---
  if (prog.upgradesAuto && !enCinematique) {
    const id = prochainUpgrade(prog);
    if (acheter(prog, id)) ev.push({ type: 'upgrade', id, niveau: prog.niveaux[id] });
  }

  // --- Déroulé ---
  if (p.phase === 'morceau' && p.morceau) {
    // Tolérance : on avance même sous la consigne, seulement moins vite ; au pire il cède un peu plus tard.
    const tenue = borne(c.ratio / Math.max(0.4, p.consigne * 0.92), 0.55, 1);
    p.morceauProgres += (dt / p.phaseDuree) * tenue;
    if (p.morceauProgres >= 1) {
      const gain =
        GAINS.morceauSecondes * base * (1 + EFFET.jets * prog.niveaux.jets) * regle.morceau;
      gagner(p, gain);
      p.grosMorceaux += 1;
      prog.stats.grosMorceaux += 1;
      const morceau = p.morceau;
      ev.push({ type: 'morceauFin', morceau, gain });
      suivante(p, ev);
      return;
    }
  } else if (p.phaseT >= p.phaseDuree) {
    switch (p.phase) {
      case 'echauffement':
        passerEchauffement(p, ev);
        return;
      case 'calme':
        entrer(p, 'fini', ev);
        return;
      case 'dezoom':
      case 'bigbang':
        // Le grand moment est suivi d'une vraie récupération.
        p.echauffementFini = true;
        entrer(p, 'digestion', ev);
        p.cycle = 0;
        return;
      case 'emballement':
        ev.push({ type: 'emballementFin', gain: p.gainPhase });
        suivante(p, ev);
        return;
      default:
        suivante(p, ev);
        return;
    }
  }

  // Changement d'échelle : jamais au milieu d'un effort.
  if (
    prog.points >= coutEchelle(prog) &&
    (p.phase === 'croisiere' || p.phase === 'digestion' || p.phase === 'calme')
  ) {
    const reste = Math.min(prog.points - coutEchelle(prog), coutEchelle(prog) * 0.05);
    const etaitCalme = p.phase === 'calme';
    const calmeT = p.phaseT;
    if (prog.echelle >= ECHELLES.length - 1) {
      prog.univers += 1;
      prog.graines += 1;
      prog.echelle = 0;
      prog.points = 0;
      // Les upgrades repartent de zéro : c'est le bonus permanent qui reste.
      for (const u of UPGRADES) prog.niveaux[u.id] = 0;
      prog.miettes = 0;
      prog.stats.bigBangs += 1;
      ev.push({ type: 'bigbang', univers: prog.univers });
      if (!etaitCalme) entrer(p, 'bigbang', ev);
    } else {
      const de = prog.echelle;
      prog.echelle += 1;
      prog.points = reste;
      ev.push({ type: 'echelle', de, vers: prog.echelle });
      if (!etaitCalme) entrer(p, 'dezoom', ev);
    }
    if (etaitCalme) p.phaseT = calmeT;
    return;
  }

  // Séance chronométrée : on garde du temps pour le retour au calme.
  if (
    p.duree > 0 && p.phase !== 'calme' && p.phase !== 'morceau' && !enCinematique &&
    p.ecoule >= p.duree * 60 - dureeCalme(p)
  ) {
    entrer(p, 'calme', ev);
  }
}
