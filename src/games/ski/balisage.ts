import * as THREE from 'three';
import { creerHalos, Maille } from './formes';
import type { Lumiere } from './matiere';
import { abscisse, ELAN_SPRINT, Z_TREMPLIN, type Etape } from './logique';
import { silhouette } from './personnages';
import { alea, axePiste, DEMI_PISTE, type Sol } from './relief';
import { X_SIEGE, type Remontees } from './remontees';

const GRAND = { l: 17, h: 2.4, large: 5 };
const PETIT = { l: 10, h: 0.95, large: 3.4 };

/** Hauteur de la bosse de lancement sous les skis. */
export function bosse(e: Etape, z: number): number {
  for (const q of e.tremplins) {
    const g = q === Z_TREMPLIN ? GRAND : PETIT;
    const d = z - q;
    if (d >= 0 && d < g.l) return g.h * (1 - d / g.l) ** 2;
  }
  return 0;
}
export const hauteurBosse = (grand: boolean) => (grand ? GRAND.h : PETIT.h);

const COULEURS = ['#ffffff', '#f2c14e', '#e2412e', '#3f8fc4', '#3a9a72', '#8d5aa8', '#ef7f3a', '#f5e6cc'];

export class Vie {
  readonly groupe = new THREE.Group();
  private sol: Sol;
  private mat: THREE.Material;
  private jalons: THREE.InstancedMesh[] = [];
  private fanions: THREE.InstancedMesh;
  private portes: THREE.InstancedMesh[] = [];
  private arches: THREE.Mesh[] = [];
  private portillon: THREE.Mesh;
  private rampes: THREE.Mesh | null = null;
  private skieurs: THREE.InstancedMesh;
  private pietons: THREE.InstancedMesh;
  private passagers: THREE.InstancedMesh;
  private etats: { p: number; z: number; v: number; o: number; ph: number }[] = [];
  private marcheurs: { x: number; z: number; r: number; v: number; ph: number }[] = [];
  private halos;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private un = new THREE.Vector3(1, 1, 1);

  constructor(sol: Sol, mat: THREE.Material, u: Lumiere) {
    this.sol = sol;
    this.mat = mat;
    const inst = (g: THREE.BufferGeometry, n: number, couleurs = false) => {
      const im = new THREE.InstancedMesh(g, mat, n);
      im.frustumCulled = false;
      im.castShadow = true;
      if (couleurs) for (let i = 0; i < n; i++) im.setColorAt(i, new THREE.Color(COULEURS[(i * 5) % 8]));
      this.groupe.add(im);
      return im;
    };
    ['#2467b5', '#d2362a', '#20232c'].forEach((c, n) => {
      const m = new Maille();
      m.tube(0.05, 0.05, 1.5, 0, 0.75, 0, c, {}, 6).tube(0.055, 0.055, 0.5, 0, 1.7, 0, '#ff8a2b', { lueur: [0.25, 0.1, 0.02] }, 6).tube(0.24, 0.24, 0.05, 0, 1.45, 0.04, c, { rx: Math.PI / 2 }, 14);
      const nb = 330;
      const im = inst(m.geometrie(), nb);
      for (let i = 0; i < nb; i++) {
        const z = 110 + (i >> 1) * 21;
        const x = axePiste(n, z) + (i % 2 ? 1 : -1) * (DEMI_PISTE + 1.2);
        im.setMatrixAt(i, this.m.compose(this.p.set(x, sol.sous(x, z), z), this.q.identity(), this.un));
      }
      im.visible = n === 0;
      this.jalons.push(im);
    });
    const f = new Maille();
    f.tube(0.035, 0.035, 2.7, 0, 1.35, 0, '#eee', {}, 5).boite(0.04, 1.2, 0.75, 0, 2, 0.4, '#e2412e').boite(0.05, 0.35, 0.76, 0, 2, 0.4, '#fff1d8');
    this.fanions = inst(f.geometrie(), 92);
    for (const c of ['#d8372a', '#1f63c4']) {
      const g = new Maille();
      for (const x of [-0.42, 0.42]) g.tube(0.024, 0.024, 1.75, x, 0.87, 0, c, {}, 6);
      g.boite(0.84, 0.62, 0.02, 0, 1.2, 0, c).boite(0.84, 0.14, 0.03, 0, 1.2, 0, '#fff4de');
      this.portes.push(inst(g.geometrie(), 44));
    }
    this.skieurs = inst(silhouette('skieur'), 44, true);
    this.pietons = inst(silhouette('pieton'), 60, true);
    this.passagers = inst(silhouette('assis'), 40, true);
    const r = alea(11);
    for (let i = 0; i < 44; i++) this.etats.push({ p: 0, z: 100 + r() * 700, v: 6 + r() * 5, o: (i % 2 ? 1 : -1) * (9.6 + r() * 1.6), ph: r() * 9 });
    for (let i = 0; i < 60; i++) this.marcheurs.push({ x: -100 + r() * 210, z: -30 + r() * 52, r: 3 + r() * 9, v: (r() - 0.5) * 0.5, ph: r() * 6 });
    this.halos = creerHalos(u, 760);
    this.groupe.add(this.halos.points);
    const a = new Maille();
    a.forme(new THREE.TorusGeometry(8.4, 0.75, 10, 36, Math.PI), 0, 0, 0, '#e2412e', { lueur: [0.35, 0.07, 0.03] });
    for (let i = 0; i < 7; i++) {
      const t = 0.24 + i * 0.443;
      a.forme(new THREE.CylinderGeometry(0.79, 0.79, 0.9, 10), Math.cos(t) * 8.4, Math.sin(t) * 8.4, 0, '#fff1d8', { rz: t, lueur: [0.5, 0.42, 0.3] });
    }
    const d = new Maille();
    for (const s of [-1, 1]) d.boite(0.7, 6.4, 0.7, s * 7.6, 2.6, 0, '#20232c').boite(0.5, 1.1, 2.4, s * 6.9, 0.4, 2.4, '#e2412e');
    d.boite(16, 1.9, 0.6, 0, 6.2, 0, '#e2412e', { lueur: [0.3, 0.05, 0.03] }).boite(16.2, 0.25, 0.9, 0, 7.25, 0, '#f2f7ff');
    // Damier, des deux côtés
    for (let i = 0; i < 24; i++) d.boite(0.6, 0.6, 0.7, -6.9 + i * 0.6, i % 2 ? 6.5 : 5.9, 0, '#fff4de', { lueur: [0.4, 0.36, 0.28] });
    this.portillon = new THREE.Mesh(d.geometrie(), mat);
    this.portillon.castShadow = true;
    this.portillon.visible = false;
    this.groupe.add(this.portillon);
    const g = a.geometrie();
    for (let i = 0; i < 2; i++) {
      const o = new THREE.Mesh(g, mat);
      o.castShadow = true;
      this.groupe.add(o);
      this.arches.push(o);
    }
  }

  ouvrir(pistes: boolean[]): void {
    this.jalons.forEach((j, i) => (j.visible = pistes[i]));
  }

  /** Prépare la descente : tremplins, fanions du sprint, arches. */
  preparer(e: Etape | null): void {
    if (this.rampes) {
      this.groupe.remove(this.rampes);
      this.rampes.geometry.dispose();
      this.rampes = null;
    }
    const n = e?.piste ?? 0;
    const sprint = e?.type === 'descente' && e.tremplins.includes(Z_TREMPLIN);
    this.fanions.visible = sprint;
    this.arches[0].visible = sprint;
    const arche = (o: THREE.Mesh, z: number) => {
      const x = axePiste(n, z);
      o.position.set(x, this.sol.sous(x, z) - 0.4, z);
    };
    arche(this.arches[0], Z_TREMPLIN + ELAN_SPRINT);
    arche(this.arches[1], 92);
    this.portillon.visible = !!e?.course;
    if (e?.course) {
      const z = e.depart - 13;
      const x = abscisse(e, z);
      this.portillon.position.set(x, this.sol.sous(x, z), z);
    }
    // Portes de slalom au creux de chaque virage : elles passent tout près de la caméra
    const nbP = [0, 0];
    if (e && e.type === 'descente')
      for (let i = Math.floor(e.depart / 42); i * 42 > 130; i--) {
        const z = i * 42 + 21;
        if (z > e.depart - 150 || e.tremplins.some((q) => z - q > -75 && z - q < 60)) continue;
        const cote = Math.sin((z / 84) * Math.PI * 2) > 0 ? 1 : -1;
        const x = abscisse(e, z) - cote * 1.75;
        const k = cote > 0 ? 0 : 1;
        this.portes[k].setMatrixAt(nbP[k]++, this.m.compose(this.p.set(x, this.sol.sous(x, z) - 0.05, z), this.q.identity(), this.un));
      }
    this.portes.forEach((o, k) => {
      o.count = nbP[k];
      o.instanceMatrix.needsUpdate = true;
    });
    if (!e || !e.tremplins.length) return;
    for (let i = 0; i < 92; i++) {
      const z = Z_TREMPLIN + 6 + (i >> 1) * 7;
      const x = axePiste(n, z) + (i % 2 ? 1 : -1) * (z < Z_TREMPLIN + 40 ? 6.2 : 7.4);
      this.fanions.setMatrixAt(i, this.m.compose(this.p.set(x, this.sol.sous(x, z), z), this.q.identity(), this.un));
    }
    this.fanions.instanceMatrix.needsUpdate = true;

    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const c = new THREE.Color();
    for (const q of e.tremplins) {
      const g = q === Z_TREMPLIN ? GRAND : PETIT;
      const N = 12;
      const X = 8;
      const cx = abscisse(e, q);
      const base = pos.length / 3;
      for (let j = 0; j <= N; j++)
        for (let i = 0; i <= X; i++) {
          const z = q + (g.l * j) / N;
          const s = (i / X) * 2 - 1;
          const bord = i === 0 || i === X;
          const x = cx + s * (bord ? g.large + 0.5 : g.large);
          pos.push(x, this.sol.sous(x, z) + (bord ? -0.4 : g.h * (1 - j / N) ** 2 + 0.03), z);
          c.set(bord ? '#7f9fd0' : i === 1 || i === X - 1 || (j === 0 && i % 2 === 0) ? '#2a6fd0' : '#e4eefb').toArray(col, col.length);
          if (j < N && i < X) {
            const o = base + j * (X + 1) + i;
            idx.push(o, o + X + 1, o + 1, o + 1, o + X + 1, o + X + 2);
          }
        }
      // Face avant, du côté du vide
      const o = pos.length / 3;
      for (let i = 0; i <= X; i++) {
        const k = (base + i) * 3;
        for (const y of [pos[k + 1], this.sol.sous(pos[k], q) - 0.5]) {
          pos.push(pos[k], y, q);
          c.set('#6f92c8').toArray(col, col.length);
        }
        if (i < X) idx.push(o + i * 2, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('lueur', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.rampes = new THREE.Mesh(g, this.mat);
    this.rampes.receiveShadow = true;
    this.groupe.add(this.rampes);
  }

  private etincelles: { x: number; y: number; z: number; vx: number; vy: number; vz: number; vie: number; c: number[] }[] = [];
  fusee(x: number, y: number, z: number): void {
    if (this.etincelles.length > 560) return;
    const c = [[1, 0.35, 0.18], [1, 0.8, 0.35], [0.4, 0.75, 1], [0.5, 1, 0.6], [1, 0.45, 0.8]][Math.floor(Math.random() * 5)];
    for (let i = 0; i < 80; i++) {
      const a = Math.random() * 6.283;
      const h = Math.random() * 2 - 1;
      const v = 17 + Math.random() * 5;
      const s = Math.sqrt(1 - h * h);
      this.etincelles.push({ x, y, z, vx: Math.cos(a) * s * v, vy: h * v, vz: Math.sin(a) * s * v, vie: 0, c });
    }
  }

  animer(o: { dt: number; t: number; foyer: number; nb: number; pistes: number[]; piste: number; chaise: number | null; lignes: Remontees; e: Etape | null; flamme: { x: number; y: number; z: number } }): void {
    const { dt, t, foyer, e } = o;
    const poser = (im: THREE.InstancedMesh, i: number, x: number, y: number, z: number, rx: number, ry: number, rz = 0) =>
      im.setMatrixAt(i, this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, 'YXZ')), this.un));
    let h = 0;
    // Skieurs de la station : toujours quelques-uns près de nous, sur les bords
    const nb = Math.min(44, o.nb);
    this.etats.forEach((s, i) => {
      if (i >= nb) return;
      s.z -= s.v * dt;
      if (s.z < Math.max(75, foyer - 330)) {
        s.z = Math.min(3500, Math.max(130, foyer - 300) + Math.random() * (o.chaise === null ? 330 : 620));
        s.p = i % 3 && e && e.type !== 'montee' ? o.piste : o.pistes[i % o.pistes.length];
      } else if (s.z > foyer + 340) s.z = Math.max(80, foyer - 320 + Math.random() * 100);
      const ph = s.z / 9 + s.ph;
      const x = axePiste(s.p, s.z) + s.o + Math.sin(ph) * 1.1;
      const y = this.sol.sous(x, s.z);
      const yaw = Math.atan2(Math.cos(ph) * 0.9 * (1.6 / 9) * 6, 1.6);
      poser(this.skieurs, i, x, y, s.z, Math.atan(this.sol.sous(x, s.z - 1.5) - y) / 1.5, yaw, Math.sin(ph) * 0.35);
    });
    let n = nb;
    // Descente aux flambeaux : toute l'école de ski suit
    if (e?.type === 'flambeaux') {
      n = Math.min(nb, 26);
      this.halos.poser(h++, o.flamme.x, o.flamme.y, o.flamme.z, 1.5 + 0.2 * Math.sin(t * 13), 1, 0.55, 0.18);
      for (let k = 0; k < 18; k++) {
        const z = e.z + (k < 11 ? -(9 + k * 8.5) : 11 + (k - 11) * 8.5);
        if (z < 60 || z > e.depart + 60) continue;
        const x = abscisse(e, z);
        const y = this.sol.sous(x, z);
        const p = (x - abscisse(e, z + 2)) / 2;
        if (n < 44) poser(this.skieurs, n++, x, y, z, Math.atan((this.sol.sous(x, z - 2) - y) / 2), Math.atan(-p), p * 0.6);
        const v = 0.85 + 0.15 * Math.sin(t * 11 + k * 2.3);
        this.halos.poser(h++, x + 0.4, y + 2.1, z, 2.6 * v, 0.9, 0.46, 0.14);
        this.halos.poser(h++, x + 0.3, y + 0.2, z, 8 * v, 0.13, 0.055, 0.018);
      }
    }
    this.skieurs.count = n;
    this.skieurs.instanceMatrix.needsUpdate = true;
    if (this.skieurs.instanceColor) this.skieurs.instanceColor.needsUpdate = false;

    const proche = foyer < 700;
    // En course, la foule se serre au grand tremplin, puis à l'arrivée
    const course = e?.type === 'descente' && e.z < 1000 ? (e.z > Z_TREMPLIN - 70 ? Z_TREMPLIN - 6 : 112) : 0;
    this.pietons.count = course ? 60 : proche ? Math.min(60, Math.round(6 + o.nb * 1.3)) : 0;
    if (course) {
      for (let i = 0; i < 60; i++) {
        const w = this.marcheurs[i];
        const s = i % 2 ? 1 : -1;
        const z = course + ((i >> 1) - 10) * 2.6 + w.v;
        const x = axePiste(o.piste, z) + s * (9.6 + w.r * 0.13);
        poser(this.pietons, i, x, this.sol.sous(x, z) + Math.abs(Math.sin(t * 7 + w.ph)) * 0.38, z, 0, s > 0 ? -1.2 : 1.2, Math.sin(t * 7 + w.ph) * 0.1);
      }
      this.pietons.instanceMatrix.needsUpdate = true;
    } else if (proche) {
      for (let i = 0; i < this.pietons.count; i++) {
        const w = this.marcheurs[i];
        const a = w.ph + t * w.v * 0.25;
        const x = w.x + Math.cos(a) * w.r;
        const z = w.z + Math.sin(a) * w.r * 0.6;
        poser(this.pietons, i, x, this.sol.sous(x, z) + Math.abs(Math.sin(t * 3.2 + i)) * 0.05, z, 0, -a);
      }
      this.pietons.instanceMatrix.needsUpdate = true;
    }

    let k = 0;
    const base = o.chaise;
    if (base !== null)
      for (let j = -11; j <= 11; j++) {
        const a = base + j * 30;
        if (Math.abs(j) < 2 || a < 45) continue; // les sièges voisins sont ceux des rivaux
        for (const s of [-0.55, 0.55]) {
          if (((j * 7 + (s > 0 ? 3 : 0)) % 5 + 5) % 5 < (o.nb > 20 ? 1 : 3)) continue;
          poser(this.passagers, k++, X_SIEGE + s, o.lignes.assise(a), a, 0, 0);
        }
      }
    this.passagers.count = Math.min(40, k);
    this.passagers.instanceMatrix.needsUpdate = true;

    for (const s of this.etincelles) {
      s.vie += dt / 1.9;
      const f = Math.exp(-dt * 1.3);
      s.vx *= f;
      s.vz *= f;
      s.vy = s.vy * f - 5 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      const a = Math.max(0, 1 - s.vie) * 1.7;
      this.halos.poser(h++, s.x, s.y, s.z, 3.4, s.c[0] * a, s.c[1] * a, s.c[2] * a);
    }
    this.etincelles = this.etincelles.filter((s) => s.vie < 1);
    this.halos.fixer(h);
  }

  get matHalos(): THREE.ShaderMaterial {
    return this.halos.mat;
  }
}
