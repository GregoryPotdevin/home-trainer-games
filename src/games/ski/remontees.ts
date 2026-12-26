import * as THREE from 'three';
import { Maille } from './formes';
import { mixer, type Sol, X_CABINE } from './relief';

const ECART_PYLONES = 118;
const ECART_SIEGES = 30;
const Z_DEPART = 34;
export const X_SIEGE = 2.7;
/** Hauteur du câble au-dessus de l'assise. */
export const SUSPENTE = 3.1;

export interface Remontees {
  groupe: THREE.Group;
  /** `z` : notre siège (null au repos) ; `chaine` : avance du câble. */
  animer: (centre: number, z: number | null, chaine: number, t: number) => void;
  /** Longueur de la ligne et place de la gare d'arrivée. */
  regler: (fin: number, cabine: boolean) => void;
  gare: (z: number) => void;
  /** Altitude de l'assise du télésiège à cette position. */
  assise: (z: number) => number;
  yCable: (z: number) => number;
}

export function creerRemontees(sol: Sol, mat: THREE.Material): Remontees {
  const groupe = new THREE.Group();
  const nb = 34;
  const tete = (x: number, k: number) => sol.sous(x, Z_DEPART + k * ECART_PYLONES) + (k === 0 ? 6.2 : 11.5);
  const cable = (x: number, z: number) => {
    const r = Math.max(0, (z - Z_DEPART) / ECART_PYLONES);
    const k = Math.floor(r);
    const u = r - k;
    return mixer(tete(x, k), tete(x, k + 1), u) - 7.5 * u * (1 - u);
  };

  const ligneCable = (x: number, decal: number, fin: number) => {
    const pos: number[] = [];
    const idx: number[] = [];
    const n = Math.floor((fin - Z_DEPART) / 9);
    for (let i = 0; i <= n; i++) {
      const z = Z_DEPART + ((fin - Z_DEPART) * i) / n;
      const y = cable(x, z);
      for (let a = 0; a < 3; a++) pos.push(x + decal + Math.cos(a * 2.094) * 0.045, y + Math.sin(a * 2.094) * 0.045, z);
      if (i < n)
        for (let a = 0; a < 3; a++) {
          const p = i * 3 + a;
          const q = i * 3 + ((a + 1) % 3);
          idx.push(p, q, p + 3, q, q + 3, p + 3);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(0.05), 3));
    g.setAttribute('lueur', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    return m;
  };

  const pylone = (() => {
    const m = new Maille();
    m.tube(0.28, 0.5, 14, 0, -7.2, 0, '#5d6b78', {}, 10).boite(7.4, 0.36, 0.5, 0, -0.3, 0, '#5d6b78');
    for (const s of [-1, 1]) m.boite(0.35, 0.34, 3.6, s * X_SIEGE, -0.18, 0, '#e2a72e').boite(0.8, 0.12, 3.6, s * (X_SIEGE + 0.6), -0.5, 0, '#8c97a3');
    m.boite(7.2, 0.14, 0.6, 0, -0.03, 0, '#f2f7ff');
    return m.geometrie();
  })();
  const siege = (() => {
    // Face à l'amont (+z). Origine : le câble.
    const m = new Maille();
    m.boite(0.22, 0.3, 0.9, 0, -0.05, 0, '#39424d').boite(0.1, SUSPENTE - 0.5, 0.1, 0, -SUSPENTE / 2 + 0.05, -0.55, '#39424d', { rx: 0 }).boite(0.1, 0.1, 0.6, 0, -0.3, -0.28, '#39424d');
    m.boite(2.5, 0.09, 0.09, 0, -SUSPENTE + 0.75, -0.5, '#39424d');
    m.boite(2.35, 0.14, 0.62, 0, -SUSPENTE - 0.08, 0, '#b8372a').boite(2.35, 0.8, 0.12, 0, -SUSPENTE + 0.38, -0.36, '#b8372a', { rx: -0.16 });
    for (const s of [-1.22, 1.22]) m.boite(0.08, 1.1, 0.08, s, -SUSPENTE + 0.25, -0.38, '#39424d').boite(0.08, 0.08, 0.95, s, -SUSPENTE + 0.35, 0.08, '#39424d');
    m.boite(2.5, 0.07, 0.07, 0, -SUSPENTE + 0.36, 0.55, '#39424d').boite(2.3, 0.06, 0.1, 0, -SUSPENTE - 0.62, 0.62, '#39424d');
    for (const s of [-0.5, 0.5]) m.boite(0.05, 1, 0.05, s, -SUSPENTE - 0.13, 0.6, '#39424d');
    m.boite(2.3, 0.07, 0.1, 0, -SUSPENTE + 0.8, -0.42, '#f2f7ff');
    return m.geometrie();
  })();
  const oeuf = (() => {
    const m = new Maille();
    m.boite(0.14, 2.4, 0.14, 0, -1.2, 0, '#39424d').boite(0.5, 0.3, 1.2, 0, -0.05, 0, '#39424d');
    m.boite(2.5, 1.2, 2.9, 0, -4.2, 0, '#d0321f').boite(2.35, 1.35, 2.7, 0, -3, 0, '#2a3a52', { lueur: [0.9, 0.5, 0.2] }).boite(2.5, 0.3, 2.9, 0, -2.25, 0, '#d0321f').boite(2.2, 0.18, 2.6, 0, -2.02, 0, '#f2f7ff');
    for (const x of [-1.2, 1.2]) for (const z of [-1.38, 0, 1.38]) m.boite(0.12, 1.4, 0.12, x, -3, z, '#d0321f');
    return m.geometrie();
  })();
  const garde = (() => {
    const m = new Maille();
    m.boite(9.5, 1.1, 14, 0, 7, 0, '#c43c2d').boite(10, 0.6, 14.6, 0, 7.8, 0, '#f2f7ff');
    m.boite(9.7, 0.4, 14.2, 0, 6.5, 0, '#f6ead2', { lueur: [0.9, 0.5, 0.2] });
    for (const z of [-4.6, 4.6]) m.boite(1.4, 8, 1.4, 0, 2.6, z, '#6b7884');
    m.tube(X_SIEGE, X_SIEGE, 0.35, 0, 6.2, 5, '#e2a72e', {}, 24);
    return m.geometrie();
  })();

  const inst = (g: THREE.BufferGeometry, n: number) => {
    const m = new THREE.InstancedMesh(g, mat, n);
    m.frustumCulled = false;
    m.castShadow = true;
    m.count = 0;
    groupe.add(m);
    return m;
  };
  const pyl = inst(pylone, nb);
  const pyl2 = inst(pylone, 26);
  const sieges = inst(siege, 46);
  const oeufs = inst(oeuf, 44);
  const bas = new THREE.Mesh(garde, mat);
  const haut = new THREE.Mesh(garde, mat);
  const bas2 = new THREE.Mesh(garde, mat);
  for (const g of [bas, haut, bas2]) g.castShadow = true;
  bas.position.set(0, tete(0, 0) - 6.2, Z_DEPART);
  bas2.position.set(X_CABINE, tete(X_CABINE, 0) - 6.2, Z_DEPART);
  groupe.add(bas, haut, bas2);

  let cables: THREE.Mesh[] = [];
  let fin = 2100;
  let cabine = false;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const un = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3();
  const place = (im: THREE.InstancedMesh, i: number, x: number, y: number, z: number, ry: number, rz = 0, rx = 0) =>
    im.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), un));

  const refaire = () => {
    for (const c of cables) {
      groupe.remove(c);
      c.geometry.dispose();
    }
    cables = [ligneCable(0, X_SIEGE, fin), ligneCable(0, -X_SIEGE, fin)];
    pyl.count = Math.min(nb, Math.floor((fin - 14 - Z_DEPART) / ECART_PYLONES));
    for (let k = 1; k <= pyl.count; k++) place(pyl, k - 1, 0, tete(0, k), Z_DEPART + k * ECART_PYLONES, 0);
    pyl.instanceMatrix.needsUpdate = true;
    if (cabine) {
      const f = 2740;
      cables.push(ligneCable(X_CABINE, X_SIEGE, f), ligneCable(X_CABINE, -X_SIEGE, f));
      pyl2.count = Math.floor((f - Z_DEPART) / ECART_PYLONES);
      for (let k = 1; k <= pyl2.count; k++) place(pyl2, k - 1, X_CABINE, tete(X_CABINE, k), Z_DEPART + k * ECART_PYLONES, 0);
      pyl2.instanceMatrix.needsUpdate = true;
    } else pyl2.count = 0;
    bas2.visible = cabine;
    groupe.add(...cables);
    haut.position.set(0, cable(0, fin) - 6.2, fin);
  };

  return {
    groupe,
    yCable: (z) => cable(0, z),
    assise: (z) => cable(0, z) - SUSPENTE,
    regler: (f, c) => {
      if (f === fin && c === cabine && cables.length) return;
      fin = f;
      cabine = c;
      refaire();
    },
    gare: (z) => {
      if (Math.abs(z - fin) < 0.5) return;
      fin = z;
      refaire();
    },
    animer: (centre, z, chaine, t) => {
      let n = 0;
      const base = z ?? chaine;
      for (let k = -11; k <= 11 && n < 45; k++) {
        const a = Math.round((centre - base) / ECART_SIEGES) * ECART_SIEGES + base + k * ECART_SIEGES;
        if (a > Z_DEPART && a < fin) place(sieges, n++, X_SIEGE, cable(0, a), a, 0, Math.sin(t * 0.9 + a * 1.7) * 0.02);
        const d = Math.round((centre + base) / ECART_SIEGES) * ECART_SIEGES - base + 11 + k * ECART_SIEGES;
        if (d > Z_DEPART && d < fin) place(sieges, n++, -X_SIEGE, cable(0, d), d, Math.PI, Math.sin(t + d) * 0.03);
      }
      sieges.count = n;
      sieges.instanceMatrix.needsUpdate = true;
      n = 0;
      if (cabine)
        for (let k = 0; k < 22; k++) {
          const l = 2740 - Z_DEPART;
          const a = Z_DEPART + ((t * 6 + k * 123) % l);
          place(oeufs, n++, X_CABINE + X_SIEGE, cable(X_CABINE, a), a, 0, Math.sin(t * 0.8 + k) * 0.03);
          place(oeufs, n++, X_CABINE - X_SIEGE, cable(X_CABINE, Z_DEPART + 2740 - a), Z_DEPART + 2740 - a, Math.PI, Math.sin(t * 0.8 + k * 2) * 0.03);
        }
      oeufs.count = n;
      oeufs.instanceMatrix.needsUpdate = true;
    },
  };
}
