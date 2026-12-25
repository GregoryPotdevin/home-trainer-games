// @ts-nocheck
/**
 * Moteur de rendu WebGL 2, sans bibliothèque : maillages générés, shaders et passes.
 * Écrit en JavaScript dense (tableaux de sommets, uniformes dynamiques) ; son contrat typé est `Moteur`, dans moteur.ts.
 */
import { clamp, lerp, smooth, rng, noise, fbm, REGLAGES, world } from './monde.ts';
const V3 = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: (a) => {
    const l = Math.hypot(...a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  mix: (a, b, t) => a.map((v, i) => v + (b[i] - v) * t),
};
export const M4 = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++) {
        let s = 0;
        for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
        o[c * 4 + r] = s;
      }
    return o;
  },
  persp(f, as, n, F) {
    const t = 1 / Math.tan(f / 2);
    return new Float32Array([
      t / as,
      0,
      0,
      0,
      0,
      t,
      0,
      0,
      0,
      0,
      (F + n) / (n - F),
      -1,
      0,
      0,
      (2 * F * n) / (n - F),
      0,
    ]);
  },
  ortho(w, h, n, F) {
    return new Float32Array([
      1 / w,
      0,
      0,
      0,
      0,
      1 / h,
      0,
      0,
      0,
      0,
      -2 / (F - n),
      0,
      0,
      0,
      -(F + n) / (F - n),
      1,
    ]);
  },
  look(e, t, u = [0, 1, 0]) {
    const z = V3.norm(V3.sub(e, t)),
      x = V3.norm(V3.cross(u, z)),
      y = V3.cross(z, x);
    return new Float32Array([
      x[0],
      y[0],
      z[0],
      0,
      x[1],
      y[1],
      z[1],
      0,
      x[2],
      y[2],
      z[2],
      0,
      -V3.dot(x, e),
      -V3.dot(y, e),
      -V3.dot(z, e),
      1,
    ]);
  },
  inv(m) {
    const a = m,
      b = [];
    const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = a;
    const b00 = a00 * a11 - a01 * a10,
      b01 = a00 * a12 - a02 * a10,
      b02 = a00 * a13 - a03 * a10,
      b03 = a01 * a12 - a02 * a11,
      b04 = a01 * a13 - a03 * a11,
      b05 = a02 * a13 - a03 * a12,
      b06 = a20 * a31 - a21 * a30,
      b07 = a20 * a32 - a22 * a30,
      b08 = a20 * a33 - a23 * a30,
      b09 = a21 * a32 - a22 * a31,
      b10 = a21 * a33 - a23 * a31,
      b11 = a22 * a33 - a23 * a32;
    const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
    return new Float32Array([
      (a11 * b11 - a12 * b10 + a13 * b09) * d,
      (a02 * b10 - a01 * b11 - a03 * b09) * d,
      (a31 * b05 - a32 * b04 + a33 * b03) * d,
      (a22 * b04 - a21 * b05 - a23 * b03) * d,
      (a12 * b08 - a10 * b11 - a13 * b07) * d,
      (a00 * b11 - a02 * b08 + a03 * b07) * d,
      (a32 * b02 - a30 * b05 - a33 * b01) * d,
      (a20 * b05 - a22 * b02 + a23 * b01) * d,
      (a10 * b10 - a11 * b08 + a13 * b06) * d,
      (a01 * b08 - a00 * b10 - a03 * b06) * d,
      (a30 * b04 - a31 * b02 + a33 * b00) * d,
      (a21 * b02 - a20 * b04 - a23 * b00) * d,
      (a11 * b07 - a10 * b09 - a12 * b06) * d,
      (a00 * b09 - a01 * b07 + a02 * b06) * d,
      (a31 * b01 - a30 * b03 - a32 * b00) * d,
      (a20 * b03 - a21 * b01 + a22 * b00) * d,
    ]);
  },
};

/* ---------- Palettes de lumière, interpolées sur la phase du jour ---------- */
const CIEL = [
  // phase, zénith, horizon, lueur solaire, lumière, ambiante, force
  [
    -0.1,
    [0.02, 0.04, 0.115],
    [0.075, 0.12, 0.24],
    [0.1, 0.12, 0.22],
    [0.46, 0.6, 0.92],
    [0.13, 0.17, 0.29],
    0.34,
  ],
  [
    0,
    [0.07, 0.105, 0.27],
    [0.46, 0.35, 0.46],
    [0.95, 0.46, 0.4],
    [0.66, 0.54, 0.68],
    [0.28, 0.28, 0.46],
    0.5,
  ],
  [
    0.07,
    [0.13, 0.2, 0.43],
    [0.86, 0.55, 0.46],
    [1.1, 0.52, 0.28],
    [1.0, 0.6, 0.44],
    [0.25, 0.25, 0.38],
    0.85,
  ],
  [0.14, [0.24, 0.4, 0.66], [1.0, 0.76, 0.56], [1.2, 0.7, 0.36], [1.35, 0.92, 0.6], [0.34, 0.36, 0.46], 1],
  [0.28, [0.13, 0.33, 0.62], [0.62, 0.72, 0.74], [1.0, 0.84, 0.58], [1.3, 1.08, 0.8], [0.31, 0.38, 0.48], 1],
  [0.5, [0.1, 0.3, 0.63], [0.55, 0.69, 0.78], [0.9, 0.84, 0.68], [1.28, 1.14, 0.92], [0.31, 0.39, 0.5], 1],
  [0.7, [0.15, 0.33, 0.6], [0.76, 0.68, 0.55], [1.1, 0.82, 0.48], [1.34, 1.04, 0.68], [0.32, 0.36, 0.45], 1],
  [0.82, [0.26, 0.35, 0.6], [1.08, 0.7, 0.42], [1.3, 0.66, 0.28], [1.45, 0.88, 0.46], [0.38, 0.36, 0.45], 1],
  [0.9, [0.2, 0.2, 0.44], [1.0, 0.45, 0.34], [1.35, 0.45, 0.2], [1.15, 0.54, 0.32], [0.28, 0.25, 0.38], 0.85],
  [
    0.955,
    [0.13, 0.13, 0.34],
    [0.88, 0.38, 0.38],
    [1.2, 0.4, 0.26],
    [0.8, 0.52, 0.56],
    [0.33, 0.29, 0.45],
    0.75,
  ],
  [
    1,
    [0.075, 0.095, 0.27],
    [0.5, 0.3, 0.46],
    [0.85, 0.34, 0.34],
    [0.54, 0.52, 0.78],
    [0.32, 0.31, 0.52],
    0.6,
  ],
  [
    1.1,
    [0.02, 0.04, 0.115],
    [0.075, 0.12, 0.24],
    [0.1, 0.12, 0.22],
    [0.46, 0.6, 0.92],
    [0.13, 0.17, 0.29],
    0.34,
  ],
];
function eclairage(phase, nuages) {
  let p = phase;
  p = p % 1;
  if (phase >= 1) {
    const q = phase - Math.floor(phase);
    p = q <= 0.16 && phase >= 1 ? (q > 0.1 ? lerp(-0.1, 0.035, (q - 0.1) / 0.06) : 1 + q) : q;
  }
  let i = 1;
  while (i < CIEL.length - 1 && p > CIEL[i][0]) i++;
  const a = CIEL[i - 1],
    b = CIEL[i],
    t = smooth(0, 1, clamp((p - a[0]) / (b[0] - a[0])));
  const m = (k) => V3.mix(a[k], b[k], t),
    o = { zen: m(1), hor: m(2), glow: m(3), sun: m(4), amb: m(5) };
  const nuit = p < 0 ? smooth(0.02, -0.08, p) : smooth(0.955, 1.06, p),
    jour = clamp((p - 0.045) / 0.88);
  const el = Math.sin(jour * Math.PI) * 0.92,
    az = lerp(-1.25, 1.25, jour) + 0.55;
  let dir = [Math.sin(az) * Math.cos(el), Math.sin(el) + 0.01, -Math.cos(az) * Math.cos(el) * 0.55 - 0.25];
  const bas = p < 0.045 ? (0.045 - p) * 2.2 : p > 0.925 ? (p - 0.925) * 2.2 : 0;
  dir[1] -= bas;
  o.soleil = V3.norm(dir);
  // sous l'horizon : la lune prend le relais
  const lune = V3.norm([-0.45, 0.62, -0.55]);
  o.lune = lune;
  o.nuit = nuit;
  const d = o.soleil[1] > 0.035 ? o.soleil : V3.norm([o.soleil[0], 0.035, o.soleil[2]]);
  o.dir = nuit > 0.5 ? lune : d;
  o.force = nuit > 0.5 ? smooth(0.5, 1, nuit) : 1 - smooth(0.15, 0.5, nuit);
  if (nuages > 0) {
    const g = nuages * 0.75,
      gris = (c) => {
        const l = (c[0] + c[1] + c[2]) / 3;
        return V3.mix(c, [l * 0.93, l * 0.98, l * 1.06], g * 0.75);
      };
    o.zen = V3.mul(V3.mix(gris(o.zen), V3.mul(o.hor, 0.62), g * 0.6), 1 - 0.12 * g);
    o.hor = V3.mul(gris(o.hor), 1 - 0.12 * g);
    o.sun = V3.mul(gris(o.sun), 1 - 0.62 * g);
    o.amb = V3.mul(gris(o.amb), 1 + 0.12 * g);
    o.glow = V3.mul(o.glow, 1 - 0.7 * g);
  }
  return o;
}

/* ---------- Maillages procéduraux ---------- */
class Mesh {
  constructor(lo) {
    this.v = [];
    this.n = 0;
    this.lo = !!lo;
  }
  vert(p, n, c, s = 0, b = 0) {
    this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], s, b);
    this.n++;
  }
  tri(a, b, c, col, s = 0, bone = 0, nn) {
    const n = nn || V3.norm(V3.cross(V3.sub(b, a), V3.sub(c, a)));
    for (const p of [a, b, c]) this.vert(p, n, col, typeof s === 'function' ? s(p) : s, bone);
  }
  tube(P, R, k, col, sway = 0, bone = 0, col2) {
    const rings = P.map((p, i) => {
      const d = V3.norm(V3.sub(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)])),
        u = V3.norm(V3.cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)),
        w = V3.cross(d, u),
        o = [];
      for (let j = 0; j <= k; j++) {
        const a = (j / k) * 6.2832,
          n = V3.add(V3.mul(u, Math.cos(a)), V3.mul(w, Math.sin(a)));
        o.push([V3.add(p, V3.mul(n, R[i])), n]);
      }
      return o;
    });
    const sw = (i) => (typeof sway === 'function' ? sway(P[i]) : sway);
    for (let i = 0; i < P.length - 1; i++) {
      const c0 = col2 ? V3.mix(col, col2, i / (P.length - 1)) : col,
        c1 = col2 ? V3.mix(col, col2, (i + 1) / (P.length - 1)) : col;
      for (let j = 0; j < k; j++) {
        const A = rings[i][j],
          B = rings[i][j + 1],
          C = rings[i + 1][j],
          D = rings[i + 1][j + 1];
        this.vert(A[0], A[1], c0, sw(i), bone);
        this.vert(C[0], C[1], c1, sw(i + 1), bone);
        this.vert(B[0], B[1], c0, sw(i), bone);
        this.vert(B[0], B[1], c0, sw(i), bone);
        this.vert(C[0], C[1], c1, sw(i + 1), bone);
        this.vert(D[0], D[1], c1, sw(i + 1), bone);
      }
    }
  }
  blob(c, r, det, col, { amp = 0, seed = 1, sway = 0, bone = 0, flat = false, bas, rot } = {}) {
    const u = det * 2 + 2,
      v = det + 2,
      g = [];
    for (let i = 0; i <= v; i++)
      for (let j = 0; j <= u; j++) {
        const a = (i / v) * Math.PI,
          b = (j / u) * 6.2832,
          n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)],
          k = 1 + amp * (noise(n[0] * 1.7 + 9 + seed * 3.1, n[1] * 1.7 + n[2] * 1.7 + 9, seed) - 0.5) * 2;
        let p = [n[0] * r[0] * k, n[1] * r[1] * k, n[2] * r[2] * k],
          q = V3.norm([n[0] / r[0], n[1] / r[1], n[2] / r[2]]);
        if (rot) {
          const cs = Math.cos(rot),
            sn = Math.sin(rot),
            t = (v) => [v[0], v[1] * cs - v[2] * sn, v[1] * sn + v[2] * cs];
          p = t(p);
          q = t(q);
        }
        g.push([V3.add(c, p), q]);
      }
    const cl = (n) => (bas ? V3.mix(bas, col, smooth(-0.8, 0.7, n[1])) : col),
      sw = (p) => (typeof sway === 'function' ? sway(p) : sway);
    for (let i = 0; i < v; i++)
      for (let j = 0; j < u; j++) {
        const A = g[i * (u + 1) + j],
          B = g[i * (u + 1) + j + 1],
          C = g[(i + 1) * (u + 1) + j],
          D = g[(i + 1) * (u + 1) + j + 1];
        for (const T of [
          [A, B, C],
          [B, D, C],
        ]) {
          if (i === 0 && T[0] === A && T[1] === B) continue;
          if (i === v - 1 && T[1] === D) continue;
          const f = flat ? V3.norm(V3.cross(V3.sub(T[1][0], T[0][0]), V3.sub(T[2][0], T[0][0]))) : 0;
          for (const q of T)
            this.vert(
              q[0],
              f || q[1],
              f ? V3.mul(cl(f), 0.9 + 0.2 * ((q[0][0] * 7 + q[0][2] * 3) % 1)) : cl(q[1]),
              sw(q[0]),
              bone,
            );
        }
      }
  }
  /* nuage de feuilles : petits triangles orientés vers l'extérieur, normales de sphère → feuillage doux */
  feuilles(c, r, k, t, a, b, seed, { sway = 0.5, haut = 0 } = {}) {
    const R = rng(seed);
    if (this.lo) {
      k = (k * 0.34) | 0;
      t *= 1.15;
    } else {
      k = (k * 2.6) | 0;
      t *= 0.55;
    }
    for (let i = 0; i < k; i++) {
      const y = 1 - (2 * (i + 0.5)) / k,
        ph = i * 2.39996 + R() * 0.5,
        q = Math.sqrt(1 - y * y),
        n = [q * Math.cos(ph), y, q * Math.sin(ph)];
      if (y < -0.72 && haut) continue;
      const e = 0.8 + R() * 0.32,
        p = [c[0] + n[0] * r[0] * e, c[1] + n[1] * r[1] * e, c[2] + n[2] * r[2] * e];
      const u = V3.norm([R() - 0.5, R() - 0.5, R() - 0.5]),
        x = V3.norm(V3.cross(u, n)),
        z = V3.norm(V3.add(V3.cross(x, n), V3.mul(n, (R() - 0.3) * 1.1))),
        s = t * (0.7 + R() * 0.7),
        N = V3.norm(V3.add(n, [0, 0.28, 0])),
        col = V3.mul(V3.mix(a, b, clamp(0.5 + 0.45 * y + (R() - 0.5) * 0.5)), 0.88 + R() * 0.24);
      const A = V3.add(p, V3.mul(x, -s * 0.5)),
        B = V3.add(p, V3.mul(x, s * 0.5)),
        C = V3.add(p, V3.mul(z, s * 0.95)),
        D = V3.add(p, V3.mul(z, -s * 0.8));
      this.vert(A, N, col, sway, 0);
      this.vert(B, N, col, sway, 0);
      this.vert(C, N, col, sway, 0);
      this.vert(B, N, col, sway, 0);
      this.vert(A, N, col, sway, 0);
      this.vert(D, N, col, sway, 0);
    }
  }
  palme(Q, l, a, b, sway) {
    const n = Q.length - 1,
      at = (t) => {
        const i = Math.min(n - 1, (t * n) | 0);
        return V3.mix(Q[i], Q[i + 1], t * n - i);
      };
    this.ruban(Q, (t) => 0.035 * (1 - t * 0.8), V3.mul(b, 0.8), b, sway, 0, 0);
    for (let i = 0; i < 15; i++) {
      const t = 0.1 + (i / 15) * 0.9,
        p = at(t),
        q = at(Math.min(1, t + 0.05)),
        d = V3.norm(V3.sub(q, at(Math.max(0, t - 0.05)))),
        x = V3.norm(V3.cross(d, [0, 1, 0])),
        L = l * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.17)),
        up = V3.cross(x, d),
        c0 = V3.mix(a, b, t * 0.8),
        c1 = V3.mix(a, b, Math.min(1, t + 0.35));
      for (const s of [-1, 1]) {
        const e = V3.add(p, V3.add(V3.mul(x, s * L * 0.8), V3.add(V3.mul(d, L * 0.62), [0, -L * 0.34, 0]))),
          w = V3.mul(d, 0.085),
          N = V3.norm(V3.add(up, V3.mul(x, s * 0.5))),
          k = sway * (t + 0.3);
        if (N[1] < 0) N[1] *= -1;
        this.vert(V3.sub(p, w), N, c0, k);
        this.vert(V3.add(p, w), N, c0, k);
        this.vert(e, N, c1, k * 1.15);
      }
    }
  }
  ruban(P, w, col, col2, sway, N, pli = 0) {
    for (let i = 0; i < P.length - 1; i++) {
      const d = V3.norm(V3.sub(P[i + 1], P[i])),
        x = V3.norm(V3.cross(d, N || [0, 1, 0])),
        wa = w(i / (P.length - 1)),
        wb = w((i + 1) / (P.length - 1)),
        ca = V3.mix(col, col2, i / (P.length - 1)),
        cb = V3.mix(col, col2, (i + 1) / (P.length - 1)),
        n = V3.norm(V3.cross(x, d));
      if (n[1] < 0) {
        n[0] *= -1;
        n[1] *= -1;
        n[2] *= -1;
      }
      for (const s of [-1, 1]) {
        const A = P[i],
          B = P[i + 1],
          C = V3.add(V3.add(P[i], V3.mul(x, s * wa)), [0, -wa * pli, 0]),
          D = V3.add(V3.add(P[i + 1], V3.mul(x, s * wb)), [0, -wb * pli, 0]),
          nn = V3.norm(V3.add(n, V3.mul(x, s * 0.45)));
        for (const [q, c, k] of [
          [A, ca, i],
          [B, cb, i + 1],
          [C, ca, i],
          [C, ca, i],
          [B, cb, i + 1],
          [D, cb, i + 1],
        ])
          this.vert(q, nn, c, sway * (k / (P.length - 1) + 0.3), 0);
      }
    }
  }
}
const TRONC = [0.36, 0.26, 0.19],
  TRONC2 = [0.5, 0.39, 0.29];
const PLANTES = {
  // r : rayon pour l'écartement, h : hauteur indicative
  palmier(lo) {
    const m = new Mesh(lo),
      R = rng(5),
      H = 6.4,
      P = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      P.push([0.9 * t * t, H * t, 0.25 * Math.sin(t * 2)]);
    }
    m.tube(
      P,
      [0.36, 0.27, 0.24, 0.22, 0.21, 0.21, 0.24],
      lo ? 4 : 7,
      [0.42, 0.3, 0.21],
      (p) => p[1] * 0.03,
      0,
      [0.55, 0.41, 0.28],
    );
    const T = P[6],
      n = lo ? 8 : 17;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4,
        up = i < n * 0.35 ? 1.5 : i < n * 0.75 ? 0.75 : 0.1,
        L = 3.1 + R() * 0.6,
        Q = [];
      const k = lo ? 3 : 6;
      for (let j = 0; j <= k; j++) {
        const t = j / k;
        Q.push([
          T[0] + Math.cos(a) * L * t,
          T[1] + up * t * 1.7 - 2.6 * t * t * (1.25 - up * 0.3),
          T[2] + Math.sin(a) * L * t,
        ]);
      }
      if (lo)
        m.ruban(
          Q,
          (t) => 0.3 * Math.sin(Math.PI * Math.min(1, t * 0.82 + 0.13)),
          [0.2, 0.31, 0.14],
          [0.42, 0.49, 0.22],
          0.7,
          0,
          0.62,
        );
      else m.palme(Q, 0.78, [0.17, 0.28, 0.12], [0.39, 0.5, 0.25], 0.7);
    }
    if (!lo)
      for (let i = 0; i < 4; i++) {
        const a = i * 1.6 + 0.4;
        m.blob(
          [T[0] + Math.cos(a) * 0.42, T[1] - 0.55, T[2] + Math.sin(a) * 0.42],
          [0.16, 0.36, 0.16],
          2,
          [0.8, 0.42, 0.12],
          { sway: 0.25 },
        );
      }
    return m;
  },
  acacia(lo) {
    const m = new Mesh(lo),
      B = [
        [1.9, 3.9, 0.5],
        [-1.6, 4.2, 1.1],
        [0.1, 4.7, -1.5],
        [-0.6, 5.0, 0.2],
      ],
      s = (p) => p[1] * 0.03;
    m.tube(
      [
        [0, 0, 0],
        [0.12, 1.1, 0.05],
        [0, 2.0, 0],
      ],
      [0.3, 0.22, 0.19],
      lo ? 4 : 6,
      TRONC,
      s,
    );
    for (const b of B) {
      m.tube(
        [
          [0, 1.9, 0],
          [b[0] * 0.45, 2.9, b[2] * 0.45],
          [b[0] * 0.9, b[1] - 0.1, b[2] * 0.9],
        ],
        [0.16, 0.11, 0.05],
        lo ? 3 : 5,
        TRONC,
        s,
      );
      m.blob([b[0], b[1], b[2]], [1.95, 0.4, 1.75], lo ? 3 : 4, [0.27, 0.37, 0.16], {
        amp: lo ? 0.32 : 0.25,
        seed: (b[1] * 10) | 0,
        sway: 0.32,
        bas: [0.16, 0.21, 0.1],
      });
      m.feuilles(
        [b[0], b[1] + 0.05, b[2]],
        [2.1, 0.5, 1.9],
        95,
        0.42,
        [0.21, 0.31, 0.13],
        [0.44, 0.53, 0.25],
        (b[1] * 77) | 0,
        { sway: 0.4, haut: 1 },
      );
    }
    return m;
  },
  olivier(lo) {
    const m = new Mesh(lo),
      B = [
        [0.9, 2.4, 0.2, 1.15],
        [-0.8, 2.6, 0.5, 1.1],
        [0.1, 2.9, -0.8, 1.1],
        [0, 3.4, 0.1, 1.05],
      ],
      s = (p) => p[1] * 0.03;
    m.tube(
      [
        [0, 0, 0],
        [0.2, 0.7, 0.1],
        [-0.05, 1.4, 0],
        [0.1, 2.2, 0.1],
      ],
      [0.36, 0.27, 0.25, 0.15],
      lo ? 4 : 6,
      [0.44, 0.37, 0.3],
      s,
    );
    for (const b of B) {
      m.blob([b[0], b[1], b[2]], [b[3] * 0.9, b[3] * 0.78, b[3] * 0.9], lo ? 3 : 4, [0.42, 0.49, 0.31], {
        amp: lo ? 0.32 : 0.3,
        seed: (b[1] * 10) | 0,
        sway: 0.3,
        bas: [0.21, 0.27, 0.17],
      });
      m.feuilles(
        [b[0], b[1], b[2]],
        [b[3], b[3] * 0.86, b[3]],
        85,
        0.34,
        [0.31, 0.4, 0.24],
        [0.66, 0.71, 0.5],
        (b[1] * 51) | 0,
      );
    }
    return m;
  },
  rond(lo) {
    const m = new Mesh(lo),
      B = [
        [0.8, 4.0, 0.5, 1.5],
        [-1.0, 4.3, 0.4, 1.45],
        [0.1, 4.2, -1.0, 1.5],
        [0, 5.5, 0, 1.5],
      ],
      s = (p) => p[1] * 0.025;
    m.tube(
      [
        [0, 0, 0],
        [0.08, 1.5, 0],
        [0, 3.4, 0],
      ],
      [0.36, 0.25, 0.18],
      lo ? 4 : 6,
      TRONC,
      s,
    );
    for (const b of B) {
      m.blob([b[0], b[1], b[2]], [b[3] * 0.9, b[3] * 0.86, b[3] * 0.9], lo ? 3 : 4, [0.24, 0.44, 0.15], {
        amp: lo ? 0.32 : 0.3,
        seed: (b[1] * 10) | 0,
        sway: 0.3,
        bas: [0.1, 0.22, 0.1],
      });
      m.feuilles(
        [b[0], b[1], b[2]],
        [b[3], b[3] * 0.96, b[3]],
        105,
        0.44,
        [0.17, 0.35, 0.11],
        [0.4, 0.54, 0.22],
        (b[1] * 91) | 0,
      );
    }
    return m;
  },
  cypres(lo) {
    const m = new Mesh(lo);
    m.tube(
      [
        [0, 0, 0],
        [0, 1, 0],
      ],
      [0.2, 0.17],
      4,
      TRONC,
    );
    m.blob([0, 3.9, 0], [0.72, 3.4, 0.72], lo ? 3 : 5, [0.14, 0.3, 0.16], {
      amp: 0.18,
      seed: 4,
      sway: (p) => p[1] * 0.05,
      bas: [0.07, 0.17, 0.11],
    });
    m.feuilles([0, 3.9, 0], [0.8, 3.55, 0.8], 190, 0.35, [0.1, 0.25, 0.13], [0.28, 0.45, 0.2], 33, {
      sway: 0.25,
    });
    return m;
  },
  cedre(lo) {
    const m = new Mesh(lo),
      s = (p) => p[1] * 0.02;
    m.tube(
      [
        [0, 0, 0],
        [0.05, 3, 0],
        [0, 7.6, 0],
      ],
      [0.42, 0.28, 0.07],
      lo ? 4 : 6,
      [0.33, 0.25, 0.21],
      s,
    );
    const L = [
      [2.6, 2.7],
      [3.7, 2.45],
      [4.8, 2.0],
      [5.8, 1.55],
      [6.8, 1.0],
      [7.6, 0.5],
    ];
    L.forEach(([y, r], i) => {
      const ox = Math.cos(i * 2.1) * 0.35,
        oz = Math.sin(i * 2.1) * 0.35;
      m.blob([ox, y, oz], [r * 0.94, 0.36, r * 0.94], lo ? 3 : 4, [0.17, 0.36, 0.24], {
        amp: lo ? 0.32 : 0.35,
        seed: i + 3,
        sway: 0.22,
        bas: [0.07, 0.17, 0.13],
      });
      m.feuilles(
        [ox, y + 0.02, oz],
        [r * 1.05, 0.42, r * 1.05],
        (100 + r * 50) | 0,
        0.25,
        [0.12, 0.28, 0.19],
        [0.36, 0.53, 0.33],
        i * 19 + 7,
        { sway: 0.28, haut: 1 },
      );
    });
    return m;
  },
  jacaranda(lo) {
    const m = new Mesh(lo),
      B = [
        [1.4, 3.9, 0.4, 1.4],
        [-1.3, 4.1, 0.7, 1.4],
        [0.2, 4.2, -1.3, 1.45],
        [0, 5.1, 0.1, 1.35],
      ],
      s = (p) => p[1] * 0.03;
    m.tube(
      [
        [0, 0, 0],
        [0.15, 1.2, 0],
        [0, 2.3, 0],
      ],
      [0.32, 0.23, 0.19],
      lo ? 4 : 6,
      TRONC,
      s,
    );
    for (const b of B) {
      m.tube(
        [
          [0, 2.1, 0],
          [b[0] * 0.8, b[1] - 0.5, b[2] * 0.8],
        ],
        [0.15, 0.06],
        4,
        TRONC,
        s,
      );
      m.blob([b[0], b[1], b[2]], [b[3] * 0.92, b[3] * 0.66, b[3] * 0.92], lo ? 3 : 4, [0.55, 0.41, 0.74], {
        amp: lo ? 0.32 : 0.3,
        seed: (b[1] * 10) | 0,
        sway: 0.3,
        bas: [0.3, 0.23, 0.47],
      });
      m.feuilles(
        [b[0], b[1], b[2]],
        [b[3] * 1.05, b[3] * 0.8, b[3] * 1.05],
        110,
        0.4,
        [0.45, 0.32, 0.66],
        [0.8, 0.66, 0.93],
        (b[1] * 61) | 0,
      );
    }
    return m;
  },
  tamaris(lo) {
    const m = new Mesh(lo),
      B = [
        [0.4, 0.8, 0.1, 0.75],
        [-0.45, 0.75, 0.25, 0.7],
        [0, 1.15, -0.25, 0.72],
      ];
    for (const b of B) {
      m.blob([b[0], b[1], b[2]], [b[3], b[3] * 0.8, b[3]], lo ? 1 : 3, [0.45, 0.52, 0.32], {
        amp: 0.35,
        seed: (b[1] * 13) | 0,
        sway: 0.25,
        bas: [0.25, 0.3, 0.19],
      });
      m.feuilles(
        [b[0], b[1], b[2]],
        [b[3] * 1.08, b[3] * 0.95, b[3] * 1.08],
        42,
        0.25,
        [0.4, 0.47, 0.28],
        [0.86, 0.62, 0.6],
        (b[1] * 31) | 0,
        { sway: 0.4 },
      );
    }
    return m;
  },
  laurier(lo) {
    const m = new Mesh(lo),
      B = [
        [0.35, 0.75, 0, 0.7],
        [-0.4, 0.7, 0.2, 0.65],
        [0, 1.0, -0.2, 0.66],
      ];
    for (const b of B) {
      m.blob([b[0], b[1], b[2]], [b[3], b[3] * 0.85, b[3]], lo ? 1 : 3, [0.24, 0.42, 0.2], {
        amp: 0.3,
        seed: (b[1] * 17) | 0,
        sway: 0.2,
        bas: [0.1, 0.21, 0.11],
      });
      {
        if (!lo)
          m.feuilles(
            [b[0], b[1], b[2]],
            [b[3] * 1.05, b[3] * 0.95, b[3] * 1.05],
            36,
            0.27,
            [0.18, 0.36, 0.16],
            [0.42, 0.58, 0.28],
            (b[1] * 23) | 0,
            { sway: 0.3 },
          );
        m.feuilles(
          [b[0], b[1] + 0.06, b[2]],
          [b[3] * 1.14, b[3] * 1.02, b[3] * 1.14],
          17,
          0.22,
          [0.93, 0.42, 0.52],
          [1, 0.66, 0.7],
          (b[1] * 41) | 0,
          { sway: 0.35, haut: 1 },
        );
      }
    }
    return m;
  },
  aloes(lo) {
    const m = new Mesh(lo),
      n = lo ? 6 : 13;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4,
        L = 0.95 - 0.02 * i,
        up = 0.25 + i * 0.06,
        Q = [0, 0.35, 0.7, 1].map((t) => [
          Math.cos(a) * L * t * (1 - up * 0.45),
          0.05 + up * L * t * 1.1 - 0.12 * t * t,
          Math.sin(a) * L * t * (1 - up * 0.45),
        ]);
      m.ruban(Q, (t) => 0.11 * (1 - t) + 0.006, [0.25, 0.44, 0.34], [0.52, 0.62, 0.45], 0.06, 0, -0.5);
    }
    if (!lo)
      for (const [x, h] of [
        [0.05, 1.7],
        [-0.12, 1.35],
      ]) {
        m.tube(
          [
            [x, 0.2, 0],
            [x * 1.6, h - 0.4, 0],
          ],
          [0.03, 0.022],
          4,
          [0.45, 0.42, 0.25],
          0.1,
        );
        m.blob([x * 1.75, h - 0.12, 0], [0.085, 0.34, 0.085], 2, [0.95, 0.42, 0.17], {
          sway: 0.15,
          bas: [0.98, 0.62, 0.25],
        });
      }
    return m;
  },
  roseau(lo) {
    const m = new Mesh(lo),
      R = rng(8),
      n = lo ? 6 : 15;
    for (let i = 0; i < n; i++) {
      const a = R() * 6.28,
        q = Math.sqrt(R()) * 0.55,
        x = Math.cos(a) * q,
        z = Math.sin(a) * q,
        h = 1.2 + R() * 1.2,
        b = (R() - 0.5) * 0.8,
        c = (R() - 0.5) * 0.8;
      m.ruban(
        [
          [x, -0.4, z],
          [x + b * 0.25, h * 0.5, z + c * 0.25],
          [x + b, h, z + c],
        ],
        (t) => 0.045 * (1 - t * 0.85),
        [0.24, 0.36, 0.15],
        [0.62, 0.66, 0.33],
        0.75,
        [Math.cos(a), 0.2, Math.sin(a)],
      );
      if (!lo && i % 3 === 0) {
        m.tube(
          [
            [x, 0, z],
            [x + b * 0.2, h * 1.08, z + c * 0.2],
          ],
          [0.018, 0.014],
          3,
          [0.5, 0.5, 0.28],
          (p) => p[1] * 0.25,
        );
        m.blob([x + b * 0.2, h * 1.12, z + c * 0.2], [0.05, 0.17, 0.05], 1, [0.45, 0.27, 0.15], {
          sway: 0.42,
        });
      }
    }
    return m;
  },
  rocher() {
    const m = new Mesh();
    m.blob([0, 0.25, 0], [1, 0.62, 0.8], 4, [1, 1, 1], {
      amp: 0.5,
      seed: 3,
      flat: true,
      bas: [0.62, 0.6, 0.62],
    });
    m.blob([0.9, 0.1, 0.5], [0.45, 0.3, 0.4], 3, [0.95, 0.95, 0.95], {
      amp: 0.5,
      seed: 9,
      flat: true,
      bas: [0.6, 0.58, 0.6],
    });
    return m;
  },
};
/* Bois de la noria : roue séparée du bâti pour tourner à la cadence du cycliste */
function meshNoria() {
  const w = new Mesh(),
    b = new Mesh(),
    B = [0.53, 0.36, 0.22],
    B2 = [0.66, 0.47, 0.3],
    T = [0.74, 0.41, 0.26],
    N = 20,
    R = 2.5;
  for (const x of [-0.42, 0.42]) {
    const P = [],
      Q = [];
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * 6.2832;
      P.push([x, Math.sin(a) * R, Math.cos(a) * R]);
      Q.push([x, Math.sin(a) * R * 0.62, Math.cos(a) * R * 0.62]);
    }
    w.tube(
      P,
      P.map(() => 0.09),
      5,
      B2,
    );
    w.tube(
      Q,
      Q.map(() => 0.055),
      4,
      B,
    );
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.2832;
      w.tube(
        [
          [x, 0, 0],
          [x, Math.sin(a) * R, Math.cos(a) * R],
        ],
        [0.075, 0.06],
        4,
        B,
      );
    }
  }
  w.tube(
    [
      [-1.1, 0, 0],
      [1.1, 0, 0],
    ],
    [0.16, 0.16],
    7,
    TRONC,
  );
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 6.2832,
      c = [0, Math.sin(a) * R, Math.cos(a) * R];
    w.tube(
      [
        [-0.42, c[1], c[2]],
        [0.42, c[1], c[2]],
      ],
      [0.05, 0.05],
      4,
      B,
    );
    w.blob([0, c[1] * 1.03, c[2] * 1.03], [0.24, 0.21, 0.21], 3, T, { bas: [0.5, 0.26, 0.17] });
  }
  for (const x of [-0.95, 0.95])
    for (const z of [-1.5, 1.5])
      b.tube(
        [
          [x, -1.6, z],
          [x, 2.55, z * 0.08],
        ],
        [0.14, 0.11],
        5,
        B,
      );
  for (const x of [-0.95, 0.95])
    b.tube(
      [
        [x, 0.3, -1.05],
        [x, 0.3, 1.05],
      ],
      [0.08, 0.08],
      4,
      B,
    );
  b.tube(
    [
      [0.75, 4.4, 0.7],
      [2.4, 4.15, 0.7],
      [4.6, 3.3, 0.7],
    ],
    [0.2, 0.2, 0.18],
    6,
    B2,
  );
  b.tube(
    [
      [2.4, -1, 0.7],
      [2.4, 4.1, 0.7],
    ],
    [0.1, 0.08],
    4,
    B,
  );
  b.tube(
    [
      [4.4, -1, 0.7],
      [4.4, 3.3, 0.7],
    ],
    [0.1, 0.08],
    4,
    B,
  );
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28;
    b.blob(
      [4.9 + Math.cos(a) * 1.05, 0.05, 0.7 + Math.sin(a) * 1.05],
      [0.42, 0.4, 0.38],
      2,
      [0.72, 0.58, 0.44],
      { amp: 0.4, seed: i, flat: true, bas: [0.45, 0.36, 0.28] },
    );
  }
  return { roue: w, bati: b };
}

/* ---------- Animaux : un seul générateur de quadrupède, un d'oiseau, un d'insecte ---------- */
/* os : 1..4 pattes, 5 tête et cou, 6/7 ailes, 8 queue */
function quad(o) {
  const m = new Mesh(),
    {
      L = 1,
      H = 1,
      ep = 0.24,
      cou = 0.5,
      coA = 0.9,
      tete = 0.2,
      mus = 0.24,
      c,
      v,
      t = c,
      pat = c,
      ore = 0.16,
      oreE = 0.05,
      corne,
      queue = 0.3,
      qE = 0.04,
      jam = 0.06,
      bosse,
      carap,
      trompe,
      cri,
    } = o;
  const y = H;
  m.blob([0, y, 0], [ep * 0.92, ep * 1.02, L * 0.5], 5, c, { bas: v });
  m.blob([0, y + ep * 0.06, L * 0.3], [ep * 0.86, ep * 1.05, L * 0.25], 4, c, { bas: v });
  m.blob([0, y + ep * 0.05, -L * 0.3], [ep * 0.92, ep * 1.05, L * 0.24], 4, c, { bas: v });
  if (bosse) m.blob([0, y + ep * 1.0, -L * 0.02], [ep * 0.55, ep * 0.8, L * 0.22], 4, c);
  if (carap) {
    m.blob([0, y + 0.03, 0], [ep * 1.25, ep * 1.25, L * 0.58], 6, carap, {
      amp: 0.12,
      seed: 2,
      flat: true,
      bas: V3.mul(carap, 0.55),
    });
  }
  [
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, -1],
  ].forEach(([s, f], i) => {
    const x = s * ep * 0.55,
      z = f * L * 0.34;
    m.tube(
      [
        [x, y - ep * 0.1, z],
        [x, y * 0.5, z + (f < 0 ? -0.05 * H : 0.02 * H)],
        [x, 0.03, z],
        [x, 0, z + 0.02],
      ],
      [jam * 1.9, jam, jam * 0.8, jam * 1.15],
      5,
      pat === c ? c : c,
      0,
      i + 1,
      pat,
    );
  });
  const n0 = [0, y + ep * 0.35, L * 0.42],
    hd = [0, n0[1] + Math.sin(coA) * cou, n0[2] + Math.cos(coA) * cou];
  m.tube(
    [n0, V3.add(V3.mix(n0, hd, 0.5), [0, -0.02, 0.02]), hd],
    [ep * 0.62, ep * 0.42, tete * 0.62],
    6,
    c,
    0,
    5,
  );
  m.blob(hd, [tete * 0.62, tete * 0.66, tete * 0.95], 4, t, { bone: 5 });
  m.blob([0, hd[1] - tete * 0.22, hd[2] + tete * 0.6 + mus * 0.5], [tete * 0.36, tete * 0.36, mus], 4, t, {
    bone: 5,
    rot: 0.25,
    bas: v,
  });
  for (const s of [-1, 1]) {
    m.blob(
      [s * tete * 0.5, hd[1] + tete * 0.18, hd[2] + tete * 0.45],
      [tete * 0.12, tete * 0.14, tete * 0.14],
      2,
      [0.05, 0.035, 0.03],
      { bone: 5 },
    );
    const a = [s * tete * 0.42, hd[1] + tete * 0.45, hd[2] - tete * 0.25],
      b = [s * (tete * 0.42 + ore * 0.55), hd[1] + tete * 0.45 + ore, hd[2] - tete * 0.35];
    m.tube([a, V3.mix(a, b, 0.45), b], [oreE * 0.6, oreE, 0.004], 4, t, 0, 5);
    if (corne) {
      const p = [];
      for (let i = 0; i <= 5; i++) {
        const k = i / 5;
        p.push([
          s * (tete * 0.22 + corne.e * k + (corne.sp || 0) * Math.sin(k * 9) * 0.03),
          hd[1] + tete * 0.55 + Math.cos(corne.c * k) * corne.l * k,
          hd[2] - tete * 0.1 - Math.sin(corne.c * k) * corne.l * k,
        ]);
      }
      m.tube(
        p,
        p.map((_, i) => corne.r * (1 - i / 5.6)),
        5,
        [0.22, 0.17, 0.14],
        0,
        5,
      );
    }
  }
  if (trompe) {
    m.tube(
      [
        [0, hd[1] - 0.1, hd[2] + tete * 0.8],
        [0, hd[1] - 0.8, hd[2] + tete * 1.35],
        [0, hd[1] - 1.6, hd[2] + tete * 1.2],
        [0, hd[1] - 2.0, hd[2] + tete * 1.5],
      ],
      [0.24, 0.18, 0.12, 0.08],
      6,
      c,
      0,
      5,
    );
    for (const s of [-1, 1]) {
      m.blob([s * tete * 1.05, hd[1] - 0.05, hd[2] - tete * 0.15], [0.1, 0.62, 0.52], 4, V3.mul(c, 0.92), {
        bone: 5,
      });
      m.tube(
        [
          [s * 0.2, hd[1] - 0.45, hd[2] + tete * 0.8],
          [s * 0.3, hd[1] - 0.85, hd[2] + tete * 1.5],
          [s * 0.28, hd[1] - 0.75, hd[2] + tete * 2],
        ],
        [0.07, 0.05, 0.015],
        5,
        [0.95, 0.91, 0.82],
        0,
        5,
      );
    }
  }
  if (cri)
    m.tube(
      [
        [0, hd[1] + tete * 0.4, hd[2] - tete * 0.6],
        V3.add(V3.mix(n0, hd, 0.5), [0, ep * 0.3, -ep * 0.25]),
        V3.add(n0, [0, ep * 0.3, -ep * 0.2]),
      ],
      [0.05, 0.09, 0.05],
      4,
      cri,
      0,
      5,
    );
  if (queue)
    m.tube(
      [
        [0, y + ep * 0.3, -L * 0.5],
        [0, y - queue * 0.25, -L * 0.5 - queue * 0.55],
        [0, y - queue * 0.65, -L * 0.5 - queue * 0.75],
      ],
      [qE * 0.8, qE * 1.3, qE * 0.4],
      5,
      c,
      0,
      8,
      o.qc || c,
    );
  m.hanche = y - ep * 0.1;
  m.nuque = [n0[1], n0[2]];
  return m;
}
function oiseau(o) {
  const m = new Mesh(),
    {
      H = 0.5,
      L = 0.4,
      ep = 0.12,
      cou = 0.4,
      c,
      a = c,
      p = [0.35, 0.3, 0.28],
      bec = 0.14,
      bc = [0.9, 0.6, 0.2],
      huppe,
      cb = 0.35,
      jam = 0.014,
    } = o;
  m.blob([0, H, 0], [ep, ep * 1.05, L * 0.5], 5, c, { rot: -0.18, bas: o.v || c });
  m.blob([0, H + ep * 0.15, -L * 0.42], [ep * 0.55, ep * 0.4, L * 0.32], 3, a, { rot: 0.12 });
  for (const s of [-1, 1])
    m.blob([s * ep * 0.72, H + ep * 0.15, -L * 0.06], [ep * 0.42, ep * 0.8, L * 0.46], 4, a, { rot: -0.12 });
  for (const s of [-1, 1])
    m.tube(
      [
        [s * ep * 0.4, H - ep * 0.4, 0],
        [s * ep * 0.4, H * 0.5, -0.02],
        [s * ep * 0.4, 0, 0],
        [s * ep * 0.4, 0, 0.06],
      ],
      [jam * 1.5, jam, jam, jam],
      4,
      p,
      0,
      s < 0 ? 1 : 2,
    );
  const n0 = [0, H + ep * 0.4, L * 0.38],
    N = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    N.push([0, n0[1] + cou * t, n0[2] + Math.sin(t * 6.28) * cou * cb * 0.4 + cou * 0.18 * t]);
  }
  m.tube(
    N,
    N.map((_, i) => lerp(ep * 0.62, ep * 0.33, i / 5)),
    6,
    o.cc || c,
    0,
    5,
  );
  const h = N[5];
  m.blob(h, [ep * 0.45, ep * 0.45, ep * 0.62], 4, o.tc || c, { bone: 5 });
  m.tube(
    [
      [0, h[1], h[2] + ep * 0.4],
      [0, h[1] - bec * 0.2, h[2] + ep * 0.4 + bec * 0.6],
      [0, h[1] - bec * (o.bcr || 0.25), h[2] + ep * 0.4 + bec],
    ],
    [ep * 0.2, ep * 0.14, 0.004],
    4,
    bc,
    0,
    5,
  );
  for (const s of [-1, 1])
    m.blob(
      [s * ep * 0.38, h[1] + ep * 0.1, h[2] + ep * 0.25],
      [ep * 0.09, ep * 0.1, ep * 0.1],
      1,
      [0.04, 0.03, 0.03],
      { bone: 5 },
    );
  if (huppe)
    for (let i = 0; i < 6; i++) {
      const t = -0.5 + i * 0.32,
        q = [0, h[1] + Math.cos(t) * 0.17, h[2] - Math.sin(t) * 0.15];
      m.tube([h, q], [0.012, 0.022], 3, huppe, 0, 5);
      m.blob(q, [0.012, 0.022, 0.022], 1, [0.08, 0.06, 0.06], { bone: 5 });
    }
  m.hanche = H - ep * 0.4;
  m.nuque = [n0[1], n0[2]];
  return m;
}
function volant(o) {
  const m = new Mesh(),
    { L = 0.3, E = 0.5, c, v = c, a = c, bout = [0.08, 0.08, 0.1], fq = 0 } = o;
  m.blob([0, 0, 0], [L * 0.17, L * 0.16, L * 0.5], 4, c, { bas: v });
  m.blob([0, L * 0.06, L * 0.46], [L * 0.12, L * 0.12, L * 0.17], 3, o.tc || c);
  m.tube(
    [
      [0, L * 0.05, L * 0.6],
      [0, 0, L * 0.6 + (o.bec || L * 0.16)],
    ],
    [L * 0.05, 0.002],
    4,
    o.bc || [0.2, 0.18, 0.15],
  );
  for (const s of [-1, 1]) {
    const b = s < 0 ? 6 : 7,
      P = [
        [0, 0, L * 0.22],
        [s * E * 0.5, 0, L * 0.36],
        [s * E, 0, L * 0.0],
        [s * E * 0.48, 0, -L * 0.12],
        [0, 0, -L * 0.2],
      ],
      n = [0, 1, 0];
    m.tri(P[0], P[1], P[4], a, 0, b, n);
    m.tri(P[1], P[3], P[4], a, 0, b, n);
    m.vert(P[1], n, a, 0, b);
    m.vert(P[2], n, bout, 0, b);
    m.vert(P[3], n, a, 0, b);
    m.tri(
      [0, 0, -L * 0.4],
      [s * L * 0.1, 0, -L * 0.4],
      [s * (L * 0.16 + fq), 0, -L * (0.72 + fq * 2)],
      o.qc || a,
      0,
      8,
      n,
    );
  }
  if (o.pattes)
    m.tube(
      [
        [0, -0.02, -L * 0.3],
        [0, -0.04, -L * 1.05],
      ],
      [0.012, 0.01],
      3,
      o.pattes,
    );
  m.hanche = 0;
  m.nuque = [0, 0];
  return m;
}
function insecte(o) {
  const m = new Mesh(),
    { L = 0.1, c, a } = o;
  m.blob([0, 0, 0], [L * 0.1, L * 0.1, L * 0.5], 3, c);
  for (const s of [-1, 1]) {
    const b = s < 0 ? 6 : 7;
    for (const [z, w, l] of o.ailes) {
      const n = [0, 1, 0];
      m.tri(
        [0, 0.004, z * L],
        [s * w * L, 0.004, z * L + l * L],
        [s * w * L * 0.95, 0.004, z * L - l * L * 0.7],
        a,
        0,
        b,
        n,
      );
      if (o.bord)
        m.tri(
          [s * w * L * 0.7, 0.006, z * L + l * L * 0.65],
          [s * w * L, 0.006, z * L + l * L],
          [s * w * L * 0.95, 0.006, z * L - l * L * 0.7],
          o.bord,
          0,
          b,
          n,
        );
    }
  }
  m.hanche = 0;
  m.nuque = [0, 0];
  return m;
}
const SABLE_A = [0.8, 0.58, 0.36],
  CREME = [0.95, 0.87, 0.74];
export const ANIMAUX = {
  // mesh, nombre, échelle dans la scène, vitesse, allure
  libellule: {
    m: () =>
      insecte({
        L: 0.42,
        c: [0.1, 0.45, 0.62],
        a: [0.75, 0.92, 0.97],
        ailes: [
          [0.25, 1.0, 0.12],
          [0.05, 0.95, 0.12],
        ],
      }),
    n: 9,
    e: 1.5,
    v: 2.2,
    h: 1.0,
  },
  papillon: {
    m: () =>
      insecte({
        L: 0.26,
        c: [0.2, 0.13, 0.1],
        a: [0.96, 0.52, 0.18],
        bord: [0.16, 0.1, 0.1],
        ailes: [
          [0.2, 0.95, 0.5],
          [-0.25, 0.7, 0.45],
        ],
      }),
    n: 16,
    e: 1.5,
    v: 0.9,
    h: 1.0,
  },
  abeille: {
    m: () => insecte({ L: 0.2, c: [0.85, 0.58, 0.12], a: [0.9, 0.93, 0.95], ailes: [[0.1, 0.6, 0.18]] }),
    n: 14,
    e: 1.2,
    v: 1.5,
    h: 0.8,
  },
  gerboise: {
    m: () =>
      quad({
        L: 0.2,
        H: 0.17,
        ep: 0.075,
        cou: 0.05,
        coA: 0.7,
        tete: 0.09,
        mus: 0.05,
        c: SABLE_A,
        v: CREME,
        ore: 0.13,
        oreE: 0.028,
        queue: 0.34,
        qE: 0.012,
        jam: 0.013,
        qc: CREME,
      }),
    n: 6,
    e: 1.9,
    v: 1.6,
    saut: 1,
  },
  fennec: {
    m: () =>
      quad({
        L: 0.44,
        H: 0.29,
        ep: 0.1,
        cou: 0.11,
        coA: 0.85,
        tete: 0.115,
        mus: 0.085,
        c: [0.89, 0.68, 0.44],
        v: CREME,
        ore: 0.24,
        oreE: 0.062,
        queue: 0.36,
        qE: 0.062,
        jam: 0.021,
        qc: [0.45, 0.3, 0.2],
      }),
    n: 4,
    e: 1.9,
    v: 1.1,
  },
  lievre: {
    m: () =>
      quad({
        L: 0.36,
        H: 0.22,
        ep: 0.095,
        cou: 0.08,
        coA: 0.9,
        tete: 0.09,
        mus: 0.055,
        c: [0.7, 0.55, 0.4],
        v: CREME,
        ore: 0.24,
        oreE: 0.032,
        queue: 0.07,
        qE: 0.03,
        jam: 0.02,
      }),
    n: 5,
    e: 1.8,
    v: 1.4,
    saut: 0.6,
  },
  tortue: {
    m: () =>
      quad({
        L: 0.52,
        H: 0.19,
        ep: 0.2,
        cou: 0.15,
        coA: 0.35,
        tete: 0.09,
        mus: 0.05,
        c: [0.62, 0.5, 0.32],
        v: [0.5, 0.4, 0.26],
        carap: [0.62, 0.45, 0.24],
        ore: 0.001,
        oreE: 0.002,
        queue: 0.07,
        qE: 0.02,
        jam: 0.048,
      }),
    n: 3,
    e: 1.9,
    v: 0.14,
  },
  gazelle: {
    m: () =>
      quad({
        L: 0.85,
        H: 0.68,
        ep: 0.17,
        cou: 0.38,
        coA: 1.05,
        tete: 0.125,
        mus: 0.12,
        c: [0.84, 0.56, 0.33],
        v: [0.98, 0.94, 0.86],
        ore: 0.15,
        oreE: 0.034,
        queue: 0.16,
        qE: 0.02,
        jam: 0.026,
        pat: [0.93, 0.76, 0.56],
        qc: [0.12, 0.08, 0.07],
        corne: { l: 0.3, e: 0.09, c: 0.75, r: 0.021 },
      }),
    n: 9,
    e: 1.5,
    v: 1.0,
  },
  dromadaire: {
    m: () =>
      quad({
        L: 1.8,
        H: 1.62,
        ep: 0.42,
        cou: 1.0,
        coA: 0.88,
        tete: 0.22,
        mus: 0.24,
        c: [0.79, 0.58, 0.37],
        v: [0.68, 0.48, 0.3],
        bosse: 1,
        ore: 0.09,
        oreE: 0.03,
        queue: 0.5,
        qE: 0.035,
        jam: 0.075,
      }),
    n: 5,
    e: 1.3,
    v: 0.55,
  },
  ane: {
    m: () =>
      quad({
        L: 1.2,
        H: 0.95,
        ep: 0.25,
        cou: 0.42,
        coA: 0.85,
        tete: 0.16,
        mus: 0.19,
        c: [0.63, 0.57, 0.53],
        v: CREME,
        ore: 0.27,
        oreE: 0.045,
        queue: 0.42,
        qE: 0.03,
        jam: 0.042,
        pat: [0.88, 0.84, 0.78],
        cri: [0.2, 0.17, 0.16],
        qc: [0.2, 0.17, 0.16],
      }),
    n: 4,
    e: 1.4,
    v: 0.7,
  },
  oryx: {
    m: () =>
      quad({
        L: 1.4,
        H: 1.05,
        ep: 0.29,
        cou: 0.45,
        coA: 0.85,
        tete: 0.17,
        mus: 0.18,
        c: [0.96, 0.92, 0.86],
        v: [0.95, 0.92, 0.88],
        t: [0.86, 0.74, 0.62],
        ore: 0.15,
        oreE: 0.045,
        queue: 0.42,
        qE: 0.03,
        jam: 0.043,
        qc: [0.25, 0.18, 0.15],
        corne: { l: 0.95, e: 0.05, c: 0.75, r: 0.026 },
      }),
    n: 6,
    e: 1.35,
    v: 0.7,
  },
  mouflon: {
    m: () =>
      quad({
        L: 1.2,
        H: 0.85,
        ep: 0.28,
        cou: 0.32,
        coA: 0.95,
        tete: 0.17,
        mus: 0.16,
        c: [0.69, 0.46, 0.28],
        v: [0.8, 0.6, 0.4],
        ore: 0.1,
        oreE: 0.03,
        queue: 0.2,
        qE: 0.03,
        jam: 0.045,
        corne: { l: 0.42, e: 0.32, c: 2.0, r: 0.06 },
      }),
    n: 5,
    e: 1.4,
    v: 0.6,
  },
  addax: {
    m: () =>
      quad({
        L: 1.35,
        H: 1.0,
        ep: 0.29,
        cou: 0.42,
        coA: 0.75,
        tete: 0.17,
        mus: 0.18,
        c: [0.9, 0.86, 0.8],
        v: [0.97, 0.95, 0.92],
        t: [0.55, 0.44, 0.36],
        ore: 0.15,
        oreE: 0.045,
        queue: 0.4,
        qE: 0.03,
        jam: 0.045,
        corne: { l: 0.8, e: 0.24, c: 0.45, r: 0.03, sp: 3 },
      }),
    n: 6,
    e: 1.35,
    v: 0.65,
  },
  girafe: {
    m: () =>
      quad({
        L: 1.7,
        H: 2.3,
        ep: 0.44,
        cou: 2.2,
        coA: 1.18,
        tete: 0.25,
        mus: 0.27,
        c: [0.86, 0.61, 0.33],
        v: [0.94, 0.8, 0.58],
        pat: [0.95, 0.85, 0.68],
        ore: 0.2,
        oreE: 0.05,
        queue: 0.7,
        qE: 0.03,
        jam: 0.085,
        cri: [0.55, 0.32, 0.17],
        qc: [0.2, 0.13, 0.1],
        corne: { l: 0.17, e: 0.02, c: 0.2, r: 0.03 },
      }),
    n: 4,
    e: 1.15,
    v: 0.7,
    taches: 1,
  },
  elephant: {
    m: () =>
      quad({
        L: 2.9,
        H: 2.05,
        ep: 0.9,
        cou: 0.55,
        coA: 0.45,
        tete: 0.62,
        mus: 0.32,
        c: [0.56, 0.52, 0.5],
        v: [0.47, 0.43, 0.41],
        ore: 0.001,
        oreE: 0.002,
        queue: 0.9,
        qE: 0.04,
        jam: 0.21,
        trompe: 1,
      }),
    n: 4,
    e: 1.05,
    v: 0.5,
  },
  autruche: {
    m: () =>
      oiseau({
        H: 1.25,
        L: 1.0,
        ep: 0.34,
        cou: 1.05,
        cb: 0.12,
        c: [0.16, 0.14, 0.15],
        v: [0.3, 0.27, 0.26],
        a: [0.13, 0.11, 0.12],
        cc: [0.86, 0.68, 0.58],
        tc: [0.86, 0.68, 0.58],
        p: [0.86, 0.68, 0.58],
        bec: 0.14,
        bc: [0.8, 0.6, 0.45],
        jam: 0.04,
      }),
    n: 5,
    e: 1.3,
    v: 1.2,
  },
  huppe: {
    m: () =>
      oiseau({
        H: 0.16,
        L: 0.26,
        ep: 0.075,
        cou: 0.07,
        c: [0.9, 0.6, 0.4],
        a: [0.15, 0.12, 0.12],
        bec: 0.15,
        bc: [0.25, 0.2, 0.2],
        bcr: 0.45,
        huppe: [0.93, 0.6, 0.35],
        jam: 0.009,
      }),
    n: 4,
    e: 2.3,
    v: 0.35,
  },
  aigrette: {
    m: () =>
      oiseau({
        H: 0.55,
        L: 0.48,
        ep: 0.11,
        cou: 0.48,
        cb: 0.5,
        c: [0.98, 0.98, 0.96],
        bec: 0.18,
        bc: [0.95, 0.74, 0.2],
        p: [0.15, 0.14, 0.14],
      }),
    n: 6,
    e: 1.7,
    v: 0.1,
    eau: 1,
  },
  flamant: {
    m: () =>
      oiseau({
        H: 0.78,
        L: 0.52,
        ep: 0.14,
        cou: 0.72,
        cb: 0.55,
        c: [0.99, 0.62, 0.6],
        v: [1, 0.78, 0.75],
        a: [0.97, 0.42, 0.42],
        p: [0.95, 0.52, 0.52],
        bec: 0.15,
        bcr: 0.8,
        bc: [0.2, 0.14, 0.16],
      }),
    n: 22,
    e: 1.7,
    v: 0.12,
    eau: 1,
  },
  hirondelle: {
    m: () =>
      volant({
        L: 0.24,
        E: 0.34,
        c: [0.1, 0.15, 0.33],
        v: [0.95, 0.9, 0.84],
        a: [0.12, 0.17, 0.36],
        fq: 0.1,
      }),
    n: 22,
    e: 2.4,
    v: 7,
    vol: [4, 10],
    bat: 9,
  },
  cigogne: {
    m: () =>
      volant({
        L: 0.95,
        E: 1.25,
        c: [0.97, 0.96, 0.94],
        a: [0.96, 0.95, 0.93],
        bc: [0.92, 0.3, 0.18],
        bec: 0.42,
        pattes: [0.92, 0.3, 0.18],
      }),
    n: 7,
    e: 1.7,
    v: 4.5,
    vol: [14, 24],
    bat: 1.6,
  },
  faucon: {
    m: () => volant({ L: 0.5, E: 0.68, c: [0.33, 0.36, 0.42], v: [0.9, 0.84, 0.76], a: [0.35, 0.38, 0.45] }),
    n: 1,
    e: 2.6,
    v: 7,
    vol: [22, 30],
    bat: 2.4,
  },
};

/* ---------- Shaders ---------- */
const GLSL_COMMUN = `#version 300 es
precision highp float;precision highp int;precision highp sampler2DShadow;
uniform vec3 uCam,uSunDir,uSoleil,uLune,uZen,uHor,uGlow,uSun,uAmb;uniform float uTime,uNuit,uNuages,uArc,uBrume,uPluie,uLoin;
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
vec3 cielBase(vec3 d){float y=max(d.y,0.);vec3 c=mix(uHor,uZen,1.-exp(-y*3.6));c=mix(c,mix(uHor,uZen,.35)*1.02,smoothstep(.10,0.,y)*.18);
  float s=max(dot(d,uSoleil),0.);float bas=1.-smoothstep(.0,.55,uSoleil.y);c+=uGlow*(pow(s,6.)*.26*(.35+bas)+pow(s,48.)*.34)*(1.-uNuit)*exp(-y*1.2);return c;}
vec3 brouillard(vec3 col,vec3 p){vec3 v=p-uCam;float d=length(v);vec3 r=v/d;float hh=exp(-max(p.y,0.)*.035);float f=1.-exp(-pow(d*(.00165+.0042*uBrume+.0016*uPluie),1.25)*(.45+.55*hh));vec3 q=normalize(vec3(r.x,max(r.y,0.)*.35+.012,r.z));return mix(col,cielBase(q),clamp(f,0.,1.));}
`;
const GLSL_OMBRE = `uniform sampler2DShadow uShadow;uniform mat4 uSM;uniform float uForce;
float ombre(vec3 p,float nl){vec4 q=uSM*vec4(p,1.);vec3 s=q.xyz*.5+.5;vec2 e=abs(q.xy);float bord=smoothstep(.82,.98,max(e.x,e.y));if(bord>=1.||s.z>1.)return 1.;s.z-=.0010+.0016*(1.-nl);float t=1./float(textureSize(uShadow,0).x),a=0.;
  a+=texture(uShadow,s+vec3(-.7,-.35,0)*t*1.3);a+=texture(uShadow,s+vec3(.35,-.7,0)*t*1.3);a+=texture(uShadow,s+vec3(.7,.35,0)*t*1.3);a+=texture(uShadow,s+vec3(-.35,.7,0)*t*1.3);return mix(a*.25,1.,bord);}
float nuage(vec2 p){return 1.-.42*smoothstep(.48,.72,vn(p*.011+uTime*.006)*.7+vn(p*.027-uTime*.008)*.3)*smoothstep(.02,.35,uNuages)*(1.-uNuages*.6);}
`;
const SH = {
  ciel: [
    `#version 300 es
in vec2 aP;out vec2 vP;void main(){vP=aP;gl_Position=vec4(aP,.99999,1.);}`,
    GLSL_COMMUN +
      `in vec2 vP;out vec4 o;uniform mat4 uIVP;
void main(){vec4 a=uIVP*vec4(vP,1.,1.);vec3 d=normalize(a.xyz/a.w-uCam);if(d.y<0.)d.y*=-.2;vec3 c=cielBase(d);
  float s=dot(d,uSoleil);c+=uGlow*vec3(1.,.96,.88)*smoothstep(.99955,.99975,s)*7.*(1.-uNuages*.85)*(1.-uNuit);
  if(uNuit>.01){vec2 g=d.xz/(d.y+.25)*70.;vec2 i=floor(g);float r=h21(i);vec2 q=fract(g)-.5-(vec2(h21(i+3.),h21(i+7.))-.5)*.6;float e=step(.90,r)*smoothstep(.10,.0,length(q))*(.4+.6*sin(uTime*(.6+r)+r*90.)*.5+.3);
    float vl=exp(-pow(dot(d,normalize(vec3(.55,.35,.75)))*3.2,2.))*fbm(d.xz*5.+d.y*3.);c+=(vec3(.85,.9,1.)*e*1.3+vec3(.10,.11,.18)*vl*.8)*uNuit*(1.-uNuages)*smoothstep(0.,.18,d.y);
    float l=dot(d,uLune);c+=(vec3(.95,.95,.88)*smoothstep(.99935,.9996,l)*(.75+.35*vn(d.xy*90.))+vec3(.20,.24,.34)*pow(max(l,0.),60.)*.8)*uNuit*(1.-uNuages*.8);}
  if(uArc>.01){float an=degrees(acos(clamp(dot(d,-normalize(vec3(uSoleil.x,.22,uSoleil.z-.25))),-1.,1.)));float t=(an-39.5)/4.;vec3 b=clamp(vec3(1.5-abs(t-1.)*2.6,1.5-abs(t-.55)*3.4,1.4-abs(t-.1)*3.),0.,1.);b*=smoothstep(-.45,.1,t)*smoothstep(1.5,.95,t);float an2=(54.-an)/5.;vec3 b2=clamp(vec3(1.5-abs(an2-1.)*2.6,1.5-abs(an2-.55)*3.4,1.4-abs(an2-.1)*3.),0.,1.)*smoothstep(-.45,.1,an2)*smoothstep(1.5,.95,an2);c+=(b*.50+b2*.14)*uArc*(1.-uNuit);}
  if(d.y>.005){vec2 p=d.xz/(d.y+.12)*1.15+uTime*vec2(.0035,.0012);float n=fbm(p*1.15),k=fbm(p*2.7+3.);float cv=smoothstep(.62-uNuages*.42,.92-uNuages*.35,n*.75+k*.35);float so=pow(max(s,0.),8.);
    vec3 cl=mix(mix(uHor,uZen,.25)*.95,uSun*.62+uAmb*.45,clamp(.45+.7*(n-k)+.25,0.,1.));cl=mix(cl,uGlow*1.1,so*.45*(1.-uNuages));cl=mix(cl,(uAmb*.9+uZen*.45),uNuages*.55*k*1.4);c=mix(c,cl,cv*smoothstep(.005,.16,d.y)*(.55+.4*uNuages));}
  o=vec4(c,1.);}`,
  ],
  terrain: [
    `#version 300 es
precision highp float;in vec3 aP;in vec3 aN;uniform mat4 uVP;out vec3 vP,vN;void main(){vP=aP;vN=aN;gl_Position=uVP*vec4(aP,1.);}`,
    GLSL_COMMUN +
      GLSL_OMBRE +
      `
in vec3 vP,vN;out vec4 o;uniform sampler2D uH,uVie,uCan;uniform vec3 uSable,uSableO,uRoche;uniform float uEau,uClip,uSol,uFleurs,uType,uDensite;uniform float uCanal[6];uniform vec4 uOnde;
void main(){if(uClip>.5&&vP.y<uEau-.02)discard;vec2 uv=vP.xz/300.+.5;float dedans=smoothstep(149.,132.,max(abs(vP.x),abs(vP.z)));vec4 H=texture(uH,uv);vec3 N=normalize(mix(normalize(vN),vec3(H.y,sqrt(max(0.,1.-H.y*H.y-H.z*H.z)),H.z),dedans));
  float d=length(vP-uCam);vec4 L=texture(uVie,uv);vec4 K=texture(uCan,uv);
  float n1=fbm(vP.xz*.19),n2=vn(vP.xz*1.7),n3=vn(vP.xz*.045);
  float vie=mix(uLoin*smoothstep(.25,.75,fbm(vP.xz*.008)*.75+uLoin*.35),L.r,dedans);
  float pente=N.y;
  /* sable : rides de vent, éclats */
  float dir=vP.x*.8+vP.z*.35+fbm(vP.xz*.09)*5.;float rid=sin(dir*5.2+vn(vP.xz*.9)*2.2);float ra=smoothstep(55.,8.,d)*smoothstep(.72,.93,pente)*(1.-smoothstep(.08,.30,vie));
  vec3 Ns=normalize(N+vec3(.8,0.,.35)*rid*.13*ra);vec3 c=mix(uSableO,uSable,smoothstep(.25,.75,n1*.55+n3*.45+.05*rid*ra));c*=.94+.12*n2;
  float ro=smoothstep(.80,.58,pente);if(uType>.5&&uType<1.5){float st=sin(vP.y*1.9+fbm(vP.xz*.05)*5.)*.5+.5;vec3 r=mix(uRoche*.72,mix(uRoche,uSable,.45),st);r=mix(r,uRoche*1.15,step(.75,fract(vP.y*.31+n3)));c=mix(c,r*(.85+.3*n1),smoothstep(.93,.70,pente));}else c=mix(c,uRoche*(.8+.4*n1),ro*smoothstep(24.,60.,vP.y));
  if(uType>1.5&&uType<2.5){vec2 g=vP.xz*.38;vec2 gi=floor(g),gf=fract(g);float m1=9.,m2=9.;for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 q=vec2(i,j);vec2 r=q+vec2(h21(gi+q),h21(gi+q+17.))-gf;float e=dot(r,r);if(e<m1){m2=m1;m1=e;}else m2=min(m2,e);}float cr=smoothstep(.0,.10,sqrt(m2)-sqrt(m1));c=mix(c*mix(.80,1.,cr),c,smoothstep(30.,90.,d));}
  /* humidité puis vert, bords organiques */
  float v=vie+(n1-.5)*.20*smoothstep(0.,.08,vie)+(n2-.5)*.05*smoothstep(0.,.08,vie);v*=smoothstep(.55,.80,pente);
  float rive=exp(-max(vP.y-uEau,0.)*2.6)*smoothstep(175.,150.,length(vP.xz))*step(-3.3,uEau)*smoothstep(24.,10.,K.w*1.);
  float hum=max(smoothstep(.0,.16,v)*(1.-smoothstep(.35,.6,v)*.4),rive*.85);
  /* canaux */
  float ci=floor(K.g*.5+.001),ct=K.g-ci*2.;float av=uCanal[int(clamp(ci,0.,4.))];float coule=smoothstep(0.,.03,av-ct)*step(K.r,3.)*dedans;float eauC=smoothstep(.74,.48,K.r+(n2-.5)*.16)*coule;hum=max(hum,smoothstep(2.4,.8,K.r)*coule);
  vec3 mou=mix(uSable*vec3(.52,.47,.42),vec3(.23,.16,.11),.25+uSol*.6);c=mix(c,mou,hum*.68);
  vec3 h1=mix(vec3(.43,.42,.19),vec3(.60,.55,.28),n2),h2=mix(vec3(.21,.31,.12),vec3(.38,.42,.19),n1),h3=mix(vec3(.10,.17,.08),vec3(.18,.24,.11),n2);
  float g1=smoothstep(.12,.32,v+(n2-.5)*.16),g2=smoothstep(.32,.60,v),g3=smoothstep(.66,.96,v);
  vec3 vt=mix(mix(h1,h2,g2),h3,g3*.62);c=mix(c,vt,g1*.93);
  float fl=uFleurs*g2*(1.-g3*.65)*smoothstep(.52,.66,vn(vP.xz*.11+30.));fl*=dedans;if(fl>.01){float q=vn(vP.xz*4.3),tq=vn(vP.xz*.05+9.);vec3 fc=tq<.4?vec3(.95,.74,.20):tq<.6?vec3(.92,.36,.30):vec3(.66,.48,.82);c=mix(c,fc,fl*smoothstep(.45,.85,q)*.42*smoothstep(14.,55.,d));}
  /* lumière */
  float nl=max(dot(mix(Ns,N,g1),uSunDir),0.);float sh=ombre(vP,nl)*nuage(vP.xz);vec3 n=mix(Ns,N,g1);float ciel=.5+.5*n.y;
  vec3 rebond=uSable*.20*(1.-g1)*uSun;vec3 lum=uSun*uForce*nl*sh+uAmb*(ciel*.92+.12)+rebond*(1.-ciel*.6)*.6;vec3 col=c*lum;
  vec3 V=normalize(uCam-vP);vec3 hv=normalize(V+uSunDir);
  float ec=step(.985,h21(floor(vP.xz*26.)))*smoothstep(26.,4.,d)*(1.-hum)*(1.-g1);col+=uSun*uForce*sh*ec*pow(max(dot(n,hv),0.),12.)*1.0;
  col+=uSun*uForce*c*pow(1.-max(dot(n,V),0.),4.)*.22*sh*max(dot(-V,uSunDir)*.5+.5,0.);
  if(eauC>.01){vec3 rn=normalize(vec3((vn(vP.xz*4.+uTime*1.3)-.5)*.16,1.,(vn(vP.xz*4.-uTime*1.1+9.)-.5)*.16));vec3 rf=reflect(-V,rn);rf.y=abs(rf.y);float fr=.06+.70*pow(1.-max(dot(V,rn),0.),3.);vec3 w=mix(vec3(.06,.15,.14)*(uAmb+uSun*.35),cielBase(rf),fr);w+=uSun*uForce*sh*pow(max(dot(rf,uSunDir),0.),220.)*3.;col=mix(col,w,eauC);}
  /* front de vie : poussière dorée là où la croissance avance */
  col+=vec3(1.,.80,.36)*L.b*(.12+.6*step(.90,h21(floor(vP.xz*5.)+floor(uTime*3.))))*.55*dedans;
  float on=abs(length(vP.xz-uOnde.xy)-uOnde.z);col+=vec3(.75,.95,.62)*exp(-on*on*.10)*uOnde.w*.16*(.4+vie);
  o=vec4(brouillard(col,vP),1.);}`,
  ],
  eau: [
    `#version 300 es
in vec2 aP;uniform mat4 uVP;uniform float uEau;out vec3 vP;out vec4 vQ;void main(){vP=vec3(aP.x*620.,uEau,aP.y*620.);gl_Position=uVP*vec4(vP,1.);vQ=gl_Position;}`,
    GLSL_COMMUN +
      GLSL_OMBRE +
      `
in vec3 vP;in vec4 vQ;out vec4 o;uniform sampler2D uH,uRefl;uniform float uEau,uReflOn;uniform vec4 uRide[4];
vec2 gr(vec2 p,float t){float e=.09;float a=vn(p+vec2(t,t*.6))+.5*vn(p*2.3-vec2(t*1.1,-t*.5));float b=vn(p+vec2(e,0)+vec2(t,t*.6))+.5*vn((p+vec2(e,0))*2.3-vec2(t*1.1,-t*.5));float c=vn(p+vec2(0,e)+vec2(t,t*.6))+.5*vn((p+vec2(0,e))*2.3-vec2(t*1.1,-t*.5));return vec2(b-a,c-a)/e;}
void main(){vec2 uv=vP.xz/300.+.5;float ded=step(max(abs(vP.x),abs(vP.z)),149.);float h=mix(uEau-1.4,texture(uH,uv).r,ded);float pr=uEau-h;if(pr<-.02)discard;float d=length(vP-uCam);
  float am=.055*smoothstep(260.,15.,d)+.012;vec2 g=gr(vP.xz*.9,uTime*.42)*am;
  for(int i=0;i<4;i++){vec2 q=vP.xz-uRide[i].xy;float r=length(q),w=uRide[i].z;g+=q/(r+.01)*sin((r-w)*7.)*exp(-pow(r-w,2.)*2.2)*uRide[i].w*.12;}
  if(uPluie>.01){vec2 k=floor(vP.xz*2.2);float ph=fract(h21(k)+uTime*1.3);vec2 q=fract(vP.xz*2.2)-.5;float r=length(q);g+=q/(r+.01)*sin((r-ph*.5)*40.)*exp(-pow((r-ph*.5)*14.,2.))*(1.-ph)*uPluie*.22*smoothstep(50.,8.,d);}
  vec3 n=normalize(vec3(-g.x,1.,-g.y)),V=normalize(uCam-vP);vec3 rf=reflect(-V,n);rf.y=abs(rf.y)+.01;float fr=.07+.93*pow(1.-max(dot(V,n),0.),3.4);vec3 ciel=cielBase(normalize(rf));
  if(uReflOn>.5){vec2 s=vQ.xy/vQ.w*.5+.5;s+=n.xz*vec2(.55,.9)*.5;ciel=texture(uRefl,clamp(s,.002,.998)).rgb;}
  float sh=ombre(vP,1.)*nuage(vP.xz);vec3 lum=uAmb+uSun*uForce*max(uSunDir.y,.05)*.55*sh;vec3 fond=mix(vec3(.40,.50,.36),vec3(.035,.165,.17),1.-exp(-pr*1.5));vec3 c=mix(fond*lum,ciel,clamp(fr*1.15,0.,.94));
  vec3 rs=reflect(-V,normalize(vec3(-g.x*1.7,1.,-g.y*1.7)));c+=uSun*uForce*sh*pow(max(dot(rs,uSunDir),0.),260.)*5.;
  float ecume=smoothstep(.16,.02,pr+.05*sin(uTime*.8+vP.x*.6+vP.z*.5))*(.35+.65*vn(vP.xz*5.+uTime*.3));c=mix(c,vec3(.95,.95,.88)*lum,ecume*.38);
  float a=smoothstep(-.02,.16,pr);o=vec4(brouillard(c,vP),max(a*.93,ecume*.5));}`,
  ],
  objet: [
    GLSL_COMMUN +
      `
in vec3 aP;in vec3 aN;in vec3 aC;in vec2 aX;in vec4 iA;in vec4 iB;uniform mat4 uVP;uniform sampler2D uVie;uniform float uMode,uHanche,uAllure,uBat,uFade,uTaille,uRoue;uniform vec2 uNuque;uniform vec3 uTeinte;out vec3 vP,vN,vC;out float vFeu,vPres;
void main(){vec3 p=aP,n=aN;float sc=iB.x,g=1.;float ph=iB.z*6.2832;
  if(uMode<.5){if(iB.y>=0.){float v=texture(uVie,iA.xz/300.+.5).r;float k=clamp((v-iB.y)/.15,0.,1.);g=k*(2.-k)*(1.+.10*sin(k*3.1416*2.)*(1.-k));sc*=g*(1.+(uTaille-1.)*smoothstep(.1,.5,iB.y));}
    float w=(sin(uTime*1.15+iA.x*.16+iA.z*.12+ph)+.45*sin(uTime*2.9+aP.y*1.3+ph*2.))*(.055+.10*uPluie+uBat*.07);p.x+=w*aX.x;p.z+=w*.6*aX.x;}
  else if(uMode<1.5){float b=aX.y,t=iB.y;
    if(b>.5&&b<4.5){float f=(b<1.5||(b>3.5))?0.:3.1416;float k=max(uHanche-p.y,0.);p.z+=sin(t+f)*k*uAllure*iB.w;p.y+=max(cos(t+f),0.)*k*.18*uAllure*iB.w;}
    else if(b>4.5&&b<5.5){float a=smoothstep(.25,.75,sin(uTime*.23+ph*3.)*.5+.5)*(1.-iB.w)*uRoue;float cs=cos(a),sn=sin(a);vec2 q=vec2(p.y,p.z)-uNuque;p.yz=uNuque+vec2(q.x*cs-q.y*sn,q.x*sn+q.y*cs);}
    else if(b>5.5&&b<7.5){float a=sin(uTime*uBat+ph)*(uBat>14.?.85:.55)*iB.w+.12;p.y+=abs(p.x)*a;p.x*=cos(a*.8);}
    else if(b>7.5)p.x+=sin(uTime*1.7+ph)*.12*max(0.,-p.z-.2);
    p.y+=(b<.5||b>4.5?1.:.0)*abs(sin(t))*.012*iB.w;}
  else{float a=iB.y,cs=cos(a),sn=sin(a);p.yz=vec2(p.y*cs-p.z*sn,p.y*sn+p.z*cs);n.yz=vec2(n.y*cs-n.z*sn,n.y*sn+n.z*cs);}
  float cs=cos(iA.w),sn=sin(iA.w);p*=sc;p=vec3(p.x*cs+p.z*sn,p.y,-p.x*sn+p.z*cs);n=vec3(n.x*cs+n.z*sn,n.y,-n.x*sn+n.z*cs);
  vP=p+iA.xyz;vN=n;float t=fract(iB.z*7.13);vC=aC*uTeinte*(uMode<.5?mix(vec3(.88,.92,.86),vec3(1.12,1.06,.92),t):vec3(.94+.12*t));vFeu=uMode<.5?step(.2,aX.x):0.;if(vFeu>.5&&vC.g>vC.r*1.02&&vC.g>vC.b){float l=dot(vC,vec3(.35,.5,.15));vC=mix(vec3(l),vC,.84)*vec3(.88,.84,.80);}vPres=uFade>.5?distance(uCam,vP):99.;if(uFade>.5&&uMode<.5&&iB.y>.05)vPres=min(vPres,distance(uCam.xz,iA.xz)-1.5);gl_Position=uVP*vec4(vP,1.);if(sc<.004)gl_Position=vec4(2.,2.,2.,1.);}`,
    GLSL_COMMUN +
      GLSL_OMBRE +
      `in vec3 vP,vN,vC;in float vFeu,vPres;out vec4 o;uniform float uClip,uEau,uTaches,uPlat;
void main(){if(uClip>.5&&vP.y<uEau)discard;if(vPres<7.&&h21(gl_FragCoord.xy)>smoothstep(1.5,7.,vPres))discard;
  vec3 V=normalize(uCam-vP),n=normalize(vN);if(vFeu<.5&&dot(n,V)<0.)n=-n;vec3 c=vC;if(uTaches>.5){float q=vn(vP.xy*4.3+vP.zz*3.1)*.6+vn(vP.zy*5.1+3.)*.4;c=mix(c,vec3(.52,.27,.12),smoothstep(.50,.55,q)*.85);}
  float nl=max(dot(n,uSunDir),0.);float wr=mix(nl,clamp((dot(n,uSunDir)+.35)/1.35,0.,1.),vFeu);float sh=uPlat>.5?1.:ombre(vP+n*.12,nl)*nuage(vP.xz);
  vec3 lum=uSun*uForce*wr*mix(sh,.25+.75*sh,vFeu*.35)+uAmb*(.42+.62*(n.y*.5+.5));vec3 col=c*lum;
  float tr=pow(max(dot(-V,uSunDir),0.),4.)*vFeu;col+=c*vec3(1.05,.95,.45)*uSun*uForce*tr*.62*sh;
  col+=uSun*uForce*pow(1.-max(dot(n,V),0.),3.)*.10*sh*c;
  o=vec4(uPlat>.5?col:brouillard(col,vP),1.);}`,
  ],
  herbe: [
    GLSL_COMMUN +
      `
in vec3 aP;in vec4 iA;uniform mat4 uVP;uniform sampler2D uH,uVie,uCan;uniform float uCote,uEau,uBat,uFleurs;out vec3 vP,vC;out float vT;
void main(){vec2 c=mod(iA.xy*uCote-uCam.xz,uCote)+uCam.xz-uCote*.5;vec2 uv=c/300.+.5;vec4 H=texture(uH,uv);float v=texture(uVie,uv).r;float K=texture(uCan,uv).r;
  float d=distance(c,uCam.xz);float n=vn(c*.19)*.6+vn(c*.55)*.4;float vv=v+(n-.5)*.22;
  float k=smoothstep(.10,.34,vv-iA.z*.16)*smoothstep(uCote*.5,uCote*.33,d)*smoothstep(uEau-.05,uEau+.25,H.r)*step(max(abs(c.x),abs(c.y)),147.)*smoothstep(.72,.86,sqrt(max(0.,1.-H.y*H.y-H.z*H.z)))*smoothstep(.6,1.1,K)*smoothstep(1.2,2.6,d);
  float foret=smoothstep(.65,.95,v);float ht=(.32+.42*iA.w+.42*smoothstep(.3,.62,v))*(1.-foret*.38)*k;float a=iA.z*43.98;float cs=cos(a),sn=sin(a);
  bool tete=aP.z>.5;float fl=step(.80,fract(iA.w*17.3))*uFleurs*smoothstep(.36,.55,v)*smoothstep(.40,.56,vn(c*.11+30.));
  vec3 p=aP;float y=p.y;if(tete){p.xy*=fl;ht*=1.12;}p.x*=1.+d*.028;
  float w=sin(uTime*1.5+c.x*.22+c.y*.16)+.5*sin(uTime*3.3+c.x*.7);float bl=vn(c*.05-uTime*vec2(.55,.22));vec2 b=vec2(.8,.35)*(w*.07+bl*.26*(1.+uBat)+uPluie*.1)+vec2(cs,sn)*.22;
  vec3 q=vec3(p.x*cs*.95,y*ht,p.x*sn*.95);float cb=tete?1.:y*y;q.xz+=b*cb*ht*1.3;if(tete){q=vec3(b.x*ht*1.3+p.x*cs,ht+p.y,b.y*ht*1.3+p.x*sn);}
  vP=vec3(c.x,H.r-.03,c.y)+q;vT=y;vec3 bas=mix(mix(vec3(.42,.40,.18),vec3(.25,.32,.13),smoothstep(.2,.5,v)),vec3(.12,.18,.08),smoothstep(.5,.95,v)),hau=mix(mix(vec3(.70,.62,.33),vec3(.47,.52,.23),smoothstep(.25,.6,v)),vec3(.64,.57,.34),step(.80,iA.w)*.85);hau*=.85+.3*n;
  vC=mix(bas,hau,y);if(tete){float t=vn(c*.05+9.);vC=t<.4?vec3(1.,.80,.22):t<.6?vec3(.98,.40,.33):vec3(.74,.55,.92);if(fract(iA.z*91.)>.7)vC=vec3(1.,.96,.88);vT=1.;}
  gl_Position=uVP*vec4(vP,1.);if(k<.03||(tete&&fl<.5))gl_Position=vec4(2.,2.,2.,1.);}`,
    GLSL_COMMUN +
      GLSL_OMBRE +
      `in vec3 vP,vC;in float vT;out vec4 o;void main(){vec3 V=normalize(uCam-vP);float sh=ombre(vP+vec3(0,.15,0),1.)*nuage(vP.xz);float nl=clamp(uSunDir.y*.75+.25,0.,1.);vec3 lum=uSun*uForce*nl*sh*(.45+.55*vT)+uAmb*(.5+.5*vT);vec3 c=vC*lum;c+=vC*vec3(1.05,.95,.42)*uSun*uForce*pow(max(dot(-V,uSunDir),0.),4.)*vT*.75*sh;o=vec4(brouillard(c,vP),1.);}`,
  ],
  ombre: [
    `#version 300 es
precision highp float;in vec3 aP;uniform mat4 uSM;void main(){gl_Position=uSM*vec4(aP,1.);}`,
    `#version 300 es
precision mediump float;void main(){}`,
  ],
  points: [
    GLSL_COMMUN +
      `in vec4 iA;uniform mat4 uVP;uniform float uPollen,uH0,uBat,uVent;uniform sampler2D uVie,uH;out vec4 vC;
void main(){vec3 B=vec3(56.,16.,56.);vec3 vit=vec3(.8,.06,.35)*(.5+uVent*3.2);vec3 p=iA.xyz*B+vit*uTime*(.6+.8*iA.w);p.y+=sin(uTime*.6+iA.w*40.)*.6;p.xz+=vec2(sin(uTime*.35+iA.w*60.),cos(uTime*.3+iA.w*80.))*.9;vec3 o0=uCam-B*.5;o0.y=-1.;p=mod(p-o0,B)+o0;vec4 H=texture(uH,p.xz/300.+.5);p.y+=max(H.r,0.);float v=texture(uVie,p.xz/300.+.5).r;float d=distance(p,uCam);
  float jour=1.-uNuit;float a=smoothstep(26.,14.,d)*smoothstep(.8,3.,d);float luc=pow(sin(uTime*(.7+iA.w)+iA.w*90.)*.5+.5,4.)*uNuit*smoothstep(.15,.5,v)*step(p.y-H.r,3.2);float pol=jour*step(iA.w,uPollen*(.25+.75*smoothstep(.05,.4,v)));
  vC=vec4(mix(uSun*vec3(.95,.92,.75),vec3(.95,1.35,.45)*1.6,uNuit),a*(pol*.55+luc)*(1.-uPluie));gl_Position=uVP*vec4(p,1.);gl_PointSize=clamp(uH0*(.05+.05*iA.w)*(1.+luc)/max(gl_Position.w,.1),1.,uH0*.012);if(vC.a<.01)gl_Position=vec4(2.);}`,
    `#version 300 es
precision highp float;in vec4 vC;out vec4 o;void main(){float r=length(gl_PointCoord-.5)*2.;o=vec4(vC.rgb*vC.a*pow(max(0.,1.-r),1.6),0.);}`,
  ],
  pluie: [
    GLSL_COMMUN +
      `in vec4 iA;uniform mat4 uVP;out float vA;void main(){vec3 B=vec3(34.,22.,34.);vec3 vit=vec3(2.2,-24.,1.);float bas=float(gl_VertexID&1);vec3 p=iA.xyz*B+vit*uTime*(.85+.3*iA.w);vec3 o0=uCam-B*.5;p=mod(p-o0,B)+o0;p-=vit*.028*bas;float d=distance(p,uCam);vA=(1.-bas*.8)*smoothstep(17.,9.,d)*smoothstep(1.,3.,d)*step(iA.w,uPluie)*uPluie;gl_Position=uVP*vec4(p,1.);}`,
    GLSL_COMMUN + `in float vA;out vec4 o;void main(){o=vec4((uAmb+uSun*.25)*vA*.42,0.);}`,
  ],
  flou: [
    `#version 300 es
in vec2 aP;out vec2 vU;void main(){vU=aP*.5+.5;gl_Position=vec4(aP,0.,1.);}`,
    `#version 300 es
precision highp float;in vec2 vU;out vec4 o;uniform sampler2D uT;uniform vec2 uD;uniform float uSeuil;void main(){vec3 s=vec3(0.);float w=0.;for(int i=-4;i<=4;i++){float k=exp(-float(i*i)*.14);vec3 c=min(texture(uT,vU+uD*float(i)).rgb,vec3(6.));if(uSeuil>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(uSeuil,uSeuil+.7,l);}s+=c*k;w+=k;}o=vec4(s/w,1.);}`,
  ],
  final: [
    `#version 300 es
in vec2 aP;out vec2 vU;void main(){vU=aP*.5+.5;gl_Position=vec4(aP,0.,1.);}`,
    `#version 300 es
precision highp float;in vec2 vU;out vec4 o;uniform sampler2D uT,uB,uB2;uniform float uTime,uNoir,uAsp;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec3 c=texture(uT,vU).rgb;c+=texture(uB,vU).rgb*.20+texture(uB2,vU).rgb*.26;c=aces(c*.80);c=pow(c,vec3(1./1.55));float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.14);c=mix(c,c*c*(3.-2.*c),.28);
  vec2 q=(vU-.5)*vec2(min(uAsp,1.4),1.);c*=1.-dot(q,q)*.38;float g=fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61.,vec2(12.9898,78.233)))*43758.5453);c+=(g-.5)*.012;o=vec4(c*(1.-uNoir),1.);}`,
  ],
};

/* ---------- Moteur ---------- */
export class Rendu {
  constructor(cv) {
    this.cv = cv;
    const gl = (this.gl = cv.getContext('webgl2', {
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    }));
    if (!gl) throw Error('WebGL2 indisponible');
    this.hdr =
      !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    this.P = {};
    for (const k in SH) this.P[k] = this.prog(...SH[k]);
    this.quad = this.vao([[0, 2, new Float32Array([-1, -1, 3, -1, -1, 3])]], { aP: 0 }, this.P.ciel);
    this.q = { ech: 1, ombre: 2048, refl: 0.5, herbe: 46000, cote: 74, msaa: 4, arbres: 1 };
    this.t = 0;
    this.g = [0, 0, 0, 0, 0, 0];
    this.anim = [];
    this.onde = [0, 0, 0, 0];
    this.rides = [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ];
    this.meshes = {};
    for (const k in PLANTES) {
      const a = PLANTES[k](false),
        b = k === 'rocher' ? a : PLANTES[k](true);
      this.meshes[k] = { hi: this.geo(a), lo: b === a ? null : this.geo(b) };
    }
    const no = meshNoria();
    this.meshes.roue = { hi: this.geo(no.roue) };
    this.meshes.bati = { hi: this.geo(no.bati) };
    this.initHerbe();
    const r = rng(99),
      pt = new Float32Array(1400 * 4).map(() => r());
    this.pts = this.vao([[0, 4, pt]], { iA: 0 }, this.P.points);
    const pl = new Float32Array(1500 * 8);
    for (let i = 0; i < 1500; i++) {
      const a = [r(), r(), r(), r()];
      pl.set(a, i * 8);
      pl.set(a, i * 8 + 4);
    }
    this.plu = this.vao([[0, 4, pl]], { iA: 0 }, this.P.pluie);
    this.dyn = {};
    this.vie = null;
    this.roueA = 0;
    this.tex = {};
  }
  prog(vs, fs) {
    const gl = this.gl,
      p = gl.createProgram();
    for (const [t, s] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ]) {
      const h = gl.createShader(t);
      gl.shaderSource(h, s);
      gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(h) + s.split('\n').slice(0, 3));
      gl.attachShader(p, h);
    }
    ['aP', 'aN', 'aC', 'aX', 'iA', 'iB'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const u = {},
      n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const a = gl.getActiveUniform(p, i);
      const nm = a.name.replace('[0]', '');
      u[nm] = { l: gl.getUniformLocation(p, a.name), t: a.type };
    }
    return { p, u };
  }
  vao(bufs, map) {
    const gl = this.gl,
      v = gl.createVertexArray();
    gl.bindVertexArray(v);
    const L = { aP: 0, aN: 1, aC: 2, aX: 3, iA: 4, iB: 5 };
    const k = Object.keys(map)[0];
    const [, sz, data] = bufs[0];
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(L[k]);
    gl.vertexAttribPointer(L[k], sz, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    return { v, n: data.length / sz };
  }
  geo(m) {
    const gl = this.gl,
      b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.v), gl.STATIC_DRAW);
    const v = gl.createVertexArray();
    gl.bindVertexArray(v);
    [
      [0, 3, 0],
      [1, 3, 12],
      [2, 3, 24],
      [3, 2, 36],
    ].forEach(([l, s, o]) => {
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, s, gl.FLOAT, false, 44, o);
    });
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, ib);
    for (const [l, o] of [
      [4, 0],
      [5, 16],
    ]) {
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, o);
      gl.vertexAttribDivisor(l, 1);
    }
    gl.bindVertexArray(null);
    return { v, n: m.n, ib, k: 0, hanche: m.hanche || 0, nuque: m.nuque || [0, 0] };
  }
  inst(g, arr) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, g.ib);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      arr instanceof Float32Array ? arr : new Float32Array(arr),
      gl.DYNAMIC_DRAW,
    );
    g.k = arr.length / 8;
  }
  initHerbe() {
    const gl = this.gl,
      P = [];
    const br = [
      [-0.24, 0.05, 0.7],
      [-0.1, 0, 0.92],
      [0.02, 0, 1],
      [0.14, -0.03, 0.8],
      [0.26, 0.1, 0.62],
    ];
    for (const [x, , h] of br) {
      const w = 0.021;
      P.push(
        x - w,
        0,
        0,
        x + w,
        0,
        0,
        x + w * 0.6 + x * 0.2,
        0.55 * h,
        0,
        x - w,
        0,
        0,
        x + w * 0.6 + x * 0.2,
        0.55 * h,
        0,
        x - w * 0.6 + x * 0.2,
        0.55 * h,
        0,
        x - w * 0.6 + x * 0.2,
        0.55 * h,
        0,
        x + w * 0.6 + x * 0.2,
        0.55 * h,
        0,
        x * 1.8,
        h,
        0,
      );
    }
    const f = 0.075;
    P.push(-f, -f * 0.4, 1, f, -f * 0.4, 1, 0, f * 1.1, 1, -f, f * 0.6, 1, 0, -f * 0.9, 1, f, f * 0.6, 1);
    const v = gl.createVertexArray();
    gl.bindVertexArray(v);
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(P), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const N = 64000,
      r = rng(7),
      A = new Float32Array(N * 4);
    for (let i = 0; i < N * 4; i++) A[i] = r();
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, ib);
    gl.bufferData(gl.ARRAY_BUFFER, A, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(4, 1);
    gl.bindVertexArray(null);
    this.herbe = { v, n: P.length / 3 };
  }
  texF(old, w, h, data) {
    const gl = this.gl,
      t = old || gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (old) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.FLOAT, data);
    else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, data);
      for (const [k, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ])
        gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
    return t;
  }

  /* ---- chargement d'une région ---- */
  charger(n, plan) {
    const gl = this.gl,
      w = (this.w = world(n));
    this.n = n;
    const S = 512,
      H = new Float32Array(S * S * 4),
      K = new Float32Array(S * S * 4),
      raw = new Float32Array(S * S);
    for (let j = 0; j < S; j++)
      for (let i = 0; i < S; i++) {
        const x = ((i + 0.5) / S) * 300 - 150,
          z = ((j + 0.5) / S) * 300 - 150,
          c = w.canal(x, z),
          k = (j * S + i) * 4;
        raw[j * S + i] = w.sol(x, z, c[0]);
        K[k] = Math.min(c[0], 30);
        K[k + 1] = c[1] * 2 + c[2];
        K[k + 3] = w.rivD(x, z);
      }
    const e = 300 / S;
    for (let j = 0; j < S; j++)
      for (let i = 0; i < S; i++) {
        const k = j * S + i,
          a = raw[j * S + Math.max(0, i - 1)],
          b = raw[j * S + Math.min(S - 1, i + 1)],
          c = raw[Math.max(0, j - 1) * S + i],
          d = raw[Math.min(S - 1, j + 1) * S + i],
          q = V3.norm([(a - b) / (2 * e), 1, (c - d) / (2 * e)]);
        H[k * 4] = raw[k];
        H[k * 4 + 1] = q[0];
        H[k * 4 + 2] = q[2];
      }
    this.raw = raw;
    this.tex.H = this.texF(this.tex.H, S, S, H);
    this.tex.K = this.texF(this.tex.K, S, S, K);
    /* maillage du sol, serré au centre */
    const N = 340,
      f = (u) => {
        const a = Math.abs(u);
        return (
          Math.sign(u) *
          (a < 0.78
            ? (a / 0.78) * 152
            : 152 + Math.pow((a - 0.78) / 0.22, 2.1) * 1500 + ((a - 0.78) / 0.22) * 90)
        );
      },
      P = new Float32Array(N * N * 6);
    const X = new Float32Array(N);
    for (let i = 0; i < N; i++) X[i] = f((i / (N - 1)) * 2 - 1);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const x = X[i],
          z = X[j],
          k = (j * N + i) * 6;
        P[k] = x;
        P[k + 2] = z;
        P[k + 1] = Math.max(Math.abs(x), Math.abs(z)) < 149 ? this.ht(x, z) : w.sol(x, z);
      }
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const k = (j * N + i) * 6,
          a = (j * N + Math.max(0, i - 1)) * 6,
          b = (j * N + Math.min(N - 1, i + 1)) * 6,
          c = (Math.max(0, j - 1) * N + i) * 6,
          d = (Math.min(N - 1, j + 1) * N + i) * 6,
          q = V3.norm([
            -(P[b + 1] - P[a + 1]) / (P[b] - P[a]),
            1,
            -(P[d + 1] - P[c + 1]) / (P[d + 2] - P[c + 2]),
          ]);
        P[k + 3] = q[0];
        P[k + 4] = q[1];
        P[k + 5] = q[2];
      }
    if (!this.sol) {
      const I = new Uint32Array((N - 1) * (N - 1) * 6);
      let q = 0;
      for (let j = 0; j < N - 1; j++)
        for (let i = 0; i < N - 1; i++) {
          const a = j * N + i;
          I[q++] = a;
          I[q++] = a + N;
          I[q++] = a + 1;
          I[q++] = a + 1;
          I[q++] = a + N;
          I[q++] = a + N + 1;
        }
      const v = gl.createVertexArray();
      gl.bindVertexArray(v);
      const b = gl.createBuffer(),
        ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, P, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
      gl.bindVertexArray(null);
      this.sol = { v, b, n: I.length };
    } else {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.sol.b);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, P);
    }
    /* distances aux lieux, pour la carte de vie */
    const G = (this.G = 192),
      D = (this.D = new Float32Array(G * G * 6));
    this.cd = new Float32Array(G * G * 2);
    for (let j = 0; j < G; j++)
      for (let i = 0; i < G; i++) {
        const x = ((i + 0.5) / G) * 300 - 150,
          z = ((j + 0.5) / G) * 300 - 150,
          k = j * G + i;
        for (let q = 0; q < 6; q++) D[k * 6 + q] = w.dz(q, x, z);
        const c = w.canal(x, z);
        this.cd[k * 2] = c[0];
        this.cd[k * 2 + 1] = c[1] * 2 + c[2];
      }
    this.L = new Float32Array(G * G * 4);
    this.Lc = new Float32Array(G * G);
    this.semer(plan);
    this.sale = true;
    this.tV = 0;
    this.ombreT = -9;
    this.majVie(true);
  }
  ht(x, z) {
    const S = 512,
      u = clamp(((x + 150) / 300) * S - 0.5, 0, S - 1.001),
      v = clamp(((z + 150) / 300) * S - 0.5, 0, S - 1.001),
      i = u | 0,
      j = v | 0,
      a = u - i,
      b = v - j,
      r = this.raw,
      k = j * S + i;
    return lerp(lerp(r[k], r[k + 1], a), lerp(r[k + S], r[k + S + 1], a), b);
  }
  vieEn(x, z) {
    const G = this.G,
      i = clamp((((x + 150) / 300) * G) | 0, 0, G - 1),
      j = clamp((((z + 150) / 300) * G) | 0, 0, G - 1);
    return this.L[(j * G + i) * 4];
  }
  /* où, quoi, à partir de quel seuil de vie : tout est décidé d'avance, la vie du sol révèle */
  semer(plan) {
    const w = this.w,
      R = rng(w.def.seed + 3),
      I = (this.I = []),

      W = REGLAGES.largeurVie,
      pas = 3.5;
    this.plan = plan;
    const add = (m, x, z, sc, th, y = 0) =>
      I.push({ m, x, y: this.ht(x, z) + y, z, r: R() * 6.28, sc, th, s: R() });
    for (let gz = -146; gz < 146; gz += pas)
      for (let gx = -146; gx < 146; gx += pas) {
        const x = gx + R() * pas * 0.9,
          z = gz + R() * pas * 0.9,
          h = this.ht(x, z),
          a = R(),
          b = R(),
          c = R(),
          e = R();
        const D = [0, 1, 2, 3, 4, 5].map((i) => w.dz(i, x, z));
        let q = 0;
        for (let i = 1; i < 6; i++) if (D[i] < D[q]) q = i;
        const cd = w.canal(x, z)[0],
          rd = w.rivD(x, z),
          dn = Math.hypot(x - this.noria()[0], z - this.noria()[2]);
        if (h < -0.12 || cd < 1.3 || dn < 6) continue;
        const hx = this.ht(x + 1.4, z) - this.ht(x - 1.4, z),
          hz = this.ht(x, z + 1.4) - this.ht(x, z - 1.4);
        const pt = Math.hypot(hx, hz) / 2.8;
        if (a < 0.03 && pt < 0.9) {
          add('rocher', x, z, 0.35 + b * b * 1.5, -1, -0.1);
          continue;
        }
        if (D[q] > 1.12 || pt > 0.75) continue;
        const cl = fbm(x * 0.055, z * 0.055, w.def.seed + 60, 2);
        if (a < (this.clairiere(x, z) ? 0.035 : 0.4 + cl * 0.35)) {
          const eau = rd < 13 || cd < 6 || Math.hypot(x - w.pond.x, z) < 20;
          const th = eau && b < 0.38 ? 0.1 + c * 0.3 : 0.38 + c * 0.5;
          const g = (th * W + Math.min(D[q], 1)) / (1 + W);
          const P = plan ? plan[q].plan || plan[q] : [{ g: 0, e: 'auto', n: 0 }];
          let en = P[0];
          for (const p of P) if (p.g <= g) en = p;
          const m = this.espece(en, e, b, eau, th, w.def, cl);
          const T = {
            palmier: [0.75, 0.55],
            acacia: [0.75, 0.5],
            olivier: [0.75, 0.5],
            rond: [0.75, 0.55],
            cypres: [0.7, 0.55],
            cedre: [0.8, 0.6],
            jacaranda: [0.8, 0.4],
            tamaris: [0.7, 0.8],
            laurier: [0.8, 0.6],
            aloes: [0.7, 0.6],
          }[m];
          add(m, x, z, T[0] + c * T[1], th);
        } else if (a < 0.83) {
          const n = plan?.[q]?.at?.(-1)?.n || 0,
            m = e < 0.42 ? 'tamaris' : e < 0.66 ? 'laurier' : e < 0.8 ? 'aloes' : null;
          if (m) add(m, x, z, 0.45 + b * 0.6, 0.09 + c * 0.42);
        }
      }
    /* roseaux sur les berges */
    for (let z = -146; z < 146; z += 0.75)
      for (const s of [-1, 1])
        for (let k = 0; k < 2; k++) {
          const x = w.riv(z) + s * (3 + R() * (w.def.type === 'sel' ? 13 : 9)),
            h = this.ht(x, z);
          if (h > -0.85 && h < 0.15 && noise(x * 0.13, z * 0.13, 5) > 0.42)
            add('roseau', x, z, 0.6 + R() * 0.55, 0.05 + R() * 0.35);
        }
    for (let i = 0; i < 150; i++) {
      const a = R() * 6.28,
        q = 12 + R() * 9,
        x = w.pond.x + Math.cos(a) * q,
        z = Math.sin(a) * q,
        h = this.ht(x, z);
      if (h > -0.85 && h < 0.2 && noise(x * 0.13, z * 0.13, 5) > 0.4)
        add('roseau', x, z, 0.6 + R() * 0.6, 0.04 + R() * 0.3);
    }
    this.tri = -9;
  }
  espece(p, e, b, eau, th, def, cl) {
    const n = p.n,
      E = p.e;
    const pre = {
      palmeraie: [
        ['palmier', 0.8],
        ['laurier', 1],
      ],
      savane: [
        ['acacia', 0.8],
        ['tamaris', 1],
      ],
      verger: [
        ['olivier', 0.85],
        ['laurier', 1],
      ],
      bosquet: [
        ['rond', 0.6],
        ['cypres', 1],
      ],
      cedraie: [
        ['cedre', 0.85],
        ['rond', 1],
      ],
      jacarandas: [
        ['jacaranda', 0.85],
        ['rond', 1],
      ],
    }[E];
    if (pre) {
      for (const [m, k] of pre) if (e < k) return m;
    }
    if (eau && th < 0.42) return 'palmier';
    const T = def.type,
      O = T === 'canyon' || T === 'hautes' ? [] : ['palmier'];
    if (n >= 1) O.push('acacia', 'acacia');
    if (n >= 3) O.push('olivier', 'olivier');
    if (n >= 4) O.push('rond', 'rond', 'cypres');
    if (n >= 5) O.push('cedre', 'cedre');
    if (n >= 6) O.push('jacaranda');
    /* chaque région a ses favoris */ const F = {
      dunes: [
        ['acacia', 1, 2],
        ['palmier', 0, 1],
      ],
      canyon: [
        ['olivier', 3, 3],
        ['cypres', 4, 4],
      ],
      sel: [
        ['palmier', 0, 2],
        ['jacaranda', 6, 4],
        ['tamaris', 0, 2],
      ],
      hautes: [
        ['cedre', 5, 5],
        ['rond', 4, 2],
      ],
    }[T];
    for (const [m, l, q] of F) if (n >= l) for (let i = 0; i < q; i++) O.push(m);
    if (!O.length) O.push('palmier');
    if (n < 1) O.push('tamaris', 'tamaris');
    return O[clamp(((cl * 1.5 - 0.32 + (e - 0.5) * 0.55) * O.length) | 0, 0, O.length - 1)];
  }
  clairiere(x, z) {
    return noise(x * 0.034 + 40, z * 0.034, this.w.def.seed + 70) < 0.4;
  }
  noria() {
    const w = this.w,
      x = w.pond.x + 9.2,
      z = 6.5;
    return [x, 0.2, z, 0.9];
  }

  setG(g) {
    this.g = g.slice();
  }
  /* carte de vie : recalculée quand la croissance avance */
  majVie(force) {
    const G = this.G,
      L = this.L,
      D = this.D,
      g = this.g,
      W = REGLAGES.largeurVie,
      cd = this.cd,
      can = this.canalAv();
    let actif = false;
    const k1 = force ? 1 : 0.16;
    for (let k = 0; k < G * G; k++) {
      let m = 0;
      for (let q = 0; q < 6; q++)
        if (g[q] > 0) {
          const v = (g[q] * (1 + W) - D[k * 6 + q]) / W;
          if (v > m) m = v;
        }
      const c = cd[k * 2];
      if (c < 9) {
        const i = (cd[k * 2 + 1] / 2) | 0,
          t = cd[k * 2 + 1] - i * 2;
        if (can[i] > t) m += 0.3 * Math.exp((-c * c) / 18) * Math.min(1, (can[i] - t) * 8);
      }
      if (m > 1) m = 1;
      const o = L[k * 4],
        d = m - o;
      if (Math.abs(d) > 0.0006) actif = true;
      L[k * 4] = force ? m : o + d * k1;
      const gl = force ? 0 : clamp(Math.abs(d) * 14);
      L[k * 4 + 2] += (gl - L[k * 4 + 2]) * (gl > L[k * 4 + 2] ? 0.5 : 0.12);
    }
    this.tex.V = this.texF(this.tex.V, G, G, L);
    this.vivant = actif;
  }
  canalAv() {
    return [1, 2, 3, 4, 5].map((i) => smooth(0, 0.16, this.g[i]));
  }
  niveau() {
    const g = this.g,
      m = (g[0] + g[1] + g[2] + g[3] + g[4] + g[5]) / 6;
    return lerp(-3.75, -0.62, Math.pow(smooth(0, 0.62, g[0]), 0.62)) + 0.25 * m;
  }

  /* ---- cibles de rendu ---- */
  tailles(W, H) {
    const gl = this.gl,
      k = W + 'x' + H + 'x' + this.q.msaa + 'x' + this.q.refl + 'x' + this.q.ombre;
    if (this.kT === k) return;
    this.kT = k;
    const F = (this.F = this.F || {});
    const del = (o) => {
      if (!o) return;
      o.f && gl.deleteFramebuffer(o.f);
      o.t && gl.deleteTexture(o.t);
      o.rb && gl.deleteRenderbuffer(o.rb);
      o.rd && gl.deleteRenderbuffer(o.rd);
    };
    const fmt = this.hdr ? gl.RGBA16F : gl.RGBA8,
      ty = this.hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    const mk = (w, h, prof) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, gl.RGBA, ty, null);
      for (const [a, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ])
        gl.texParameteri(gl.TEXTURE_2D, a, v);
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      const o = { t, f, w, h };
      if (prof) {
        o.rd = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, o.rd);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, o.rd);
      }
      return o;
    };
    for (const n in F) del(F[n]);
    F.res = mk(W, H, this.q.msaa < 2);
    if (this.q.msaa > 1) {
      const f = gl.createFramebuffer(),
        s = Math.min(this.q.msaa, gl.getInternalformatParameter(gl.RENDERBUFFER, fmt, gl.SAMPLES)[0] || 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      const rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, fmt, W, H);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb);
      const rd = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rd);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.DEPTH_COMPONENT24, W, H);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rd);
      F.ms = { f, rb, rd, w: W, h: H };
    } else F.ms = null;
    const r = this.q.refl || 0.1;
    F.refl = mk(Math.max(8, (W * r) | 0), Math.max(8, (H * r) | 0), true);
    const b = [W >> 2, H >> 2].map((v) => Math.max(4, v)),
      c = [W >> 4, H >> 4].map((v) => Math.max(4, v));
    F.b1 = mk(...b);
    F.b2 = mk(...b);
    F.c1 = mk(...c);
    F.c2 = mk(...c);
    const S = this.q.ombre,
      t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, S, S, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    for (const [a, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
      [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL],
    ])
      gl.texParameteri(gl.TEXTURE_2D, a, v);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    F.som = { f, t, w: S, h: S };
    this.ombreT = -9;
  }
  use(n, U) {
    const gl = this.gl,
      P = this.P[n];
    gl.useProgram(P.p);
    this.cur = P;
    for (const k in U) this.uni(k, U[k]);
  }
  uni(k, v) {
    const gl = this.gl,
      u = this.cur.u[k];
    if (!u || v === undefined) return;
    switch (u.t) {
      case gl.FLOAT:
        typeof v === 'number' ? gl.uniform1f(u.l, v) : gl.uniform1fv(u.l, v);
        break;
      case gl.FLOAT_VEC2:
        gl.uniform2fv(u.l, v);
        break;
      case gl.FLOAT_VEC3:
        gl.uniform3fv(u.l, v);
        break;
      case gl.FLOAT_VEC4:
        gl.uniform4fv(u.l, v);
        break;
      case gl.FLOAT_MAT4:
        gl.uniformMatrix4fv(u.l, false, v);
        break;
      default: {
        const i = this.unites[k];
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, v);
        gl.uniform1i(u.l, i);
      }
    }
  }
  unites = { uShadow: 0, uH: 1, uVie: 2, uCan: 3, uRefl: 4, uT: 5, uB: 6, uB2: 7 };

  /* tri : proche en détail, loin en simple, hors champ ou pas encore né : rien */
  trier(cam, dir, partout) {
    const A = {},
      t = this.q.arbres;
    for (const k in PLANTES) A[k] = [[], []];
    const L = this.L,
      G = this.G;
    for (const p of this.I) {
      const dx = p.x - cam[0],
        dz = p.z - cam[2],
        d = Math.hypot(dx, dz);
      if (p.th >= 0) {
        const i = clamp((((p.x + 150) / 300) * G) | 0, 0, G - 1),
          j = clamp((((p.z + 150) / 300) * G) | 0, 0, G - 1);
        if (L[(j * G + i) * 4] < p.th - 0.06) continue;
      }
      const vu = (dx * dir[0] + dz * dir[2]) / (d + 0.01);
      if (!partout && d > 26 && vu < 0.35) continue;
      const petit = p.m === 'tamaris' || p.m === 'laurier' || p.m === 'aloes' || p.m === 'roseau';
      if (petit && d > 120 * t) continue;
      const lo = d > (petit ? 26 : 54) * t && this.meshes[p.m].lo;
      A[p.m][lo ? 1 : 0].push(p.x, p.y, p.z, p.r, p.sc, p.th, p.s, 0);
    }
    for (const k in PLANTES) {
      this.inst(this.meshes[k].hi, A[k][0]);
      if (this.meshes[k].lo) this.inst(this.meshes[k].lo, A[k][1]);
    }
  }
  dessine(g) {
    const gl = this.gl;
    if (!g || !g.k) return;
    gl.bindVertexArray(g.v);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, g.n, g.k);
  }
  objets(U, passe, o) {
    const D = {
      ...U,
      uMode: 0,
      uTeinte: [1, 1, 1],
      uTaches: 0,
      uPlat: 0,
      uFade: passe === 'vue' ? 1 : 0,
      uTaille: o.taille || 1,
      uBat: o.vent || 0,
      uVie: this.tex.V,
      uEau: this.eau,
    };
    this.use('objet', D);
    for (const k in PLANTES) {
      if (passe === 'refl' && k === 'aloes') continue;
      if (k === 'rocher') this.uni('uTeinte', V3.mix(this.w.def.roche, this.w.def.sable, 0.25));
      const m = this.meshes[k];
      if (passe === 'vue' || passe === 'ombre') this.dessine(m.hi);
      else if (m.hi.k) {
        this.dessine(m.hi);
      }
      this.dessine(m.lo);
      if (k === 'rocher') this.uni('uTeinte', [1, 1, 1]);
    }
    this.uni('uMode', 2);
    this.dessine(this.meshes.roue.hi);
    this.dessine(this.meshes.bati.hi);
    this.uni('uMode', 1);
    for (const id in this.dyn) {
      const m = this.dyn[id];
      if (!m.g.k) continue;
      const a = ANIMAUX[id];
      this.uni('uHanche', m.g.hanche);
      this.uni('uNuque', m.g.nuque);
      this.uni('uAllure', a.saut ? 0.9 : 0.42);
      this.uni('uBat', a.bat || (a.h ? 22 : 0));
      this.uni('uRoue', a.h || a.vol ? 0 : id === 'girafe' ? 0.35 : id === 'elephant' ? 0.12 : 1.15);
      this.uni('uTaches', a.taches || 0);
      this.dessine(m.g);
    }
  }

  /* ---- animaux ---- */
  meute(liste, vie) {
    // liste d'ids présents
    const R = rng(this.w.def.seed + 50 + liste.length);
    for (const id in this.dyn)
      if (!liste.includes(id)) {
        this.dyn[id].g.k = 0;
        this.dyn[id].b = [];
      }
    for (const id of liste) {
      const a = ANIMAUX[id];
      if (!a) continue;
      let d = this.dyn[id];
      if (!d) d = this.dyn[id] = { g: this.geo(a.m()), b: [] };
      const n = Math.max(1, Math.round(a.n * clamp(0.35 + vie * 0.9)));
      while (d.b.length < n) d.b.push(this.naitre(id, a, d, R));
      d.b.length = Math.min(d.b.length, n);
    }
  }
  lieu(R, a, pres) {
    for (let k = 0; k < 60; k++) {
      const z = this.w.def.zones[(R() * 6) | 0],
        q = pres && k < 40 ? pres : [z.x, z.z],
        an = R() * 6.28,
        r = (pres ? 3 : 4) + R() * (pres ? 16 : 30),
        x = q[0] + Math.cos(an) * r,
        y = q[1] + Math.sin(an) * r;
      if (Math.hypot(x, y) > 130) continue;
      const h = this.ht(x, y),
        e = this.eau;
      if (k < 30 && Math.hypot(x - this.w.pond.x, y) > 75) continue;
      if (
        a.eau
          ? h < e - 0.08 && h > e - 0.55
          : h > e + 0.15 &&
            this.vieEn(x, y) > 0.1 &&
            this.w.canal(x, y)[0] > 1 &&
            (a.eau || k >= 50 || this.clairiere(x, y))
      )
        return [x, y];
    }
    return null;
  }
  naitre(id, a, d, R) {
    let p = null;
    const c = d.b[0];
    if (a.eau) {
      for (let k = 0; k < 500 && !p; k++) {
        const q = c && k < 250 ? [c.x, c.z] : [this.w.pond.x, 0],
          an = R() * 6.28,
          r = R() * (c ? 9 : 24) + 1,
          x = q[0] + Math.cos(an) * r,
          z = q[1] + Math.sin(an) * r,
          h = this.ht(x, z);
        if (h < this.eau - 0.06 && h > this.eau - 0.7) p = [x, z];
      }
    }
    if (!p) p = this.lieu(R, a, c ? [c.x, c.z] : null) || [this.w.pond.x + 20 + R() * 8, -14 + R() * 8];
    return {
      x: p[0],
      z: p[1],
      r: R() * 6.28,
      ph: R() * 6,
      s: R(),
      but: null,
      att: R() * 6,
      al: 0,
      e: 0.88 + R() * 0.24,
      an: R() * 6.28,
      ra: 10 + R() * 22,
      hv: R(),
      gr: 0,
      cx: p[0],
      cz: p[1],
    };
  }
  vivre(dt, t, foc) {
    const R = Math.random;
    for (const id in this.dyn) {
      const a = ANIMAUX[id],
        d = this.dyn[id],
        B = d.b,
        o = new Float32Array(B.length * 8);
      B.forEach((b, i) => {
        b.gr = Math.min(1, b.gr + dt / 3);
        let y = 0,
          rot = b.r,
          k = 1,
          ph = b.ph;
        if (a.vol) {
          b.an += ((dt * a.v) / (b.ra + 6)) * (id === 'hirondelle' && i % 2 ? -1 : 1);
          const f = foc || [0, 0];
          b.cx += (f[0] - b.cx) * dt * 0.02;
          b.cz += (f[1] - b.cz) * dt * 0.02;
          const rr = b.ra * (id === 'hirondelle' ? 0.8 + 0.4 * Math.sin(t * 0.5 + i) : 1);
          b.x = b.cx + Math.cos(b.an) * rr;
          b.z = b.cz + Math.sin(b.an) * rr;
          y = lerp(a.vol[0], a.vol[1], b.hv) + Math.sin(t * 0.6 + i * 1.7) * (id === 'hirondelle' ? 2.4 : 1);
          rot = -b.an + (id === 'hirondelle' && i % 2 ? Math.PI : 0);
          k =
            id === 'hirondelle'
              ? Math.sin(t * 1.3 + i * 2) > 0.0
                ? 1
                : 0.12
              : Math.sin(t * 0.35 + i) > 0.35
                ? 1
                : 0.1;
        } else if (a.h) {
          b.an += dt * (a.v * 0.6) * Math.sin(t * 0.7 + b.s * 20);
          b.x += Math.sin(b.an) * dt * a.v;
          b.z += Math.cos(b.an) * dt * a.v;
          const ex = b.cx - b.x,
            ez = b.cz - b.z;
          if (Math.hypot(ex, ez) > 7) b.an += dt * 3 * Math.sign(Math.sin(Math.atan2(ex, ez) - b.an));
          y = a.h * (0.6 + 0.6 * Math.sin(t * 1.1 + b.s * 30) * 0.6 + 0.5);
          rot = b.an;
        } else {
          if (!b.but) {
            b.att -= dt;
            b.al += (0 - b.al) * Math.min(1, dt * 2.5);
            if (b.att < 0) {
              const l = B[0],
                an = R() * 6.28,
                r = a.eau ? 1.5 : 3 + R() * 7,
                q = i && !a.eau ? [l.x + (b.s - 0.5) * 9, l.z + Math.cos(b.s * 20) * 6] : [b.x, b.z],
                x = q[0] + Math.cos(an) * r,
                z = q[1] + Math.sin(an) * r,
                h = this.ht(x, z);
              const ok = a.eau
                ? h < this.eau - 0.05 && h > this.eau - 0.7
                : h > this.eau + 0.12 &&
                  this.vieEn(x, z) > 0.06 &&
                  (this.clairiere(x, z) || R() < 0.15) &&
                  Math.hypot(x, z) < 135 &&
                  Math.abs(h - this.ht(b.x, b.z)) < 2.5;
              if (ok) b.but = [x, z];
              b.att = 2 + R() * 9;
            }
          } else {
            const ex = b.but[0] - b.x,
              ez = b.but[1] - b.z,
              l = Math.hypot(ex, ez);
            if (l < 0.25) {
              b.but = null;
            } else {
              let dr = Math.atan2(ex, ez) - b.r;
              dr = Math.atan2(Math.sin(dr), Math.cos(dr));
              b.r += clamp(dr, -dt * 1.9, dt * 1.9);
              b.al += (1 - b.al) * Math.min(1, dt * 2);
              const v = a.v * b.al * Math.max(0.15, Math.cos(dr));
              b.x += Math.sin(b.r) * v * dt;
              b.z += Math.cos(b.r) * v * dt;
              const pas = d.g.hanche * a.e;
              b.ph += ((dt * v) / Math.max(pas, 0.06)) * 2.3;
            }
          }
          y = 0;
          rot = b.r;
          k = b.al;
          ph = b.ph;
          if (a.saut) y += Math.abs(Math.sin(b.ph * 0.5)) * 0.35 * a.saut * k;
        }
        const g = a.vol ? 0 : a.eau ? this.ht(b.x, b.z) : this.ht(b.x, b.z);
        o.set(
          [
            b.x,
            (a.vol || a.h ? Math.max(g, this.eau, 0) : g) + y,
            b.z,
            rot,
            a.e * b.e * (b.gr * (2 - b.gr)),
            ph,
            b.s,
            k,
          ],
          i * 8,
        );
      });
      this.inst(d.g, o);
    }
  }

  /* ---- image ---- */
  image(o) {
    // {cam,cible,fov,phase,meteo,cad,vent,taille,fleurs,sol,noir,dt,rayonOmbre,partout}
    const gl = this.gl,
      cv = this.cv,
      dt = o.dt || 0;
    this.t += dt;
    const W = Math.max(16, Math.round((o.W || cv.clientWidth || cv.width) * this.q.ech)),
      H = Math.max(16, Math.round((o.H || cv.clientHeight || cv.height) * this.q.ech));
    if (cv.width !== W || cv.height !== H) {
      cv.width = W;
      cv.height = H;
    }
    this.tailles(W, H);
    const F = this.F;
    this.tV += dt;
    if (this.tV > 0.1) {
      this.tV = 0;
      if (this.vivant || this.kg !== this.g.join()) this.majVie(false);
      this.kg = this.g.join();
    }
    const cE = this.niveau();
    this.eau = this.eau === undefined || o.net ? cE : this.eau + (cE - this.eau) * Math.min(1, dt * 0.6);
    const me = o.meteo,
      E = eclairage(o.phase, me.nuages);
    this.soleil = E.soleil;
    this.nuit = E.nuit;
    const as = W / H,
      fov = as < 1 ? o.fov * 1.25 : o.fov;
    const vp = M4.mul(M4.persp(fov, as, 0.35, 3200), M4.look(o.cam, o.cible)),
      dir = V3.norm(V3.sub(o.cible, o.cam));
    this.tri -= dt;
    if (this.tri < 0 || o.net) {
      this.trier(o.cam, V3.norm([dir[0], 0, dir[2]]), o.partout || Math.abs(dir[1]) > 0.6);
      this.tri = 0.45;
    }
    /* noria */
    this.roueA += ((o.cad || 0) / 60) * 6.2832 * dt * 0.16;
    const N = this.noria(),
      nn = [[...N]];
    if (o.pompe >= 3) nn.push([this.w.riv(26) + 7, 0.2, 26, 0.75]);
    if (o.pompe >= 4) nn.push([this.w.riv(-28) + 7, 0.2, -28, 0.75]);
    const ex = 0.92 + 0.09 * (o.pompe || 0),
      ro = [],
      ba = [];
    nn.forEach((p, i) => {
      const s = i ? 0.85 : Math.min(ex, 1.4),
        y = this.ht(p[0], p[2]);
      ro.push(p[0] - 1.2, this.eau + 1.9 * s + 0.35, p[2], p[3], s, -this.roueA / s, 0.5, 0);
      ba.push(p[0] - 1.2, this.eau + 1.9 * s + 0.35, p[2], p[3], s, 0, 0.5, 0);
    });
    this.inst(this.meshes.roue.hi, ro);
    this.inst(this.meshes.bati.hi, ba);
    if (this.onde[3] > 0) {
      this.onde[2] += dt * 15;
      this.onde[3] = Math.max(0, this.onde[3] - dt / 6);
    }
    this.rides.forEach((r, i) => {
      r[2] += dt * 1.6;
      r[3] = Math.max(0, r[3] - dt * 0.35);
      if (r[3] <= 0 && o.cad > 20 && this.eau > -3) {
        r[0] = N[0] - 3.2 + Math.random();
        r[1] = N[2] - 1 + Math.random() * 2;
        r[2] = 0;
        r[3] = 0.8 + Math.random() * 0.4;
      }
    });
    /* ombres : la lumière bouge lentement, inutile de refaire chaque image */
    const foc = [o.cam[0] + dir[0] * 34, 0, o.cam[2] + dir[2] * 34],
      ry = o.rayonOmbre || 72;
    this.ombreT -= dt;
    let SM = this.SM;
    const U0 = {
      uCam: o.cam,
      uTime: this.t,
      uNuit: E.nuit,
      uNuages: me.nuages,
      uPluie: me.pluie,
      uBrume: me.brume,
      uArc: me.arc,
      uLoin: o.loin || 0,
      uSunDir: E.dir,
      uSoleil: E.soleil,
      uLune: E.lune,
      uZen: E.zen,
      uHor: E.hor,
      uGlow: E.glow,
      uSun: E.sun,
      uAmb: E.amb,
      uForce: E.force,
      uVent: o.vent || 0,
    };
    if (this.ombreT < 0 || o.net) {
      this.ombreT = this.q.ombre > 1500 ? 0.1 : 0.25;
      const t = ((2 * ry) / this.q.ombre) * 2,
        cx = Math.round(foc[0] / t) * t,
        cz = Math.round(foc[2] / t) * t;
      const Lv = M4.look([cx + E.dir[0] * 170, 2 + E.dir[1] * 170, cz + E.dir[2] * 170], [cx, 2, cz]);
      SM = this.SM = M4.mul(M4.ortho(ry, ry, 10, 360), Lv);
      gl.bindFramebuffer(gl.FRAMEBUFFER, F.som.f);
      gl.viewport(0, 0, F.som.w, F.som.h);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tex.vide || (this.tex.vide = this.texOmbreVide()));
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.5, 3);
      this.use('ombre', { uSM: SM });
      gl.bindVertexArray(this.sol.v);
      gl.drawElements(gl.TRIANGLES, this.sol.n, gl.UNSIGNED_INT, 0);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      this.objets({ ...U0, uVP: SM, uClip: 0, uSM: SM, uShadow: this.tex.vide }, 'ombre', o);
    }
    const U = {
      ...U0,
      uSM: SM,
      uShadow: F.som.t,
      uH: this.tex.H,
      uVie: this.tex.V,
      uCan: this.tex.K,
      uEau: this.eau,
    };
    const def = this.w.def;
    const terr = {
      ...U,
      uSable: def.sable,
      uSableO: def.ombre,
      uRoche: def.roche,
      uSol: (o.sol || 0) / 6,
      uFleurs: o.fleurs || 0,
      uType: { dunes: 0, canyon: 1, sel: 2, hautes: 3 }[def.type],
      uCanal: [...this.canalAv(), 0],
      uOnde: this.onde,
    };
    const scene = (VP, cam, clip, passe) => {
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
      gl.disable(gl.BLEND);
      this.use('terrain', { ...terr, uCam: cam, uVP: VP, uClip: clip });
      gl.bindVertexArray(this.sol.v);
      gl.drawElements(gl.TRIANGLES, this.sol.n, gl.UNSIGNED_INT, 0);
      this.objets({ ...U, uCam: cam, uVP: VP, uClip: clip }, passe, o);
      if (passe === 'vue' && this.q.herbe) {
        this.use('herbe', { ...U, uVP: VP, uCote: this.q.cote, uBat: o.vent || 0, uFleurs: o.fleurs || 0 });
        gl.bindVertexArray(this.herbe.v);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, this.herbe.n, this.q.herbe);
      }
      gl.depthFunc(gl.LEQUAL);
      this.use('ciel', { ...U, uCam: cam, uIVP: M4.inv(VP) });
      gl.bindVertexArray(this.quad.v);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.depthFunc(gl.LESS);
    };
    const refl = this.q.refl > 0 && this.eau > -3.4;
    if (refl) {
      const y = this.eau,
        c = [o.cam[0], 2 * y - o.cam[1], o.cam[2]],
        t = [o.cible[0], 2 * y - o.cible[1], o.cible[2]];
      const m = M4.mul(
        new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
        M4.mul(M4.persp(fov, as, 0.35, 3200), M4.look(c, t)),
      );
      /* miroir : on regarde depuis sous l'eau, l'image est retournée verticalement par la matrice */
      gl.bindFramebuffer(gl.FRAMEBUFFER, F.refl.f);
      gl.viewport(0, 0, F.refl.w, F.refl.h);
      scene(m, c, 1, 'refl');
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.ms ? F.ms.f : F.res.f);
    gl.viewport(0, 0, W, H);
    scene(vp, o.cam, 0, 'vue');
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    this.use('eau', { ...U, uVP: vp, uRefl: F.refl.t, uReflOn: refl ? 1 : 0, uRide: this.rides.flat() });
    gl.bindVertexArray(
      this.quadE ||
        (this.quadE = this.vao([[0, 2, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1])]], {
          aP: 0,
        })).v
        ? this.quadE.v
        : null,
    );
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.blendFunc(gl.ONE, gl.ONE);
    if (!o.sansPoussiere) {
      this.use('points', { ...U, uVP: vp, uPollen: clamp(0.25 + (o.vent || 0) * 0.8), uH0: H });
      gl.bindVertexArray(this.pts.v);
      gl.drawArrays(gl.POINTS, 0, 1400);
    }
    if (me.pluie > 0.01) {
      this.use('pluie', { ...U, uVP: vp });
      gl.bindVertexArray(this.plu.v);
      gl.drawArrays(gl.LINES, 0, 3000);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    if (F.ms) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, F.ms.f);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, F.res.f);
      gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    }
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.quad.v);
    const fl = (s, d, x, y, se) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, d.f);
      gl.viewport(0, 0, d.w, d.h);
      this.use('flou', { uT: s.t, uD: [x / d.w, y / d.h], uSeuil: se });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    fl(F.res, F.b1, 1, 0, 0.85);
    fl(F.b1, F.b2, 0, 1, 0);
    fl(F.b2, F.c1, 1, 0, 0);
    fl(F.c1, F.c2, 0, 1, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    this.use('final', { uT: F.res.t, uB: F.b2.t, uB2: F.c2.t, uTime: this.t, uNoir: o.noir || 0, uAsp: as });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  texOmbreVide() {
    const gl = this.gl,
      t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH_COMPONENT24,
      1,
      1,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_INT,
      new Uint32Array([0xffffffff]),
    );
    for (const [a, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
      [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
      [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
      [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL],
    ])
      gl.texParameteri(gl.TEXTURE_2D, a, v);
    return t;
  }

  /* vignette d'un animal ou d'une plante pour le carnet */
  vignette(id, connu, S = 220) {
    const gl = this.gl,
      cv = this.cv;
    const an = ANIMAUX[id];
    const k = 'v_' + id;
    const g =
      this.meshes[k]?.hi ||
      (this.meshes[k] = { hi: an ? this.geo(an.m()) : this.geo(PLANTES[id](false)) }).hi;
    this.kT = '';
    cv.width = S;
    cv.height = S;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, S, S);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 1);
    const m = (an ? an.m() : PLANTES[id](false)).v;
    let a = [9, 9, 9],
      b = [-9, -9, -9];
    for (let i = 0; i < m.length; i += 11)
      for (let j = 0; j < 3; j++) {
        a[j] = Math.min(a[j], m[i + j]);
        b[j] = Math.max(b[j], m[i + j]);
      }
    const c = a.map((v, i) => (v + b[i]) / 2),
      r = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2;
    const haut = an?.h || an?.vol ? 1.1 : 0.22,
      D = r * 4.0,
      cam = [c[0] + D * 0.82, c[1] + D * haut * 0.8, c[2] + D * 0.52];
    const vp = M4.mul(M4.persp(0.5, 1, 0.01, 300), M4.look(cam, c));
    const f = connu ? [0.62, 0.76, 0.6] : [0.17, 0.28, 0.25];
    gl.clearColor(...f, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.clearColor(0, 0, 0, 1);
    this.inst(g, [0, 0, 0, 0, 1, 0, 0.5, an?.vol || an?.h ? 0.2 : 0]);
    this.use('objet', {
      uVP: vp,
      uCam: cam,
      uTime: 1.3,
      uNuit: 0,
      uNuages: 0,
      uPluie: 0,
      uBrume: 0,
      uSunDir: V3.norm([0.7, 0.8, 0.5]),
      uSoleil: [0, 1, 0],
      uZen: f,
      uHor: f,
      uGlow: f,
      uSun: connu ? [0.95, 0.88, 0.75] : [0, 0, 0],
      uAmb: connu ? [0.45, 0.48, 0.5] : [0.1, 0.17, 0.17],
      uForce: 1,
      uMode: 1,
      uTeinte: [1, 1, 1],
      uClip: 0,
      uFade: 0,
      uPlat: 1,
      uTaches: an?.taches || 0,
      uHanche: 0,
      uNuque: [0, 0],
      uAllure: 0,
      uBat: 0,
      uRoue: 0,
      uTaille: 1,
      uSM: M4.ortho(1, 1, 0, 1),
      uShadow: this.tex.vide || (this.tex.vide = this.texOmbreVide()),
      uVie: this.tex.V,
    });
    this.dessine(g);
    g.k = 0;
    const q = document.createElement('canvas');
    q.width = q.height = S;
    q.getContext('2d').drawImage(cv, 0, 0);
    return q;
  }
}
