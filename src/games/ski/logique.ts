import { AVANCE_MAX, avancerCourse, chronoValide, cleCourse, nouvelleCourse, Z_ARRIVEE, type Chrono, type Course } from './course.ts';
import { axePiste, borne, lisser, mixer, Z_BAS, Z_HAUT } from './relief.ts';
import { PROJETS, projet, SOMMETS, type Projet } from './station.ts';

/** 0 = séance libre, -1 = démo accélérée. */
export type Duree = -1 | 0 | 20 | 40 | 60 | 90;

export const DUREES: readonly Duree[] = [0, 20, 40, 60, 90];

export const EFFORT_SKI = {
  /** Pentes des descentes (%). */
  descente: -1,
  sprint: 3,
  relance: 3,
  avalanche: 3.5,
  flambeaux: -1.5,
  arrivee: -3,
} as const;

const ECHAUFFEMENT = 300;
const DESCENTE = 140;
const FLAMBEAUX = 300;
/** Part de FTP qui donne la vitesse de croisière en descente. */
const CROISIERE = 0.5;
const Z_MINI = 1500;
/** Les portes de départ sont tous les 150 m : les temps se comparent d'une fois sur l'autre. */
const ECART_PORTES = 150;
/** Le grand tremplin, toujours au même endroit : la foule l'attend. */
export const Z_TREMPLIN = 500;
export const ELAN_SPRINT = 330;
export const ANNONCE_SPRINT = 190;
/** Relance : effort très court avant un saut. */
export const ELAN_RELANCE = 190;
export const ANNONCE_RELANCE = 100;
/** Une avalanche au plus par tranche de 25 min. */
const ENTRE_AVALANCHES = 1500;
export const DUREE_AVALANCHE = 60;
const ANNONCE_AVALANCHE = 14;

export interface Stats {
  secondes: number;
  seances: number;
  montees: number;
  denivele: number;
  record: number;
  avalanches: number;
  gagne: number;
  courses: number;
  victoires: number;
}

export interface Station {
  v: 1;
  argent: number;
  achats: string[];
  /** Chantier choisi par le joueur ; vide : on suit l'ordre conseillé. */
  choix: string;
  duree: Duree;
  avalanche: boolean;
  stats: Stats;
  /** Meilleurs temps, par piste et porte de départ. */
  records: Record<string, Chrono>;
}

export interface Vol {
  /** Avancement du saut, de 0 à 1. */
  t: number;
  longueur: number;
  haut: number;
  duree: number;
  grand: boolean;
}

export interface Avalanche {
  phase: 'annonce' | 'course';
  t: number;
  /** Distance du nuage derrière le skieur (m). */
  ecart: number;
}

export interface Etape {
  type: 'montee' | 'descente' | 'flambeaux';
  t: number;
  duree: number;
  /** Position le long de la montagne. */
  z: number;
  depart: number;
  vitesse: number;
  ratio: number;
  /** Gare d'arrivée du télésiège, connue vers la fin de la montée. */
  arrivee: number;
  derniere: boolean;
  piste: number;
  vol: Vol | null;
  tremplins: number[];
  sprint: 'non' | 'annonce' | 'oui';
  sommeSprint: number;
  tSprint: number;
  avalanche: Avalanche | null;
  /** Avalanche prévue à cette position, 0 sinon. */
  zAvalanche: number;
  sommeAval: number;
  course: Course | null;
  /** Sauts précédés d'une relance. */
  relances: number[];
  relance: 'non' | 'annonce' | 'oui';
  /** Montée : secondes comptées, et secondes tenues près de la consigne. */
  tCompte: number;
  tTenu: number;
}

export interface Seance {
  duree: Duree;
  t: number;
  numero: number;
  etape: Etape;
  finie: boolean;
  gagne: number;
  denivele: number;
  sauts: number;
  record: number;
  achats: string[];
  depuisAchat: number;
  /** Instant de la dernière avalanche, -1 sinon. */
  tAvalanche: number;
  courses: number;
  victoires: number;
  kj: number;
  /** Part de FTP lissée. */
  r: number;
  graine: number;
}

export type Evenement =
  | { k: 'etape'; type: Etape['type']; derniere: boolean; premiere: boolean }
  | { k: 'gare'; z: number }
  | { k: 'achat'; projet: Projet }
  | { k: 'envol'; grand: boolean }
  | { k: 'reception'; grand: boolean; longueur: number; gain: number; record: boolean }
  | { k: 'annonceSprint' }
  | { k: 'sprint' }
  | { k: 'annonceAvalanche' }
  | { k: 'avalanche' }
  | { k: 'finAvalanche'; reussite: number; gain: number }
  | { k: 'annonceRelance' }
  | { k: 'relance' }
  | { k: 'annonceCourse'; piste: number; record: number }
  | { k: 'arrivee'; place: number; temps: number; ecart: number | null; record: boolean; gain: number }
  | { k: 'fin' };

export function stationNeuve(): Station {
  return {
    v: 1,
    argent: 0,
    achats: [],
    choix: '',
    duree: 40,
    avalanche: true,
    stats: { secondes: 0, seances: 0, montees: 0, denivele: 0, record: 0, avalanches: 0, gagne: 0, courses: 0, victoires: 0 },
    records: {},
  };
}

const nombre = (v: unknown, max = 1e12) => (typeof v === 'number' && Number.isFinite(v) ? borne(v, 0, max) : 0);

/** Remet d'équerre une sauvegarde ancienne ou abîmée. */
export function migrer(b: unknown): Station {
  const s = stationNeuve();
  if (!b || typeof b !== 'object') return s;
  const o = b as Partial<Station>;
  s.argent = nombre(o.argent);
  if (Array.isArray(o.achats)) s.achats = PROJETS.filter((p) => o.achats!.includes(p.id)).map((p) => p.id);
  if (typeof o.choix === 'string' && projet(o.choix) && !s.achats.includes(o.choix)) s.choix = o.choix;
  if (DUREES.includes(o.duree as Duree)) s.duree = o.duree as Duree;
  s.avalanche = o.avalanche !== false;
  for (const k of Object.keys(s.stats) as (keyof Stats)[]) s.stats[k] = nombre(o.stats?.[k]);
  for (const [k, c] of Object.entries(o.records ?? {})) if (/^[0-2]:\d{4}$/.test(k) && chronoValide(c)) s.records[k] = { t: c.t, s: c.s };
  return s;
}

export const possede = (st: Station, id: string) => st.achats.includes(id);
export const niveauSommet = (st: Station) => (possede(st, 'sommet3') ? 2 : possede(st, 'sommet2') ? 1 : 0);
export const revenu = (st: Station) => 1 + st.achats.reduce((s, id) => s + (projet(id)?.gain ?? 0), 0);

/** Le troisième sommet passe forcément après le deuxième. */
export const accessible = (st: Station, p: Projet) =>
  !possede(st, p.id) && (p.id !== 'sommet3' || possede(st, 'sommet2'));

/** Projets proposés au joueur : les trois suivants. */
export const propositions = (st: Station) => PROJETS.filter((p) => accessible(st, p)).slice(0, 3);
export function prochain(st: Station): Projet | null {
  const c = projet(st.choix);
  return c && accessible(st, c) ? c : (propositions(st)[0] ?? null);
}

const pistes = (st: Station) => [0, ...(possede(st, 'piste1') ? [1] : []), ...(possede(st, 'piste2') ? [2] : [])];

function etapeVide(type: Etape['type'], duree: number, z: number): Etape {
  return {
    type, duree, z, depart: z, t: 0, vitesse: 0, ratio: 0, arrivee: 0, derniere: false, piste: 0, vol: null, tremplins: [],
    sprint: 'non', sommeSprint: 0, tSprint: 0, avalanche: null, zAvalanche: 0, sommeAval: 0,
    course: null, relances: [], relance: 'non', tCompte: 0, tTenu: 0,
  };
}

const restant = (se: Seance) => (se.duree > 0 ? se.duree * 60 - se.t : Infinity);

function nouvelleMontee(se: Seance): Etape {
  if (se.duree === -1) {
    const e = etapeVide('montee', 34, Z_BAS);
    e.ratio = se.numero ? 0.82 : 0.6;
    e.derniere = se.numero >= 4;
    return e;
  }
  if (se.numero === 0) {
    const e = etapeVide('montee', ECHAUFFEMENT, Z_BAS);
    e.ratio = 0.62;
    return e;
  }
  let duree = [300, 360, 420, 330][se.numero % 4];
  let derniere = false;
  const r = restant(se);
  if (Number.isFinite(r)) {
    const utile = r - FLAMBEAUX + DESCENTE;
    const n = Math.max(1, Math.round(utile / (360 + DESCENTE)));
    duree = borne(utile / n - DESCENTE, 240, 480);
    derniere = n === 1;
  }
  const e = etapeVide('montee', duree, Z_BAS);
  e.derniere = derniere;
  // Plus c'est long, moins c'est dur ; une montée sur deux est un peu plus appuyée
  e.ratio = mixer(0.89, 0.77, (duree - 240) / 240) + (se.numero % 2 ? 0 : 0.02) - (derniere ? 0.04 : 0);
  return e;
}

export const pisteCourse = (st: Station, numero: number) => {
  const choix = pistes(st);
  return choix[Math.max(0, numero - 1) % choix.length];
};

function nouvelleDescente(st: Station, se: Seance, z: number, flambeaux: boolean): Etape {
  const e = etapeVide(flambeaux ? 'flambeaux' : 'descente', 0, z);
  const demo = se.duree === -1;
  e.piste = flambeaux ? 0 : pisteCourse(st, se.numero);
  const longueur = Math.max(60, z - Z_BAS);
  if (flambeaux) {
    e.duree = demo ? 60 : borne(longueur / 7, 60, FLAMBEAUX);
    e.vitesse = longueur / e.duree;
    e.derniere = true;
    return e;
  }
  e.duree = mixer(142, 188, borne((z - Z_MINI) / 2000, 0, 1)) * (demo ? 0.66 : 1);
  e.vitesse = longueur / e.duree;
  const long = z > 2300;
  if (st.avalanche && (se.tAvalanche < 0 || se.t - se.tAvalanche > ENTRE_AVALANCHES) && long && se.numero >= (demo ? 3 : 2)) {
    // Presque à chaque longue séance, toujours annoncée
    if (demo || se.graine < 0.85) e.zAvalanche = z - 230;
  }
  for (let q = z - 260; q > Z_TREMPLIN + 700; q -= 400 + ((q * 7) % 90)) if (!e.zAvalanche) e.tremplins.push(Math.round(q));
  for (const q of e.tremplins)
    if (q <= z - 330 && q > 1250 && (!e.relances.length || e.relances.at(-1)! - q > 600)) e.relances.push(q);
  e.tremplins.push(Z_TREMPLIN);
  const m = se.etape;
  const avance = m?.type === 'montee' && m.tCompte > 5 ? AVANCE_MAX * lisser(0.3, 0.9, m.tTenu / m.tCompte) : 0;
  e.course = nouvelleCourse(e.piste, z, avance, st.records[cleCourse(e.piste, z)] ?? null);
  return e;
}

export function nouvelleSeance(duree: Duree, graine = Math.random()): Seance {
  const se: Seance = {
    duree, t: 0, numero: 0, etape: null as unknown as Etape, finie: false, gagne: 0, denivele: 0, sauts: 0, record: 0,
    achats: [], depuisAchat: 0, tAvalanche: -1, courses: 0, victoires: 0, kj: 0, r: 0, graine,
  };
  se.etape = nouvelleMontee(se);
  return se;
}

/** Part de FTP demandée pendant une montée, à l'instant présent. */
export function consigne(se: Seance): number {
  const e = se.etape;
  if (e.type !== 'montee') return CROISIERE;
  const t = e.t;
  if (se.numero === 0) return mixer(0.38, e.ratio, lisser(e.duree * 0.15, e.duree, t));
  const entree = mixer(0.6, e.ratio, lisser(0, 45, t));
  const vague = 0.025 * Math.sin((t / 95) * Math.PI * 2) * lisser(45, 80, t);
  return entree + vague + 0.03 * lisser(e.duree - 75, e.duree - 45, t);
}

export type Demande = { kind: 'erg'; ftpRatio: number } | { kind: 'slope'; grade: number } | { kind: 'free' };

/** Vrai pendant un effort fort : relance, sprint ou avalanche. */
export const effortFort = (e: Etape) => e.sprint === 'oui' || e.relance === 'oui' || e.avalanche?.phase === 'course';

/** Ce que le jeu demande au home trainer. */
export function demande(se: Seance | null): Demande {
  if (!se || se.finie) return { kind: 'free' };
  const e = se.etape;
  if (e.type === 'montee') return { kind: 'erg', ftpRatio: Math.round(consigne(se) * 100) / 100 };
  if (e.type === 'flambeaux') {
    const u = e.t / Math.max(1, e.duree);
    return { kind: 'slope', grade: Math.round(mixer(EFFORT_SKI.flambeaux, EFFORT_SKI.arrivee, u) * 2) / 2 };
  }
  if (e.avalanche?.phase === 'course') return { kind: 'slope', grade: EFFORT_SKI.avalanche };
  if (e.sprint === 'oui') return { kind: 'slope', grade: EFFORT_SKI.sprint };
  if (e.relance === 'oui') return { kind: 'slope', grade: EFFORT_SKI.relance };
  return { kind: 'slope', grade: EFFORT_SKI.descente };
}

/** Longueur d'un saut selon les watts. */
export const longueurSaut = (grand: boolean, r: number, bonus = 0) =>
  grand ? (16 + 58 * borne((r - 0.4) / 0.9, 0, 1.15)) * (1 + 0.25 * bonus) : (9 + 16 * borne(r, 0, 1.3)) * (1 + 0.1 * bonus);

/** Position latérale du skieur : la piste, plus son slalom. */
export function abscisse(e: Etape, z: number): number {
  const c = axePiste(e.piste, z);
  if (e.type === 'montee') return 0;
  let ampleur = 5.4 + 1.2 * Math.sin(z / 230);
  for (const q of e.tremplins) ampleur *= lisser(12, 95, Math.abs(z - q + 10));
  if (e.avalanche?.phase === 'course') ampleur *= 0.6;
  const onde = e.type === 'flambeaux' ? 74 : 84;
  // Depuis la gare du télésiège, on rejoint la piste en douceur
  const depart = lisser(8, 230, e.depart - z);
  return mixer(e.type === 'flambeaux' ? -4 : 5, c + ampleur * Math.sin((z / onde) * Math.PI * 2), depart) * lisser(Z_BAS - 60, Z_BAS + 30, z) ;
}

/** Heure du ciel : 0 aube, 0,5 plein jour, 0,75 heure dorée, 1 nuit. */
export function heure(se: Seance): number {
  const e = se.etape;
  if (se.duree === -1) return borne(0.12 + se.t / 520 + (e.type === 'flambeaux' ? 0.1 : 0), 0.1, 1);
  if (se.duree === 0) {
    const h = 0.12 + ((se.t / 3000) % 1.28);
    return h;
  }
  return mixer(0.1, 1, borne(se.t / (se.duree * 60 - 330), 0, 1));
}

function achatSuivant(st: Station, se: Seance, ev: Evenement[]): void {
  const e = se.etape;
  const demo = se.duree === -1;
  if (e.type !== 'montee' || se.depuisAchat < (demo ? 8 : 25) || e.t < (demo ? 4 : 12) || e.arrivee) return;
  const p = prochain(st);
  if (!p || st.argent < p.cout) return;
  st.argent -= p.cout;
  st.achats.push(p.id);
  if (st.choix === p.id) st.choix = '';
  se.achats.push(p.id);
  se.depuisAchat = 0;
  ev.push({ k: 'achat', projet: p });
}

function encaisser(st: Station, se: Seance, v: number): void {
  st.argent += v;
  se.gagne += v;
  st.stats.gagne += v;
}

function monter(st: Station, se: Seance, r: number, dt: number, ev: Evenement[]): void {
  const e = se.etape;
  const but = SOMMETS[niveauSommet(st)] * (se.numero === 0 && se.duree !== -1 ? 0.88 : 1);
  const allure = borne(r / Math.max(0.2, consigne(se)), 0, 1.2);
  const v = ((but - Z_BAS) / e.duree) * allure;
  if (e.t > (se.duree === -1 ? 4 : 30) && !e.arrivee) {
    e.tCompte += dt;
    if (Math.abs(r / Math.max(0.2, consigne(se)) - 1) < 0.12) e.tTenu += dt;
  }
  const arret = se.duree === -1 ? 8 : 24;
  if (!e.arrivee && e.t > e.duree - arret) {
    const vise = borne(e.z + Math.max(v, 3) * arret, Z_MINI, Math.min(Z_HAUT, but * 1.12));
    e.arrivee = Math.max(Z_MINI, Math.floor(vise / ECART_PORTES + 0.35) * ECART_PORTES);
    ev.push({ k: 'gare', z: e.arrivee });
    const piste = pisteCourse(st, se.numero + 1);
    if (!e.derniere) ev.push({ k: 'annonceCourse', piste, record: st.records[cleCourse(piste, e.arrivee)]?.t ?? 0 });
  }
  let pas = v * dt;
  if (e.arrivee) {
    pas = Math.min(pas, Math.max(0.6, (e.arrivee - e.z) * 0.35) * dt);
    if (e.z + pas > e.arrivee - 0.6) pas = Math.max(0, e.arrivee - e.z);
  }
  e.z += pas;
  e.vitesse = pas / Math.max(dt, 1e-4);
  se.denivele += pas * 0.31;
  st.stats.denivele += pas * 0.31;
  if (e.arrivee && e.z >= e.arrivee - 0.01) {
    st.stats.montees++;
    se.numero++;
    se.etape = nouvelleDescente(st, se, e.arrivee, e.derniere);
    ev.push({ k: 'etape', type: se.etape.type, derniere: se.etape.derniere, premiere: se.numero === 1 });
  }
}

/** Vitesse voulue en descente (m/s le long de la montagne). */
export function vitesseDescente(e: Etape, r: number): number {
  if (e.type === 'flambeaux') return e.vitesse * borne(0.85 + r * 0.3, 0.9, 1.15);
  if (e.avalanche?.phase === 'course') return 17 + 11 * borne(r, 0, 1.3);
  return e.vitesse * (0.42 + 1.16 * borne(r, 0, 1.35));
}

function descendre(st: Station, se: Seance, r: number, dt: number, vz: { v: number }, ev: Evenement[]): void {
  const e = se.etape;
  const but = vitesseDescente(e, r);
  vz.v += (but - vz.v) * (1 - Math.exp(-dt * (e.vol ? 0.2 : 0.9)));
  const avant = e.z;
  // En l'air, le temps s'étire : on profite de la vue
  const elan = e.vol?.grand ? 0.72 : 1;
  e.z -= vz.v * elan * dt;
  const c = e.course;
  if (c && !c.finie) {
    if (e.avalanche?.phase === 'course') c.valide = false;
    const phase = e.avalanche?.phase === 'course' ? 'avalanche' : effortFort(e) ? 'fort' : e.z < Z_TREMPLIN ? 'final' : 'leger';
    avancerCourse(c, { z: e.z, v: vz.v, r, phase, victoires: st.stats.victoires, vmin: 5, vmax: e.vitesse * 2.3 }, dt * elan);
    if (e.z <= Z_ARRIVEE) franchir(st, se, c, ev);
  }

  if (e.vol) {
    e.vol.t += dt / e.vol.duree;
    if (e.vol.t >= 1) {
      const { grand, longueur } = e.vol;
      const record = grand && longueur > st.stats.record;
      const gain = Math.round((grand ? longueur * 1.1 : longueur * 0.25) * revenu(st) * facteur(se));
      encaisser(st, se, gain);
      if (grand) {
        se.record = Math.max(se.record, longueur);
        st.stats.record = Math.max(st.stats.record, longueur);
      }
      se.sauts++;
      e.vol = null;
      ev.push({ k: 'reception', grand, longueur, gain, record });
    }
  } else {
    for (const q of e.tremplins) {
      if (avant >= q && e.z < q) {
        const grand = q === Z_TREMPLIN;
        const moy = grand && e.tSprint > 1 ? e.sommeSprint / e.tSprint : r;
        const longueur = longueurSaut(grand, moy, (grand && possede(st, 'snowpark') ? 1 : 0) + (possede(st, 'skis') ? 0.4 : 0));
        e.vol = { t: 0, longueur, haut: longueur * (grand ? 0.13 : 0.1), duree: longueur / Math.max(8, vz.v * elan * (grand ? 0.72 : 1)), grand };
        e.sprint = 'non';
        e.relance = 'non';
        ev.push({ k: 'envol', grand });
      }
    }
  }

  if (e.type === 'descente') {
    const d = e.z - Z_TREMPLIN;
    // Après une avalanche, pas de sprint : on saute avec l'élan qui reste
    if (d > 0 && !e.avalanche && !e.sommeAval) {
      if (e.sprint === 'non' && d < ELAN_SPRINT + ANNONCE_SPRINT && d > ELAN_SPRINT) {
        e.sprint = 'annonce';
        ev.push({ k: 'annonceSprint' });
      } else if (e.sprint !== 'oui' && d <= ELAN_SPRINT) {
        e.sprint = 'oui';
        ev.push({ k: 'sprint' });
      }
    }
    for (const q of e.relances) {
      const w = e.z - q;
      if (w <= 0 || w >= ELAN_RELANCE + ANNONCE_RELANCE) continue;
      if (e.relance === 'non' && w > ELAN_RELANCE) {
        e.relance = 'annonce';
        ev.push({ k: 'annonceRelance' });
      } else if (e.relance !== 'oui' && w <= ELAN_RELANCE) {
        e.relance = 'oui';
        ev.push({ k: 'relance' });
      }
    }
    if (e.sprint === 'oui') {
      e.tSprint += dt;
      e.sommeSprint += r * dt;
    }
    avalancher(st, se, r, dt, ev);
  }

  if (e.z <= Z_BAS) {
    if (e.type === 'flambeaux') {
      se.finie = true;
      ev.push({ k: 'fin' });
      return;
    }
    vz.v = 0;
    se.etape = nouvelleMontee(se);
    ev.push({ k: 'etape', type: 'montee', derniere: se.etape.derniere, premiere: false });
  }
}

/** Passage de la ligne : prime, classement, meilleur temps. */
function franchir(st: Station, se: Seance, c: Course, ev: Evenement[]): void {
  c.finie = true;
  const ecart = c.valide && c.fantome ? c.t - c.fantome.t : null;
  const record = c.valide && (!c.fantome || c.t < c.fantome.t);
  while (c.passages.length < 21) c.passages.push(c.t);
  if (record) st.records[c.cle] = { t: c.t, s: c.passages };
  const gain = Math.round(([70, 48, 34, 26][c.place - 1] + (record && ecart !== null ? 25 : 0)) * revenu(st) * facteur(se));
  encaisser(st, se, gain);
  se.courses++;
  st.stats.courses++;
  if (c.place === 1) {
    se.victoires++;
    st.stats.victoires++;
  }
  ev.push({ k: 'arrivee', place: c.place, temps: c.t, ecart, record, gain });
}

function avalancher(st: Station, se: Seance, r: number, dt: number, ev: Evenement[]): void {
  const e = se.etape;
  if (e.zAvalanche && e.z < e.zAvalanche && !e.avalanche) {
    e.avalanche = { phase: 'annonce', t: 0, ecart: 120 };
    e.zAvalanche = 0;
    se.tAvalanche = se.t;
    ev.push({ k: 'annonceAvalanche' });
    return;
  }
  const a = e.avalanche;
  if (!a) return;
  a.t += dt;
  if (a.phase === 'annonce') {
    a.ecart = mixer(120, 60, a.t / ANNONCE_AVALANCHE);
    if (a.t >= ANNONCE_AVALANCHE) {
      a.phase = 'course';
      a.t = 0;
      ev.push({ k: 'avalanche' });
    }
    return;
  }
  // Fort : on la distance. Faible : elle rattrape, sans jamais rien coûter.
  a.ecart = borne(a.ecart + (r - 0.92) * 9 * dt, 7, 90);
  e.sommeAval += r * dt;
  if (a.t >= DUREE_AVALANCHE || e.z < Z_TREMPLIN + 40) {
    const moyenne = e.sommeAval / Math.max(1, a.t);
    const reussite = borne((moyenne - 0.5) / 0.5, 0, 1.2);
    const gain = Math.round((60 + 160 * reussite) * revenu(st) * facteur(se));
    encaisser(st, se, gain);
    st.stats.avalanches++;
    e.avalanche = null;
    ev.push({ k: 'finAvalanche', reussite, gain });
  }
}

/** La démo gagne plus vite, dans sa propre sauvegarde. */
const facteur = (se: Seance) => (se.duree === -1 ? 30 : 1);

/**
 * Fait avancer la séance. `ftpRatio` : puissance instantanée / FTP. `vz` : vitesse du skieur, gardée par l'appelant.
 * À l'arrêt du pédalage, l'appelant n'appelle plus : rien ne bouge, rien ne se perd.
 */
export function avancer(st: Station, se: Seance, ftpRatio: number, ftp: number, dt: number, vz: { v: number }): Evenement[] {
  const ev: Evenement[] = [];
  if (se.finie || dt <= 0) return ev;
  se.r += (borne(ftpRatio, 0, 2) - se.r) * (1 - Math.exp(-dt * 1.3));
  se.t += dt;
  se.depuisAchat += dt;
  se.etape.t += dt;
  se.kj += (ftpRatio * ftp * dt) / 1000;
  st.stats.secondes += dt;
  encaisser(st, se, borne(ftpRatio, 0, 1.5) * revenu(st) * facteur(se) * dt);
  if (se.etape.type === 'montee') {
    monter(st, se, se.r, dt, ev);
    if (se.etape.type === 'montee') achatSuivant(st, se, ev);
  } else descendre(st, se, se.r, dt, vz, ev);
  return ev;
}

/** Rentrer tout de suite, aux flambeaux, depuis là où on est. */
export function rentrer(st: Station, se: Seance): void {
  if (se.etape.type === 'flambeaux' || se.finie) return;
  const e = nouvelleDescente(st, se, Math.max(se.etape.z, Z_BAS + 260), true);
  if (se.etape.type === 'descente') {
    // On garde la piste et on repart comme si on y était déjà
    e.piste = se.etape.piste;
    e.depart = e.z + 400;
  }
  se.etape = e;
}

/** Démo : passe à la suite. */
export function passer(se: Seance): void {
  const e = se.etape;
  if (e.type === 'montee') {
    e.t = Math.max(e.t, e.duree - 8.5);
    return;
  }
  const z = e.z > Z_TREMPLIN + 560 ? Z_TREMPLIN + 560 : Math.min(e.z, Z_BAS + 90);
  if (e.course && !e.course.finie) {
    e.course.valide = false;
    for (const a of e.course.rivaux) a.z = Math.max(50, a.z - (e.z - z));
  }
  e.z = z;
}
