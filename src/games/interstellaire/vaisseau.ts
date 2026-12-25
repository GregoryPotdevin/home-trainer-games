/* Le vaisseau : coques lissées par sections, livrée peinte en texture, modules visibles. Avant = -z. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ModuleId } from './config.ts';
import { clamp, lerp, rng } from './logique.ts';

const TAU = Math.PI * 2;
const OS = '#eadfc9', ROUGE = '#d63d24', NUIT = '#1d2f33';

/* ----- surfaces ----- */
/** Tableau interpolé en douceur (Catmull-Rom) entre ses lignes, t de 0 à 1. */
function lisse(l: number[][], t: number): number[] {
  const x = clamp(t, 0, 1) * (l.length - 1), i = Math.min(l.length - 2, Math.floor(x)), f = x - i, a = l[Math.max(0, i - 1)], b = l[i], c = l[i + 1], d = l[Math.min(l.length - 1, i + 2)];
  return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f));
}
/** Maillage d'une grille de points nu × nv, normales lissées et raccordées sur la couture en v. */
function nappe(nu: number, nv: number, pt: (u: number, v: number) => number[], inverse = false): THREE.BufferGeometry {
  const p: number[] = [], uv: number[] = [], id: number[] = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { p.push(...pt(i / nu, j / nv)); uv.push(i / nu, j / nv); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; if (inverse) id.push(a, a + 1, b, b, a + 1, b + 1); else id.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id); g.computeVertexNormals();
  const n = g.attributes.normal, w = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i <= nu; i++) { const a = i * (nv + 1), b = a + nv; w.fromBufferAttribute(n, a).add(q.fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, w.x, w.y, w.z); n.setXYZ(b, w.x, w.y, w.z); }
  return g;
}
const puis = (x: number, e: number) => Math.sign(x) * Math.pow(Math.abs(x), e);
/** Fuselage : z, demi-largeur, hauteur haute, hauteur basse, axe y, carrure. */
const COQUE = [
  [-3.3, .015, .012, .012, -.12, 2], [-3.12, .1, .075, .07, -.115, 2], [-2.65, .23, .17, .15, -.09, 2.1], [-2.0, .37, .29, .23, -.04, 2.3], [-1.3, .48, .41, .29, 0, 2.5],
  [-.6, .56, .47, .34, 0, 2.7], [.1, .6, .46, .37, 0, 2.9], [.8, .58, .42, .37, 0, 2.9], [1.3, .51, .37, .34, 0, 2.7], [1.62, .44, .33, .31, 0, 2.5],
];
function section(z: number): number[] {
  let i = 0; while (i < COQUE.length - 2 && COQUE[i + 1][0] < z) i++;
  return lisse(COQUE, (i + clamp((z - COQUE[i][0]) / (COQUE[i + 1][0] - COQUE[i][0]), 0, 1)) / (COQUE.length - 1));
}
const pointCoque = (s: number[], v: number, k = 1): number[] => { const a = v * TAU - Math.PI / 2, c = Math.cos(a), h = Math.sin(a), e = 2 / s[5]; return [puis(c, e) * s[1] * k, s[4] + puis(h, e) * (h > 0 ? s[2] : s[3]) * k, s[0]]; };
/** Aile : x, y, z du bord d'attaque, corde, épaisseur, inclinaison. */
function voilure(l: number[][], s: number, nu = 40, nv = 36): THREE.BufferGeometry {
  return nappe(nu, nv, (u, v) => {
    const [x, y, z, c, e, a] = lisse(l, u), t = v * TAU, k = .5 + .5 * Math.cos(t), ep = Math.sin(t) * e * (1.35 * Math.sqrt(Math.max(k, 0)) * (1 - k * .86) + .06), bout = u > .985 ? .25 : 1;
    return [s * (x - Math.sin(a) * ep * bout), y + Math.cos(a) * ep * bout, z + k * c];
  }, s < 0);
}
const tour = (pts: number[][], n = 40) => { const g = new THREE.LatheGeometry(pts.map((a) => new THREE.Vector2(a[0], a[1])), n); g.rotateX(Math.PI / 2); return g; }; // profil (rayon, z)

/* ----- livrée : couleur, relief, rugosité et lumières peints une fois ----- */
interface Peau { map: THREE.CanvasTexture; relief: THREE.CanvasTexture; rug: THREE.CanvasTexture; lum?: THREE.CanvasTexture }
type C2 = CanvasRenderingContext2D;
const toile = (w: number, h: number, fond: string): C2 => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')!; x.fillStyle = fond; x.fillRect(0, 0, w, h); return x; };
const tex = (x: C2, couleur = false) => { const t = new THREE.CanvasTexture(x.canvas); t.anisotropy = 8; if (couleur) t.colorSpace = THREE.SRGBColorSpace; return t; };
/** Tôles : joints creusés, rivets, teinte et brillance propres à chaque panneau. */
function toles(c: C2, r: C2, g: C2, W: number, H: number, cols: number[], rangs: number, graine: string) {
  const al = rng(graine);
  for (let i = 0; i < cols.length - 1; i++) {
    const a = cols[i] * W, b = cols[i + 1] * W, n = Math.max(2, Math.round(rangs * (al() > .5 ? 1 : .5)));
    for (let j = 0; j < n; j++) {
      const y = (j * H) / n, h = H / n, t = al();
      c.fillStyle = t > .5 ? `rgba(255,255,255,${(t - .5) * .16})` : `rgba(40,30,20,${(.5 - t) * .2})`; c.fillRect(a, y, b - a, h);
      g.fillStyle = `rgba(${t > .5 ? '255,255,255' : '0,0,0'},${Math.abs(t - .5) * .4})`; g.fillRect(a, y, b - a, h);
      r.strokeStyle = '#3a3a3a'; r.lineWidth = 2.5; r.strokeRect(a, y, b - a, h); c.strokeStyle = 'rgba(30,24,20,.42)'; c.lineWidth = 1.6; c.strokeRect(a, y, b - a, h);
      r.fillStyle = '#5c5c5c'; for (let k = 8; k < b - a - 4; k += 13) { r.fillRect(a + k, y + 5, 2, 2); r.fillRect(a + k, y + h - 7, 2, 2); }
      if (al() > .84) { const w = (b - a) * .45, q = h * .4; c.fillStyle = 'rgba(35,48,50,.8)'; c.fillRect(a + w * .5, y + h * .3, w, q); r.fillStyle = '#444'; r.fillRect(a + w * .5, y + h * .3, w, q); r.fillStyle = '#999'; for (let k = 2; k < w - 2; k += 6) r.fillRect(a + w * .5 + k, y + h * .3 + 2, 3, q - 4); }
    }
  }
  for (let i = 0; i < 260; i++) { const x = al() * W, y = al() * H, l = 12 + al() * 70; const q = c.createLinearGradient(x, 0, x + l, 0); q.addColorStop(0, `rgba(60,42,30,${.05 + al() * .12})`); q.addColorStop(1, 'rgba(60,42,30,0)'); c.fillStyle = q; c.fillRect(x, y, l, 1 + al() * 3); }
}
let _peaux: { coque: Peau; aile: Peau; nacelle: Peau; verriere: Peau } | null = null;
function peaux() {
  if (_peaux) return _peaux;
  // fuselage : x = nez → queue, y = tour complet depuis le dessous ; les flancs sont à 1/4 et 3/4
  const W = 1024, H = 1024, c = toile(W, H, OS), r = toile(W, H, '#808080'), g = toile(W, H, '#8a8a8a'), l = toile(W, H, '#000');
  const X = (z: number) => { let i = 0; while (i < COQUE.length - 2 && COQUE[i + 1][0] < z) i++; return ((i + (z - COQUE[i][0]) / (COQUE[i + 1][0] - COQUE[i][0])) / (COQUE.length - 1)) * W; };
  c.fillStyle = ROUGE; c.fillRect(0, 0, X(-2.45), H); c.fillStyle = NUIT; c.fillRect(X(-2.42), 0, 7, H); c.fillRect(0, 0, X(-3.1), H);
  // ventre sombre et bande rouge qui file du nez vers la dérive
  c.fillStyle = NUIT; c.fillRect(X(-2.4), 0, W, H * .13); c.fillRect(X(-2.4), H * .87, W, H * .13);
  for (const f of [1, -1]) {
    c.save(); if (f < 0) { c.translate(0, H); c.scale(1, -1); }
    c.fillStyle = ROUGE; c.beginPath(); c.moveTo(X(-2.45), H * .2); c.lineTo(X(-.4), H * .205); c.lineTo(X(1), H * .32); c.lineTo(X(1.6), H * .42); c.lineTo(X(1.6), H * .34); c.lineTo(X(1), H * .25); c.lineTo(X(-.3), H * .168); c.lineTo(X(-2.45), H * .165); c.fill();
    c.fillStyle = '#e8a640'; c.fillRect(X(-2.35), H * .15, X(.2) - X(-2.35), 5); c.restore();
  }
  c.fillStyle = '#3a5054'; c.fillRect(X(1.32), 0, X(1.42) - X(1.32), H); c.fillStyle = NUIT; c.fillRect(X(1.48), 0, W, H);
  toles(c, r, g, W, H, [X(-3.1), X(-2.42), X(-1.95), X(-1.5), X(-1), X(-.55), X(-.1), X(.35), X(.8), X(1.1), X(1.32), 1024].map((x) => x / W), 14, 'coque');
  // hublots, feux de coque, immatriculation. La toile est retournée verticalement par la texture.
  for (const y of [H * .725, H * .275]) for (let i = 0; i < 9; i++) if (i !== 4) { const x = X(-2.05 + i * .145); c.fillStyle = '#0d1a1c'; c.beginPath(); c.roundRect(x - 2, y - 11, 19, 22, 6); c.fill(); l.fillStyle = i % 4 === 1 ? '#8fd8d0' : '#ffc777'; l.beginPath(); l.roundRect(x + 1, y - 8, 13, 16, 4); l.fill(); r.fillStyle = '#303030'; r.fillRect(x - 2, y - 11, 19, 22); }
  l.fillStyle = '#ff6a3a'; for (const y of [H * .145, H * .855]) l.fillRect(X(-.2), y - 2, X(1.1) - X(-.2), 4);
  const texte = (sx: number, sy: number, y: number) => { c.save(); c.translate(X(.72), y); c.scale(sx, sy); c.fillStyle = OS; c.fillRect(-92, -27, 184, 54); c.fillStyle = NUIT; c.font = '800 44px Saira, "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('LC-01', 0, 0); c.restore(); };
  texte(-1, 1, H * .66); texte(1, -1, H * .34);
  const coque: Peau = { map: tex(c, true), relief: tex(r), rug: tex(g), lum: tex(l, true) };
  // ailes : x = emplanture → saumon, y = tour du profil ; intrados et extrados se répondent
  const w2 = 1024, h2 = 512, a = toile(w2, h2, OS), ar = toile(w2, h2, '#808080'), ag = toile(w2, h2, '#8a8a8a');
  toles(a, ar, ag, w2, h2, [0, .14, .27, .4, .52, .64, .76, .88, 1], 8, 'aile');
  a.fillStyle = ROUGE; a.fillRect(w2 * .7, 0, w2 * .3, h2); a.fillStyle = OS; a.fillRect(w2 * .735, 0, 9, h2); a.fillStyle = NUIT; a.fillRect(w2 * .94, 0, w2, h2);
  for (const y of [.5]) { a.fillStyle = '#46595b'; a.fillRect(0, h2 * (y - .075), w2, h2 * .15); } // bord d'attaque
  for (const y of [.13, .87]) { a.fillStyle = 'rgba(24,36,38,.85)'; a.fillRect(w2 * .3, h2 * y - 1.5, w2 * .36, 3); ar.fillStyle = '#202020'; ar.fillRect(w2 * .3, h2 * y - 3, w2 * .36, 6); a.fillStyle = 'rgba(214,61,36,.9)'; for (let i = 0; i < 7; i++) a.fillRect(w2 * (.32 + i * .05), h2 * (y > .5 ? y + .02 : y - .035), 16, 7); }
  const aile: Peau = { map: tex(a, true), relief: tex(ar), rug: tex(ag) };
  // nacelles : x = tour, y = longueur
  const n = toile(512, 512, OS), nr = toile(512, 512, '#808080'), ng = toile(512, 512, '#8a8a8a');
  n.save(); n.translate(0, 512); n.rotate(-Math.PI / 2); n.restore();
  for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) { const t = ((i * 7 + j * 5) % 9) / 9; n.fillStyle = `rgba(50,38,28,${t * .13})`; n.fillRect(i * 64, j * 128, 64, 128); ng.fillStyle = `rgba(0,0,0,${t * .3})`; ng.fillRect(i * 64, j * 128, 64, 128); nr.strokeStyle = '#3a3a3a'; nr.lineWidth = 3; nr.strokeRect(i * 64, j * 128, 64, 128); n.strokeStyle = 'rgba(30,24,20,.45)'; n.lineWidth = 2; n.strokeRect(i * 64, j * 128, 64, 128); }
  n.fillStyle = ROUGE; n.fillRect(0, 512 - 118, 512, 118); n.fillStyle = '#e8a640'; n.fillRect(0, 512 - 128, 512, 8); n.fillStyle = NUIT; n.fillRect(0, 0, 512, 70);
  const nacelle: Peau = { map: tex(n, true), relief: tex(nr), rug: tex(ng) };
  // verrière : montants clairs sur verre sombre, lueur du poste de pilotage
  const v = toile(512, 256, '#0a2226'), vr = toile(512, 256, '#808080'), vg = toile(512, 256, '#0c0c0c'), vl = toile(512, 256, '#071f20');
  const q = vl.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, '#0c3a3a'); q.addColorStop(1, '#6b3a1c'); vl.fillStyle = q; vl.fillRect(0, 0, 512, 256);
  for (const [m, f, e] of [[v, OS, 9], [vr, '#c8c8c8', 9], [vg, '#909090', 9], [vl, '#000', 11]] as [C2, string, number][]) { m.fillStyle = f; for (const x of [96, 176, 256, 336]) m.fillRect(x - e / 2, 0, e, 256); for (const y of [92, 164]) m.fillRect(0, y - e / 2, 512, e * .8); }
  const verriere: Peau = { map: tex(v, true), relief: tex(vr), rug: tex(vg), lum: tex(vl, true) };
  return (_peaux = { coque, aile, nacelle, verriere });
}

export function construireVaisseau(mod: Record<ModuleId, number>, env: THREE.Texture | null, halo: THREE.Texture): THREE.Group {
  const V = new THREE.Group(), P = peaux();
  const M = (c: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .45, metalness: .25, envMap: env, envMapIntensity: 1, ...o });
  const peint = (p: Peau, o: THREE.MeshStandardMaterialParameters = {}) => M('#ffffff', { map: p.map, bumpMap: p.relief, bumpScale: 1.6, roughnessMap: p.rug, roughness: .82, metalness: .22, ...(p.lum ? { emissiveMap: p.lum, emissive: '#ffffff', emissiveIntensity: 1.5 } : {}), ...o });
  const coque = peint(P.coque), aile = peint(P.aile), nacelle = peint(P.nacelle), verre = peint(P.verriere, { roughness: 1, metalness: .6, emissiveIntensity: .55, envMapIntensity: 1.7, bumpScale: 2 });
  const nuit = M(NUIT, { roughness: .5, metalness: .55 }), acier = M('#98a5a3', { metalness: .95, roughness: .28 }), brule = M('#59493f', { metalness: .95, roughness: .36, side: THREE.DoubleSide }), cuivre = M('#c98352', { metalness: 1, roughness: .25 }), rouge = M(ROUGE, { roughness: .38 }), os = M(OS, { roughness: .42 });
  const braise = new THREE.MeshBasicMaterial({ color: '#ffb070' }), menthe = M('#1c5f59', { emissive: '#62e6d4', emissiveIntensity: 1.5 });
  const fixe: THREE.Mesh[] = [];
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, par: THREE.Object3D = V) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); par.add(o); if (par === V) fixe.push(o); return o; };

  add(nappe(110, 72, (u, v) => pointCoque(lisse(COQUE, u), v), true), coque);
  // verrière en goutte, posée dans un cadre
  const goutte = (k: number) => { const g = new THREE.SphereGeometry(1, 48, 28); g.rotateZ(Math.PI / 2); g.rotateY(Math.PI / 2); g.scale(.3 * k, .3 * k, .82 * k); return g; };
  add(goutte(1), verre, 0, .25, -1.36, -.1);
  const joint = add(new THREE.TorusGeometry(1, .035, 10, 64), nuit, 0, .285, -1.36, Math.PI / 2 - .1); joint.scale.set(.305, .81, .9);
  // arête dorsale et prises d'air
  add(nappe(40, 28, (u, v) => { const e = Math.sin(Math.PI * Math.pow(u, .8)), a = v * TAU; return [Math.cos(a) * .17 * e, .36 + Math.sin(a) * .19 * e, lerp(-.75, 1.55, u)]; }, true), os);
  for (const s of [-1, 1]) {
    add(nappe(36, 28, (u, v) => { const k = u < .06 ? .82 + u * 3 : 1 - Math.pow(u, 3) * .75, a = v * TAU - Math.PI / 2; return [s * .5 + puis(Math.cos(a), .75) * .2 * k, .02 + puis(Math.sin(a), .75) * .22 * k, lerp(-.72, .95, u)]; }, true), rouge);
    const b = add(new THREE.CircleGeometry(1, 32), nuit, s * .5, .02, -.722, 0, Math.PI, 0); b.scale.set(.155, .175, 1);
    for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(.3, .012, .03), acier, s * .5, -.06 + i * .08, -.73);
    // voilure d'une seule pièce, relevée en bout d'aile
    add(voilure([[.28, -.06, -1.35, 2.75, .3, 0], [.62, -.08, -.62, 1.95, .2, 0], [1.1, -.12, .02, 1.32, .125, 0], [1.75, -.17, .42, 1.0, .085, .02], [2.2, -.17, .66, .84, .065, .25], [2.44, -.04, .86, .66, .055, .95], [2.54, .24, 1.08, .48, .045, 1.32], [2.6, .6, 1.34, .28, .03, 1.4]], s, 64, 40), aile);
    add(new THREE.CapsuleGeometry(.022, .16, 6, 12), M('#111111', { emissive: s > 0 ? '#5dff9a' : '#ff3b3b', emissiveIntensity: 2.4 }), s * 2.46, -.03, .92, Math.PI / 2);
    const feu = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: s > 0 ? '#46e58a' : '#ff4a3a', transparent: true, opacity: .75, depthWrite: false, blending: THREE.AdditiveBlending })); feu.position.set(s * 2.48, -.03, .94); feu.scale.setScalar(.34); V.add(feu);
    // propulseurs d'orientation et tuyauterie
    for (const z of [-2.15, 1.02]) { const c = section(z); add(new THREE.CylinderGeometry(.03, .045, .07, 16), acier, s * (c[1] * .93), .1, z, 0, 0, -s * Math.PI / 2); }
    const w = (z: number, dx: number, y: number) => new THREE.Vector3(s * (section(z)[1] + dx), y, z);
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([w(.5, .02, -.24), w(.8, .05, -.27), w(1.1, .06, -.25), w(1.5, .02, -.18)]), 24, .03, 10), cuivre);
  }
  // dérive
  add(voilure([[0, .3, .02, 1.55, .13, Math.PI / 2], [0, .52, .36, 1.25, .1, Math.PI / 2], [0, .9, .78, .92, .07, Math.PI / 2], [0, 1.28, 1.12, .68, .05, Math.PI / 2], [0, 1.42, 1.26, .52, .035, Math.PI / 2]], 1, 36, 36), aile);
  add(new THREE.SphereGeometry(.03, 14, 10), M('#221010', { emissive: '#ff5a3c', emissiveIntensity: 2.2 }), 0, 1.43, 1.74);
  // couronne arrière
  add(tour([[.3, 1.5], [.47, 1.5], [.5, 1.54], [.5, 1.66], [.47, 1.71], [.4, 1.72], [.36, 1.68], [.33, 1.55]], 56), nuit); add(new THREE.TorusGeometry(.505, .014, 10, 64), acier, 0, 0, 1.6); add(new THREE.TorusGeometry(.405, .02, 10, 56), rouge, 0, 0, 1.725);

  // moteurs : le réacteur en ajoute
  const mot = [[[0, 0, 1.12]], [[-.98, -.12, .85], [.98, -.12, .85]], [[-1.52, -.16, .7], [1.52, -.16, .7]], [[-.46, .6, .66], [.46, .6, .66]], [[0, -.58, .9]]], flammes: (THREE.Mesh | THREE.Sprite)[] = [];
  mot.slice(0, mod.reacteur + 1).flat().forEach(([x, y, k], n) => {
    const z = n ? 1.12 : 1.6, R = .27 * k;
    if (n) {
      add(tour([[R * .72, -1.22], [R * .86, -1.27], [R * .98, -1.2], [R * 1.08, -.95], [R * 1.13, -.55], [R * 1.1, -.12], [R * .98, .14], [R * .84, .2]], 48), nacelle, x, y, z);
      add(tour([[.004, -1.42], [R * .16, -1.34], [R * .34, -1.12], [R * .4, -.95]], 32), acier, x, y, z); add(tour([[R * .3, -1.1], [R * .78, -1.12]], 40), nuit, x, y, z);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; add(new THREE.BoxGeometry(R * .05, R * .42, .05), acier, x + Math.cos(a) * R * .55, y + Math.sin(a) * R * .55, z - 1.16, 0, .5, a - Math.PI / 2); }
      add(new THREE.TorusGeometry(R * 1.07, .014, 8, 48), acier, x, y, z - .32);
    }
    // tuyère : pétales, col, gorge incandescente
    add(tour([[R * .8, .1], [R * .84, .22], [R * 1.02, .4], [R * 1.2, .66], [R * 1.17, .67], [R * .97, .42], [R * .74, .2]], 48), brule, x, y, z);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; add(new THREE.BoxGeometry(R * .09, .018, .44), acier, x + Math.cos(a) * R * 1.05, y + Math.sin(a) * R * 1.05, z + .44, 0, 0, a - Math.PI / 2).rotation.set(0, 0, a - Math.PI / 2); }
    add(new THREE.TorusGeometry(R * 1.19, .016, 8, 48), cuivre, x, y, z + .66); add(new THREE.CircleGeometry(R * .74, 32), braise, x, y, z + .24);
    const f = new THREE.Mesh(new THREE.ConeGeometry(.29 * k, 1, 24, 8, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uP: { value: .5 }, uT: { value: n }, uC: { value: new THREE.Color(1, .36, .14) } }, vertexShader: `varying float y;void main(){y=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying float y;uniform float uP,uT;uniform vec3 uC;void main(){float d=y+.07*sin(uT*40.+y*24.);float a=pow(1.-clamp(y,0.,1.),1.6);vec3 c=mix(vec3(1.,.95,.82),uC,smoothstep(.0,.55,d));gl_FragColor=vec4(c*a*(.35+uP*1.1),a);}` }));
    f.position.set(x, y, z + .5); f.rotation.x = Math.PI / 2; f.geometry.translate(0, .5, 0); f.userData.k = k; V.add(f); flammes.push(f);
    const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: '#ff7a3a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); h.position.set(x, y, z + .75); h.userData.k = k; V.add(h); flammes.push(h);
  });

  // bouclier : couronnes émettrices qui épousent la coque
  for (let i = 0; i < mod.bouclier; i++) {
    const z = -.98 + i * .36, s = section(z), anneau = (k: number, r: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 48 }, (_, j) => new THREE.Vector3(...(pointCoque(s, j / 48, k) as [number, number, number]))), true), 96, r, 10, true);
    add(anneau(1.03, .055), nuit); add(anneau(1.12, .02), menthe);
  }
  // scanner : parabole orientable, puis perches de nez
  if (mod.scanner) {
    const g = new THREE.Group(); g.position.set(0, .52, .0); V.add(g);
    add(new THREE.CylinderGeometry(.03, .06, .34, 20), acier, 0, .12, 0, 0, 0, 0, g); add(new THREE.SphereGeometry(.055, 20, 14), nuit, 0, .3, 0, 0, 0, 0, g);
    const d = new THREE.Group(); d.position.set(0, .32, 0); d.rotation.x = -.55; g.add(d);
    const bol = Array.from({ length: 12 }, (_, i) => [Math.max(.003, i * .029), -.02 - Math.pow(i / 11, 2) * .14]); add(tour(bol, 48), M(OS, { side: THREE.DoubleSide, roughness: .35 }), 0, 0, 0, 0, 0, 0, d);
    add(new THREE.TorusGeometry(.319, .012, 10, 48), rouge, 0, 0, -.16, 0, 0, 0, d); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; const t = new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(Math.cos(a) * .26, Math.sin(a) * .26, -.12), new THREE.Vector3(0, 0, -.36)), 1, .008, 6); add(t, acier, 0, 0, 0, 0, 0, 0, d); }
    add(new THREE.SphereGeometry(.035, 16, 12), M('#401008', { emissive: '#ff6a4a', emissiveIntensity: 2 }), 0, 0, -.37, 0, 0, 0, d); V.userData.parabole = g;
  }
  for (let i = 1; i < mod.scanner; i++) for (const s of [-1, 1]) { const z = -2.25 + i * .22; add(new THREE.CylinderGeometry(.006, .016, 1.15, 10), acier, s * (.24 + i * .06), .02, z - .5, -Math.PI / 2, 0, s * -.12); add(new THREE.SphereGeometry(.02, 10, 8), menthe, s * (.31 + i * .06), .02, z - 1.07); }
  // soute : conteneurs carénés sous les ailes
  for (let i = 0; i < mod.soute; i++) for (const s of [-1, 1]) { const x = s * (.56 + i * .33), z = .3 + i * .1; add(new RoundedBoxGeometry(.27, .27, .92, 5, .07), M(['#d99a3e', '#4f8a83', '#c8553d'][i], { roughness: .5 }), x, -.42, z); for (const d of [-.28, 0, .28]) add(new RoundedBoxGeometry(.295, .295, .05, 3, .02), nuit, x, -.42, z + d); add(new THREE.CylinderGeometry(.02, .02, .2, 10), acier, x, -.24, z); }
  // labo : serres vitrées
  for (let i = 0; i < mod.labo; i++) {
    const s = i ? 1 : -1, z = .42; add(new THREE.TorusGeometry(.225, .028, 10, 40), os, s * .3, .37, z, Math.PI / 2, 0, 0); const al = rng('serre' + i);
    for (let j = 0; j < 16; j++) { const a = al() * TAU, d = al() * .14; const f = add(new THREE.SphereGeometry(.03 + al() * .045, 10, 8), j % 3 ? nuitVert(al()) : M('#d9774a', { emissive: '#8c3a1c', emissiveIntensity: .4 }), s * .3 + Math.cos(a) * d, .4 + al() * .1, z + Math.sin(a) * d); f.scale.y = 1.3; }
    const dome = new THREE.Mesh(new THREE.SphereGeometry(.22, 36, 18, 0, TAU, 0, Math.PI / 2), M('#c9f2e4', { transparent: true, opacity: .26, roughness: .04, metalness: 0, envMapIntensity: 2.2, depthWrite: false })); dome.position.set(s * .3, .38, z); V.add(dome);
  }
  // regroupe les pièces fixes par matériau : une vingtaine d'appels de dessin au lieu de plusieurs centaines
  const lots = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const o of fixe) { o.updateMatrix(); const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); g.applyMatrix4(o.matrix); const m = o.material as THREE.Material; if (!lots.has(m)) lots.set(m, []); lots.get(m)!.push(g); V.remove(o); }
  for (const [m, l] of lots) { const o = new THREE.Mesh(mergeGeometries(l), m); o.castShadow = o.receiveShadow = !(m instanceof THREE.MeshBasicMaterial); V.add(o); l.forEach((g) => g.dispose()); }
  V.userData.flammes = flammes; return V;
  function nuitVert(t: number) { return t > .5 ? verts[0] : verts[1]; }
}
const verts = [new THREE.MeshStandardMaterial({ color: '#5f9a4a', emissive: '#2c5220', emissiveIntensity: .5, roughness: .8 }), new THREE.MeshStandardMaterial({ color: '#8fb552', emissive: '#3d5a1c', emissiveIntensity: .5, roughness: .8 })];
