/**
 * La montagne, en fonctions pures : altitude du sol, tracé des pistes, forêt.
 * z monte vers l'amont (0 = village), x va d'un flanc à l'autre, y est l'altitude. Tout est en mètres.
 */
export const borne = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const mixer = (a: number, b: number, t: number) => a + (b - a) * t;
export const lisser = (a: number, b: number, x: number) => {
  const t = borne((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const amortir = (de: number, vers: number, k: number, dt: number) => mixer(de, vers, 1 - Math.exp(-k * dt));

/** Suite pseudo-aléatoire reproductible. */
export function alea(graine: number): () => number {
  let a = graine | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hacher(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Bruit lisse, de 0 à 1. */
export function bruit(x: number, y: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  const a = u * u * u * (u * (u * 6 - 15) + 10);
  const b = v * v * v * (v * (v * 6 - 15) + 10);
  return mixer(
    mixer(hacher(i, j), hacher(i + 1, j), a),
    mixer(hacher(i, j + 1), hacher(i + 1, j + 1), a),
    b,
  );
}

/** Crêtes alpines, de 0 à 1. */
export function cretes(x: number, y: number, octaves: number): number {
  let s = 0;
  let amp = 0.5;
  let poids = 1;
  for (let o = 0; o < octaves; o++) {
    const n = 1 - Math.abs(bruit(x + o * 19.7, y - o * 7.3) * 2 - 1);
    const c = n * n * poids;
    s += c * amp;
    poids = borne(c * 1.7, 0, 1);
    amp *= 0.5;
    const nx = x * 1.63 + y * 1.22;
    y = y * 1.63 - x * 1.22;
    x = nx;
  }
  return s;
}

export const Z_BAS = 45;
export const Z_HAUT = 3650;
/** Demi-largeur d'une piste damée. */
export const DEMI_PISTE = 12;
/** Le télésiège monte tout droit en x = 0, la télécabine en x = X_CABINE. */
export const X_CABINE = 178;

/** Altitude de l'axe de la station. */
export function profil(z: number): number {
  if (z < 60) {
    const u = Math.max(0, -110 - z);
    return -0.42 * u * lisser(0, 160, u);
  }
  const u = z - 60;
  return 0.27 * (u - 130 * (1 - Math.exp(-u / 130))) + 1.7e-5 * u * u + 8 * Math.sin(u / 96) * lisser(180, 620, u);
}

/** Milieu de la piste n (0 à 2). Les pistes se rejoignent au village. */
export function axePiste(n: number, z: number): number {
  const b = lisser(30, 430, z);
  if (n === 0) return mixer(-34, -78 + 26 * Math.sin(z / 168) + 12 * Math.sin(z / 71 + 1), b);
  if (n === 1) return mixer(46, 88 + 28 * Math.sin(z / 142 + 1) + 12 * Math.sin(z / 63), b);
  return mixer(-62, -196 + 34 * Math.sin(z / 187 + 2) + 13 * Math.sin(z / 77), b);
}

function brut(x: number, z: number): number {
  const a = Math.abs(x);
  let y = profil(z);
  const bosse = lisser(70, 420, z);
  y += (bruit(x / 88 + 4, z / 88) - 0.5) * 11 * bosse + (bruit(x / 31, z / 31 + 9) - 0.5) * 2 * bosse;
  // Les flancs montent dans le bas de la station et s'ouvrent vers le haut
  const flanc = lisser(250, 1050, a + (bruit(z / 210, x > 0 ? 3 : 8) - 0.5) * 130);
  if (flanc > 0) {
    const c = cretes(x / 760 + 3.1, z / 760 + 1.7, 5);
    y += flanc * ((210 + 620 * c) * (1 - 0.8 * lisser(1500, 3500, z)) - 330 * lisser(2300, 3900, z));
  }
  // La Cime, rocheuse, au-dessus du dernier télésiège
  const dx = x + 230;
  const dz = z - 4190;
  const d2 = (dx * dx) / (430 * 430) + (dz * dz) / (330 * 330);
  if (d2 < 9) y += Math.exp(-d2 * 1.6) * (250 + 420 * cretes(x / 330, z / 330, 5));
  // Bords du relief, noyés dans la mer de nuages
  return y - 1400 * lisser(1250, 2000, a) - 1500 * lisser(4330, 4680, z);
}

/** Altitude du sol ; les pistes sont taillées à plat dans la pente. */
export function hauteur(x: number, z: number): number {
  let y = brut(x, z);
  if (Math.abs(x) > 290 || z < -60 || z > 3900) return y;
  for (let n = 0; n < 3; n++) {
    const c = axePiste(n, z);
    const d = Math.abs(x - c);
    if (d < 34) y = mixer(y, brut(c, z), 1 - lisser(15, 34, d));
  }
  return y;
}

/** 1 au milieu d'une piste, 0 au bord. */
export const surPiste = (n: number, x: number, z: number) =>
  (1 - lisser(DEMI_PISTE - 1.5, DEMI_PISTE + 2.5, Math.abs(x - axePiste(n, z)))) * lisser(-10, 40, z) * (1 - lisser(3780, 3900, z));

/** Clairières des bâtiments d'altitude : x, z, rayon. */
export const REFUGE = { x: 30, z: 1180 } as const;
export const IGLOOS = { x: 34, z: 2260 } as const;
export const PANORAMA = { x: -30, z: 2640 } as const;
export const OBSERVATOIRE = { x: 34, z: 3300 } as const;
const CLAIRIERES = [REFUGE, IGLOOS, PANORAMA, OBSERVATOIRE];

/** Densité de la forêt, de 0 à 1. */
export function foret(x: number, z: number): number {
  const a = Math.abs(x);
  if (z < 95 && z > -190 && a < 190) return 0;
  if (a < 13 || (z < 2750 && Math.abs(x - X_CABINE) < 11)) return 0;
  for (const c of CLAIRIERES) if ((x - c.x) ** 2 + (z - c.z) ** 2 < 24 * 24) return 0;
  let bord = 0;
  for (let n = 0; n < 3; n++) {
    const d = Math.abs(x - axePiste(n, z));
    if (d < DEMI_PISTE + 4.5) return 0;
    if (d < 38) bord = 1;
  }
  // Au-dessus de 1 350 m de parcours, on dégage entre les pistes et le télésiège : l'arrivée peut s'y trouver
  if (z > 1350 && x > axePiste(0, z) && x < axePiste(1, z)) return 0;
  const altitude = 1 - lisser(1900, 3050, z);
  const n = bruit(x / 74 + 40, z / 74);
  return borne(lisser(0.3, 0.62, n) * 0.85 + bord * 0.55, 0, 1) * altitude * (z < -190 ? 1 - lisser(-300, -520, z) : 1);
}

/* ---------- Grille du sol : la même pour l'affichage et pour poser le skieur ---------- */
export const PAS = 7;
export const RANGS = 768;
export const COLS = 136;
export const Z0 = -700;
const LARGE = 40;

/** Abscisse de chaque colonne : régulière au centre, de plus en plus large vers les flancs. */
export const colonnes: Float32Array = (() => {
  const c = new Float32Array(COLS + 1);
  const m = COLS / 2;
  for (let k = 0; k <= m; k++) {
    const x = k <= LARGE ? k * PAS : LARGE * PAS + (PAS * 1.134 * (1.134 ** (k - LARGE) - 1)) / 0.134;
    c[m + k] = x;
    c[m - k] = -x;
  }
  return c;
})();

export class Sol {
  readonly y = new Float32Array((COLS + 1) * (RANGS + 1));
  private rang = 0;

  /** Calcule quelques rangs ; renvoie l'avancement. Étalé sur plusieurs images pour ne pas figer le téléphone. */
  calculer(rangs: number): number {
    const fin = Math.min(RANGS + 1, this.rang + rangs);
    for (; this.rang < fin; this.rang++) {
      const z = Z0 + this.rang * PAS;
      const o = this.rang * (COLS + 1);
      for (let i = 0; i <= COLS; i++) this.y[o + i] = hauteur(colonnes[i], z);
    }
    return this.rang / (RANGS + 1);
  }

  private colonne(x: number): number {
    const m = COLS / 2;
    if (Math.abs(x) < LARGE * PAS) return Math.floor(x / PAS) + m;
    let a = 0;
    let b = COLS;
    while (b - a > 1) {
      const c = (a + b) >> 1;
      if (colonnes[c] <= x) a = c;
      else b = c;
    }
    return a;
  }

  /** Altitude exacte de la surface affichée. */
  sous(x: number, z: number): number {
    const i = borne(this.colonne(x), 0, COLS - 1);
    const r = borne((z - Z0) / PAS, 0, RANGS - 1e-3);
    const j = Math.floor(r);
    const v = r - j;
    const u = borne((x - colonnes[i]) / (colonnes[i + 1] - colonnes[i]), 0, 1);
    const o = j * (COLS + 1) + i;
    const a = this.y[o];
    const b = this.y[o + 1];
    const c = this.y[o + COLS + 1];
    const d = this.y[o + COLS + 2];
    return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
}
