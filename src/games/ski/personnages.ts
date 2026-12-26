import * as THREE from 'three';
import { Maille } from './formes';
import { amortir, borne } from './relief';

export interface Posture {
  /** 0 debout, 1 recherche de vitesse. */
  flex: number;
  /** Inclinaison dans le virage (radians). */
  incline: number;
  /** 0 au sol, 1 en l'air. */
  air: number;
  assis: boolean;
  torche: boolean;
  /** Vitesse ressentie, 0 à 2. */
  allure: number;
}

export interface Tenue {
  veste: string;
  bande: string;
  bas: string;
  casque: string;
  echarpe: string;
  skis: string;
  /** Combinaison de course : ni sac à dos, ni écharpe qui flotte. */
  course: boolean;
}
export const TENUE_LOISIR: Tenue = { veste: '#dc3a28', bande: '#fff1d8', bas: '#22304c', casque: '#fff1d8', echarpe: '#ffc23d', skis: '#ffc23d', course: false };
export const TENUE_COURSE: Tenue = { veste: '#e02a1c', bande: '#ffd23d', bas: '#e02a1c', casque: '#ffd23d', echarpe: '#ffd23d', skis: '#fff4de', course: true };
export const TENUES_RIVAUX: Tenue[] = [
  { veste: '#1d5fd6', bande: '#e8f2ff', bas: '#1d5fd6', casque: '#e8f2ff', echarpe: '#1d5fd6', skis: '#e8f2ff', course: true },
  { veste: '#16a06a', bande: '#10241d', bas: '#10241d', casque: '#16a06a', echarpe: '#16a06a', skis: '#c8f04a', course: true },
  { veste: '#6b2fc4', bande: '#ffb0e0', bas: '#231344', casque: '#ff7ac6', echarpe: '#6b2fc4', skis: '#ff7ac6', course: true },
];
const CUISSE = 0.47;

/** Le skieur, tourné vers -z. Origine : le sol, entre les skis. */
export class Skieur {
  readonly racine = new THREE.Group();
  private corps = new THREE.Group();
  private bassin = new THREE.Group();
  private torse: THREE.Mesh;
  private tete: THREE.Mesh;
  private jambes: { cuisse: THREE.Mesh; tibia: THREE.Mesh; ski: THREE.Mesh; cote: number }[] = [];
  private bras: { haut: THREE.Group; bas: THREE.Mesh; baton: THREE.Mesh; cote: number }[] = [];
  private echarpe: THREE.Mesh;
  private pointsE: THREE.Vector3[] = [];
  private torcheM: THREE.Mesh;
  private p: Posture = { flex: 0.4, incline: 0, air: 0, assis: false, torche: false, allure: 0 };

  constructor(mat: THREE.Material, tenue: Tenue = TENUE_LOISIR) {
    const { veste: ROUGE, bande: CREME, bas: NUIT, casque: CASQUE } = tenue;
    const maille = (f: (m: Maille) => void) => {
      const m = new Maille();
      f(m);
      const o = new THREE.Mesh(m.geometrie(), mat);
      o.castShadow = true;
      return o;
    };
    this.racine.add(this.corps);
    this.corps.add(this.bassin);
    this.bassin.add(maille((m) => m.forme(new THREE.CapsuleGeometry(0.17, 0.14, 4, 12), 0, 0, 0, NUIT, { rz: Math.PI / 2 })));
    this.torse = maille((m) => {
      m.forme(new THREE.CapsuleGeometry(0.205, 0.3, 5, 14), 0, 0.32, 0, ROUGE, {
        teinte: (y) => (y > 0.02 && y < 0.17 ? CREME : ROUGE),
      });
      m.forme(new THREE.CapsuleGeometry(0.12, 0.3, 4, 10), 0, 0.5, 0, ROUGE, { rz: Math.PI / 2 });
      m.forme(new THREE.TorusGeometry(0.115, 0.055, 7, 14), 0, 0.64, 0, tenue.echarpe, { rx: Math.PI / 2 });
      // Petit sac à dos
      if (!tenue.course) m.forme(new THREE.CapsuleGeometry(0.115, 0.17, 4, 10), 0, 0.34, 0.2, '#2f6b6a').boite(0.2, 0.06, 0.06, 0, 0.36, 0.32, CREME);
    });
    this.bassin.add(this.torse);
    this.tete = maille((m) => {
      m.boule(0.15, 0, 0.05, 0, '#f0bf98', {}, 16).boule(0.175, 0, 0.09, 0.012, CASQUE, {}, 18);
      m.forme(new THREE.TorusGeometry(0.168, 0.03, 6, 20), 0, 0.09, 0.01, ROUGE, { ry: Math.PI / 2 });
      m.forme(new THREE.CapsuleGeometry(0.06, 0.15, 4, 10), 0, 0.07, -0.135, '#f28a2e', { rz: Math.PI / 2, lueur: [0.05, 0.02, 0] });
      m.boite(0.35, 0.035, 0.3, 0, 0.075, 0.03, NUIT);
    });
    this.tete.position.y = 0.72;
    this.torse.add(this.tete);
    for (const cote of [-1, 1]) {
      const cuisse = maille((m) => m.forme(new THREE.CapsuleGeometry(0.098, CUISSE - 0.06, 4, 10), 0, -CUISSE / 2, 0, NUIT));
      const tibia = maille((m) => {
        m.forme(new THREE.CapsuleGeometry(0.083, CUISSE - 0.2, 4, 10), 0, -CUISSE / 2 + 0.05, 0, NUIT);
        m.boite(0.17, 0.3, 0.22, 0, -CUISSE + 0.13, 0, '#f3efe6', { rx: 0.12 }).boite(0.16, 0.12, 0.33, 0, -CUISSE + 0.04, -0.03, '#f3efe6').boite(0.18, 0.04, 0.24, 0, -CUISSE + 0.17, 0, ROUGE);
      });
      const ski = maille((m) => {
        const g = new THREE.BoxGeometry(0.105, 0.028, 1.86, 2, 1, 14);
        const p = g.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
          const z = p.getZ(i);
          const avant = Math.max(0, -z - 0.62);
          const arriere = Math.max(0, z - 0.76);
          p.setY(i, p.getY(i) + avant * avant * 1.9 + arriere * arriere * 1.5);
          p.setX(i, p.getX(i) * (0.78 + 0.4 * z * z) * (avant > 0.24 ? 0.45 : 1));
        }
        g.computeVertexNormals();
        m.forme(g, 0, 0.02, 0, tenue.skis).boite(0.09, 0.05, 0.36, 0, 0.055, 0, '#30343d').boite(0.05, 0.034, 0.5, 0, 0.023, -0.5, ROUGE);
      });
      this.jambes.push({ cuisse, tibia, ski, cote });
      this.corps.add(cuisse, tibia, ski);
      const haut = new THREE.Group();
      haut.position.set(cote * 0.25, 0.53, 0);
      haut.add(maille((m) => m.forme(new THREE.CapsuleGeometry(0.072, 0.2, 4, 9), 0, -0.14, 0, ROUGE)));
      const bas = maille((m) => m.forme(new THREE.CapsuleGeometry(0.062, 0.18, 4, 9), 0, -0.13, 0, ROUGE, { teinte: (y) => (y < -0.02 ? CREME : ROUGE) }).boule(0.082, 0, -0.29, 0, NUIT));
      bas.position.y = -0.28;
      haut.add(bas);
      const baton = maille((m) => m.tube(0.011, 0.009, 1.12, 0, -0.5, 0, '#2a2e37', {}, 5).tube(0.05, 0.05, 0.012, 0, -0.98, 0, ROUGE, {}, 8));
      baton.position.y = -0.29;
      bas.add(baton);
      this.torse.add(haut);
      this.bras.push({ haut, bas, baton, cote });
    }
    this.torcheM = maille((m) => m.tube(0.03, 0.022, 0.6, 0, 0.12, 0, '#6b4528').boule(0.09, 0, 0.5, 0, '#ffb347', { lueur: [8, 4, 1.2] }, 8));
    this.torcheM.position.y = -0.3;
    this.torcheM.visible = false;
    this.bras[1].bas.add(this.torcheM);

    // Écharpe jaune : elle montre la vitesse et le vent
    const g = new THREE.BufferGeometry();
    const n = 9;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    const col = new Float32Array(n * 6);
    const c = new THREE.Color();
    for (let i = 0; i < n * 2; i++) c.set(i >> 1 > 6 ? ROUGE : tenue.echarpe).toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('lueur', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    const ix: number[] = [];
    for (let i = 0; i < n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2, i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    g.setIndex(ix);
    this.echarpe = new THREE.Mesh(g, mat);
    this.echarpe.frustumCulled = false;
    this.echarpe.castShadow = true;
    for (let i = 0; i < n; i++) this.pointsE.push(new THREE.Vector3());
  }

  /** L'écharpe vit dans le repère du monde. */
  get etoffe(): THREE.Object3D {
    return this.echarpe;
  }

  /** Main qui porte la torche, dans le monde. */
  flamme(v: THREE.Vector3): THREE.Vector3 {
    return this.torcheM.localToWorld(v.set(0, 0.5, 0));
  }

  animer(dt: number, but: Posture, t: number): void {
    const p = this.p;
    p.flex = amortir(p.flex, but.flex, 5, dt);
    p.incline = amortir(p.incline, but.incline, 7, dt);
    p.air = amortir(p.air, but.air, 7, dt);
    p.allure = but.allure;
    p.assis = but.assis;
    this.torcheM.visible = but.torche;
    const f = p.flex;
    const vib = p.assis ? 0 : Math.sin(t * 31) * 0.006 * p.allure * (1 - p.air);

    if (p.assis) {
      this.corps.rotation.set(0, 0, 0);
      this.bassin.position.set(0, 0.62, 0.02);
      this.torse.rotation.set(0.1 + Math.sin(t * 0.7) * 0.02, Math.sin(t * 0.23) * 0.12, 0);
      this.tete.rotation.set(-0.05 + Math.sin(t * 0.31) * 0.12, Math.sin(t * 0.37) * 0.55, 0);
      for (const j of this.jambes) {
        const b = Math.sin(t * 1.6 + j.cote) * 0.09;
        j.cuisse.position.set(j.cote * 0.17, 0.64, -0.02);
        j.cuisse.rotation.set(1.47, 0, 0);
        j.tibia.position.set(j.cote * 0.17, 0.62, -0.47);
        j.tibia.rotation.set(0.16 + b, 0, 0);
        const y = 0.62 - Math.cos(0.16 + b) * CUISSE;
        j.ski.position.set(j.cote * 0.17, y - 0.05, -0.47 - Math.sin(0.16 + b) * CUISSE);
        j.ski.rotation.set(0.12 + b, 0, 0);
      }
      for (const b of this.bras) {
        b.haut.rotation.set(0.62, 0, b.cote * 0.14);
        b.bas.rotation.set(1.05, 0, -b.cote * 0.35);
        b.baton.visible = b.cote < 0;
        b.baton.rotation.set(-1.5, 0, 0.1);
      }
      return;
    }

    // Tout le corps bascule dans le virage, le buste reste plus droit
    const i = p.incline * (1 - p.air);
    this.corps.rotation.set(0, 0, i);
    const h = 0.93 - 0.3 * f - 0.16 * p.air * (0.6 + 0.4 * f) + vib;
    const recul = 0.1 + 0.15 * f;
    this.bassin.position.set(0, h, recul);
    this.torse.rotation.set(-(0.28 + 0.78 * f - 0.25 * p.air), 0, -i * 0.42);
    this.tete.rotation.set(0.24 + 0.62 * f, 0, -i * 0.28);
    const ecart = 0.13 + 0.03 * f + 0.05 * p.air;
    for (const j of this.jambes) {
      // Jambe intérieure plus fléchie
      const pied = borne(-i * j.cote * 0.22, -0.02, 0.2) + (p.air > 0.02 ? p.air * 0.1 : 0);
      const dy = h - 0.05 - pied - 0.06;
      const dz = recul;
      const l = Math.min(CUISSE * 2 - 0.004, Math.hypot(dy, dz));
      const a = Math.acos(l / 2 / CUISSE);
      const b = Math.atan2(dz, dy);
      j.cuisse.position.set(j.cote * ecart, h - 0.04, recul);
      j.cuisse.rotation.set(b + a, 0, 0);
      const gz = recul - Math.sin(b + a) * CUISSE;
      const gy = h - 0.04 - Math.cos(b + a) * CUISSE;
      j.tibia.position.set(j.cote * ecart, gy, gz);
      j.tibia.rotation.set(b - a, 0, 0);
      j.ski.position.set(j.cote * ecart, pied, -0.02);
      j.ski.rotation.set(p.air * 0.16, 0, p.air * j.cote * 0.12);
    }
    const mou = Math.sin(t * 3.1) * 0.05;
    for (const b of this.bras) {
      const plante = borne(i * b.cote * 1.1, 0, 0.7);
      b.haut.rotation.set(0.75 + 0.35 * f + plante * 0.4 - p.air * 0.2 + mou, 0, b.cote * (0.42 - 0.2 * f + p.air * 1.05));
      b.bas.rotation.set(0.72 + 0.75 * f - p.air * 0.45, 0, -b.cote * 0.25);
      const levee = this.torcheM.visible && b.cote > 0;
      if (levee) {
        b.haut.rotation.set(2.5, 0, 0.35);
        b.bas.rotation.set(0.35, 0, 0);
        this.torcheM.rotation.set(-2.75 + 0.5 * f + Math.PI, 0, -0.3);
      }
      b.baton.visible = !levee;
      b.baton.rotation.set(-1.15 - 1.25 * f + plante * 0.9, 0, b.cote * 0.12);
    }
  }

  private v = new THREE.Vector3();
  private w = new THREE.Vector3();
  /** Chaîne qui suit le cou, tirée par le vent relatif. */
  flotter(dt: number, vent: THREE.Vector3, t: number): void {
    const P = this.pointsE;
    this.torse.localToWorld(P[0].set(0.05, 0.63, 0.1));
    const pas = 0.125;
    const force = Math.min(1, vent.length() / 14);
    for (let i = 1; i < P.length; i++) {
      const u = i / P.length;
      this.v.copy(vent).multiplyScalar(dt * 0.35);
      this.v.y -= dt * 2.4 * (1 - force * 0.8);
      this.v.y += Math.sin(t * (9 + force * 13) - i * 1.1) * u * force * dt * 3.4;
      this.v.x += Math.cos(t * (7 + force * 9) - i * 0.9) * u * force * dt * 2.6;
      P[i].add(this.v);
      this.w.copy(P[i]).sub(P[i - 1]);
      if (this.w.lengthSq() > 25 || this.w.lengthSq() < 1e-6) this.w.set(0, -1, 0.2);
      P[i].copy(P[i - 1]).addScaledVector(this.w.normalize(), pas);
    }
    const g = this.echarpe.geometry;
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const nor = g.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i < P.length; i++) {
      const l = 0.055 + 0.03 * Math.sin(i * 0.4);
      const pli = Math.sin(t * 5 - i) * 0.02;
      pos.setXYZ(i * 2, P[i].x - l, P[i].y + l + pli, P[i].z);
      pos.setXYZ(i * 2 + 1, P[i].x + l, P[i].y - l - pli, P[i].z);
      nor.setXYZ(i * 2, 0.2, 0.9, 0.35);
      nor.setXYZ(i * 2 + 1, 0.2, 0.7, 0.6);
    }
    pos.needsUpdate = nor.needsUpdate = true;
  }
}

/** Petit monde de la station : skieurs, promeneurs, passagers. */
export function silhouette(genre: 'skieur' | 'pieton' | 'assis'): THREE.BufferGeometry {
  const m = new Maille();
  if (genre === 'assis') {
    m.forme(new THREE.CapsuleGeometry(0.2, 0.36, 3, 8), 0, 0.4, 0, '#fff').boule(0.17, 0, 0.92, 0, '#e9b48c', {}, 8).boule(0.185, 0, 0.97, -0.02, '#f4ead6', {}, 8);
    for (const s of [-0.12, 0.12]) m.boite(0.15, 0.15, 0.5, s, 0.1, 0.25, '#333a4c').boite(0.13, 0.5, 0.14, s, -0.15, 0.48, '#333a4c').boite(0.09, 0.04, 1.6, s, -0.42, 0.55, '#e0a030');
    return m.geometrie();
  }
  const plie = genre === 'skieur';
  m.forme(new THREE.CapsuleGeometry(0.22, 0.4, 3, 8), 0, plie ? 1 : 1.15, plie ? -0.1 : 0, '#fff', { rx: plie ? -0.5 : 0 });
  m.boule(0.17, 0, plie ? 1.45 : 1.68, plie ? -0.34 : 0, '#e9b48c', {}, 8).boule(0.185, 0, plie ? 1.5 : 1.74, plie ? -0.31 : 0.02, '#f4ead6', {}, 8);
  for (const s of [-0.13, 0.13]) {
    m.boite(0.17, 0.8, 0.19, s, 0.4, 0.05, '#333a4c', { rx: plie ? 0.18 : 0 });
    if (plie) m.boite(0.1, 0.04, 1.75, s, 0.03, 0, '#e0a030').boite(0.03, 0.9, 0.03, s * 2.9, 0.7, 0.1, '#3a3f49', { rx: 0.9 });
  }
  return m.geometrie();
}
