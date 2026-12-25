import * as THREE from 'three';
import { MENUS } from './catalogue';
import { a, anneau, assembler, astre, boite, boule, cone, cyl, fbm, normaliser, relief, toit, tore, type G } from './formes';
import { matierePoints, nuage, type UniformesMaree } from './matiere';

type Grain = (i: number, pos: THREE.Vector3, col: THREE.Color) => number;
interface Modele {
  geo?: () => G;
  /** Nuage de points (étoiles, gaz) en plus ou à la place de la géométrie. Rayon ~0,5. */
  points?: { n: number; f: Grain };
}

const PI = Math.PI;
const R = Math.random;
const roues = (xs: number[], z: number, r: number, c = 0x1b1d22): G[] =>
  xs.flatMap((x) => [a(cyl(r, r, 0.16, c, 10), x, r, z + 0.08, -PI / 2), a(cyl(r, r, 0.16, c, 10), x, r, -z + 0.08, -PI / 2)]);
const arbre = (x: number, z: number, s: number, c = 0x4c9a3c): G[] => [
  a(cyl(0.07, 0.1, 0.5, 0x7a5432, 6), x, 0, z, 0, 0, 0, s),
  a(boule(0.36, c, 1), x, 0.75 * s, z, 0, x, 0, s),
];
const fenetres = (l: number, h: number, p: number, c: number, nx: number, ny: number, y0 = 0.15): G[] => {
  const out: G[] = [];
  const w = l / (nx * 1.7);
  const e = (h - y0) / (ny * 1.5);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const x = (i - (nx - 1) / 2) * (l / nx);
      const y = y0 + j * ((h - y0) / ny);
      const lu = (i * 7 + j * 13) % 5 < 3 ? 1.1 : 0.05;
      out.push(a(boite(w, e, p + 0.02, lu > 1 ? 0xffd890 : c, lu), x, y, 0));
    }
  return out;
};
const voiture = (c: number, extra: G[] = []): G =>
  assembler([
    a(boite(2.1, 0.42, 0.95, c), 0, 0.24, 0), a(boite(1.15, 0.36, 0.82, c), -0.08, 0.64, 0),
    a(boite(1.17, 0.24, 0.84, 0x9fd4ec), -0.08, 0.68, 0), a(boite(0.7, 0.28, 0.86, c), -0.08, 0.68, 0),
    a(boite(0.05, 0.12, 0.7, 0xfff1c0, 1.4), 1.05, 0.42, 0), a(boite(0.05, 0.1, 0.8, 0xff3322, 1), -1.05, 0.44, 0),
    ...roues([-0.65, 0.65], 0.46, 0.22), ...extra,
  ]);

// Planètes ------------------------------------------------------------------
type Peintre = (p: THREE.Vector3, c: THREE.Color) => { h?: number; lueur?: number };
const degrade = (c: THREE.Color, t: number, ...cols: number[]) => {
  const x = Math.max(0, Math.min(0.9999, t)) * (cols.length - 1);
  const i = Math.floor(x);
  c.set(cols[i]).lerp(new THREE.Color(cols[i + 1]), x - i);
};
const rocheuse = (cols: number[], bosse = 0.05, f = 2.4, g = 0): Peintre => (p, c) => {
  const n = fbm(p.x * f + g, p.y * f + 5, p.z * f + 9);
  degrade(c, (n - 0.25) * 2, ...cols);
  const cr = fbm(p.x * 5 + 20 + g, p.y * 5, p.z * 5, 2);
  if (cr > 0.52) c.multiplyScalar(0.72);
  return { h: (n - 0.45) * bosse - (cr > 0.52 ? bosse * 0.3 : 0) };
};
const gazeuse = (cols: number[], bandes: number, tache = 0): Peintre => (p, c) => {
  const t = 0.5 + 0.5 * Math.sin(p.y * bandes + (fbm(p.x * 2, p.y * 6, p.z * 2, 3) - 0.45) * 3.4);
  degrade(c, t, ...cols);
  if (tache && Math.hypot((p.x - 0.62) * 1, (p.y + 0.3) * 2, p.z - 0.72) < 0.34) c.set(tache);
  return {};
};
const soleil = (cols: number[], lueur: number): Peintre => (p, c) => {
  const n = fbm(p.x * 4, p.y * 4, p.z * 4);
  degrade(c, (n - 0.2) * 1.8, ...cols);
  return { lueur, h: (n - 0.45) * 0.05 };
};
const patate = (cols: number[], g: number): (() => G) => () =>
  a(astre(7, (p, c) => {
    const n = fbm(p.x * 1.4 + g, p.y * 1.4, p.z * 1.4);
    degrade(c, fbm(p.x * 5 + g, p.y * 5, p.z * 5) * 1.6 - 0.3, ...cols);
    return { h: (n - 0.45) * 0.75 };
  }), 0, 0, 0, 0, 0, 0, 0.5, 0.36, 0.38);
const terre: Peintre = (p, c) => {
  const n = fbm(p.x * 1.8 + 3.1, p.y * 1.8 + 1.7, p.z * 1.8 + 0.4, 5);
  const nuages = fbm(p.x * 3 + 11, p.y * 5, p.z * 3, 4);
  if (Math.abs(p.y) > 0.88) c.set(0xf4fbff);
  else if (n > 0.49) degrade(c, (n - 0.49) * 7, 0x5f9e45, 0x8a9a4c, 0xb39a62, 0xe8e2d4);
  else degrade(c, n * 2, 0x0e3f86, 0x1a62b4, 0x2f86cf);
  if (nuages > 0.53) c.lerp(new THREE.Color(0xffffff), Math.min(1, (nuages - 0.53) * 9));
  return { h: n > 0.49 ? 0.012 + (n - 0.49) * 0.1 : 0 };
};
const demi = (g: G): G => a(g, 0, 0, 0, 0, 0, 0, 0.5);

// Nuages de points ------------------------------------------------------------
const gauss = () => (R() + R() + R() + R() - 2) * 0.7;
const spirale = (c1: number, c2: number, bras = 2, serre = 5.5, ep = 0.02): Grain => (_i, p, c) => {
  const r = Math.pow(R(), 0.75) * 0.5;
  const b = Math.floor(R() * bras) * ((PI * 2) / bras);
  const disp = R() < 0.22 ? R() * 6 : gauss() * (0.35 + 0.25 * (1 - r * 2));
  const t = b + r * serre * 2 + disp;
  const coeur = R() < 0.18;
  const rr = coeur ? Math.abs(gauss()) * 0.09 : r;
  p.set(Math.cos(t) * rr, gauss() * (coeur ? 0.06 : ep), Math.sin(t) * rr);
  c.set(c1).lerp(new THREE.Color(c2), Math.min(1, rr * 2.4 + R() * 0.2));
  if (R() < 0.05) c.set(0xff7fae);
  c.multiplyScalar(0.35 + R() * 0.7);
  return R() < 0.04 ? 26 : 9 + R() * 9;
};
const amas = (cols: number[], puissance: number, taille = 14, k = 0.8): Grain => (_i, p, c) => {
  const r = Math.pow(R(), puissance) * 0.5;
  const u = R() * 2 - 1;
  const t = R() * PI * 2;
  const s = Math.sqrt(1 - u * u);
  p.set(r * s * Math.cos(t), r * u, r * s * Math.sin(t));
  c.set(cols[Math.floor(R() * cols.length)]).multiplyScalar(k * (0.4 + R()));
  return taille * (0.5 + R());
};
const gaz = (cols: number[], k: number): Grain => (_i, p, c) => {
  let n = 0;
  for (let e = 0; e < 12; e++) {
    p.set(gauss() * 0.5, gauss() * 0.34, gauss() * 0.4);
    n = fbm(p.x * 5 + 3, p.y * 5, p.z * 5 + 7, 3);
    if (n > 0.47) break;
  }
  degrade(c, n * 2.4 - 0.7 + R() * 0.2, ...cols);
  c.multiplyScalar(k);
  return R() < 0.06 ? 14 : 70 + R() * 60;
};
const sousGalaxies = (n: number, etale: [number, number, number], cols: number[]): Grain => {
  const centres = Array.from({ length: n }, () => ({
    p: new THREE.Vector3(gauss() * etale[0], gauss() * etale[1], gauss() * etale[2]),
    c: cols[Math.floor(R() * cols.length)], s: 0.03 + R() * 0.05, i: R() * 3, o: R() * 3,
  }));
  return (i, p, c) => {
    const g = centres[i % n];
    const r = Math.sqrt(R()) * g.s;
    const t = r * 60 + Math.floor(R() * 2) * PI + gauss() * 0.5;
    p.set(Math.cos(t) * r, gauss() * 0.004, Math.sin(t) * r);
    p.applyEuler(new THREE.Euler(g.i, 0, g.o)).add(g.p);
    c.set(g.c).multiplyScalar(0.35 + 0.7 * (1 - r / g.s));
    return r < g.s * 0.12 ? 26 : 9;
  };
};

const VERT = 0x4f9a3e;
const MODELES: Record<string, Modele> = {
  // ---------------------------------------------------------------- Jardin
  caillou: { geo: patate([0x7d7a74, 0xa39e94, 0xc9c3b5], 4) },
  gland: { geo: () => assembler([a(boule(0.4, 0xb9793a, 2), 0, 0.45, 0, 0, 0, 0, 0.8, 1.15, 0.8), a(boule(0.4, 0x6e4a25, 1), 0, 0.72, 0, 0, 0, 0, 0.95, 0.5, 0.95), a(cyl(0.04, 0.05, 0.25, 0x5a3a1b, 5), 0, 0.85, 0)]) },
  champignon: { geo: () => assembler([cyl(0.16, 0.22, 0.6, 0xf4ead6, 9), a(boule(0.5, 0xd9332c, 2), 0, 0.62, 0, 0, 0, 0, 1, 0.65, 1), ...[0, 1, 2, 3, 4, 5].map((i) => a(boule(0.09, 0xffffff, 1), Math.cos(i * 1.1) * 0.34, 0.83 - (i % 2) * 0.1, Math.sin(i * 1.1) * 0.34)), a(boule(0.09, 0xffffff, 1), 0, 0.93, 0)]) },
  pomme: { geo: () => assembler([a(boule(0.48, 0xd8302f, 2), 0, 0.46, 0, 0, 0, 0, 1, 0.92, 1), a(cyl(0.03, 0.04, 0.25, 0x5a3a1b, 5), 0, 0.84, 0, 0, 0, 0.25), a(boule(0.16, 0x62b548, 1), 0.17, 1.02, 0, 0, 0, 0.5, 1.2, 0.3, 0.7)]) },
  canard: { geo: () => assembler([a(boule(0.5, 0xffcf1f, 2), 0, 0.42, 0, 0, 0, 0, 1.15, 0.8, 0.9), a(boule(0.32, 0xffcf1f, 2), 0.32, 1.0, 0), a(boite(0.26, 0.1, 0.26, 0xff7a1c), 0.68, 0.93, 0), a(boule(0.055, 0x15161a, 1), 0.52, 1.12, 0.2), a(boule(0.055, 0x15161a, 1), 0.52, 1.12, -0.2), a(cone(0.2, 0.4, 0xffc000, 6), -0.5, 0.5, 0, 0, 0, 0.9)]) },
  pot: { geo: () => assembler([cyl(0.45, 0.32, 0.65, 0xc8653a, 12), a(cyl(0.5, 0.5, 0.14, 0xd9764a, 12), 0, 0.58, 0), a(cyl(0.04, 0.04, 0.6, VERT, 5), 0, 0.7, 0), a(boule(0.13, 0xffd23f, 1), 0, 1.38, 0), ...[0, 1, 2, 3, 4, 5, 6].map((i) => a(boule(0.13, 0xf47ab6, 1), Math.cos(i * 0.9) * 0.22, 1.38 + Math.sin(i * 0.9) * 0.22, 0)), a(boule(0.16, VERT, 1), 0.15, 0.95, 0, 0, 0, 0.6, 1.4, 0.4, 0.8)]) },
  arrosoir: { geo: () => assembler([cyl(0.42, 0.48, 0.8, 0x2f9c8f, 12), a(cyl(0.05, 0.08, 0.95, 0x2f9c8f, 7), 0.4, 0.2, 0, 0, 0, -0.85), a(cyl(0.18, 0.07, 0.16, 0xe7c65a, 9), 1.08, 0.8, 0, 0, 0, -0.85), a(tore(0.36, 0.045, 0x267f75, 14, 0, PI), 0, 0.78, 0), a(tore(0.3, 0.045, 0x267f75, 14, 0, PI), -0.45, 0.45, 0, 0, 0, PI / 2)]) },
  ballon: { geo: () => a(astre(6, (p, c) => { const k = Math.sin(p.x * 6) * Math.sin(p.y * 6) * Math.sin(p.z * 6); c.set(k > 0.12 ? 0x20242c : 0xf6f6f2); return {}; }), 0, 0.5, 0, 0, 0, 0, 0.5) },
  nain: { geo: () => assembler([cyl(0.28, 0.4, 0.75, 0x2f6fc4, 10), a(tore(0.36, 0.05, 0x3c2a1a, 14), 0, 0.32, 0, PI / 2), a(boule(0.27, 0xf0b48c, 2), 0, 0.95, 0), a(cone(0.3, 0.8, 0xd8262b, 10), 0, 1.08, 0), a(cone(0.24, 0.5, 0xffffff, 8), 0, 0.92, 0.12, PI), a(boule(0.07, 0xe88a78, 1), 0, 0.97, 0.28), a(boule(0.12, 0x33302e, 1), -0.2, 0.05, 0.18, 0, 0, 0, 1, 0.8, 1.7), a(boule(0.12, 0x33302e, 1), 0.2, 0.05, 0.18, 0, 0, 0, 1, 0.8, 1.7), a(boule(0.1, 0xf0b48c, 1), -0.42, 0.55, 0.1), a(boule(0.1, 0xf0b48c, 1), 0.42, 0.55, 0.1)]) },
  brouette: { geo: () => assembler([a(cyl(0.6, 0.34, 0.45, 0x3f9b4a, 4), 0, 0.42, 0, 0, PI / 4, 0, 1.25, 1, 0.85), a(cyl(0.24, 0.24, 0.12, 0x23262c, 12), 0.85, 0.24, 0.06, -PI / 2), a(boite(1.9, 0.07, 0.07, 0x9a6b3c), -0.25, 0.42, 0.32), a(boite(1.9, 0.07, 0.07, 0x9a6b3c), -0.25, 0.42, -0.32), a(boite(0.07, 0.42, 0.07, 0x555b66), -0.45, 0, 0.3), a(boite(0.07, 0.42, 0.07, 0x555b66), -0.45, 0, -0.3), a(boule(0.4, 0x6e4a2b, 1), 0, 0.82, 0, 0, 0, 0, 1.2, 0.5, 0.9)]) },
  chaise: { geo: () => assembler([...[0, 1, 2, 3, 4].map((i) => a(boite(0.26, 0.06, 0.8, i % 2 ? 0xffffff : 0x2c8fd6), -0.5 + i * 0.27, 0.42, 0)), ...[0, 1, 2, 3].map((i) => a(boite(0.26, 0.06, 0.8, i % 2 ? 0x2c8fd6 : 0xffffff), -0.72 - i * 0.14, 0.52 + i * 0.22, 0, 0, 0, -1)), ...[-0.55, 0.5].flatMap((x) => [0.36, -0.36].map((z) => a(boite(0.07, 0.44, 0.07, 0xb9854f), x, 0, z)))]) },
  barbecue: { geo: () => assembler([a(boule(0.6, 0x22252b, 2), 0, 1, 0, 0, 0, 0, 1, 0.72, 1), a(cyl(0.6, 0.6, 0.06, 0xff6a1c, 16, 1.6), 0, 1.02, 0), a(boule(0.62, 0xc22d2a, 2), -0.35, 1.5, 0, 0, 0, 0.6, 1, 0.6, 1), ...[0, 1, 2].map((i) => a(cyl(0.035, 0.035, 0.95, 0x9aa2ad, 6), Math.cos(i * 2.1) * 0.35, 0, Math.sin(i * 2.1) * 0.35, Math.sin(i * 2.1) * 0.2, 0, -Math.cos(i * 2.1) * 0.2)), ...[0, 1, 2, 3].map((i) => a(cyl(0.07, 0.07, 0.5, 0xa8472a, 7), -0.25 + i * 0.17, 1.12, 0.25, PI / 2))]) },
  tondeuse: { geo: () => assembler([a(boite(1.3, 0.36, 0.9, 0xd4302a), 0, 0.22, 0), a(cyl(0.3, 0.34, 0.35, 0x2a2d33, 12), 0.1, 0.55, 0), a(boite(0.22, 0.12, 0.3, 0xffc93c), 0.1, 0.9, 0), ...roues([-0.55, 0.55], 0.5, 0.22), a(boite(0.06, 1.25, 0.06, 0x8d949f), -0.6, 0.45, 0.32, 0, 0, 0.7), a(boite(0.06, 1.25, 0.06, 0x8d949f), -0.6, 0.45, -0.32, 0, 0, 0.7), a(cyl(0.05, 0.05, 0.75, 0x22252b, 7), -1.42, 1.38, 0.37, -PI / 2), a(boite(0.6, 0.42, 0.7, 0x3c7f3a), -0.95, 0.3, 0)]) },
  cabane: { geo: () => assembler([boite(1.6, 1.15, 1.3, 0x9c6a3c), ...[-0.6, -0.3, 0, 0.3, 0.6].map((x) => a(boite(0.04, 1.15, 1.32, 0x7d5230), x, 0, 0)), a(toit(2, 0.65, 1.6, 0x4a6b4c), 0, 1.13, 0), a(boite(0.45, 0.8, 0.05, 0x5b3a1f), -0.3, 0, 0.66), a(boite(0.4, 0.35, 0.05, 0xfff0b0, 0.7), 0.4, 0.5, 0.66), a(boite(0.06, 1.3, 0.06, 0xc79a5a), 0.95, 0, 0.7, 0, 0, 0.18), a(boite(0.3, 0.05, 0.06, 0x7d8590), 0.72, 1.26, 0.7)]) },
  // ---------------------------------------------------------------- Rue
  poubelle: { geo: () => assembler([a(cyl(0.4, 0.32, 0.95, 0x3c7d4d, 4), 0, 0.1, 0, 0, PI / 4), a(boite(0.68, 0.1, 0.72, 0xe9c23a), 0, 1.04, 0), a(cyl(0.12, 0.12, 0.6, 0x1b1d22, 9), -0.25, 0.12, 0.3, -PI / 2)]) },
  trottinette: { geo: () => assembler([a(boite(1.2, 0.08, 0.24, 0x2b2f38), 0, 0.2, 0), a(boite(0.07, 1.15, 0.07, 0x22c17a), 0.6, 0.2, 0, 0, 0, 0.12), a(boite(0.08, 0.07, 0.6, 0x2b2f38), 0.47, 1.3, 0), a(cyl(0.16, 0.16, 0.1, 0x111317, 12), 0.68, 0.16, 0.05, -PI / 2), a(cyl(0.16, 0.16, 0.1, 0x111317, 12), -0.62, 0.16, 0.05, -PI / 2), a(boite(0.06, 0.08, 0.1, 0xfff1c0, 1.6), 0.6, 1.05, 0)]) },
  velo: { geo: () => assembler([a(tore(0.4, 0.045, 0x1b1d22, 22), -0.62, 0.42, 0), a(tore(0.4, 0.045, 0x1b1d22, 22), 0.62, 0.42, 0), a(tore(0.05, 0.03, 0x9aa2ad, 8), -0.62, 0.42, 0), ...[[-0.62, 0.42, 0, 0.42], [0, 0.42, -0.16, 1.02], [0, 0.42, 0.5, 1.0], [-0.16, 0.98, 0.5, 1.0], [-0.62, 0.42, -0.16, 0.98], [0.62, 0.42, 0.46, 1.16]].map(([x1, y1, x2, y2]) => { const l = Math.hypot(x2 - x1, y2 - y1); return a(cyl(0.035, 0.035, l, 0xe2362f, 6), x1, y1, 0, 0, 0, Math.atan2(y2 - y1, x2 - x1) - PI / 2); }), a(boite(0.3, 0.07, 0.14, 0x1b1d22), -0.18, 1.04, 0), a(boite(0.07, 0.06, 0.52, 0x1b1d22), 0.48, 1.18, 0)]) },
  boite: { geo: () => assembler([a(boite(0.62, 0.95, 0.5, 0xf7c719), 0, 0.35, 0), a(boite(0.42, 0.06, 0.52, 0x20304f), 0, 1.05, 0), a(boite(0.44, 0.2, 0.52, 0xffffff), 0, 0.62, 0), a(boite(0.1, 0.36, 0.1, 0x3b3f47), 0, 0, 0), a(cyl(0.25, 0.25, 0.62, 0xf7c719, 14), 0.31, 1.3, 0, 0, 0, PI / 2)]) },
  lampadaire: { geo: () => assembler([cyl(0.05, 0.09, 3, 0x3e4a52, 8), a(boite(0.95, 0.06, 0.07, 0x3e4a52), 0.42, 2.95, 0), a(boite(0.42, 0.09, 0.2, 0x3e4a52), 0.8, 2.9, 0), a(boite(0.36, 0.06, 0.16, 0xffe2a0, 2.4), 0.8, 2.85, 0), cyl(0.16, 0.2, 0.3, 0x2c353b, 8)]) },
  scooter: { geo: () => assembler([a(boite(1.0, 0.16, 0.34, 0x32b3a5), 0, 0.28, 0), a(boite(0.62, 0.4, 0.36, 0x32b3a5), -0.42, 0.42, 0), a(boite(0.62, 0.12, 0.32, 0x4a2f22), -0.38, 0.82, 0), a(boite(0.12, 0.85, 0.36, 0x32b3a5), 0.5, 0.36, 0, 0, 0, 0.22), a(boite(0.07, 0.07, 0.66, 0x23262c), 0.32, 1.22, 0), a(boule(0.1, 0xfff1c0, 1, 1.5), 0.42, 1.12, 0), ...[-0.55, 0.66].map((x) => a(cyl(0.22, 0.22, 0.14, 0x1b1d22, 12), x, 0.22, 0.07, -PI / 2)), a(boite(0.5, 0.46, 0.46, 0xd8362c), -0.75, 0.9, 0)]) },
  voiture: { geo: () => voiture(0x2f7de0) },
  taxi: { geo: () => voiture(0xf4b81c, [a(boite(0.4, 0.13, 0.22, 0xffffff, 1.5), -0.08, 1, 0), a(boite(2.12, 0.1, 0.97, 0x22252b), 0, 0.44, 0)]) },
  arbre: { geo: () => assembler([cyl(0.12, 0.2, 1.3, 0x8c7156, 7), a(boule(0.7, 0x4d9b3d, 1), 0, 1.9, 0), a(boule(0.5, 0x5fae49, 1), 0.45, 1.65, 0.2), a(boule(0.5, 0x3f8636, 1), -0.42, 1.6, -0.2), a(boule(0.42, 0x6cbc52, 1), 0.05, 2.45, 0.1)]) },
  camionnette: { geo: () => assembler([a(boite(1.7, 1.05, 1, 0xf3f1ea), -0.35, 0.28, 0), a(boite(0.75, 0.72, 0.96, 0xf3f1ea), 0.85, 0.28, 0), a(boite(0.3, 0.34, 0.98, 0x9fd4ec), 1.0, 0.68, 0), a(boite(1.2, 0.3, 1.02, 0xe87722), -0.35, 0.66, 0), a(boite(0.05, 0.14, 0.8, 0xfff1c0, 1.4), 1.23, 0.4, 0), ...roues([-0.75, 0.75], 0.46, 0.25)]) },
  maison: { geo: () => assembler([boite(2, 1.15, 1.5, 0xf0e2c6), a(toit(2.35, 0.85, 1.75, 0xc0553a), 0, 1.13, 0), a(boite(0.25, 0.7, 0.25, 0xa04a34), 0.55, 1.45, 0.2), a(boite(0.4, 0.72, 0.05, 0x3f6d8e), 0, 0, 0.76), ...[-0.62, 0.62].map((x) => a(boite(0.38, 0.4, 0.05, 0xffe7a6, 0.9), x, 0.45, 0.76)), ...[-0.62, 0.62].map((x) => a(boite(0.38, 0.4, 0.05, 0xffe7a6, 0.6), x, 0.45, -0.76)), a(boite(2.7, 0.06, 2.1, 0x6fae4d), 0, -0.05, 0), ...arbre(1.15, 0.85, 0.7)]) },
  bus: { geo: () => assembler([a(boite(3.6, 1.1, 1, 0x1e9e6a), 0, 0.25, 0), a(boite(3.62, 0.42, 1.02, 0xbfe6f5, 0.35), 0, 0.72, 0), ...[-1.3, -0.7, -0.1, 0.5, 1.1].map((x) => a(boite(0.08, 0.44, 1.04, 0x1e9e6a), x, 0.71, 0)), a(boite(3.4, 0.08, 0.9, 0xffffff), 0, 1.35, 0), a(boite(0.05, 0.2, 0.7, 0xffb03a, 2), 1.82, 1.12, 0), a(boite(0.05, 0.13, 0.8, 0xfff1c0, 1.5), 1.82, 0.4, 0), ...roues([-1.15, 1.15], 0.46, 0.26)]) },
  grue: { geo: () => { const p: G[] = [boite(0.8, 0.2, 0.8, 0x7d8188)]; const J = 0xf5b51c; for (let i = 0; i < 9; i++) { p.push(a(boite(0.4, 0.04, 0.4, J), 0, 0.2 + i * 0.4, 0)); p.push(a(boite(0.03, 0.56, 0.03, J), 0.18, 0.2 + i * 0.4, 0.18, 0, 0, i % 2 ? 0.7 : 0)); } for (const x of [-0.18, 0.18]) for (const z of [-0.18, 0.18]) p.push(a(boite(0.05, 3.9, 0.05, J), x, 0.1, z)); for (let i = 0; i < 11; i++) p.push(a(boite(0.03, 0.3, 0.03, J), -0.8 + i * 0.32, 4, 0, 0, 0, i % 2 ? 0.6 : -0.6)); p.push(a(boite(3.9, 0.05, 0.16, J), 0.95, 4, 0), a(boite(3.5, 0.05, 0.05, J), 0.8, 4.28, 0), a(boite(0.5, 0.5, 0.4, 0x777c85), -0.85, 3.7, 0), a(boite(0.4, 0.4, 0.4, 0xdff2fa), 0.3, 3.55, 0.1), a(boite(0.02, 1.5, 0.02, 0x23262c), 2.3, 2.5, 0), a(boite(0.4, 0.25, 0.3, 0xb5502f), 2.3, 2.3, 0), a(boule(0.07, 0xff3020, 1, 2.5), 0, 4.4, 0)); return assembler(p); } },
  eglise: { geo: () => assembler([a(boite(1.1, 1.1, 2.2, 0xd8cbb0), 0, 0, -0.4), a(toit(1.35, 0.8, 2.3, 0x5d6874), 0, 1.08, -0.4), a(boite(0.85, 2.1, 0.85, 0xcfc0a2), 0, 0, 1.0), a(cone(0.66, 1.7, 0x4f5a66, 4), 0, 2.1, 1.0, 0, PI / 4), a(boite(0.36, 0.7, 0.05, 0x5b3a1f), 0, 0, 1.44), a(cyl(0.2, 0.2, 0.05, 0xffc65a, 14, 1.3), 0, 1.25, 1.42, PI / 2), a(boite(0.05, 0.4, 0.05, 0xe7c65a), 0, 3.75, 1), a(boite(0.22, 0.05, 0.05, 0xe7c65a), 0, 3.98, 1), ...[-1.1, -0.5, 0.1].flatMap((z) => [a(boite(1.12, 0.5, 0.2, 0xffa84a, 0.9), 0, 0.4, z)])]) },
  // ---------------------------------------------------------------- Ville
  immeuble: { geo: () => assembler([boite(1.5, 2.1, 1.1, 0xb9aa98), ...fenetres(1.5, 2, 1.1, 0x35425a, 5, 6), a(boite(1.6, 0.1, 1.2, 0x8a7d6e), 0, 2.1, 0), a(boite(0.3, 0.3, 0.3, 0x777c85), 0.4, 2.2, 0)]) },
  station: { geo: () => assembler([a(boite(2.2, 0.16, 1.3, 0xffffff, 0.3), 0, 1.1, 0), a(boite(2.24, 0.1, 1.34, 0xe2362f, 1), 0, 1.02, 0), ...[-0.8, 0.8].map((x) => a(boite(0.1, 1.1, 0.1, 0x9aa2ad), x, 0, 0)), ...[-0.4, 0.4].map((x) => a(boite(0.26, 0.6, 0.3, 0xf4b81c, 0.3), x, 0, 0)), a(boite(0.9, 0.8, 0.7, 0xdfe5ea), 0, 0, -1.1), a(boite(0.7, 0.5, 0.05, 0xbfe6f5, 1), 0, 0.15, -0.74)]) },
  metro: { geo: () => assembler([-1.65, 0, 1.65].flatMap((x) => [a(boite(1.55, 0.62, 0.6, 0xe4e8ec), x, 0.14, 0), a(boite(1.56, 0.22, 0.62, 0xffe9a8, 1), x, 0.42, 0), a(boite(1.56, 0.08, 0.62, 0x1f8a70), x, 0.28, 0), ...roues([x - 0.45, x + 0.45], 0.24, 0.12)])) },
  grandroue: { geo: () => { const p: G[] = [a(tore(1.4, 0.05, 0xff5fa2, 36, 1.4), 0, 1.75, 0.15), a(tore(1.4, 0.05, 0x5fd0ff, 36, 1.4), 0, 1.75, -0.15), a(boite(0.1, 2, 0.1, 0xe4e8ec), 0.45, 0, 0.35, 0, 0, 0.25), a(boite(0.1, 2, 0.1, 0xe4e8ec), -0.45, 0, 0.35, 0, 0, -0.25)]; for (let i = 0; i < 12; i++) { const t = (i * PI) / 6; p.push(a(boite(0.03, 1.4, 0.03, 0xffe9a8, 0.7), 0, 1.75, 0, 0, 0, t)); p.push(a(boite(0.22, 0.22, 0.3, [0xffcf1f, 0x5fd0ff, 0xff5fa2][i % 3], 0.6), Math.cos(t) * 1.4, 1.6 + Math.sin(t) * 1.4, 0)); } return assembler(p); } },
  supermarche: { geo: () => assembler([boite(2.4, 0.65, 1.6, 0xd9dde2), a(boite(1.3, 0.36, 0.08, 0xe2362f, 1.3), 0, 0.62, 0.78), a(boite(1.1, 0.4, 0.06, 0xffe9a8, 1), 0, 0, 0.8), a(boite(3, 0.04, 2.8, 0x3a3e46), 0, -0.03, 0.4), ...[0, 1, 2, 3, 4, 5].map((i) => a(boite(0.2, 0.11, 0.12, [0xe2362f, 0x2f7de0, 0xffffff][i % 3]), -1 + i * 0.4, 0.02, 1.3))]) },
  bureaux: { geo: () => assembler([boite(1.1, 3.2, 1.1, 0x3a5878), ...fenetres(1.1, 3.1, 1.1, 0x22344c, 5, 11, 0.1), a(boite(0.7, 0.35, 0.7, 0x2c4560), 0, 3.2, 0), a(cyl(0.02, 0.03, 0.7, 0xb8c0ca, 5), 0, 3.5, 0), a(boule(0.06, 0xff3020, 1, 2.6), 0, 4.25, 0)]) },
  usine: { geo: () => assembler([boite(2, 0.8, 1.3, 0x99635a), ...[-0.65, 0, 0.65].map((x) => a(toit(0.65, 0.4, 1.3, 0x6c767f), x, 0.8, 0)), ...[-0.6, 0.1].map((x) => a(cyl(0.14, 0.19, 1.9, 0xc9b9a6, 10), x, 0, -0.95)), ...[-0.6, 0.1].map((x) => a(cyl(0.15, 0.15, 0.2, 0xd8302f, 10), x, 1.6, -0.95)), ...[-0.55, 0.15].map((x, i) => a(boule(0.36 + i * 0.1, 0xe7e2dc, 1), x, 2.3 + i * 0.2, -0.95)), ...[-0.6, -0.2, 0.2, 0.6].map((x) => a(boite(0.22, 0.25, 0.04, 0xffc65a, 1.2), x, 0.3, 0.66))]) },
  stade: { geo: () => assembler([a(cyl(1.5, 1.2, 0.6, 0xd6dde4, 26), 0, 0, 0, 0, 0, 0, 1.15, 1, 0.85), a(cyl(1.32, 1.32, 0.02, 0x37475a, 26), 0, 0.6, 0, 0, 0, 0, 1.15, 1, 0.85), a(cyl(1.0, 1.0, 0.02, 0x49b24a, 26, 0.7), 0, 0.62, 0, 0, 0, 0, 1.15, 1, 0.8), a(tore(1.45, 0.07, 0xfff1c0, 30, 1.6), 0, 0.72, 0, PI / 2, 0, 0, 1.15, 0.85, 1), ...[0, 1, 2, 3].map((i) => a(cyl(0.03, 0.05, 1.3, 0xb8c0ca, 5), Math.cos(i * PI / 2 + 0.78) * 1.7, 0, Math.sin(i * PI / 2 + 0.78) * 1.3)), ...[0, 1, 2, 3].map((i) => a(boite(0.4, 0.22, 0.12, 0xffffff, 2), Math.cos(i * PI / 2 + 0.78) * 1.7, 1.3, Math.sin(i * PI / 2 + 0.78) * 1.3))]) },
  gratteciel: { geo: () => assembler([boite(1.2, 1.6, 1.2, 0x55657a), a(boite(0.95, 1.4, 0.95, 0x5f7088), 0, 1.6, 0), a(boite(0.65, 1.0, 0.65, 0x6c7e98), 0, 3, 0), a(cone(0.4, 0.8, 0xb9c4d2, 4), 0, 4, 0, 0, PI / 4), a(cyl(0.015, 0.03, 0.8, 0xe4e8ec, 5), 0, 4.7, 0), a(boule(0.06, 0xff3020, 1, 2.6), 0, 5.5, 0), ...fenetres(1.2, 1.5, 1.2, 0x2b3950, 5, 5), ...fenetres(0.95, 1.35, 0.95, 0x2b3950, 4, 5).map((g) => a(g, 0, 1.6, 0)), ...fenetres(0.65, 0.95, 0.65, 0x2b3950, 3, 4).map((g) => a(g, 0, 3, 0))]) },
  quartier: { geo: () => { const p: G[] = [cyl(1.7, 1.55, 0.2, 0x6b5b4d, 9), a(cyl(1.65, 1.65, 0.03, 0x3a3e46, 9), 0, 0.2, 0)]; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { if (Math.hypot(i, j) > 2.4) continue; if (i === 0 && j === 0) { p.push(...arbre(0.12, 0, 0.5), ...arbre(-0.12, 0.1, 0.4)); continue; } const h = 0.35 + ((i * 7 + j * 13 + 40) % 5) * 0.24; p.push(a(boite(0.4, h, 0.4, [0xcbb99f, 0x9fb0c2, 0xb98f7a][(i + j + 6) % 3]), i * 0.55, 0.22, j * 0.55)); p.push(a(boite(0.42, 0.05, 0.42, 0xffd890, 1.2), i * 0.55, 0.22 + h * 0.6, j * 0.55)); } return assembler(p); } },
  eiffel: { geo: () => { const p: G[] = []; const F = 0xa8743f; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { for (let i = 0; i < 10; i++) { const t = i / 10; const e = (u: number) => 0.95 * Math.pow(1 - u, 2.1) + 0.07; const x1 = e(t), x2 = e(t + 0.1); const l = 0.5; p.push(a(boite(0.17 * (1 - t * 0.65), l + 0.03, 0.17 * (1 - t * 0.65), F, 0.5), sx * x1, t * 5, sz * x1, (-sz * (x1 - x2)) / l, 0, (sx * (x1 - x2)) / l)); } } p.push(a(boite(1.45, 0.14, 1.45, F, 0.6), 0, 1.1, 0), a(boite(0.85, 0.12, 0.85, F, 0.6), 0, 2.1, 0), a(boite(0.3, 0.16, 0.3, F, 0.7), 0, 4.55, 0), a(boite(0.22, 0.9, 0.22, F, 0.5), 0, 4.6, 0), a(cyl(0.02, 0.04, 0.5, F, 5), 0, 5.5, 0), a(boule(0.09, 0xfff1c0, 1, 3), 0, 6.02, 0)); for (let r = 0; r < 4; r++) p.push(a(tore(0.72, 0.05, F, 14, 0.5, PI), Math.sin((r * PI) / 2) * 0.86, 0.3, Math.cos((r * PI) / 2) * 0.86, 0, (r * PI) / 2)); return assembler(p); } },
  pont: { geo: () => { const p: G[] = [a(boite(6, 0.12, 0.7, 0x4a4f59), 0, 0.8, 0)]; const F = 0xe0452c; for (const x of [-1.5, 1.5]) { for (const z of [-0.36, 0.36]) p.push(a(boite(0.17, 2.7, 0.14, F, 0.25), x, 0, z)); for (const y of [1.4, 2.0, 2.6]) p.push(a(boite(0.14, 0.12, 0.8, F, 0.25), x, y, 0)); } for (const z of [-0.36, 0.36]) for (let i = 0; i < 30; i++) { const x = -3 + i * 0.2 + 0.1; const u = Math.abs(x) < 1.5 ? x / 1.5 : (Math.abs(x) - 3) / 1.5; const y = 0.95 + 1.7 * u * u; p.push(a(boite(0.02, Math.max(0.05, y - 0.9), 0.02, 0xd9dde2), x, 0.9, z)); p.push(a(boite(0.24, 0.05, 0.05, F, 0.3), x, y, z, 0, 0, Math.abs(x) < 1.5 ? Math.atan((3.4 * x) / 2.25) : Math.atan(((3.4 * (Math.abs(x) - 3)) / 2.25)) * Math.sign(x))); } for (let i = 0; i < 9; i++) p.push(a(boite(0.2, 0.09, 0.12, 0xfff1c0, 1.5), -2.6 + i * 0.65, 0.93, i % 2 ? 0.15 : -0.15)); return assembler(p); } },
  fusee: { geo: () => assembler([boite(2.2, 0.16, 2, 0x6c747f), cyl(0.36, 0.36, 2.8, 0xf4f5f6, 14), a(cone(0.36, 0.9, 0xe2362f, 14), 0, 2.95, 0), a(cyl(0.365, 0.365, 0.3, 0x23262c, 14), 0, 1.7, 0), ...[-1, 1].flatMap((s) => [a(cyl(0.19, 0.19, 1.9, 0xf4f5f6, 10), s * 0.56, 0.2, 0), a(cone(0.19, 0.4, 0xe2362f, 10), s * 0.56, 2.1, 0)]), a(boite(0.4, 3.5, 0.4, 0xb5502f), -1.1, 0, -0.3), ...[0.9, 1.8, 2.7].map((y) => a(boite(0.75, 0.08, 0.12, 0xb5502f), -0.7, y, -0.2)), a(cone(0.4, 0.7, 0xffa02c, 9, 2.4), 0, 0.55, 0, PI), a(boule(0.4, 0xefe9e2, 1), 0.6, 0.35, 0.6), a(boule(0.45, 0xefe9e2, 1), -0.5, 0.35, 0.75)]) },
  // ---------------------------------------------------------------- Continent
  foret: { geo: () => { const p: G[] = [cyl(1.5, 1.4, 0.16, 0x4a7a38, 10)]; for (let i = 0; i < 34; i++) { const r = Math.sqrt(((i * 37) % 100) / 100) * 1.3; const t = i * 2.4; const s = 0.7 + ((i * 13) % 7) * 0.09; p.push(a(cone(0.25, 0.75, [0x2f6d35, 0x3d8240, 0x57973f][i % 3], 6), Math.cos(t) * r, 0.14, Math.sin(t) * r, 0, 0, 0, s)); } return assembler(p); } },
  lac: { geo: () => relief(26, (_x, _z, r, c) => { const b = 0.62 + (fbm(_x * 2 + 7, 0, _z * 2) - 0.45) * 0.6; if (r < b) { c.set(0x2c86c4); return { h: 0.06, lueur: 0.15 }; } c.set(r < b + 0.07 ? 0xe2cf97 : 0x5c9c46); return { h: 0.06 + Math.min(1, (r - b) * 6) * 0.13 * (r > 0.93 ? 0 : 1) }; }) },
  colline: { geo: () => { const g = relief(20, (x, z, r, c) => { c.set((Math.floor(x * 6) + Math.floor(z * 6)) % 2 ? 0x7fb850 : 0x96c65c); return { h: Math.pow(Math.max(0, 1 - r), 0.8) * 0.75 }; }); return assembler([g, ...[0, 1, 2, 3, 4, 5].map((i) => a(boule(0.06, 0xffffff, 1), Math.cos(i * 1.7) * 0.45, 0.52, Math.sin(i * 1.7) * 0.45)), ...arbre(0.05, 0, 0.4).map((h) => a(h, 0, 0.7, 0))]); } },
  metropole: { geo: () => { const p: G[] = [cyl(1.5, 1.4, 0.12, 0x4c4f58, 14)]; for (let i = 0; i < 60; i++) { const r = Math.sqrt(i / 60) * 1.3; const t = i * 2.4; const h = (1.5 - r) * (0.35 + ((i * 29) % 10) / 9); p.push(a(boite(0.13, h, 0.13, [0x7f93ad, 0xa9b6c4, 0x5f7390][i % 3]), Math.cos(t) * r, 0.1, Math.sin(t) * r)); if (i % 2) p.push(a(boite(0.14, 0.04, 0.14, 0xffd070, 2), Math.cos(t) * r, 0.1 + h * 0.7, Math.sin(t) * r)); } return assembler(p); } },
  montagne: { geo: () => relief(24, montagne(1.25, 0)) },
  iceberg: { geo: () => assembler([a(astre(3, (p, c) => { const n = fbm(p.x * 2, p.y * 2, p.z * 2); degrade(c, p.y * 0.5 + 0.5, 0x4fb3d9, 0xbfe9f7, 0xffffff); return { h: (n - 0.4) * 1.1, lueur: 0.12 }; }), 0, 0.3, 0, 0, 0, 0, 0.8, 0.8, 0.7), a(cyl(1.1, 1.1, 0.04, 0x3a93c6, 14), 0, 0, 0)]) },
  ile: { geo: () => assembler([relief(24, (_x, _z, r, c) => { if (r > 0.72) { c.set(0x37a9cf); return { h: 0.02, lueur: 0.1 }; } c.set(r > 0.5 ? 0xf1dca0 : 0x6bb04e); return { h: 0.04 + Math.pow(1 - r / 0.72, 0.8) * 0.3 }; }), a(cyl(0.03, 0.05, 0.7, 0x94683d, 5), 0, 0.25, 0, 0, 0, 0.25), ...[0, 1, 2, 3, 4, 5].map((i) => a(boule(0.22, 0x3f9b45, 1), -0.17 + Math.cos(i) * 0.2, 0.93, Math.sin(i) * 0.2, 0, -i, -0.35, 1.2, 0.16, 0.4)), a(boite(0.2, 0.03, 0.12, 0x94683d), 0.42, 0.14, 0.3)]) },
  desert: { geo: () => assembler([relief(30, (x, z, r, c) => { const d = Math.abs(Math.sin(x * 5 + Math.sin(z * 4))); degrade(c, d, 0xd99c4a, 0xf3c777, 0xffdf9c); return { h: Math.min(1, (1 - r) * 4) * (0.08 + d * 0.13) }; }), a(cone(0.34, 0.42, 0xe0b26a, 4), 0.25, 0.1, -0.1), a(cone(0.24, 0.3, 0xe0b26a, 4), -0.3, 0.1, 0.15), a(cone(0.15, 0.2, 0xe0b26a, 4), -0.02, 0.1, 0.4)]) },
  pays: { geo: () => assembler([relief(34, (x, z, _r, c) => { const n = fbm(x * 1.6 + 2, 1, z * 1.6 + 4); const e = 1 - Math.hypot(x, z) + (n - 0.45) * 1.1; if (e < 0.16) { c.set(0x2f86c4); return { h: 0 }; } degrade(c, n * 1.7 - 0.3, 0x6fae4d, 0xa9bf5c, 0xd6bd78, 0xb08a5c); return { h: 0.1 + Math.max(0, n - 0.45) * 0.9 }; }), a(cyl(0.015, 0.015, 0.8, 0xe4e8ec, 5), 0, 0.15, 0), a(boite(0.4, 0.25, 0.02, 0xff5fa2), 0.2, 0.7, 0), ...[0, 1, 2, 3, 4].map((i) => a(boite(0.05, 0.12, 0.05, 0xffe9a8, 1.6), Math.cos(i * 2) * 0.35, 0.14, Math.sin(i * 2) * 0.35))]) },
  banquise: { geo: () => assembler([relief(26, (x, z, r, c) => { const n = fbm(x * 3, 2, z * 3); degrade(c, n * 1.6 - 0.2, 0xbfe3f2, 0xeefaff, 0xffffff); if (r > 0.86) c.set(0x3a93c6); return { h: r > 0.86 ? 0 : 0.2 + n * 0.25 }; }), a(boule(0.07, 0x23262c, 1), 0.2, 0.42, 0.3, 0, 0, 0, 0.8, 1.3, 0.8), a(boule(0.07, 0x23262c, 1), 0.34, 0.42, 0.24, 0, 0, 0, 0.8, 1.3, 0.8)]) },
  volcan: { geo: () => assembler([relief(34, (x, z, r, c) => { const n = fbm(x * 4, 0, z * 4); const t = Math.atan2(z, x); const coulee = Math.pow(Math.abs(Math.sin(t * 2.5 + n * 2)), 14); if (r < 0.15) { c.set(0xffa030); return { h: 0.95, lueur: 2.6 }; } degrade(c, n * 1.4 - 0.2, 0x3a302e, 0x5b4a44, 0x7a6256); if (coulee > 0.4 && r < 0.8) { c.set(0xff5a14); return { h: Math.pow(1 - r, 1.4) * 1.45, lueur: 2 }; } return { h: Math.pow(1 - r, 1.4) * 1.45 + n * 0.12 * (1 - r) }; }), ...[0, 1, 2, 3, 4].map((i) => a(boule(0.2 + i * 0.06, 0x5b5350, 1), Math.sin(i * 1.3) * 0.12, 1.35 + i * 0.22, Math.cos(i * 1.7) * 0.1))]) },
  montblanc: { geo: () => assembler([relief(40, montagne(1.7, 5)), a(cyl(0.012, 0.012, 0.3, 0xe2362f, 4), 0.0, 1.55, 0), a(boite(0.16, 0.1, 0.01, 0xe2362f, 0.6), 0.08, 1.78, 0)]) },
  chaine: { geo: () => a(relief(46, (x, z, r, c) => { const n = fbm(x * 3.2 + 2, 1, z * 3.2, 5); const crete = Math.max(0, 1 - Math.abs(z + Math.sin(x * 2.5) * 0.18) * 1.5); const h = Math.pow(crete, 1.2) * (0.25 + n * 1.3) * Math.min(1, (1 - r) * 4); if (h > 0.55) c.set(0xf7fbff); else degrade(c, h * 1.8, 0x5c8f45, 0x7f7358, 0x8b8078); return { h }; }), 0, 0, 0, 0, 0, 0, 1.7, 1, 0.75) },
  // ---------------------------------------------------------------- Planète
  satellite: { geo: () => assembler([-1, 0, 1].flatMap((k) => [a(boite(0.4, 0.4, 0.5, 0xe7c65a, 0.2), k * 0.3, k * 1.0, k * 0.4), a(boite(1.0, 0.03, 0.45, 0x2f5fd0, 0.35), k * 0.3 + 0.75, k * 1.0 + 0.2, k * 0.4), a(boite(1.0, 0.03, 0.45, 0x2f5fd0, 0.35), k * 0.3 - 0.75, k * 1.0 + 0.2, k * 0.4), a(cone(0.22, 0.16, 0xf4f5f6, 10), k * 0.3, k + 0.4, k * 0.4)])) },
  asteroide: { geo: patate([0x4d4742, 0x7b7068, 0xa39788], 11) },
  vesta: { geo: patate([0x6b6660, 0x9d968c, 0xd2ccc0], 27) },
  stationspatiale: { geo: () => assembler([a(cyl(0.2, 0.2, 2.2, 0xe4e8ec, 10), -1.1, 0, 0, 0, 0, -PI / 2), a(cyl(0.18, 0.18, 1.3, 0xd0d6dc, 10), 0, 0, -0.65, PI / 2), a(boite(4.2, 0.08, 0.08, 0xb8c0ca), 0, 0.3, 0), ...[-1.9, -1.35, 1.35, 1.9].flatMap((x) => [a(boite(0.42, 0.02, 1.5, 0xc78a2a, 0.4), x, 0.3, 0.95), a(boite(0.42, 0.02, 1.5, 0xc78a2a, 0.4), x, 0.3, -0.95)]), a(tore(0.75, 0.08, 0xf4f5f6, 24, 0.2), 0, 0, 0, 0, PI / 2)]) },
  comete: { geo: () => a(boule(0.16, 0xd9f4ff, 2, 1.6), 0.3, 0, 0), points: { n: 420, f: (_i, p, c) => { const t = Math.pow(R(), 1.4); p.set(0.32 - t * 0.85, gauss() * (0.05 + t * 0.2) + t * 0.18, gauss() * (0.05 + t * 0.2)); c.set(R() < 0.5 ? 0x8fdcff : 0xfff0d0).multiplyScalar((1 - t) * 0.6 + 0.05); return 14 + R() * 26; } } },
  ceres: { geo: () => demi(astre(12, rocheuse([0x55514d, 0x7c7771, 0xa19a90], 0.09, 2, 3))) },
  pluton: { geo: () => demi(astre(14, (p, c) => { const n = fbm(p.x * 2 + 1, p.y * 2, p.z * 2); degrade(c, n * 1.8 - 0.35, 0x6e4a35, 0xb98f6e, 0xe6d3b8); const hx = (p.x) * 2.1, hy = (p.y + 0.1) * 2.1; const coeur = Math.pow(hx * hx + hy * hy - 0.45, 3) - hx * hx * hy * hy * hy; if (p.z > 0 && coeur < 0) c.set(0xfff4e2); return { h: (n - 0.45) * 0.04 }; })) },
  mercure: { geo: () => demi(astre(14, rocheuse([0x5e5650, 0x8d8176, 0xb7a898], 0.07, 2.8, 8))) },
  mars: { geo: () => demi(astre(16, (p, c) => { const r = rocheuse([0x7c2f1a, 0xc1532b, 0xe08a4f], 0.05, 2.2, 14)(p, c); if (p.y > 0.9) c.set(0xf8f4ee); return r; })) },
  venus: { geo: () => demi(astre(16, gazeuse([0xd9a24a, 0xf2d08a, 0xfff0c4], 5))) },
  lune: { geo: () => demi(astre(20, rocheuse([0x7f7d7a, 0xb5b2ac, 0xe6e3dc], 0.07, 1.9, 31))) },
  terre: { geo: () => demi(astre(24, terre)) },
  // ---------------------------------------------------------------- Système solaire
  ceinture: { geo: () => assembler(Array.from({ length: 26 }, (_, i) => a(boule(0.12 + (i % 5) * 0.035, [0x6d645c, 0x8f8478, 0x56504a][i % 3], 0), Math.cos(i * 0.24) * (1.3 + Math.sin(i * 5) * 0.2), Math.sin(i * 7) * 0.12, Math.sin(i * 0.24) * (1.3 + Math.sin(i * 5) * 0.2), i, i * 2, 0))) },
  uranus: { geo: () => assembler([demi(astre(14, gazeuse([0x7fd6dc, 0x9ce4e6, 0xb9f0ee], 4))), a(anneau(0.68, 0.76, 0xcfeef0, 0.2), 0, 0, 0, 0.2, 1.2, 0)]) },
  neptune: { geo: () => demi(astre(16, gazeuse([0x1f3fb0, 0x3566e0, 0x6fa0ff], 7, 0x18308a))) },
  saturne: { geo: () => assembler([demi(astre(16, gazeuse([0xb98f56, 0xe3c388, 0xf6e3b4], 13))), ...[[0.62, 0.74, 0xc9ae7e], [0.76, 0.93, 0xf0dcae], [0.96, 1.04, 0xa68d62], [1.06, 1.12, 0xe6cf9e]].map(([r1, r2, c]) => a(anneau(r1, r2, c, 0.25), 0, 0, 0, PI / 2 - 0.35, 0.18, 0))]) },
  jupiter: { geo: () => demi(astre(22, gazeuse([0x9a5a36, 0xd9a878, 0xf6e6cc, 0xc98a5a], 14, 0xc8442a))) },
  nainebrune: { geo: () => demi(astre(14, (p, c) => { gazeuse([0x3a0f1c, 0x7d2430, 0xc24a34], 9)(p, c); return { lueur: 0.6 }; })) },
  nainerouge: { geo: () => demi(astre(12, soleil([0x8a1408, 0xff4a1c, 0xffa060], 1.3))) },
  naineblanche: { geo: () => a(astre(8, soleil([0xbfe0ff, 0xffffff], 2)), 0, 0, 0, 0, 0, 0, 0.3), points: { n: 160, f: amas([0xbfe0ff, 0xffffff], 1.6, 40, 0.18) } },
  etoilebleue: { geo: () => a(astre(12, soleil([0x2f6fff, 0x7fc0ff, 0xe6f6ff], 1.5)), 0, 0, 0, 0, 0, 0, 0.38), points: { n: 160, f: amas([0x4f8fff, 0x9fd0ff], 0.7, 60, 0.12) } },
  soleil: { geo: () => a(astre(18, soleil([0xd84a08, 0xff9a1c, 0xffe07a], 1.5)), 0, 0, 0, 0, 0, 0, 0.42), points: { n: 260, f: amas([0xff7a1c, 0xffc04a], 0.5, 70, 0.16) } },
  geanterouge: { geo: () => a(astre(18, soleil([0x7d0f0a, 0xe03a18, 0xff8a4a], 1.0)), 0, 0, 0, 0, 0, 0, 0.45), points: { n: 240, f: amas([0xff3a1c, 0xb01c2c], 0.4, 80, 0.12) } },
  // ---------------------------------------------------------------- Galaxie
  pulsar: { geo: () => assembler([boule(0.12, 0xe6f6ff, 2, 2.6), a(cone(0.09, 0.42, 0x7fc8ff, 8, 1.4), 0, 0.5, 0, PI), a(cone(0.09, 0.42, 0x7fc8ff, 8, 1.4), 0, -0.5, 0)]), points: { n: 220, f: (_i, p, c) => { const t = R() * PI * 2; const r = 0.2 + R() * 0.28; p.set(Math.cos(t) * r, gauss() * 0.02, Math.sin(t) * r); c.set(0x8f7fff).multiplyScalar(0.5); return 14; } } },
  etoilesdoubles: { geo: () => assembler([a(astre(8, soleil([0xff7a2c, 0xffd070], 1.5)), -0.25, 0, 0, 0, 0, 0, 0.2), a(astre(8, soleil([0x5f9fff, 0xe6f6ff], 1.7)), 0.3, 0, 0, 0, 0, 0, 0.13)]), points: { n: 260, f: (_i, p, c) => { const t = R(); p.set(-0.25 + t * 0.55, Math.sin(t * PI) * 0.12 + gauss() * 0.02, Math.sin(t * PI * 2) * 0.12); c.set(0xffb070).multiplyScalar(0.5); return 16; } } },
  amasouvert: { points: { n: 90, f: (i, p, c) => { amas([0x9fd0ff, 0xffffff, 0xffe0a0], 0.8, 30, 1)(i, p, c); return R() < 0.15 ? 60 : 22; } } },
  nebuleuse: { points: { n: 420, f: gaz([0x2a4fd0, 0xb03fc0, 0xff5f8f, 0xffc070], 0.13) } },
  amasglobulaire: { points: { n: 1100, f: amas([0xffe0a0, 0xffc070, 0xffffff, 0xff9060], 1.9, 12, 0.8) } },
  supernova: { geo: () => boule(0.07, 0xffffff, 2, 3), points: { n: 900, f: (_i, p, c) => { const u = R() * 2 - 1, t = R() * PI * 2, s = Math.sqrt(1 - u * u); const d = fbm(s * Math.cos(t) * 3 + 4, u * 3, s * Math.sin(t) * 3, 3); const r = 0.22 + d * 0.5 + gauss() * 0.02; p.set(r * s * Math.cos(t), r * u, r * s * Math.sin(t)); degrade(c, r * 2.4 - 0.3, 0x9fe0ff, 0xff9a4a, 0xff3a5a); c.multiplyScalar(0.45); return 12 + R() * 16; } } },
  bras: { points: { n: 1000, f: (_i, p, c) => { const t = R(); const l = gauss() * 0.07 * (1.2 - t); const an = t * 2.4; const r = 0.12 + t * 0.4; p.set(Math.cos(an) * r + l, gauss() * 0.02, Math.sin(an) * r + l); c.set(R() < 0.12 ? 0xff7fae : 0x8fb8ff).multiplyScalar(0.3 + R() * 0.5); return 10 + R() * 14; } } },
  galaxienaine: { points: { n: 600, f: spirale(0xffe0a0, 0x9fb8ff, 1, 3, 0.06) } },
  sgra: { geo: () => assembler([boule(0.17, 0x000000, 3)]), points: { n: 1300, f: (_i, p, c) => { const r = 0.2 + Math.pow(R(), 1.6) * 0.3; const t = R() * PI * 2; p.set(Math.cos(t) * r, gauss() * 0.012 + Math.sin(t) * r * 0.35, Math.sin(t) * r); degrade(c, (r - 0.2) * 3, 0xf0f8ff, 0x6fa8ff, 0x7a3fe0); c.multiplyScalar(0.55); return 10 + R() * 12; } } },
  andromede: { points: { n: 3200, f: spirale(0xffe2b0, 0x7fa8ff, 2, 6.5, 0.012) } },
  // ---------------------------------------------------------------- Univers
  spirale: { points: { n: 900, f: spirale(0xffe2b0, 0x7fa8ff, 2, 5) } },
  elliptique: { points: { n: 800, f: (i, p, c) => { const g = amas([0xffd9a0, 0xffc080, 0xffe8c8], 2, 14, 0.55)(i, p, c); p.y *= 0.65; return g; } } },
  quasar: { geo: () => assembler([boule(0.05, 0xffffff, 2, 3), a(cone(0.035, 0.5, 0x9fd0ff, 8, 1.8), 0, 0.5, 0, PI), a(cone(0.035, 0.5, 0x9fd0ff, 8, 1.8), 0, -0.5, 0)]), points: { n: 700, f: spirale(0xffffff, 0xff9a4a, 2, 4) } },
  amasgalaxies: { points: { n: 1100, f: sousGalaxies(14, [0.5, 0.35, 0.5], [0xffd9a0, 0x9fb8ff, 0xffb0c0]) } },
  matierenoire: { points: { n: 240, f: gaz([0x1a0f4a, 0x3a1f8a, 0x5f3fd0], 0.12) } },
  superamas: { points: { n: 1500, f: sousGalaxies(24, [0.6, 0.25, 0.4], [0xffd9a0, 0x9fb8ff, 0xc0a0ff]) } },
  filament: { points: { n: 1100, f: (_i, p, c) => { const t = R() * 2 - 1; const n = Math.floor((t + 1) * 5); const e = 0.02 + 0.03 * Math.abs(Math.sin(n * 2.3)); p.set(t * 0.5, Math.sin(t * 4) * 0.12 + gauss() * e, Math.cos(t * 3) * 0.12 + gauss() * e); c.set(R() < 0.3 ? 0xffd0a0 : 0x8f8fff).multiplyScalar(0.4 + R() * 0.5); return 10 + R() * 14; } } },
  vide: { points: { n: 260, f: (_i, p, c) => { const u = R() * 2 - 1, t = R() * PI * 2, s = Math.sqrt(1 - u * u); p.set(0.48 * s * Math.cos(t), 0.48 * u, 0.48 * s * Math.sin(t)); c.set(0x6f7fbf).multiplyScalar(0.5); return 12; } } },
  attracteur: { geo: () => boule(0.05, 0xfff0d0, 2, 3), points: { n: 2400, f: (_i, p, c) => { const b = Math.floor(R() * 9); const t = Math.pow(R(), 1.3); const an = b * 0.7 + t * 0.8, inc = Math.sin(b * 2.1) * 0.7; const r = t * 0.5; p.set(Math.cos(an) * r + gauss() * 0.02, Math.sin(inc) * r + gauss() * 0.02, Math.sin(an) * r + gauss() * 0.02); degrade(c, t, 0xfff0d0, 0xff9a5a, 0x8f5fff); c.multiplyScalar(0.55); return 9 + R() * 14; } } },
  mur: { points: { n: 3000, f: (i, p, c) => { const x = R() * 2 - 1, y = R() * 2 - 1; const n = fbm(x * 4 + 9, y * 4, 1, 3); const m = Math.abs(n - 0.45) < 0.06 ? 1 : 0.25; p.set(x * 0.5, y * 0.24, gauss() * 0.03 + Math.sin(x * 3) * 0.08); c.set([0xffd9a0, 0x9fb8ff, 0xff9fc0][i % 3]).multiplyScalar(m * 0.8); return m > 0.5 ? 15 : 8; } } },
};

function montagne(h: number, g: number) {
  return (x: number, z: number, r: number, c: THREE.Color) => {
    const n = fbm(x * 3 + g, 0, z * 3 + g, 5);
    const crete = 1 - Math.abs(fbm(x * 2.2 + 9 + g, 3, z * 2.2, 3) - 0.45) * 2.2;
    const y = Math.pow(Math.max(0, 1 - r), 1.25) * h * (0.55 + 0.75 * n) * crete + (r < 1 ? n * 0.05 : 0);
    if (y > h * 0.3 + n * 0.25) c.set(0xf8fbff);
    else degrade(c, y / (h * 0.45), 0x5d9445, 0x7c7a58, 0x8a7f78);
    return { h: y };
  };
}

const ESPACE = 4;

export interface Atelier {
  /** Nouvel exemplaire d'un objet (géométrie partagée), taille 1. */
  creer: (id: string) => THREE.Object3D;
  /** Construit d'avance les modèles d'une échelle, un par appel ; renvoie false quand tout est prêt. */
  preparer: (echelle: number) => boolean;
  liberer: (echelle: number) => void;
  dispose: () => void;
}

/** Fabrique les modèles à la demande et garde leurs géométries en cache par échelle. */
export function creerAtelier(mat: THREE.Material, u: UniformesMaree): Atelier {
  const cache = new Map<string, { geo?: G; pts?: THREE.Points }>();
  const matPts = matierePoints(u);

  const prendre = (id: string) => {
    let e = cache.get(id);
    if (!e) {
      const m = MODELES[id];
      if (!m) throw new Error(`Modèle inconnu : ${id}`);
      const echelle = MENUS.findIndex((x) => x.bouchees.some((b) => b.id === id) || x.morceaux.some((b) => b.id === id));
      const centrer = echelle >= ESPACE;
      e = {};
      if (m.geo) {
        const g = m.geo();
        // Avec un nuage de points, la géométrie est déjà à la bonne échelle.
        e.geo = m.points ? g : normaliser(g, centrer);
      }
      if (m.points) e.pts = nuage(m.points.n, matPts, m.points.f);
      cache.set(id, e);
    }
    return e;
  };

  const idsDe = (i: number) => [...MENUS[i].bouchees, ...MENUS[i].morceaux].map((b) => b.id);

  return {
    creer: (id) => {
      const e = prendre(id);
      const o = new THREE.Group();
      if (e.geo) {
        const m = new THREE.Mesh(e.geo, mat);
        m.frustumCulled = false;
        o.add(m);
      }
      if (e.pts) {
        const p = new THREE.Points(e.pts.geometry, matPts);
        p.frustumCulled = false;
        o.add(p);
      }
      return o;
    },
    preparer: (i) => {
      for (const id of idsDe(i)) {
        if (!cache.has(id)) {
          prendre(id);
          return true;
        }
      }
      return false;
    },
    liberer: (i) => {
      for (const id of idsDe(i)) {
        const e = cache.get(id);
        e?.geo?.dispose();
        e?.pts?.geometry.dispose();
        cache.delete(id);
      }
    },
    dispose: () => {
      for (const e of cache.values()) {
        e.geo?.dispose();
        e.pts?.geometry.dispose();
      }
      cache.clear();
      matPts.dispose();
    },
  };
}
