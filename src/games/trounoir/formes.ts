import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Petit atelier de modèles low-poly : des primitives colorées, assemblées en une seule géométrie. */
export type G = THREE.BufferGeometry;

const M = new THREE.Matrix4();
const E = new THREE.Euler();
const Q = new THREE.Quaternion();
const C = new THREE.Color();

function peindre(g: G, couleur: number, lueur: number): G {
  const h = g.index ? g.toNonIndexed() : g;
  if (h !== g) g.dispose();
  h.deleteAttribute('uv');
  const n = h.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  C.set(couleur);
  for (let i = 0; i < n; i++) C.toArray(col, i * 3);
  h.setAttribute('color', new THREE.BufferAttribute(col, 3));
  h.setAttribute('lueur', new THREE.BufferAttribute(new Float32Array(n).fill(lueur), 1));
  return h;
}

/** Boîte posée sur sa base. */
export const boite = (l: number, h: number, p: number, c: number, lu = 0): G =>
  peindre(new THREE.BoxGeometry(l, h, p).translate(0, h / 2, 0), c, lu);
/** Cylindre ou tronc de cône posé sur sa base. */
export const cyl = (rh: number, rb: number, h: number, c: number, seg = 10, lu = 0): G =>
  peindre(new THREE.CylinderGeometry(rh, rb, h, seg).translate(0, h / 2, 0), c, lu);
export const cone = (r: number, h: number, c: number, seg = 8, lu = 0): G =>
  peindre(new THREE.ConeGeometry(r, h, seg).translate(0, h / 2, 0), c, lu);
/** Sphère centrée. */
export const boule = (r: number, c: number, det = 2, lu = 0): G =>
  peindre(new THREE.IcosahedronGeometry(r, det), c, lu);
export const tore = (r: number, e: number, c: number, seg = 20, lu = 0, arc = Math.PI * 2): G =>
  peindre(new THREE.TorusGeometry(r, e, 6, seg, arc), c, lu);
export const anneau = (r1: number, r2: number, c: number, lu = 0): G => {
  const a = new THREE.RingGeometry(r1, r2, 40);
  const b = a.clone().rotateY(Math.PI);
  const m = mergeGeometries([a.toNonIndexed(), b.toNonIndexed()])!;
  return peindre(m, c, lu);
};
/** Toit à deux pentes. */
export const toit = (l: number, h: number, p: number, c: number): G => {
  const s = new THREE.Shape();
  s.moveTo(-l / 2, 0);
  s.lineTo(l / 2, 0);
  s.lineTo(0, h);
  return peindre(new THREE.ExtrudeGeometry(s, { depth: p, bevelEnabled: false }).translate(0, 0, -p / 2), c, 0);
};

/** Place une pièce : position, rotation, échelle. */
export function a(g: G, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): G {
  M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  return g.applyMatrix4(M);
}

export function assembler(pieces: G[]): G {
  const g = mergeGeometries(pieces)!;
  pieces.forEach((p) => p.dispose());
  g.computeVertexNormals();
  return g;
}

/** Recentre et met à l'échelle : la plus grande dimension vaut 1. */
export function normaliser(g: G, centrer: boolean): G {
  g.computeBoundingBox();
  const b = g.boundingBox!;
  const t = b.getSize(new THREE.Vector3());
  const c = b.getCenter(new THREE.Vector3());
  g.translate(-c.x, centrer ? -c.y : -b.min.y, -c.z);
  const s = 1 / Math.max(t.x, t.y, t.z);
  g.scale(s, s, s);
  g.computeVertexNormals();
  return g;
}

// --- Bruit -------------------------------------------------------------------
const h3 = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
export function bruit3(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const l = (t: number) => t * t * (3 - 2 * t);
  const u = l(x - xi), v = l(y - yi), w = l(z - zi);
  const m = (p: number, q: number, t: number) => p + (q - p) * t;
  return m(
    m(m(h3(xi, yi, zi), h3(xi + 1, yi, zi), u), m(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), u), v),
    m(m(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), u), m(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), u), v),
    w,
  );
}
export const fbm = (x: number, y: number, z: number, o = 4): number => {
  let s = 0, k = 0.5, f = 1;
  for (let i = 0; i < o; i++) {
    s += k * bruit3(x * f, y * f, z * f);
    k *= 0.5;
    f *= 2.03;
  }
  return s;
};

/** Sphère sculptée et peinte sommet par sommet. */
export function astre(
  det: number,
  f: (p: THREE.Vector3, c: THREE.Color) => { h?: number; lueur?: number },
): G {
  const g = new THREE.IcosahedronGeometry(1, det);
  g.deleteAttribute('uv');
  const pos = g.getAttribute('position');
  const n = pos.count;
  const col = new Float32Array(n * 3);
  const lu = new Float32Array(n);
  const p = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(pos, i).normalize();
    const r = f(p, c);
    c.toArray(col, i * 3);
    lu[i] = r.lueur ?? 0;
    p.normalize().multiplyScalar(1 + (r.h ?? 0));
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('lueur', new THREE.BufferAttribute(lu, 1));
  g.computeVertexNormals();
  return g;
}

/** Relief posé sur un socle rond : montagnes, îles, volcans. */
export function relief(
  seg: number,
  f: (x: number, z: number, r: number, c: THREE.Color) => { h: number; lueur?: number },
): G {
  const base = new THREE.PlaneGeometry(2, 2, seg, seg).rotateX(-Math.PI / 2);
  const g = base.toNonIndexed();
  base.dispose();
  g.deleteAttribute('uv');
  const pos = g.getAttribute('position');
  const n = pos.count;
  const col = new Float32Array(n * 3);
  const lu = new Float32Array(n);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    let x = pos.getX(i);
    let z = pos.getZ(i);
    // Carré → disque.
    const m = Math.max(Math.abs(x), Math.abs(z));
    const l = Math.hypot(x, z) || 1;
    x *= m / l;
    z *= m / l;
    const r = f(x, z, Math.hypot(x, z), c);
    pos.setXYZ(i, x, r.h, z);
    c.toArray(col, i * 3);
    lu[i] = r.lueur ?? 0;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('lueur', new THREE.BufferAttribute(lu, 1));
  g.computeVertexNormals();
  return g;
}
