import * as THREE from 'three';
import type { Lumiere } from './matiere';
import { matiereHalos } from './matiere';

type Couleur = string | number;
const ZERO: [number, number, number] = [0, 0, 0];
export const CHAUD: [number, number, number] = [1, 0.62, 0.24];

/** Assemble des formes simples en un seul maillage : un bâtiment = un appel de dessin. */
export class Maille {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private lue: number[] = [];
  private idx: number[] = [];
  readonly lampes: { p: [number, number, number]; c: [number, number, number]; t: number }[] = [];
  private pile: THREE.Matrix4[] = [new THREE.Matrix4()];
  private c = new THREE.Color();
  private v = new THREE.Vector3();
  private nm = new THREE.Matrix3();

  /** Tout ce que `f` dessine est posé en (x, y, z), tourné de `ry`. */
  poser(x: number, y: number, z: number, ry: number, f: () => void, e = 1): void {
    const m = new THREE.Matrix4().makeRotationY(ry).scale(new THREE.Vector3(e, e, e)).setPosition(x, y, z);
    this.pile.push(this.pile[this.pile.length - 1].clone().multiply(m));
    f();
    this.pile.pop();
  }

  forme(g: THREE.BufferGeometry, x: number, y: number, z: number, couleur: Couleur, o: { rx?: number; ry?: number; rz?: number; lueur?: [number, number, number]; teinte?: (y: number) => Couleur } = {}): this {
    const l = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')).setPosition(x, y, z);
    const m = this.pile[this.pile.length - 1].clone().multiply(l);
    this.nm.getNormalMatrix(m);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const base = this.pos.length / 3;
    const lu = o.lueur ?? ZERO;
    this.c.set(couleur);
    for (let i = 0; i < p.count; i++) {
      if (o.teinte) this.c.set(o.teinte(p.getY(i)));
      this.v.fromBufferAttribute(p, i).applyMatrix4(m);
      this.pos.push(this.v.x, this.v.y, this.v.z);
      this.v.fromBufferAttribute(n, i).applyMatrix3(this.nm).normalize();
      this.nor.push(this.v.x, this.v.y, this.v.z);
      this.col.push(this.c.r, this.c.g, this.c.b);
      this.lue.push(lu[0], lu[1], lu[2]);
    }
    const ix = g.getIndex();
    if (ix) for (let i = 0; i < ix.count; i++) this.idx.push(base + ix.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
    g.dispose();
    return this;
  }

  boite(l: number, h: number, p: number, x: number, y: number, z: number, c: Couleur, o = {}): this {
    return this.forme(new THREE.BoxGeometry(l, h, p), x, y, z, c, o);
  }
  tube(r1: number, r2: number, h: number, x: number, y: number, z: number, c: Couleur, o = {}, n = 8): this {
    return this.forme(new THREE.CylinderGeometry(r1, r2, h, n), x, y, z, c, o);
  }
  boule(r: number, x: number, y: number, z: number, c: Couleur, o = {}, n = 10): this {
    return this.forme(new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)), x, y, z, c, o);
  }
  /** Toit à deux pans : faîte le long de z. */
  toit(l: number, h: number, p: number, x: number, y: number, z: number, c: Couleur, ep = 0.25): this {
    const a = Math.atan2(h, l / 2);
    const cote = Math.hypot(l / 2, h);
    this.boite(cote + ep, ep, p, x - l / 4, y + h / 2, z, c, { rz: a });
    return this.boite(cote + ep, ep, p, x + l / 4, y + h / 2, z, c, { rz: -a });
  }
  /** Pignon triangulaire plein, sur toute la profondeur. */
  pignon(l: number, h: number, p: number, x: number, y: number, z: number, c: Couleur): this {
    const s = new THREE.Shape([new THREE.Vector2(-l / 2, 0), new THREE.Vector2(l / 2, 0), new THREE.Vector2(0, h)]);
    return this.forme(new THREE.ExtrudeGeometry(s, { depth: p, bevelEnabled: false }), x, y, z - p / 2, c);
  }
  lampe(x: number, y: number, z: number, t = 3, c: [number, number, number] = CHAUD): this {
    const v = this.v.set(x, y, z).applyMatrix4(this.pile[this.pile.length - 1]);
    this.lampes.push({ p: [v.x, v.y, v.z], c, t });
    return this;
  }

  geometrie(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('lueur', new THREE.Float32BufferAttribute(this.lue, 3));
    g.setIndex(this.idx);
    return g;
  }
}

export interface Halos {
  points: THREE.Points;
  /** Nombre de halos à dessiner, positions déjà écrites. */
  fixer: (n: number) => void;
  poser: (i: number, x: number, y: number, z: number, t: number, r: number, g: number, b: number) => void;
  mat: THREE.ShaderMaterial;
}

/** Une seule grappe de halos par usage, réécrite au besoin. */
export function creerHalos(u: Lumiere, max: number, mat = matiereHalos(u)): Halos {
  const g = new THREE.BufferGeometry();
  const p = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const c = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const t = new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', p);
  g.setAttribute('teinte', c);
  g.setAttribute('taille', t);
  g.setDrawRange(0, 0);
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  points.renderOrder = 6;
  return {
    points,
    mat,
    fixer: (n) => {
      g.setDrawRange(0, Math.min(n, max));
      p.needsUpdate = c.needsUpdate = t.needsUpdate = true;
    },
    poser: (i, x, y, z, ta, r, v, b) => {
      if (i >= max) return;
      p.setXYZ(i, x, y, z);
      c.setXYZ(i, r, v, b);
      t.setX(i, ta);
    },
  };
}
