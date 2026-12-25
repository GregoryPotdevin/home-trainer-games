/**
 * Cœur du jeu : monde, progression, sauvegarde. Aucun rendu ni accès au navigateur ici, tout se teste avec Node.
 */
export type Croissance = number[];
export type Amelioration = 'pompe' | 'canaux' | 'graines' | 'sol' | 'faune';
export type Essence = 'auto' | 'palmeraie' | 'savane' | 'verger' | 'bosquet' | 'cedraie' | 'jacarandas';
export type Qualite = 'auto' | 'basse' | 'moyenne' | 'haute';

export interface ZoneDef {
  nom: string;
  x: number;
  z: number;
  /** Rayon du lieu */
  r: number;
  cout: number;
}
export interface RegionDef {
  nom: string;
  txt: string;
  type: string;
  sable: number[];
  ombre: number[];
  roche: number[];
  n: number;
  seed: number;
  zones: ZoneDef[];
}
export interface Monde {
  def: RegionDef;
  pond: { x: number; z: number };
  canaux: number[][][];
  riv(z: number): number;
  rivD(x: number, z: number): number;
  canal(x: number, z: number): [number, number, number];
  sol(x: number, z: number, d?: number): number;
  dz(i: number, x: number, z: number): number;
  vieAt(D: ArrayLike<number>, g: Croissance): number;
  stats(g: Croissance): { vie: number; zones: number[]; parts: number[] };
}
export interface Espece {
  id: string;
  nom: string;
  vie: number;
  niv: number;
  milieu: 'insecte' | 'sol' | 'vol' | 'eau';
  txt: string;
}
export interface Plantation {
  g: number;
  e: Essence;
  n: number;
}
export interface Region {
  eau: number[];
  plan: Plantation[][];
  snaps: Croissance[];
  finie: number;
}
export interface Options {
  volume: number;
  musique: number;
  hud: number;
  relief: number;
  eco: number;
  qualite: Qualite;
  duree: number;
}
export interface Etat {
  v: 1;
  ftp: number;
  region: number;
  regions: Region[];
  graines: number;
  ups: Record<Amelioration, number>;
  auto: { eau: number; ups: number; voyage: number };
  focus: number;
  especes: Record<string, number>;
  reserve: number;
  tot: { kj: number; sec: number; n: number };
  seances: { d: number; sec: number; kj: number; av: number; ap: number; r: number }[];
  vu: number;
  opts: Options;
}
export interface Cliche {
  r: number;
  g: Croissance;
}
export interface Seance {
  t: number;
  kj: number;
  litres: number;
  duree: number;
  /** Graine de l'itinéraire (voir relief.ts) */
  route: number;
  brise: number;
  /** Puissance récente, en % de FTP, pour mesurer la régularité */
  pui: number[];
  accu: number;
  arret: number;
  pause: boolean;
  parti: boolean;
  finie: boolean;
  close: boolean;
  vague: number;
  v1: boolean;
  snapT: number;
  snaps: Cliche[];
  g0: Croissance;
  vie0: number;
  palier: number;
  dernEsp: number;
  soir: number;
  soirDe: number;
  soirA: number;
  soirDuree: number;
  nouv: { especes: string[]; ups: [Amelioration, number][]; stades: [string, number][] };
  stades: number[] | null;
  attenteVoyage: number;
  mult: number;
}
export type Evenement =
  | { k: 'depart' | 'reprise' | 'pause' | 'fin' }
  | { k: 'brise' | 'semis' | 'region' | 'voyage'; txt: string }
  | { k: 'palier'; txt: string; min: number; graines: number }
  | { k: 'up'; id: Amelioration; niv: number; txt: string }
  | { k: 'vague'; zone: number; vie: number; txt: string; stade?: number; espece?: string };

export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
  lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  x = clamp((x - a) / (b - a));
  return x * x * (3 - 2 * x);
};
export function rng(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash2(x: number, y: number, s: number) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x: number, y: number, s = 0) {
  const i = Math.floor(x),
    j = Math.floor(y);
  let u = x - i,
    v = y - j;
  u = u * u * u * (u * (u * 6 - 15) + 10);
  v = v * v * v * (v * (v * 6 - 15) + 10);
  const a = hash2(i, j, s),
    b = hash2(i + 1, j, s),
    c = hash2(i, j + 1, s),
    d = hash2(i + 1, j + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x: number, y: number, s: number, o = 4) {
  let f = 0,
    a = 0.5;
  for (let i = 0; i < o; i++) {
    f += a * noise(x, y, s + i);
    x = x * 2.03 + 17.1;
    y = y * 2.03 - 9.7;
    a *= 0.5;
  }
  return f;
}

/* ---------- RÉGLAGES D'ÉQUILIBRAGE : tout ce qui règle le rythme est ici ---------- */
export const REGLAGES = {
  ftpDefaut: 200,
  exposant: 0.62, // croissance = (eau/coût)^exposant : départ rapide, fin douce
  largeurVie: 0.9, // largeur du dégradé sable → forêt autour de chaque point d'eau
  coutRegions: [4400, 8200, 13000, 19000],
  coutSuivantes: 5000,
  vaguePeriode: 75, // secondes d'effort entre deux vagues de vie
  endurance: (min: number) => 1 + Math.min(1, min / 80), // ×1 au départ, ×1,5 à 40 min, ×2 à 80 min
  brise: 0.15, // bonus maximal d'un effort régulier
  grainesParMin: 1.1,
  coutUpgrades: [12, 30, 60, 105, 165, 240],
  pauseApres: 3, // secondes sans pédaler avant la pause paisible
  finAuto: 600, // secondes de pause avant de clore la séance toute seule
};

export const ESSENCES: Record<Essence, { nom: string; niv: number; txt: string }> = {
  auto: { nom: 'Au gré du vent', txt: 'Un mélange naturel, choisi par la nature', niv: 0 },
  palmeraie: { nom: 'Palmeraie', txt: 'Palmiers dattiers et lauriers-roses', niv: 0 },
  savane: { nom: 'Savane', txt: 'Acacias parasols et herbes hautes', niv: 1 },
  verger: { nom: 'Verger', txt: 'Oliviers et figuiers à l’ombre douce', niv: 3 },
  bosquet: { nom: 'Bosquet', txt: 'Cyprès et arbres ronds, en rangs serrés', niv: 4 },
  cedraie: { nom: 'Cédraie', txt: 'Grands cèdres à étages', niv: 5 },
  jacarandas: { nom: 'Jacarandas', txt: 'Des nuages de fleurs mauves', niv: 6 },
};
export const UPS: Record<Amelioration, { nom: string; txt: string; niv: string[] }> = {
  pompe: {
    nom: 'Pompe',
    txt: 'La noria grandit : +10 % d’eau par tour de roue',
    niv: [
      'Une petite noria',
      'Des godets de terre cuite',
      'Une grande roue',
      'Une seconde noria',
      'Trois norias',
      'La source chante',
      'Le grand débit',
    ],
  },
  canaux: {
    nom: 'Canaux',
    txt: 'Un nouveau lieu à irriguer à chaque niveau',
    niv: [
      'La source seule',
      'Deux lieux irrigués',
      'Trois lieux irrigués',
      'Quatre lieux irrigués',
      'Cinq lieux irrigués',
      'Six lieux irrigués',
      'Canaux ombragés',
    ],
  },
  graines: {
    nom: 'Graines',
    txt: 'De nouvelles plantes et de nouvelles essences',
    niv: [
      'Herbes, palmiers, tamaris',
      'Acacias',
      'Prairies fleuries',
      'Oliviers et figuiers',
      'Cyprès et arbres ronds',
      'Cèdres',
      'Jacarandas',
    ],
  },
  sol: {
    nom: 'Sol',
    txt: 'Une terre plus riche : +8 % de croissance, arbres plus hauts',
    niv: [
      'Du sable',
      'Un peu de limon',
      'Du compost',
      'Une terre brune',
      'Un humus frais',
      'Une terre noire',
      'Un sol vivant',
    ],
  },
  faune: {
    nom: 'Faune',
    txt: 'Des refuges pour des visiteurs plus nombreux',
    niv: [
      'Quelques curieux',
      'Hôtels à insectes',
      'Nichoirs',
      'Points d’eau calmes',
      'Terriers',
      'Clairières',
      'Grands passages',
    ],
  },
};
/* vie = somme de vie sur toutes les régions (1 = une région entièrement reverdie) */
const LISTE_FAUNE: [string, string, Espece['milieu'], number, number, string][] = [
  ['libellule', 'Libellule', 'insecte', 0.008, 0, 'Elle patrouille au-dessus de la première eau.'],
  ['papillon', 'Belle-dame', 'insecte', 0.03, 0, 'Grande voyageuse, elle traverse le Sahara au printemps.'],
  ['gerboise', 'Gerboise', 'sol', 0.06, 0, 'Elle bondit dans les herbes à la fraîche.'],
  ['hirondelle', 'Hirondelles', 'vol', 0.1, 0, 'Elles boivent en vol, sans jamais se poser.'],
  ['fennec', 'Fennec', 'sol', 0.16, 1, 'Ses grandes oreilles le rafraîchissent.'],
  ['abeille', 'Abeilles', 'insecte', 0.23, 1, 'Une prairie fleurie, et la ruche s’installe.'],
  ['huppe', 'Huppe fasciée', 'sol', 0.31, 1, 'Elle fouille la terre souple de son long bec.'],
  ['aigrette', 'Aigrette', 'eau', 0.4, 1, 'Immobile dans l’eau peu profonde.'],
  ['tortue', 'Tortue sillonnée', 'sol', 0.5, 2, 'Lente, sûre d’elle, elle peut vivre plus de cent ans.'],
  ['lievre', 'Lièvre du désert', 'sol', 0.62, 2, 'Il se repose à l’ombre des touffes.'],
  ['cigogne', 'Cigognes', 'vol', 0.75, 2, 'Elles planent sur les courants chauds.'],
  ['gazelle', 'Gazelles dorcas', 'sol', 0.9, 2, 'La harde vient quand l’herbe tient toute l’année.'],
  ['flamant', 'Flamants roses', 'eau', 1.08, 3, 'Ils colorent les eaux calmes.'],
  ['dromadaire', 'Dromadaires', 'sol', 1.28, 3, 'Ils passent, boivent longuement, et reviennent.'],
  ['ane', 'Âne sauvage', 'sol', 1.5, 3, 'Il connaît tous les points d’eau.'],
  ['oryx', 'Oryx algazelle', 'sol', 1.74, 4, 'Disparu du désert, réintroduit au Tchad depuis 2016.'],
  ['faucon', 'Faucon pèlerin', 'vol', 2.0, 4, 'Un cercle très haut, puis plus rien.'],
  ['mouflon', 'Mouflon à manchettes', 'sol', 2.27, 4, 'Il descend des rochers au crépuscule.'],
  ['addax', 'Addax', 'sol', 2.55, 5, 'L’antilope blanche des sables.'],
  ['autruche', 'Autruches', 'sol', 2.85, 5, 'Elles courent pour le plaisir, semble-t-il.'],
  ['girafe', 'Girafes', 'sol', 3.2, 5, 'Il fallait des arbres assez hauts.'],
  ['elephant', 'Éléphants', 'sol', 3.65, 6, 'Ils reviennent là où la forêt se souvient d’eux.'],
];
export const FAUNE: Espece[] = LISTE_FAUNE.map(([id, nom, milieu, vie, niv, txt]) => ({ id, nom, milieu, vie, niv, txt }));

export const NOMS_ZONES = [
  [
    'La Source',
    'Le Jardin d’Aval',
    'La Combe aux Dattes',
    'La Plaine Claire',
    'Les Hautes Rives',
    'Le Bout du Vent',
  ],
  [
    'La Gueule du Canyon',
    'Les Terrasses Rouges',
    'L’Ombre Longue',
    'La Faille Douce',
    'Le Cirque',
    'Les Aiguilles',
  ],
  ['L’Œil du Lac', 'La Rive Blanche', 'Les Miroirs', 'L’Île Plate', 'Les Roselières', 'Le Rivage Perdu'],
  [
    'Le Puits Profond',
    'La Mer de Dunes',
    'Le Creux du Géant',
    'La Crête Dorée',
    'Le Grand Repos',
    'La Dernière Dune',
  ],
];
export const REGIONS = [
  {
    nom: 'La Vallée Endormie',
    txt: 'Des dunes blondes autour d’un oued oublié.',
    type: 'dunes',
    sable: [0.93, 0.7, 0.45],
    ombre: [0.8, 0.52, 0.32],
    roche: [0.62, 0.4, 0.28],
  },
  {
    nom: 'Le Canyon Rouge',
    txt: 'Des falaises cuivrées qui gardent la fraîcheur.',
    type: 'canyon',
    sable: [0.88, 0.52, 0.33],
    ombre: [0.7, 0.36, 0.24],
    roche: [0.66, 0.3, 0.2],
  },
  {
    nom: 'Le Lac de Sel',
    txt: 'Une plaine blanche où l’eau revient en miroir.',
    type: 'sel',
    sable: [0.94, 0.87, 0.78],
    ombre: [0.8, 0.7, 0.62],
    roche: [0.66, 0.56, 0.52],
  },
  {
    nom: 'Les Grandes Dunes',
    txt: 'Le cœur du désert, là où tout semblait impossible.',
    type: 'hautes',
    sable: [0.95, 0.63, 0.36],
    ombre: [0.79, 0.43, 0.25],
    roche: [0.55, 0.34, 0.26],
  },
];
export function regionDef(n: number): RegionDef {
  const base = REGIONS[n % 4],
    seed = 1000 + n * 77;
  let d: Omit<RegionDef, 'n' | 'seed' | 'zones'> & { cout: number; zonesNoms: string[] };
  if (n < 4) d = { ...base, cout: REGLAGES.coutRegions[n], zonesNoms: NOMS_ZONES[n] };
  else {
    const r = rng(seed),
      A = ['La Vallée', 'Le Plateau', 'La Plaine', 'Le Bassin', 'Le Pays'],
      B = [
        'des Matins',
        'du Silence',
        'des Caravanes',
        'du Vent d’Est',
        'des Étoiles',
        'de l’Ambre',
        'des Mirages',
        'du Retour',
      ];
    const j = (k: 'sable' | 'ombre') => base[k].map((c) => clamp(c + (r() - 0.5) * 0.07));
    d = {
      ...base,
      nom: A[(r() * A.length) | 0] + ' ' + B[(n * 3) % B.length],
      txt: 'Plus loin encore, un autre désert à réveiller.',
      sable: j('sable'),
      ombre: j('ombre'),
      cout: REGLAGES.coutRegions[3] + REGLAGES.coutSuivantes * (n - 3),
      zonesNoms: NOMS_ZONES[n % 4],
    };
  }
  const r = rng(seed + 5),
    rot = r() * 6.28,
    poids = [0.13, 0.15, 0.16, 0.17, 0.19, 0.2];
  const zones = [0, 1, 2, 3, 4, 5].map((i) => {
    const a = rot + [0, 0, 2.51, 5.03, 1.26, 3.77][i] + (r() - 0.5) * 0.3,
      R = i ? [0, 56, 60, 66, 70, 74][i] : 0;
    return {
      nom: d.zonesNoms[i],
      x: Math.cos(a) * R,
      z: Math.sin(a) * R,
      r: i ? 46 : 44,
      cout: d.cout * poids[i],
    };
  });
  return { ...d, n, seed, zones };
}

/* ---------- Le monde d'une région ---------- */
export const MAP = 150; // demi-largeur de la carte vivante
export function makeWorld(n: number): Monde {
  const R = regionDef(n),
    s = R.seed,
    ph = (s % 100) / 16,
    T = R.type;
  const riv0 = (z: number) => 17 * Math.sin(z * 0.023 + ph) + 7 * Math.sin(z * 0.061 + ph * 2.3),
    off = -9 - riv0(0);
  const riv = (z: number) => riv0(z) + off * Math.exp((-z * z) / 9000);
  const pond = { x: riv(0), z: 0 };
  const canaux = R.zones.slice(1).map((z, i) => {
    const P = [],
      r = rng(s + i * 9),
      L = Math.hypot(z.x - pond.x, z.z),
      nx = -z.z / L,
      nz = (z.x - pond.x) / L,
      b = (r() - 0.5) * 26;
    for (let k = 0; k <= 30; k++) {
      const t = k / 30,
        w = Math.sin(t * Math.PI) * b + Math.sin(t * 9.4) * 2.2 * t;
      P.push([lerp(pond.x, z.x, t) + nx * w, lerp(pond.z, z.z, t) + nz * w]);
    }
    return P;
  });
  function canal(x: number, z: number): [number, number, number] {
    let best = 1e9,
      bi = 0,
      bt = 0;
    for (let i = 0; i < 5; i++) {
      const P = canaux[i];
      for (let k = 0; k < 30; k++) {
        const a = P[k],
          b = P[k + 1],
          dx = b[0] - a[0],
          dz = b[1] - a[1],
          t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)),
          ex = a[0] + dx * t - x,
          ez = a[1] + dz * t - z,
          d = ex * ex + ez * ez;
        if (d < best) {
          best = d;
          bi = i;
          bt = (k + t) / 30;
        }
      }
    }
    return [Math.sqrt(best), bi, bt];
  }
  const rivD = (x: number, z: number) => Math.abs(x - riv(z)) * 0.92;
  function dune(x: number, z: number) {
    // crêtes asymétriques, courbées par le vent
    const w = fbm(x * 0.012, z * 0.012, s + 3, 3) * 46,
      u = (x * 0.8 + z * 0.35 + w) * 0.0235,
      f = u - Math.floor(u),
      a = f < 0.68 ? f / 0.68 : (1 - f) / 0.32,
      m = noise(x * 0.011 + 5, z * 0.011, s + 8);
    const u2 = (x * 0.45 - z * 0.9 + w * 1.4) * 0.041,
      f2 = u2 - Math.floor(u2),
      b = f2 < 0.6 ? f2 / 0.6 : (1 - f2) / 0.4;
    return Math.pow(a * a * (3 - 2 * a), 0.9) * (0.35 + m) * 1 + b * b * (3 - 2 * b) * 0.28 * (1 - m);
  }
  const amp = { dunes: 8.5, canyon: 4, sel: 2.2, hautes: 13 }[T] ?? 8.5;
  const terr = (v: number, k: number) => {
    const q = v * k,
      i = Math.floor(q),
      f = q - i;
    return (i + smooth(0.55, 0.95, f)) / k;
  };
  function sol(x: number, z: number, cd?: number) {
    const d0 = Math.hypot(x, z),
      rd = rivD(x, z),
      dp = Math.hypot(x - pond.x, z - pond.z);
    let calme = smooth(5, 42, rd);
    if (cd !== undefined) calme *= lerp(0.35, 1, smooth(3, 24, cd));
    for (let i = 0; i < 6; i++) {
      const q = R.zones[i];
      calme *= lerp(0.5, 1, smooth(8, 34, Math.hypot(x - q.x, z - q.z)));
    }
    let h = 0.9 + fbm(x * 0.03, z * 0.03, s + 1, 3) * 1.4 + dune(x, z) * amp * calme;
    const loin = smooth(110, 330, d0);
    if (T === 'canyon') {
      const m = fbm(x * 0.0085 + 3, z * 0.0085, s + 20, 4),
        k = smooth(64, 120, Math.min(d0, rd * 1.6 + 30)),
        e = terr(smooth(0.44, 0.72, m), 5);
      h += e * k * lerp(20, 64, loin) + k * loin * 8;
    } else if (T === 'sel') {
      h = lerp(h, 1 + fbm(x * 0.05, z * 0.05, s, 2) * 0.5, smooth(150, 30, d0) * 0.45);
      const m = fbm(x * 0.004, z * 0.004, s + 20, 4);
      h += loin * smooth(0.42, 0.8, m) * 110 * smooth(260, 900, d0);
    } else {
      h += loin * dune(x * 0.42 + 90, z * 0.42) * (T === 'hautes' ? 46 : 30);
      const m = fbm(x * 0.0035 + 7, z * 0.0035, s + 20, 4);
      h += smooth(420, 1100, d0) * smooth(0.38, 0.75, m) * (T === 'hautes' ? 150 : 120);
    }
    const w = T === 'sel' ? 11 : 6.6,
      lp = T === 'sel' ? 21 : 12.5,
      prof = 2.7 + noise(z * 0.05, 3, s) * 0.7;
    h = lerp(h, Math.min(h, 1.1), Math.exp(-(rd * rd) / (w * w * 4.5)));
    h -= prof * Math.exp(-(rd * rd) / (w * w)) * smooth(700, 300, Math.abs(z));
    h = Math.min(h, lerp(-4.1, h, smooth(lp * 0.25, lp * 1.45, dp + noise(x * 0.12, z * 0.12, s) * 3)));
    if (cd !== undefined) h -= 0.45 * Math.exp((-cd * cd) / 1.6) * smooth(5, 14, dp);
    if (rd > w * 2.6 && dp > lp * 1.6) h = Math.max(h, 0.25);
    return h;
  }
  /* distance normalisée à chaque lieu, ondulée par du bruit */
  const dz = (i: number, x: number, z: number) => {
    const q = R.zones[i],
      d = Math.hypot(x - q.x, z - q.z) / q.r;
    return Math.max(
      0,
      d * (1 + (fbm(x * 0.045, z * 0.045, s + 40 + i, 3) - 0.45) * 0.75 * smooth(0.1, 0.5, d)),
    );
  };
  /* champ grossier pour les statistiques */
  const G = 60,
    cells: { D: number[]; b: number }[] = [];
  for (let j = 0; j < G; j++)
    for (let i = 0; i < G; i++) {
      const x = ((i + 0.5) / G) * 2 * MAP - MAP,
        z = ((j + 0.5) / G) * 2 * MAP - MAP,
        D = [0, 1, 2, 3, 4, 5].map((k) => dz(k, x, z));
      let b = 0;
      for (let k = 1; k < 6; k++) if (D[k] < D[b]) b = k;
      if (D[b] <= 1) cells.push({ D, b });
    }
  const W = REGLAGES.largeurVie;
  const vieAt = (D: ArrayLike<number>, g: Croissance) => {
    let m = 0;
    for (let k = 0; k < 6; k++)
      if (g[k] > 0) {
        const v = (g[k] * (1 + W) - D[k]) / W;
        if (v > m) m = v;
      }
    return m > 1 ? 1 : m;
  };
  function stats(g: Croissance) {
    const sum = [0, 0, 0, 0, 0, 0],
      cnt = [0, 0, 0, 0, 0, 0],
      st = [0, 0, 0, 0];
    let t = 0;
    for (const c of cells) {
      const v = vieAt(c.D, g);
      t += v;
      sum[c.b] += v;
      cnt[c.b]++;
      st[v < 0.06 ? 0 : v < 0.34 ? 1 : v < 0.7 ? 2 : 3]++;
    }
    return {
      vie: t / cells.length,
      zones: sum.map((v, i) => v / cnt[i]),
      parts: st.map((v) => v / cells.length),
    };
  }
  return { def: R, riv, rivD, pond, canaux, canal, sol, dz, vieAt, stats };
}

export const STADES = ['Sable', 'Oasis', 'Prairie', 'Forêt'];
export const stade = (v: number) => (v < 0.05 ? 0 : v < 0.34 ? 1 : v < 0.7 ? 2 : 3);

/* ---------- Sauvegarde ---------- */
export const newRegion = (): Region => ({
  eau: [0, 0, 0, 0, 0, 0],
  plan: [0, 1, 2, 3, 4, 5].map(() => [{ g: 0, e: 'auto', n: 0 }]),
  snaps: [[0, 0, 0, 0, 0, 0]],
  finie: 0,
});
export function newState(): Etat {
  return {
    v: 1,
    ftp: REGLAGES.ftpDefaut,
    region: 0,
    regions: [newRegion()],
    graines: 0,
    ups: { pompe: 0, canaux: 0, graines: 0, sol: 0, faune: 0 },
    auto: { eau: 1, ups: 1, voyage: 1 },
    focus: 0,
    especes: {},
    reserve: 0,
    tot: { kj: 0, sec: 0, n: 0 },
    seances: [],
    vu: 0,
    opts: { volume: 0.7, musique: 1, hud: 1, relief: 1, eco: 0, qualite: 'auto', duree: 0 },
  };
}
export function migrate(o: any): Etat {
  const d = newState();
  if (!o || typeof o !== 'object' || o.v !== 1 || !Array.isArray(o.regions) || !o.regions.length)
    throw Error('Sauvegarde non reconnue');
  const num = (x: any, def: number, a = 0, b = 1e9) => (Number.isFinite(+x) ? clamp(+x, a, b) : def);
  d.ftp = num(o.ftp, 200, 60, 600);
  d.regions = o.regions.slice(0, 200).map((r: any) => {
    const q = newRegion();
    for (let i = 0; i < 6; i++) q.eau[i] = num(r.eau?.[i], 0);
    if (Array.isArray(r.plan))
      q.plan = q.plan.map((p, i) =>
        Array.isArray(r.plan[i]) && r.plan[i].length
          ? r.plan[i]
              .slice(0, 60)
              .map((e: any) => ({
                g: num(e.g, 0, 0, 2),
                e: ESSENCES[e.e as Essence] ? e.e : 'auto',
                n: num(e.n, 0, 0, 6) | 0,
              }))
          : p,
      );
    if (Array.isArray(r.snaps))
      q.snaps = r.snaps.slice(-400).map((a: any) => q.eau.map((_, i) => num(a?.[i], 0, 0, 1)));
    q.finie = num(r.finie, 0, 0, 1e14);
    return q;
  });
  d.region = num(o.region, 0, 0, d.regions.length - 1) | 0;
  d.graines = num(o.graines, 0);
  for (const k of Object.keys(d.ups) as Amelioration[]) d.ups[k] = num(o.ups?.[k], 0, 0, 6) | 0;
  for (const k of Object.keys(d.auto) as (keyof Etat['auto'])[]) d.auto[k] = o.auto?.[k] === undefined ? 1 : +!!o.auto[k];
  d.focus = num(o.focus, 0, 0, 5) | 0;
  for (const f of FAUNE) if (o.especes?.[f.id]) d.especes[f.id] = num(o.especes[f.id], 0, 0, 1e14);
  d.reserve = num(o.reserve, 0);
  for (const k of Object.keys(d.tot) as (keyof Etat['tot'])[]) d.tot[k] = num(o.tot?.[k], 0);
  if (Array.isArray(o.seances))
    d.seances = o.seances
      .slice(-300)
      .map((x: any) => ({
        d: num(x.d, 0, 0, 1e14),
        sec: num(x.sec, 0),
        kj: num(x.kj, 0),
        av: num(x.av, 0, 0, 1),
        ap: num(x.ap, 0, 0, 1),
        r: num(x.r, 0, 0, 199) | 0,
      }));
  d.vu = num(o.vu, 0, 0, 1e14);
  const p = o.opts || {};
  d.opts = {
    volume: num(p.volume, 0.7, 0, 1),
    musique: p.musique === undefined ? 1 : +!!p.musique,
    hud: num(p.hud, 1, 0, 2) | 0,
    relief: num(p.relief, 1, 0, 2) | 0,
    eco: +!!p.eco,
    qualite: ['auto', 'basse', 'moyenne', 'haute'].includes(p.qualite) ? p.qualite : 'auto',
    duree: num(p.duree, 0, 0, 300) | 0,
  };
  return d;
}

/* ---------- Lumière du jour et météo selon le temps de séance ---------- */
/* phase : 0 première lueur · .12 lever · .5 midi · .8 heure dorée · .9 coucher · 1 crépuscule · 1.1 nuit */
export function piecewise(P: number[][], x: number) {
  for (let i = 1; i < P.length; i++)
    if (x <= P[i][0]) return lerp(P[i - 1][1], P[i][1], (x - P[i - 1][0]) / (P[i][0] - P[i - 1][0]));
  return P[P.length - 1][1];
}
export function phaseJour(se: Seance) {
  const m = se.t / 60;
  if (se.soir >= 0) return lerp(se.soirDe, se.soirA, smooth(0, se.soirDuree, se.soir));
  if (se.duree) {
    const T = se.duree,
      A = clamp(T * 0.16, 3, 9),
      B = clamp(T * 0.16, 3, 8);
    return m <= T
      ? piecewise(
          [
            [0, 0.035],
            [A, 0.2],
            [T - B, 0.79],
            [T, 1],
          ],
          m,
        )
      : piecewise(
          [
            [0, 1],
            [12, 1.1],
            [30, 1.1],
          ],
          m - T,
        );
  }
  return piecewise(
    [
      [0, 0.035],
      [8, 0.2],
      [70, 0.77],
      [88, 1],
      [96, 1.1],
      [112, 1.1],
      [120, 1.2],
      [190, 1.77],
      [208, 2],
    ],
    m % 208,
  );
}
export const PLUIES = [
  [30, 33],
  [44, 48],
  [60, 66],
  [77, 82],
  [118, 124],
  [131, 138],
  [150, 157],
  [170, 178],
];
export function meteo(m: number) {
  let nuages = 0.18 * smooth(8, 16, m),
    pluie = 0,
    arc = 0,
    brume =
      smooth(0, 2, m) * (1 - smooth(5, 13, m)) * 0.8 + 0.35 * smooth(9, 11, m) * (1 - smooth(13, 17, m));
  nuages = Math.max(nuages, 0.45 * smooth(18, 22, m) * (1 - smooth(24, 28, m)));
  for (const [a, b] of PLUIES) {
    pluie = Math.max(pluie, smooth(a, a + 0.6, m) * (1 - smooth(b - 0.6, b, m)));
    nuages = Math.max(nuages, 0.8 * smooth(a - 3.5, a, m) * (1 - smooth(b, b + 3, m)));
    if (a > 40) arc = Math.max(arc, smooth(b - 1.2, b, m) * (1 - smooth(b + 2.5, b + 4, m)));
  }
  return { nuages, pluie, arc, brume };
}

/* ---------- Séance ---------- */
export const PALIERS: [number, string, number][] = [
  [10, 'La brume se lève. Le sol commence à retenir l’eau.', 5],
  [20, 'Les premiers nuages passent sur la vallée.', 7],
  [30, 'Il pleut. La première pluie de la séance.', 10],
  [45, 'La pluie revient, un arc-en-ciel la suivra.', 12],
  [60, 'La grande pluie. Une heure d’effort, et le désert boit.', 18],
  [75, 'La terre est souple, tout pousse plus vite.', 16],
  [90, 'La nuit vient doucement. Regarde les étoiles.', 22],
  [120, 'Deux heures. Un nouveau jour se lève.', 30],
  [150, 'La vallée entière respire avec toi.', 30],
  [180, 'Trois heures. Le désert te connaît.', 40],
];
export function newSession(st: Etat, duree = 0): Seance {
  return {
    t: 0,
    kj: 0,
    litres: 0,
    duree,
    route: st.tot.n + 1,
    brise: 0,
    pui: [],
    arret: 0,
    pause: true,
    parti: false,
    finie: false,
    close: false,
    v1: false,
    accu: 0,
    stades: null,
    mult: 1,
    vague: 0,
    snapT: 0,
    snaps: [{ r: st.region, g: growth(st) }],
    g0: growth(st),
    vie0: 0,
    palier: 0,
    dernEsp: -999,
    soir: -1,
    soirDe: 0,
    soirA: 1,
    soirDuree: 300,
    nouv: { especes: [], ups: [], stades: [] },
    attenteVoyage: 0,
  };
}
export const growthOf = (reg: Region, n: number): Croissance => {
  const d = regionDef(n);
  return reg.eau.map((w, i) => Math.pow(clamp(w / d.zones[i].cout), REGLAGES.exposant));
};
export const growth = (st: Etat) => growthOf(st.regions[st.region], st.region);
export const lieuxOuverts = (st: Etat) => Math.min(6, 1 + st.ups.canaux);
const _worlds = new Map<number, Monde>();
export function world(n: number): Monde {
  let w = _worlds.get(n);
  if (!w) {
    w = makeWorld(n);
    _worlds.set(n, w);
  }
  return w;
}
export function vieTotale(st: Etat) {
  let t = 0;
  st.regions.forEach((r, i) => (t += r.finie ? 1 : world(i).stats(growthOf(r, i)).vie));
  return t;
}
/* Quatre régions = 100 % du désert. Au-delà, le compteur continue. */
export const pctDesert = (st: Etat) => vieTotale(st) / 4;
export const pleine = (st: Etat, i: number) => st.regions[st.region].eau[i] >= regionDef(st.region).zones[i].cout;
export function cible(st: Etat) {
  // où va l'eau
  const n = lieuxOuverts(st);
  if (!st.auto.eau && st.focus < n && !pleine(st, st.focus)) return st.focus;
  const g = growth(st);
  let b = -1,
    bv = 9;
  for (let i = 0; i < n; i++)
    if (!pleine(st, i)) {
      const v = g[i] + (i ? 0 : -0.12) + i * 0.015;
      if (v < bv) {
        bv = v;
        b = i;
      }
    }
  if (b < 0) for (let i = n; i < 6; i++) if (!pleine(st, i)) return i; // infiltration : l'eau trouve toujours son chemin
  return b;
}
export function verser(st: Etat, q: number) {
  let k = 0;
  while (q > 1e-9 && k++ < 8) {
    const i = cible(st);
    if (i < 0) {
      st.reserve += q;
      return;
    }
    const z = regionDef(st.region).zones[i],
      r = st.regions[st.region],
      p = Math.min(q, z.cout - r.eau[i]);
    r.eau[i] += p;
    q -= p;
    if (z.cout - r.eau[i] < 1e-6) r.eau[i] = z.cout;
  }
}
export function acheter(st: Etat, k: Amelioration) {
  const n = st.ups[k];
  if (n >= 6) return false;
  const c = REGLAGES.coutUpgrades[n];
  if (st.graines < c) return false;
  st.graines -= c;
  st.ups[k]++;
  if (k === 'graines') noterPlan(st);
  return true;
}
export function noterPlan(st: Etat, zone = -1, ess: Essence = 'auto') {
  const r = st.regions[st.region],
    g = growth(st);
  for (let i = 0; i < 6; i++) {
    const P = r.plan[i],
      L = P[P.length - 1],
      e = i === zone ? ess : L.e,
      n = st.ups.graines;
    if (e === L.e && n === L.n) continue;
    if (L.g >= g[i] - 1e-4) {
      L.e = e;
      L.n = n;
    } else P.push({ g: g[i], e, n });
  }
}
export function choixAuto(st: Etat): Amelioration | undefined {
  const o = (Object.keys(UPS) as Amelioration[]).filter((k) => st.ups[k] < 6),
    g = growth(st),
    n = lieuxOuverts(st);
  let moy = 0;
  for (let i = 0; i < n; i++) moy += g[i] / n;
  o.sort(
    (a, b) =>
      st.ups[a] -
      (a === 'canaux' && moy > 0.45 ? 1.5 : 0) -
      (a === 'graines' ? 0.3 : 0) -
      (a === 'pompe' ? 0.2 : 0) -
      (st.ups[b] -
        (b === 'canaux' && moy > 0.45 ? 1.5 : 0) -
        (b === 'graines' ? 0.3 : 0) -
        (b === 'pompe' ? 0.2 : 0)),
  );
  return o[0];
}
export const zoneEnd = (st: Etat) => st.regions[st.region].eau.every((_, i) => pleine(st, i));
export function voyager(st: Etat, n: number) {
  while (st.regions.length <= n) st.regions.push(newRegion());
  st.region = n;
  st.focus = 0;
  noterPlan(st);
  if (st.reserve > 0) {
    const q = st.reserve;
    st.reserve = 0;
    verser(st, q);
  }
}
export const ecart = (a: number[]) => {
  if (a.length < 8) return 99;
  let m = 0;
  for (const v of a) m += v;
  m /= a.length;
  let s = 0;
  for (const v of a) s += (v - m) ** 2;
  return Math.sqrt(s / a.length);
};

/* Avance d'un pas (dt ≤ 1 s conseillé). Renvoie la liste des évènements. */
export function step(st: Etat, se: Seance, W: number, dt: number): Evenement[] {
  const ev: Evenement[] = [],
    actif = W > 12;
  if (se.soir >= 0) se.soir += dt;
  if (!actif) {
    se.arret += dt;
    se.brise = Math.max(0, se.brise - dt / 40);
    if (!se.pause && se.arret >= REGLAGES.pauseApres) {
      se.pause = true;
      ev.push({ k: 'pause' });
    }
    if (se.parti && se.arret >= REGLAGES.finAuto && !se.finie) {
      se.finie = true;
      ev.push({ k: 'fin' });
    }
    return ev;
  }
  if (se.pause) {
    se.pause = false;
    ev.push({ k: se.parti ? 'reprise' : 'depart' });
    se.parti = true;
  }
  se.arret = 0;
  se.t += dt;
  const m = se.t / 60,
    kj = (Math.max(0, W) * dt) / 1000;
  /* régularité de l'effort */
  se.accu += dt;
  if (se.accu >= 1) {
    se.accu = 0;
    se.pui.push((W / st.ftp) * 100);
    if (se.pui.length > 22) se.pui.shift();
  }
  const reg = W > st.ftp * 0.25 && ecart(se.pui) < 7;
  const b0 = se.brise;
  se.brise = clamp(se.brise + (reg ? dt / 75 : -dt / 45));
  if (b0 < 0.6 && se.brise >= 0.6)
    ev.push({ k: 'brise', txt: 'Effort régulier : la brise disperse les graines.' });
  /* eau et croissance */
  const mt = meteo(m),
    pompe = 1 + 0.1 * st.ups.pompe,
    litres = kj * pompe;
  se.kj += kj;
  se.litres += litres;
  st.tot.kj += kj;
  st.tot.sec += dt;
  se.mult = REGLAGES.endurance(m) * (1 + REGLAGES.brise * se.brise) * (1 + 0.25 * mt.pluie);
  const nEsp = Object.keys(st.especes).length;
  let q =
    litres * (REGLAGES.ftpDefaut / st.ftp) * (1 + 0.08 * st.ups.sol) * (1 + 0.01 * nEsp) * se.mult;
  if (st.reserve > 0 && !zoneEnd(st)) {
    const p = Math.min(st.reserve, q * 0.5);
    st.reserve -= p;
    q += p;
  }
  verser(st, q);
  st.graines += (dt / 60) * REGLAGES.grainesParMin * (1 + 0.5 * se.brise) * (1 + 0.1 * mt.pluie);
  /* paliers d'endurance */
  if (se.palier < PALIERS.length && m >= PALIERS[se.palier][0]) {
    const p = PALIERS[se.palier++];
    st.graines += p[2];
    ev.push({ k: 'palier', txt: p[1], min: p[0], graines: p[2] });
  }
  /* vagues de vie */
  se.vague += dt * (mt.pluie > 0.5 ? 1.5 : 1);
  if (se.vague >= REGLAGES.vaguePeriode || (se.t >= 40 && !se.v1)) {
    se.vague = 0;
    se.v1 = true;
    const e = vague(st, se);
    ev.push(e);
  }
  se.snapT += dt;
  if (se.snapT >= 20) {
    se.snapT = 0;
    se.snaps.push({ r: st.region, g: growth(st) });
  }
  if (st.auto.ups ) {
    const k = choixAuto(st);
    if (k && st.graines >= REGLAGES.coutUpgrades[st.ups[k]] && acheter(st, k)) ev.push(upEv(st, se, k));
  }
  if (st.graines >= 60 && Object.values(st.ups).every((n) => n >= 6)) {
    st.graines -= 60;
    verser(st, 90);
    ev.push({ k: 'semis', txt: 'Tes graines en réserve sont semées au vent.' });
  }
  if (zoneEnd(st)) {
    const r = st.regions[st.region];
    if (!r.finie) {
      r.finie = Date.now();
      r.snaps.push([1, 1, 1, 1, 1, 1]);
      se.attenteVoyage = 0;
      ev.push({ k: 'region', txt: `${regionDef(st.region).nom} est entièrement reverdie.` });
    }
    se.attenteVoyage += dt;
    if (st.auto.voyage && se.attenteVoyage > 75) {
      let n = st.regions.findIndex((r) => !r.finie);
      if (n < 0) n = st.regions.length;
      voyager(st, n);
      se.attenteVoyage = 0;
      se.stades = null;
      se.snaps.push({ r: n, g: growth(st) });
      ev.push({ k: 'voyage', txt: regionDef(n).nom });
    }
  }
  return ev;
}
export function upEv(st: Etat, se: Seance, k: Amelioration): Evenement {
  se.nouv.ups.push([k, st.ups[k]]);
  return { k: 'up', id: k, niv: st.ups[k], txt: `${UPS[k].nom} : ${UPS[k].niv[st.ups[k]].toLowerCase()}.` };
}
export const LEGENDES = [
  ['L’eau assombrit le sable.', 'Une première touffe perce le sable.', 'Le sable se souvient de l’eau.'],
  [
    'Les roseaux gagnent la rive.',
    'Un palmier déplie une palme.',
    'Les tamaris prennent racine.',
    'L’eau avance d’un pas.',
  ],
  [
    'L’herbe couvre une dune de plus.',
    'Des fleurs s’ouvrent au bord du chemin.',
    'La prairie ondule.',
    'Le vert gagne vers l’horizon.',
  ],
  [
    'Une cime dépasse les autres.',
    'L’ombre s’épaissit sous les arbres.',
    'La forêt se referme doucement.',
    'Un arbre s’étire vers la lumière.',
  ],
];
export function vague(st: Etat, se: Seance): Evenement {
  const w = world(st.region),
    s = w.stats(growth(st)),
    z = cible(st),
    e: Extract<Evenement, { k: 'vague' }> = { k: 'vague', zone: z < 0 ? 0 : z, vie: s.vie, txt: '' };
  const noms = w.def.zones;
  if (!se.stades)
    se.stades = w
      .stats(se.snaps[se.snaps.length - 1].r === st.region && se.snaps.length < 4 ? se.g0 : growth(st))
      .zones.map(stade);
  for (let i = 0; i < 6; i++) {
    const n = stade(s.zones[i]);
    if (n > se.stades[i]) {
      se.stades[i] = n;
      st.graines += 3 + n * 2;
      se.nouv.stades.push([noms[i].nom, n]);
      e.stade = n;
      e.zone = i;
      e.txt = `${noms[i].nom} ${['', 'devient une oasis', 'se couvre de prairie', 'devient une forêt'][n]}.`;
      return e;
    }
  }
  const vt = vieTotale(st),
    f = FAUNE.find((f) => !st.especes[f.id] && vt >= f.vie && st.ups.faune >= f.niv);
  if (f && se.t - se.dernEsp >= 150) {
    se.dernEsp = se.t;
    st.especes[f.id] = Date.now();
    st.graines += 4;
    se.nouv.especes.push(f.id);
    e.espece = f.id;
    e.txt = `${f.nom} : une nouvelle présence.`;
    return e;
  }
  const L = LEGENDES[stade(s.zones[e.zone])];
  e.txt = L[((se.t / REGLAGES.vaguePeriode) | 0) % L.length];
  return e;
}
export function finSeance(st: Etat, se: Seance) {
  if (se.close) return;
  se.close = true;
  const g = growth(st),
    r = st.regions[st.region];
  r.snaps.push(g);
  if (r.snaps.length > 400) r.snaps.splice(1, 1);
  se.snaps.push({ r: st.region, g });
  if (se.t >= 30) {
    st.tot.n++;
    st.seances.push({
      d: Date.now(),
      sec: Math.round(se.t),
      kj: Math.round(se.kj),
      av: se.vie0,
      ap: pctDesert(st),
      r: st.region,
    });
    if (st.seances.length > 300) st.seances.shift();
  }
  st.vu = Date.now();
}
export function rosee(st: Etat, now = Date.now()) {
  if (!st.vu || !st.tot.n) return 0;
  const j = Math.floor((now - st.vu) / 86400000);
  if (j < 1) return 0;
  const q = Math.min(j, 4) * 12;
  st.vu = now;
  verser(st, q);
  return q;
}
export function prochaine(st: Etat) {
  const v = vieTotale(st);
  const f = FAUNE.find((f) => !st.especes[f.id]);
  return f ? { f, vie: clamp(v / f.vie), faune: st.ups.faune >= f.niv } : null;
}

