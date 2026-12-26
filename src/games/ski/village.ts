import * as THREE from 'three';
import { CHAUD, creerHalos, Maille, type Halos } from './formes';
import type { Lumiere } from './matiere';
import { alea, amortir, axePiste, OBSERVATOIRE, PANORAMA, REFUGE, type Sol, X_CABINE } from './relief';

const NEIGE = '#f2f7ff';
const VITRE = '#27374f';
const LUEUR: [number, number, number] = [1.5, 0.82, 0.32];

interface Chalet {
  l?: number;
  p?: number;
  etages?: number;
  mur?: string;
  volets?: string;
  toit?: string;
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Recul conseillé de la caméra. */
  recul: number;
  /** Direction d'où regarder (radians, 0 = depuis l'amont). */
  angle: number;
}

function fenetre(m: Maille, x: number, y: number, z: number, ry: number, l: number, h: number, volets: string | null, r: () => number): void {
  m.poser(x, y, z, ry, () => {
    const allume = r() < 0.82;
    m.boite(l, h, 0.1, 0, 0, 0.03, VITRE, { lueur: allume ? LUEUR : [0.1, 0.07, 0.05] });
    m.boite(l + 0.24, 0.16, 0.24, 0, -h / 2 - 0.06, 0.08, NEIGE);
    m.boite(0.07, h, 0.12, 0, 0, 0.05, '#e9dcc6');
    if (volets) for (const s of [-1, 1]) m.boite(l * 0.42, h * 1.04, 0.1, s * l * 0.74, 0, 0.06, volets);
    if (allume && r() < 0.6) m.lampe(0, 0, 0.5, 2.1);
  });
}

function chalet(m: Maille, x: number, y: number, z: number, ry: number, r: () => number, o: Chalet = {}): void {
  const l = o.l ?? 8;
  const p = o.p ?? 9.5;
  const et = o.etages ?? 2;
  const mur = o.mur ?? ['#8a5230', '#76431f', '#9b6338', '#6b3d22'][Math.floor(r() * 4)];
  const volets = o.volets ?? ['#b83a2b', '#2f6b52', '#29507c', '#d9a03a'][Math.floor(r() * 4)];
  const h = et * 2.8;
  const t = l * 0.36;
  m.poser(x, y, z, ry, () => {
    m.boite(l + 0.3, 4.2, p + 0.3, 0, -0.9, 0, '#8d8780');
    m.boite(l, h - 1, p, 0, 1.2 + (h - 1) / 2, 0, mur);
    m.pignon(l, t, p, 0, h + 0.2, 0, mur);
    m.toit(l + 2.4, t + 0.85, p + 2.6, 0, h - 0.15, 0, o.toit ?? '#4a2f22', 0.22);
    m.toit(l + 2.0, t + 0.85, p + 2.3, 0, h + 0.28, 0, NEIGE, 0.55);
    // Balcon et façades
    for (const s of [1, -1]) {
      for (let e = 0; e < et; e++)
        for (const k of l > 9 ? [-0.32, 0, 0.32] : [-0.25, 0.25])
          fenetre(m, k * l, 1.9 + e * 2.7, (s * p) / 2, s > 0 ? 0 : Math.PI, 1.25, 1.35, volets, r);
      fenetre(m, 0, h + t * 0.36, (s * p) / 2, s > 0 ? 0 : Math.PI, 1.1, 1.1, null, r);
      if (et > 1) {
        m.boite(l + 0.8, 0.16, 1.3, 0, 3.25, s * (p / 2 + 0.6), '#5a3520');
        m.boite(l + 0.8, 0.75, 0.1, 0, 3.7, s * (p / 2 + 1.2), '#6d4226');
        m.boite(l + 0.8, 0.14, 0.26, 0, 4.14, s * (p / 2 + 1.2), NEIGE);
      }
    }
    for (const s of [1, -1])
      for (const k of [-0.27, 0.27]) for (let e = 0; e < et; e++) fenetre(m, (s * l) / 2, 1.9 + e * 2.7, k * p, (s * Math.PI) / 2, 1.1, 1.25, volets, r);
    m.boite(0.95, 2.6, 0.95, l * 0.24, h + t, -p * 0.2, '#9a8f86');
    m.boite(1.15, 0.35, 1.15, l * 0.24, h + t + 1.4, -p * 0.2, NEIGE);
  });
}

type Constructeur = (m: Maille, sol: Sol, r: () => number) => Pose;

const BATIR: Record<string, Constructeur> = {
  depart: (m, sol, r) => {
    const y = sol.sous(-15, 14);
    chalet(m, -15, y, 14, 0.5, r, { l: 6.5, p: 7, etages: 1, mur: '#a5683a', volets: '#b83a2b' });
    m.poser(-9, y, 22, 0.4, () => {
      m.tube(0.09, 0.09, 4.4, 0, 2.2, 0, '#5a3b26').boite(3.4, 1, 0.14, 0, 3.8, 0, '#c43c2d').boite(3.4, 0.2, 0.22, 0, 4.4, 0, NEIGE);
    });
    return { x: -15, y: y + 4, z: 14, recul: 30, angle: 2.6 };
  },
  chalets: (m, sol, r) => {
    for (const [x, z, a] of [[-50, -2, 0.7], [-32, -36, 0.25], [32, -20, -0.5]]) chalet(m, x, sol.sous(x, z), z, a, r);
    return { x: -28, y: 6, z: -16, recul: 58, angle: 2.7 };
  },
  lampadaires: (m, sol) => {
    for (let i = 0; i < 16; i++) {
      const x = -92 + (i >> 1) * 26;
      const z = (i % 2 ? -8 : -17) + Math.sin(x * 0.05) * 5;
      const y = sol.sous(x, z);
      m.tube(0.07, 0.1, 4.6, x, y + 2.3, z, '#2c3038', {}, 6);
      m.boite(0.5, 0.6, 0.5, x, y + 4.8, z, '#ffd9a0', { lueur: [3, 1.8, 0.8] }).boite(0.75, 0.22, 0.75, x, y + 5.2, z, NEIGE);
      m.lampe(x, y + 4.8, z, 6.5);
      m.lampe(x, y + 0.3, z, 7, [0.3, 0.17, 0.07]);
    }
    return { x: 0, y: 5, z: -12, recul: 52, angle: 2.75 };
  },
  refuge: (m, sol, r) => {
    const { x, z } = REFUGE;
    const y = sol.sous(x, z) - 0.4;
    chalet(m, x, y, z, -0.35, r, { l: 12, p: 13, etages: 2, mur: '#7d4a28', volets: '#b83a2b' });
    m.poser(x, y, z, -0.35, () => {
      m.boite(17, 1.2, 8, 0, 0.5, -10.5, '#8a5f3e');
      for (let i = 0; i < 4; i++) {
        const a = -6 + i * 4;
        m.boite(1.9, 0.14, 1.2, a, 1.85, -11, '#b98a5a').tube(0.05, 0.05, 2.9, a, 2.5, -11, '#ddd');
        m.forme(new THREE.ConeGeometry(1.7, 0.7, 8), a, 4, -11, i % 2 ? '#e2412e' : '#f7c04a');
        m.lampe(a, 3.4, -11, 3.4);
      }
    });
    return { x, y: y + 5, z, recul: 46, angle: 2.4 };
  },
  tribunes: (m, sol, r) => {
    const z = 101;
    // Une tribune entre chaque arrivée de piste, tournée vers les coureurs
    for (const [x, sens] of [[-86, 1], [-52, -1], [-19, -1], [35, 1], [68, -1]]) {
      const y = sol.sous(x, z);
      for (let k = 0; k < 4; k++) {
        const px = x - sens * k * 1.5;
        m.boite(1.5, 1.6 + k * 0.9, 20, px, y - 0.2 + k * 0.45, z, k % 2 ? '#24407c' : '#e9ddc8');
        for (let i = 0; i < 15; i++) {
          if (r() < 0.14) continue;
          const pz = z - 9 + i * 1.3 + r() * 0.4;
          const c = ['#e2412e', '#ffc23d', '#3f8fc4', '#f4f1ea', '#16a06a', '#ef7f3a'][Math.floor(r() * 6)];
          const h = y + 0.6 + k * 0.9;
          m.boite(0.55, 0.85, 0.5, px, h + 0.42, pz, c).boite(0.32, 0.34, 0.32, px, h + 1.02, pz, '#e9b48c').boite(0.38, 0.18, 0.38, px, h + 1.25, pz, c);
        }
      }
      for (const s of [-1, 1]) {
        m.tube(0.08, 0.08, 8, x - sens * 5.4, y + 4, z + s * 10, '#3a3f49').boite(0.06, 2, 3, x - sens * 5.4, y + 7, z + s * 10 + 1.5, s > 0 ? '#e2412e' : '#ffc23d');
        m.lampe(x - sens * 5.4, y + 8.1, z + s * 10, 13, [1, 0.88, 0.7]);
      }
    }
    return { x: -35, y: sol.sous(-35, z) + 3, z, recul: 44, angle: 4.85 };
  },
  sapin: (m, sol) => {
    const x = 0;
    const z = -34;
    const y = sol.sous(x, z);
    m.tube(0.5, 0.6, 3, x, y + 1.2, z, '#4a3020');
    for (let e = 0; e < 6; e++) {
      const f = e / 6;
      m.forme(new THREE.ConeGeometry(5.4 * (1 - f * 0.82), 5.2, 14), x, y + 4 + f * 14.5, z, '#1f5a41', { teinte: (v) => (v > 0 ? '#e8f2fb' : '#1c5139') });
    }
    m.forme(new THREE.OctahedronGeometry(1.1), x, y + 21.5, z, '#ffd75a', { lueur: [4, 2.8, 0.9] });
    m.lampe(x, y + 21.5, z, 15);
    const c: [number, number, number][] = [[1, 0.25, 0.16], [1, 0.75, 0.25], [0.3, 0.65, 1], [0.35, 1, 0.45]];
    for (let i = 0; i < 90; i++) {
      const f = i / 90;
      const a = f * 40;
      const ra = 5.3 * (1 - f * 0.93);
      m.lampe(x + Math.cos(a) * ra, y + 2.6 + f * 17.5, z + Math.sin(a) * ra, 2, c[i % 4]);
    }
    return { x, y: y + 9, z, recul: 42, angle: 2.8 };
  },
  hameau: (m, sol, r) => {
    for (const [x, z, a] of [[-94, -26, 0.9], [-118, 8, 1.2], [-82, -58, 0.5], [-132, -38, 1.1], [-108, -82, 0.6], [-58, -78, 0.3]])
      chalet(m, x, sol.sous(x, z), z, a, r, { l: 7 + r() * 2.5, etages: r() < 0.4 ? 3 : 2 });
    return { x: -98, y: 6, z: -40, recul: 74, angle: 2.4 };
  },
  dameuses: () => ({ x: axePiste(0, 330), y: 0, z: 330, recul: 24, angle: 0.6 }),
  marche: (m, sol) => {
    for (let i = 0; i < 9; i++) {
      const x = 14 + (i % 5) * 7.5 + (i > 4 ? 4 : 0);
      const z = -48 - (i > 4 ? 11 : 0);
      const y = sol.sous(x, z);
      const c = ['#e2412e', '#f3b23c', '#2f7d5c'][i % 3];
      m.boite(4.4, 1.2, 2.6, x, y + 0.6, z, '#8a5a36').boite(4.2, 0.35, 0.8, x, y + 1.4, z + 1, '#e8b45a', { lueur: [0.5, 0.25, 0.1] });
      for (const s of [-2, 2]) m.boite(0.14, 3, 0.14, x + s, y + 1.5, z - 1, '#5a3b26').boite(0.14, 2.6, 0.14, x + s, y + 1.3, z + 1.2, '#5a3b26');
      m.boite(5, 0.18, 3.4, x, y + 3, z, c, { rx: 0.18 }).boite(4.8, 0.26, 3.1, x, y + 3.2, z, NEIGE, { rx: 0.18 });
      m.lampe(x, y + 2.3, z + 1.1, 5);
    }
    return { x: 32, y: 3, z: -53, recul: 42, angle: 2.6 };
  },
  eglise: (m, sol, r) => {
    const x = 96;
    const z = -48;
    const y = sol.sous(x, z);
    m.poser(x, y, z, -0.6, () => {
      m.boite(9, 8, 17, 0, 3.4, 4, '#efe6d6').pignon(9, 5, 17, 0, 7.4, 4, '#efe6d6').toit(11, 6, 18.5, 0, 7.1, 4, NEIGE, 0.5);
      m.boite(5.4, 20, 5.4, 0, 9, -6.5, '#efe6d6').boite(6, 0.7, 6, 0, 19, -6.5, '#a89a86');
      m.forme(new THREE.ConeGeometry(4.3, 11, 4), 0, 24.6, -6.5, '#5c6f7a', { ry: Math.PI / 4, teinte: (v) => (v > 0 ? '#e9f1fa' : '#51656f') });
      m.boule(0.45, 0, 30.4, -6.5, '#f3c14a');
      for (const a of [0, 1, 2, 3])
        m.poser(0, 0, -6.5, (a * Math.PI) / 2, () => {
          m.boite(1.7, 3, 0.2, 0, 16, 2.72, '#2b2f3a', { lueur: [1.6, 0.9, 0.35] }).tube(1.25, 1.25, 0.2, 0, 12.2, 2.72, '#fbf3df', { rx: Math.PI / 2, lueur: [0.9, 0.7, 0.4] }, 20);
        });
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) fenetre(m, s * 4.5, 4.4, -1 + i * 3.6, (s * Math.PI) / 2, 1.1, 3, null, r);
      m.lampe(0, 16, -3.4, 8);
      m.lampe(0, 1, -11, 13, [0.7, 0.42, 0.18]);
    });
    return { x, y: y + 12, z, recul: 58, angle: 2.5 };
  },
  hotel: (m, sol, r) => {
    const x = -8;
    const z = -106;
    const y = sol.sous(x, z);
    m.poser(x, y, z, 0.05, () => {
      m.boite(44, 5, 15, 0, 0.5, 0, '#8d8780').boite(43, 13, 14, 0, 9, 0, '#e9d3ac');
      for (const s of [-1, 0, 1]) {
        m.boite(11, 18, 17, s * 16, 9, 0, s ? '#dfc193' : '#e9d3ac').pignon(11, 6.5, 17, s * 16, 18, 0, '#8a5230').toit(13.5, 8, 19, s * 16, 17.6, 0, NEIGE, 0.7);
      }
      m.toit(20, 7, 12, -8, 15, 0, NEIGE, 0.6).toit(20, 7, 12, 8, 15, 0, NEIGE, 0.6);
      for (const s of [-1, 1])
        for (let e = 0; e < 5; e++)
          for (let i = 0; i < 13; i++) {
            const a = -19.2 + i * 3.2;
            const devant = [-16, 0, 16].some((c) => Math.abs(a - c) < 5);
            fenetre(m, a, 4.2 + e * 2.9, s * (devant ? 8.5 : 7), s > 0 ? 0 : Math.PI, 1.3, 1.6, '#a83a2c', r);
          }
      m.boite(9, 0.5, 4, 0, 4.6, 10, '#a83a2c').boite(9, 0.35, 4, 0, 5, 10, NEIGE).lampe(0, 4, 10.5, 9);
      m.boite(12, 1.7, 0.3, 0, 27, 0, '#c43c2d', { lueur: [1.6, 0.5, 0.2] }).lampe(0, 27, 0, 11, [1, 0.4, 0.2]);
    });
    return { x, y: y + 12, z, recul: 76, angle: 2.85 };
  },
  snowpark: (m, sol) => {
    for (const s of [-1, 1]) {
      const x = axePiste(0, 470) + s * 24;
      const y = sol.sous(x, 470);
      for (let k = 0; k < 4; k++) m.boite(5, 1.1 + k * 0.9, 12, x + s * k * 3, y + 0.4 + k * 0.45, 470, k % 2 ? '#d8573f' : '#e9ddc8');
      m.tube(0.12, 0.16, 13, x + s * 13, y + 6, 470, '#3a3f49').boite(3, 1.4, 0.4, x + s * 13, y + 13, 470, '#ffe9c0', { lueur: [4, 3.2, 2.2] });
      m.lampe(x + s * 13, y + 13, 470, 22, [1, 0.88, 0.7]);
    }
    const x = axePiste(0, 470);
    return { x, y: sol.sous(x, 470) + 5, z: 470, recul: 52, angle: 2.2 };
  },
  ecran: (m, sol) => {
    const x = -8;
    const z = 74;
    const y = sol.sous(x, z);
    m.poser(x, y, z, -0.42, () => {
      for (const s of [-6, 6]) m.boite(0.6, 9, 0.6, s, 3.5, 0, '#30343d');
      m.boite(16, 9, 0.8, 0, 10, 0, '#1a1e28').boite(16.4, 0.4, 1.4, 0, 14.6, 0, NEIGE);
      m.boite(15, 8, 0.1, 0, 10, 0.42, '#2a7de0', { lueur: [0.12, 0.5, 1.15] });
      // Sur l'image : une montagne, un skieur en l'air
      m.boite(9, 1.2, 0.1, -3, 7.6, 0.5, '#fff', { rz: 0.35, lueur: [0.8, 0.85, 0.95] }).boite(8, 1, 0.1, 3.8, 7.4, 0.5, '#fff', { rz: -0.3, lueur: [0.8, 0.85, 0.95] });
      m.boite(0.9, 1.9, 0.1, 1.2, 11.7, 0.52, '#e2412e', { rz: -0.5, lueur: [1.2, 0.2, 0.1] }).boule(0.45, 1.9, 12.9, 0.5, '#ffd23d', { lueur: [1.2, 0.9, 0.2] }).boite(4, 0.26, 0.1, 0.7, 10.4, 0.52, '#ffd23d', { rz: 0.2, lueur: [1.2, 0.9, 0.2] });
      m.lampe(0, 10, 3, 24, [0.3, 0.6, 1]);
    });
    return { x, y: y + 8, z, recul: 44, angle: 0.5 };
  },
  panorama: (m, sol, r) => {
    const { x, z } = PANORAMA;
    const y = sol.sous(x, z);
    m.tube(10, 11, 6, x, y + 1, z, '#8d8780', {}, 24).tube(14, 13, 1, x, y + 4.4, z, '#7a4b2b', {}, 24);
    m.tube(11.6, 11.6, 4, x, y + 6.8, z, VITRE, { lueur: [1.3, 0.72, 0.28] }, 24).tube(8, 14.5, 2.2, x, y + 9.9, z, NEIGE, {}, 24);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * 6.283;
      m.boite(0.35, 4, 0.35, x + Math.sin(a) * 11.7, y + 6.8, z + Math.cos(a) * 11.7, '#6d4226', { ry: a });
      if (i % 2) m.lampe(x + Math.sin(a) * 12.2, y + 6.8, z + Math.cos(a) * 12.2, 4.6);
    }
    chalet(m, x - 1, y + 9, z, 0.4, r, { l: 6, p: 7, etages: 1 });
    return { x, y: y + 7, z, recul: 52, angle: 2.4 };
  },
  observatoire: (m, sol) => {
    const { x, z } = OBSERVATOIRE;
    const y = sol.sous(x, z);
    m.tube(6.4, 7, 9, x, y + 2.5, z, '#e8e4dc', {}, 24).tube(6.9, 6.9, 0.7, x, y + 7, z, '#b83a2b', {}, 24);
    m.forme(new THREE.SphereGeometry(6.3, 24, 10, 0, 6.29, 0, Math.PI / 2), x, y + 7.2, z, '#dfe7ef');
    m.boite(1.6, 6.6, 1, x, y + 10.5, z - 3.9, '#1c2438', { rx: 0.62, lueur: [0.35, 0.6, 1.2] });
    m.tube(0.7, 0.9, 7, x, y + 12, z - 4.6, '#c9ced6', { rx: -0.8 }, 12);
    m.lampe(x, y + 13, z - 5, 12, [0.4, 0.65, 1]);
    m.boite(9, 4.4, 7, x + 9, y + 1.6, z + 1, '#a5683a').boite(10, 0.7, 8, x + 9, y + 4.2, z + 1, NEIGE);
    for (const a of [-2.5, 0, 2.5]) m.boite(1.4, 1.5, 0.2, x + 9 + a, y + 2.4, z - 2.6, VITRE, { lueur: LUEUR }).lampe(x + 9 + a, y + 2.4, z - 3, 3);
    return { x, y: y + 6, z, recul: 44, angle: 2.4 };
  },
  palace: (m, sol, r) => {
    for (const [x, z, a, l, e] of [[122, -8, -1, 10, 3], [142, -42, -0.8, 11, 4], [62, -92, -0.2, 11, 4], [102, -96, -0.5, 12, 5], [146, -84, -0.7, 10, 3], [36, -88, -0.1, 9, 3]])
      chalet(m, x, sol.sous(x, z), z, a, r, { l, p: l + 2, etages: e });
    return { x: 108, y: 9, z: -62, recul: 90, angle: 2.7 };
  },
};

const BALLONS = [
  { x: -150, h: 95, z: 420, c: ['#e2412e', '#f7ead2'] },
  { x: 205, h: 120, z: 900, c: ['#f3b23c', '#c4502e'] },
  { x: -110, h: 110, z: 1750, c: ['#2f7da0', '#f7ead2'] },
  { x: 160, h: 90, z: 2500, c: ['#8a3f7a', '#f3b23c'] },
];

export interface Village {
  groupe: THREE.Group;
  /** Construit ce qui est acheté ; `neuf` apparaît en grandissant. */
  regler: (achats: readonly string[], neuf?: string) => void;
  pose: (id: string) => Pose;
  animer: (dt: number, t: number) => void;
}

export function creerVillage(u: Lumiere, sol: Sol, mat: THREE.Material): Village {
  const groupe = new THREE.Group();
  const faits = new Map<string, { mesh: THREE.Mesh; pose: Pose; y0: number; lampes: Maille['lampes']; k: number }>();
  const halos: Halos = creerHalos(u, 1400);
  groupe.add(halos.points);
  const ballons: THREE.Group[] = [];
  const dameuses: THREE.Object3D[] = [];
  let mobiles: { o: THREE.Object3D; dy: number; t: number; c: [number, number, number]; z?: number }[] = [];
  let fixes = 0;

  const batir = (id: string, neuf: boolean) => {
    const f = BATIR[id];
    if (!f || faits.has(id)) return;
    const m = new Maille();
    const pose = f(m, sol, alea(id.length * 31 + id.charCodeAt(0)));
    const mesh = new THREE.Mesh(m.geometrie(), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    groupe.add(mesh);
    faits.set(id, { mesh, pose, y0: sol.sous(pose.x, pose.z), lampes: m.lampes, k: neuf ? 0 : 1 });
  };

  const engin = () => {
    const m = new Maille();
    m.boite(3, 1.4, 5.2, 0, 1.5, 0, '#d8402c').boite(2.5, 1.5, 2.1, 0, 2.9, -0.7, '#27374f', { lueur: [0.5, 0.3, 0.12] }).boite(2.7, 0.25, 2.4, 0, 3.75, -0.7, '#d8402c');
    for (const s of [-1, 1]) m.boite(1.1, 1.1, 6, s * 1.75, 0.6, 0, '#22252c');
    m.boite(5.6, 1.3, 0.3, 0, 0.7, -4, '#e9b23a', { rx: 0.25 }).boite(5, 0.5, 1.5, 0, 0.35, 4, '#3a3f49');
    m.boite(0.5, 0.35, 0.2, -0.8, 3.95, -1.7, '#fff', { lueur: [5, 4.4, 3.4] }).boite(0.5, 0.35, 0.2, 0.8, 3.95, -1.7, '#fff', { lueur: [5, 4.4, 3.4] });
    const o = new THREE.Mesh(m.geometrie(), mat);
    o.castShadow = true;
    return o;
  };
  const ballon = (b: (typeof BALLONS)[number]) => {
    const m = new Maille();
    const g = new THREE.SphereGeometry(8, 24, 16);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setXYZ(i, p.getX(i) * (1 + p.getY(i) * 0.045), p.getY(i) * 1.35, p.getZ(i) * (1 + p.getY(i) * 0.045));
    g.computeVertexNormals();
    // Fuseaux de couleur
    const idx = g.getIndex()!;
    const parts = [new THREE.BufferGeometry(), new THREE.BufferGeometry()];
    parts.forEach((q, k) => {
      q.setAttribute('position', p);
      q.setAttribute('normal', g.getAttribute('normal'));
      const t: number[] = [];
      for (let i = 0; i < idx.count; i += 3) {
        const col = Math.min(idx.getX(i) % 25, idx.getX(i + 1) % 25, idx.getX(i + 2) % 25);
        if (Math.floor(col / 3) % 2 === k) t.push(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2));
      }
      q.setIndex(t);
      m.forme(q, 0, 0, 0, b.c[k], { lueur: k ? [0.55, 0.3, 0.12] : [0.42, 0.14, 0.05] });
    });
    m.boite(2, 1.5, 2, 0, -14.5, 0, '#8a5a36');
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m.tube(0.05, 0.05, 4.4, x * 1.1, -12, z * 1.1, '#5a4632', { rx: z * 0.12, rz: -x * 0.12 }, 4);
    const gr = new THREE.Group();
    gr.add(new THREE.Mesh(m.geometrie(), mat));
    gr.position.set(b.x, sol.sous(b.x, b.z) + b.h, b.z);
    return gr;
  };

  const halosFixes = () => {
    fixes = 0;
    for (const f of faits.values()) for (const l of f.lampes) if (f.k > 0.9) halos.poser(fixes++, l.p[0], l.p[1], l.p[2], l.t, l.c[0], l.c[1], l.c[2]);
  };
  const majMobiles = () => {
    let i = fixes;
    for (const m of mobiles) halos.poser(i++, m.o.position.x, m.o.position.y + m.dy, m.o.position.z + (m.z ?? 0), m.t, ...m.c);
    halos.fixer(i);
  };

  batir('depart', false);

  return {
    groupe,
    regler: (achats, neuf) => {
      for (const id of achats) batir(id, id === neuf);
      for (const [id, f] of faits) f.mesh.visible = id === 'depart' || achats.includes(id);
      if (achats.includes('dameuses') && !dameuses.length)
        for (let i = 0; i < 2; i++) {
          const o = engin();
          dameuses.push(o);
          groupe.add(o);
          mobiles.push({ o, dy: 4, z: -2, t: 14, c: [1, 0.85, 0.6] });
        }
      if (achats.includes('ballons') && !ballons.length)
        for (const b of BALLONS) {
          const o = ballon(b);
          ballons.push(o);
          groupe.add(o);
          mobiles.push({ o, dy: -9, t: 34, c: CHAUD });
        }
      for (const o of dameuses) o.visible = achats.includes('dameuses');
      for (const o of ballons) o.visible = achats.includes('ballons');
      mobiles = mobiles.filter((m) => m.o.visible);
      halosFixes();
      majMobiles();
      u.uVillage.value = Math.min(1.5, 0.12 + achats.filter((a) => BATIR[a]).length * 0.13);
      u.uNocturne.value = achats.includes('nocturne') ? 1 : 0;
      u.uDame.value = achats.includes('dameuses') ? 1 : 0.45;
      u.uPistes.value.set(1, achats.includes('piste1') ? 1 : 0, achats.includes('piste2') ? 1 : 0);
    },
    pose: (id) => {
      const f = faits.get(id);
      if (f) return f.pose;
      const en = (x: number, z: number, recul: number, angle: number): Pose => ({ x, y: sol.sous(x, z) + 6, z, recul, angle });
      if (id === 'piste1') return en(axePiste(1, 760), 760, 130, 2.7);
      if (id === 'piste2') return en(axePiste(2, 1500), 1500, 150, 2.6);
      if (id === 'cabine') return en(X_CABINE, 260, 70, 2.3);
      if (id === 'sommet2') return en(0, 2560, 130, 2.6);
      if (id === 'sommet3') return en(-40, 3420, 190, 2.8);
      if (id === 'nocturne') return en(axePiste(0, 500), 500, 150, 2.8);
      if (id === 'ballons') return { x: -150, y: sol.sous(-150, 420) + 90, z: 420, recul: 55, angle: 2.4 };
      return en(0, 0, 80, 2.7);
    },
    animer: (dt, t) => {
      let change = false;
      for (const f of faits.values())
        if (f.k < 1) {
          const avant = f.k;
          f.k = Math.min(1, f.k + dt / 1.5);
          const q = f.k;
          const s = q >= 1 ? 1 : 1 - Math.cos(q * Math.PI * 3.2) * Math.exp(-q * 4.5);
          f.mesh.scale.y = Math.max(0.02, q < 0.12 ? (q / 0.12) * s : s);
          f.mesh.position.y = f.y0 * (1 - f.mesh.scale.y);
          change ||= avant <= 0.9 && f.k > 0.9;
        }
      if (change) halosFixes();
      dameuses.forEach((o, i) => {
        // Aller-retour lent au bord de la piste
        const c = (t * 5 + i * 900) % 3600;
        const z = 120 + (c < 1800 ? c : 3600 - c);
        const x = axePiste(0, z) + (c < 1800 ? 11.5 : -11.5);
        const y = sol.sous(x, z);
        o.position.set(x, y, z);
        o.rotation.set(Math.atan(sol.sous(x, z + 3) - sol.sous(x, z - 3)) / 6 * (c < 1800 ? 1 : -1), c < 1800 ? Math.PI : 0, 0);
      });
      ballons.forEach((o, i) => {
        const b = BALLONS[i];
        const y = sol.sous(b.x, b.z) + b.h + Math.sin(t * 0.13 + i * 2) * 9;
        o.position.set(b.x + Math.sin(t * 0.05 + i) * 24, amortir(o.position.y, y, 0.5, dt), b.z + Math.cos(t * 0.04 + i) * 30);
        o.rotation.y = t * 0.05 + i;
      });
      if (mobiles.length || change) majMobiles();
    },
  };
}

