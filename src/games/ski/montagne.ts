import * as THREE from 'three';
import { brancher, matiereNeige, type Lumiere } from './matiere';
import { alea, axePiste, COLS, colonnes, cretes, DEMI_PISTE, foret, lisser, PAS, RANGS, Sol, surPiste, Z0 } from './relief';

const RANGS_BLOC = 24;
const BLOCS = RANGS / RANGS_BLOC;
const LONG_BLOC = RANGS_BLOC * PAS;

export interface Montagne {
  groupe: THREE.Group;
  /** Choisit la finesse de chaque bloc selon la distance. `arbres` : densité de 0 à 1. */
  detail: (cam: THREE.Vector3, arbres: number) => void;
}

/** Indices partagés : un bloc de grille au pas 1, 2 ou 4, plus des jupes qui cachent les raccords. */
function indices(pas: number): THREE.BufferAttribute {
  const n = COLS + 1;
  const t: number[] = [];
  for (let j = 0; j < RANGS_BLOC; j += pas)
    for (let i = 0; i < COLS; i += pas) {
      const a = j * n + i;
      const b = a + pas;
      const c = (j + pas) * n + i;
      const d = c + pas;
      t.push(a, c, b, b, c, d);
    }
  const jupe = (RANGS_BLOC + 1) * n;
  for (let i = 0; i < COLS; i += pas) {
    t.push(i, i + pas, jupe + i, i + pas, jupe + i + pas, jupe + i);
    const h = RANGS_BLOC * n + i;
    const k = jupe + n + i;
    t.push(h, k, h + pas, h + pas, k, k + pas);
  }
  return new THREE.BufferAttribute(new Uint16Array(t), 1);
}

function solMaille(sol: Sol, mat: THREE.Material): THREE.Mesh[] {
  const n = COLS + 1;
  const Y = sol.y;
  const res: THREE.Mesh[] = [];
  for (let b = 0; b < BLOCS; b++) {
    const total = (RANGS_BLOC + 3) * n;
    const pos = new Float32Array(total * 3);
    const nor = new Float32Array(total * 3);
    const zon = new Uint8Array(total * 4);
    let k = 0;
    const sommet = (i: number, j: number, creux: number) => {
      const o = j * n + i;
      const x = colonnes[i];
      const z = Z0 + j * PAS;
      pos.set([x, Y[o] - creux, z], k * 3);
      const i0 = Math.max(0, i - 1);
      const i1 = Math.min(COLS, i + 1);
      const j0 = Math.max(0, j - 1);
      const j1 = Math.min(RANGS, j + 1);
      const dx = (Y[j * n + i1] - Y[j * n + i0]) / (colonnes[i1] - colonnes[i0]);
      const dz = (Y[j1 * n + i] - Y[j0 * n + i]) / ((j1 - j0) * PAS);
      const l = 1 / Math.hypot(dx, 1, dz);
      nor.set([-dx * l, l, -dz * l], k * 3);
      if (Math.abs(x) < 330) for (let p = 0; p < 3; p++) zon[k * 4 + p] = surPiste(p, x, z) * 255;
      zon[k * 4 + 3] = foret(x, z) * 255;
      k++;
    };
    const j0 = b * RANGS_BLOC;
    for (let j = 0; j <= RANGS_BLOC; j++) for (let i = 0; i < n; i++) sommet(i, j0 + j, 0);
    for (let i = 0; i < n; i++) sommet(i, j0, 14);
    for (let i = 0; i < n; i++) sommet(i, j0 + RANGS_BLOC, 14);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('zones', new THREE.BufferAttribute(zon, 4, true));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    res.push(m);
  }
  return res;
}

/** Chaînes de montagnes qui percent la mer de nuages, tout autour. */
function lointain(mat: THREE.Material): THREE.Mesh {
  const A = 260;
  const R = 34;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= R; j++) {
    const r = 2500 + 10300 * (j / R) ** 1.35;
    for (let i = 0; i <= A; i++) {
      const a = (i / A) * Math.PI * 2;
      const x = Math.sin(a) * r;
      const z = 1700 + Math.cos(a) * r;
      const sud = 0.62 + 0.38 * lisser(-0.9, 0.3, Math.cos(a));
      const c = cretes(x / 2700 + 11.3, z / 2700 - 4.1, 6);
      const y = -520 + lisser(2500, 5400, r) * (c * 2650 * sud + 90) * (1 - 0.75 * lisser(11000, 12800, r));
      pos.push(x, y, z);
      if (j < R && i < A) {
        const o = j * (A + 1) + i;
        idx.push(o, o + A + 1, o + 1, o + 1, o + A + 1, o + A + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('zones', new THREE.BufferAttribute(new Uint8Array((pos.length / 3) * 4), 4, true));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  return m;
}

/** Sapin enneigé : étages de branches, neige dessus, vert dessous. */
function sapin(etages: number, cotes: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const v = (x: number, y: number, z: number, c: THREE.Color) => {
    pos.push(x, y, z);
    col.push(c.r, c.g, c.b);
    return pos.length / 3 - 1;
  };
  const neige = new THREE.Color('#eef5ff');
  const givre = new THREE.Color('#7fa39f');
  const vert = new THREE.Color('#1c4a38');
  const sombre = new THREE.Color('#0e2622');
  const bois = new THREE.Color('#3a2a22');
  const h = 9.5;
  if (etages > 1)
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * 6.283;
      const b = ((k + 1) / 4) * 6.283;
      const [p, q, r, s] = [
        v(Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24, bois), v(Math.cos(b) * 0.24, 0, Math.sin(b) * 0.24, bois),
        v(Math.cos(a) * 0.2, 1.6, Math.sin(a) * 0.2, bois), v(Math.cos(b) * 0.2, 1.6, Math.sin(b) * 0.2, bois),
      ];
      idx.push(p, r, q, q, r, s);
    }
  for (let e = 0; e < etages; e++) {
    const f = e / etages;
    const bas = 0.9 + (h - 0.9) * f * 0.93;
    const rayon = 2.35 * (1 - f) ** 0.85 + 0.3;
    const haut = bas + (h - bas) * (e === etages - 1 ? 1 : 0.62);
    const sommet = v(0, haut, 0, neige);
    const debut = pos.length / 3;
    for (let k = 0; k < cotes; k++) {
      const a = ((k + (e % 2) * 0.5) / cotes) * 6.283;
      const pli = 1 - 0.2 * (k % 2);
      const x = Math.cos(a);
      const z = Math.sin(a);
      v(x * rayon * 0.62 * pli, bas + (haut - bas) * 0.36, z * rayon * 0.62 * pli, k % 3 ? neige : givre);
      v(x * rayon * pli, bas - 0.25 * pli, z * rayon * pli, k % 2 ? vert : givre);
      v(x * rayon * 0.3, bas + 0.25, z * rayon * 0.3, sombre);
    }
    for (let k = 0; k < cotes; k++) {
      const a = debut + k * 3;
      const b = debut + ((k + 1) % cotes) * 3;
      idx.push(sommet, b, a, a, b, a + 1, b, b + 1, a + 1);
      if (etages > 1) idx.push(a + 1, b + 1, a + 2, b + 1, b + 2, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function rocher(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const s = 0.8 + 0.4 * Math.abs(Math.sin(p.getX(i) * 7.1 + p.getY(i) * 3.3 + p.getZ(i) * 5.7));
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.75, p.getZ(i) * s);
    c.set(p.getY(i) > 0.18 ? '#eaf1fb' : '#4a4650').toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function creerMontagne(u: Lumiere, sol: Sol): Montagne {
  const groupe = new THREE.Group();
  const matNeige = matiereNeige(u);
  const niveaux = [indices(1), indices(2), indices(4)];
  const blocs = solMaille(sol, matNeige);
  for (const b of blocs) {
    b.geometry.setIndex(niveaux[2]);
    groupe.add(b);
  }
  groupe.add(lointain(matNeige));

  const matArbre = brancher(new THREE.MeshLambertMaterial({ vertexColors: true }), u);
  const formes = [sapin(4, 8), sapin(3, 5), sapin(1, 5)];
  const forets: { meshes: THREE.InstancedMesh[]; n: number; z: number }[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  for (let b = 0; b < BLOCS; b++) {
    const z0 = Z0 + b * LONG_BLOC;
    if (z0 > 3100) continue;
    const r = alea(b * 97 + 5);
    const poses: THREE.Matrix4[] = [];
    const planter = (x: number, z: number, d: number) => {
      if (r() > d) return;
      const t = (0.62 + r() * 0.75) * (1 - 0.4 * lisser(1700, 2900, z));
      p.set(x, sol.sous(x, z) - 0.35, z);
      q.setFromEuler(e.set((r() - 0.5) * 0.08, r() * 6.28, (r() - 0.5) * 0.08));
      poses.push(m.clone().compose(p, q, s.set(t * (0.85 + r() * 0.3), t * (0.9 + r() * 0.35), t)));
    };
    // Lisières serrées : ce sont elles qui défilent
    for (let k = 0; k < 190; k++) {
      const z = z0 + r() * LONG_BLOC;
      const x = axePiste(k % 3, z) + (r() < 0.5 ? -1 : 1) * (DEMI_PISTE + 4.8 + r() ** 1.6 * 16);
      planter(x, z, foret(x, z));
    }
    for (let k = 0; k < 380; k++) {
      const z = z0 + r() * LONG_BLOC;
      const x = (r() * 2 - 1) * 460;
      planter(x, z, foret(x, z) * 0.9);
    }
    if (!poses.length) continue;
    const base = new THREE.InstancedMesh(formes[0], matArbre, poses.length);
    poses.forEach((x, i) => base.setMatrixAt(i, x));
    base.computeBoundingSphere();
    const meshes = formes.map((f, i) => {
      const im = i ? new THREE.InstancedMesh(f, matArbre, 1) : base;
      if (i) {
        im.instanceMatrix = base.instanceMatrix;
        im.count = poses.length;
        im.boundingSphere = base.boundingSphere;
      }
      im.castShadow = i === 0;
      im.visible = false;
      groupe.add(im);
      return im;
    });
    forets.push({ meshes, n: poses.length, z: z0 + LONG_BLOC / 2 });
  }

  const r = alea(3);
  const pierres = new THREE.InstancedMesh(rocher(), matArbre, 150);
  let k = 0;
  while (k < 150) {
    const z = 1300 + r() * 2700;
    const x = (r() * 2 - 1) * 330;
    if (Math.abs(x) < 24 || [0, 1, 2].some((n) => Math.abs(x - axePiste(n, z)) < DEMI_PISTE + 7) || (z > 1350 && x > axePiste(0, z) && x < axePiste(1, z))) continue;
    const t = 0.8 + r() ** 3 * 5;
    pierres.setMatrixAt(k++, m.compose(p.set(x, sol.sous(x, z), z), q.setFromEuler(e.set(r(), r() * 6, r())), s.set(t * 1.3, t, t)));
  }
  pierres.castShadow = true;
  pierres.frustumCulled = false;
  groupe.add(pierres);

  return {
    groupe,
    detail: (cam, arbres) => {
      for (let b = 0; b < BLOCS; b++) {
        const d = Math.abs(Z0 + (b + 0.5) * LONG_BLOC - cam.z) - LONG_BLOC / 2;
        const haut = Math.max(0, cam.y - sol.sous(cam.x, cam.z) - 30);
        const i = d + haut < 170 ? 0 : d + haut < 700 ? 1 : 2;
        if (blocs[b].geometry.index !== niveaux[i]) blocs[b].geometry.setIndex(niveaux[i]);
      }
      for (const f of forets) {
        const d = Math.abs(f.z - cam.z) - LONG_BLOC / 2;
        const i = d < 34 * arbres ? 0 : d < 240 * arbres + 60 ? 1 : 2;
        const n = Math.ceil(f.n * Math.min(1, arbres + 0.15));
        f.meshes.forEach((x, j) => {
          x.visible = j === i;
          x.count = n;
        });
      }
    },
  };
}
