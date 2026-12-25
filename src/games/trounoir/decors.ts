import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { alea } from './constantes';
import { a, assembler, astre, boite, boule, cone, cyl, fbm, toit, type G } from './formes';
import { GLSL_SOL, mareiser, matiereObjets, matierePoints, nuage, type UniformesMaree } from './matiere';

/** Un décor par échelle : sol, éléments qui défilent, ciel, lumières. */
export interface Ambiance {
  ciel: THREE.Color;
  sol: THREE.Color;
  hemi: number;
  soleil: THREE.Color;
  soleilForce: number;
  soleilDir: THREE.Vector3;
  brume: THREE.Color;
  brumePres: number;
  brumeLoin: number;
  /** Hauteur du trou noir au-dessus du sol, en plus de son rayon. */
  hauteur: number;
  /** Vitesse de défilement. */
  vitesse: number;
  /** Lumière que le disque projette alentour. */
  lueur: number;
}

export interface Decor {
  groupe: THREE.Group;
  ciel: THREE.WebGLRenderTarget;
  ambiance: Ambiance;
  maj: (dt: number, temps: number, defile: number) => void;
  dispose: () => void;
}

const BOUCLE = 84;
const C = (h: number) => new THREE.Color(h);

// ---------------------------------------------------------------------------
// Ciels : calculés une seule fois dans une texture panoramique.
// ---------------------------------------------------------------------------
interface Ciel {
  haut: number; milieu: number; bas: number;
  nuages?: number; nuageCouleur?: number;
  nebuleuse?: [number, number, number]; nebForce?: number;
  astre?: { couleur: number; az: number; el: number; taille: number; force: number };
  etoiles?: number;
}

const CIEL = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 uHaut, uMilieu, uBas, uNuageC, uNa, uNb, uNc, uAstreC, uAstreD;
uniform float uNuages, uNeb, uAstreT, uAstreF, uEtoiles;
float h(vec3 p){ p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
float n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb(vec3 p){ float s = 0.0, k = 0.5; for (int i = 0; i < 6; i++) { s += k * n(p); p = p * 2.03 + 1.7; k *= 0.5; } return s; }
void main(){
  float az = (vUv.x - 0.5) * 6.2831853, el = (vUv.y - 0.5) * 3.1415927;
  vec3 d = vec3(cos(el) * sin(az), sin(el), -cos(el) * cos(az));
  vec3 c = d.y > 0.0 ? mix(uMilieu, uHaut, pow(clamp(d.y * 1.5, 0.0, 1.0), 0.65)) : mix(uMilieu, uBas, clamp(-d.y * 5.0, 0.0, 1.0));
  float ga = max(0.0, dot(d, uAstreD));
  c += uAstreC * uAstreF * (pow(ga, 6.0) * 0.25 + pow(ga, 60.0) * 0.5 + smoothstep(cos(uAstreT), cos(uAstreT * 0.85), ga) * 3.0);
  if (uNuages > 0.0 && d.y > 0.0) {
    vec3 q = vec3(d.xz / (d.y + 0.16), 0.0) * 0.75;
    float w = smoothstep(0.62 - uNuages * 0.25, 0.85, fb(q + 3.0) + 0.12);
    float om = fb(q * 1.7 + 9.0);
    c = mix(c, uNuageC * (0.72 + 0.5 * om), w * smoothstep(0.0, 0.16, d.y) * 0.9);
  }
  if (uNeb > 0.0) {
    float f1 = fb(d * 2.1 + 4.0 + fb(d * 3.0) * 1.2);
    float f2 = fb(d * 3.4 + 17.0 + f1);
    float m = smoothstep(0.46, 0.86, f1);
    vec3 nb = mix(uNa, uNb, smoothstep(0.35, 0.65, f2)) * m;
    nb += uNc * smoothstep(0.6, 0.85, f1 * f2 * 2.4) * 0.35;
    float dt1 = smoothstep(0.28, 0.72, fb(d * 7.0 + 30.0 + f2)); nb *= 0.12 + 1.5 * dt1 * dt1;
    c += nb * uNeb;
  }
  if (uEtoiles > 0.0) {
    vec3 g = d * 190.0; float e = h(floor(g));
    vec3 fr = fract(g) - 0.5;
    c += vec3(0.9, 0.95, 1.0) * step(1.0 - 0.006 * uEtoiles, e) * smoothstep(0.42, 0.0, length(fr)) * (0.3 + fract(e * 991.0)) * smoothstep(-0.05, 0.2, d.y + uNeb);
  }
  gl_FragColor = vec4(sqrt(clamp(c / 4.0, 0.0, 1.0)), 1.0);
}`;

function direction(az: number, el: number): THREE.Vector3 {
  return new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az));
}

function cuire(renderer: THREE.WebGLRenderer, frag: string, uniforms: Record<string, THREE.IUniform>, l: number, h: number): THREE.WebGLRenderTarget {
  const rt = new THREE.WebGLRenderTarget(l, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping });
  const mat = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const q = new FullScreenQuad(mat);
  const avant = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  q.render(renderer);
  renderer.setRenderTarget(avant);
  q.dispose();
  mat.dispose();
  return rt;
}

function peindreCiel(renderer: THREE.WebGLRenderer, c: Ciel): THREE.WebGLRenderTarget {
  const nb = c.nebuleuse ?? [0, 0, 0];
  const v = (x: THREE.Color | THREE.Vector3 | number) => ({ value: x });
  return cuire(renderer, CIEL, {
    uHaut: v(C(c.haut)), uMilieu: v(C(c.milieu)), uBas: v(C(c.bas)),
    uNuages: v(c.nuages ?? 0), uNuageC: v(C(c.nuageCouleur ?? 0xffffff)),
    uNa: v(C(nb[0])), uNb: v(C(nb[1])), uNc: v(C(nb[2])), uNeb: v(c.nebForce ?? 0),
    uAstreC: v(C(c.astre?.couleur ?? 0)), uAstreD: v(direction(c.astre?.az ?? 0, c.astre?.el ?? 0)),
    uAstreT: v(c.astre?.taille ?? 0.02), uAstreF: v(c.astre?.force ?? 0), uEtoiles: v(c.etoiles ?? 0),
  }, 2048, 1024);
}

/** Dôme céleste unique, capable de fondre un ciel dans l'autre. */
export function creerDome(): { mesh: THREE.Mesh; regler: (a: THREE.Texture, b: THREE.Texture, t: number) => void; tourner: (r: number) => void; dispose: () => void } {
  const u = { tA: { value: null as THREE.Texture | null }, tB: { value: null as THREE.Texture | null }, uT: { value: 0 }, uRot: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: u,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */ `varying vec3 vD; uniform sampler2D tA, tB; uniform float uT, uRot;
      vec3 l(sampler2D t, vec3 d){ float az = atan(d.x, -d.z) + uRot; vec2 uv = vec2(az / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.1415927 + 0.5);
        vec3 c = texture2D(t, uv, -8.0).rgb; return c * c * 4.0; }
      void main(){ vec3 d = normalize(vD); vec3 c = l(tA, d); if (uT > 0.001) c = mix(c, l(tB, d), uT); gl_FragColor = vec4(c, 1.0); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  return {
    mesh,
    regler: (x, y, t) => { u.tA.value = x; u.tB.value = y; u.uT.value = t; },
    tourner: (r) => { u.uRot.value = r; },
    dispose: () => { mesh.geometry.dispose(); mat.dispose(); },
  };
}

// ---------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------
interface Atelier {
  groupe: THREE.Group;
  u: UniformesMaree;
  hasard: () => number;
  poubelle: Array<{ dispose: () => void }>;
}

interface Semis {
  n: number;
  /** Distance latérale minimale et maximale. */
  min: number; max: number;
  y?: [number, number];
  s: [number, number];
  tourne?: boolean;
  teintes?: number[];
  boucle?: number;
  placer?: (i: number, p: THREE.Vector3) => void;
}

function semer(at: Atelier, geo: G, mat: THREE.Material, o: Semis): THREE.InstancedMesh {
  const L = o.boucle ?? BOUCLE;
  const m = new THREE.InstancedMesh(geo, mat, o.n);
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3();
  const M = new THREE.Matrix4();
  const h = at.hasard;
  for (let i = 0; i < o.n; i++) {
    const cote = h() < 0.5 ? -1 : 1;
    p.set(cote * (o.min + (o.max - o.min) * Math.pow(h(), 1.3)), o.y ? o.y[0] + (o.y[1] - o.y[0]) * h() : 0, h() * L);
    o.placer?.(i, p);
    const k = o.s[0] + (o.s[1] - o.s[0]) * h();
    e.set(0, o.tourne === false ? (p.x > 0 ? -Math.PI / 2 : Math.PI / 2) : h() * Math.PI * 2, 0);
    m.setMatrixAt(i, M.compose(p, q.setFromEuler(e), s.setScalar(k)));
    if (o.teintes) m.setColorAt(i, C(o.teintes[Math.floor(h() * o.teintes.length)]));
  }
  m.frustumCulled = false;
  at.groupe.add(m);
  at.poubelle.push(geo, m);
  return m;
}

function toile(l: number, h: number, dessin: (g: CanvasRenderingContext2D, l: number, h: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = l;
  c.height = h;
  dessin(c.getContext('2d')!, l, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Plan qui défile ; `tuile` = taille d'une répétition de la texture en unités. */
function sol(at: Atelier, tex: THREE.Texture, largeur: number, tuileX: number, tuileZ: number, y: number, emissive?: THREE.Texture): (defile: number) => void {
  const lz = 200;
  const geo = new THREE.PlaneGeometry(largeur, lz, Math.min(90, Math.ceil(largeur / 1.6)), 125).rotateX(-Math.PI / 2).translate(0, 0, -60);
  const mat = mareiser(new THREE.MeshLambertMaterial({ map: tex }), at.u, { sol: true, force: 0.4 });
  if (emissive) {
    mat.emissiveMap = emissive;
    mat.emissive.set(0xffffff);
  }
  const m = new THREE.Mesh(geo, mat);
  m.position.y = y;
  m.frustumCulled = false;
  at.groupe.add(m);
  at.poubelle.push(geo, mat, tex);
  if (emissive) at.poubelle.push(emissive);
  tex.repeat.set(largeur / tuileX, lz / tuileZ);
  emissive?.repeat.copy(tex.repeat);
  return (d) => {
    tex.offset.y = (d / tuileZ) % 1;
    if (emissive) emissive.offset.y = tex.offset.y;
  };
}

const nouvelAtelier = (u: UniformesMaree, graine: number): Atelier => ({ groupe: new THREE.Group(), u, hasard: alea(graine), poubelle: [] });

const finir = (at: Atelier, ciel: THREE.WebGLRenderTarget, ambiance: Ambiance, maj: Decor['maj']): Decor => ({
  groupe: at.groupe, ciel, ambiance, maj,
  dispose: () => {
    ciel.dispose();
    for (const p of at.poubelle) p.dispose();
    at.groupe.removeFromParent();
  },
});

const instances = (at: Atelier, vent = 0, avalable = true, boucle = BOUCLE) => {
  const m = matiereObjets(at.u, { boucle, avalable, vent });
  at.poubelle.push(m);
  return m;
};

// ---------------------------------------------------------------------------
// 0. Jardin
// ---------------------------------------------------------------------------
function jardin(r: THREE.WebGLRenderer, u: UniformesMaree): Decor {
  const at = nouvelAtelier(u, 11);
  const h = at.hasard;
  const herbe = toile(512, 512, (g, l, H) => {
    g.fillStyle = '#5b9a3a';
    g.fillRect(0, 0, l, H);
    for (let i = 0; i < 9000; i++) {
      const x = h() * l, y = h() * H, t = 6 + h() * 16;
      g.strokeStyle = `hsla(${88 + h() * 32},${45 + h() * 25}%,${22 + h() * 30}%,.5)`;
      g.lineWidth = 1 + h() * 1.8;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (h() - 0.5) * 9, y - t); g.stroke();
    }
  });
  const defiler = sol(at, herbe, 200, 7, 7, 0);
  const vent = instances(at, 0.045);
  const fixe = instances(at);
  // Brins d'herbe géants : on est à l'échelle d'un caillou.
  const touffe = (c1: number, c2: number) => assembler(Array.from({ length: 6 }, (_, i) => a(cone(0.075, 0.75 + (i % 3) * 0.3, i % 2 ? c1 : c2, 4), Math.cos(i * 1.9) * 0.16, 0, Math.sin(i * 1.9) * 0.16, Math.sin(i * 1.9) * 0.3, 0, -Math.cos(i * 1.9) * 0.3)));
  semer(at, touffe(0x5fae3c, 0x4a9432), vent, { n: 520, min: 1.2, max: 40, s: [0.5, 1.15] });
  semer(at, touffe(0x86c94e, 0x6cb441), vent, { n: 260, min: 0.8, max: 30, s: [0.35, 0.8] });
  const fleur = (petale: number, coeur: number) => assembler([a(cyl(0.03, 0.035, 1, 0x4f9a3e, 5)), a(boule(0.13, coeur, 1), 0, 1.03, 0, 0, 0, 0, 1, 0.6, 1), ...Array.from({ length: 9 }, (_, i) => a(boule(0.13, petale, 0), Math.cos(i * 0.7) * 0.24, 1.01, Math.sin(i * 0.7) * 0.24, 0, -i * 0.7, 0, 1.2, 0.25, 0.6)), a(boule(0.14, 0x5fae3c, 0), 0.15, 0.4, 0, 0, 0, 0.6, 1.5, 0.25, 0.6)]);
  semer(at, fleur(0xffffff, 0xffc928), vent, { n: 64, min: 2.4, max: 26, s: [0.9, 1.8] });
  semer(at, fleur(0xff7fae, 0xffe070), vent, { n: 34, min: 3.5, max: 26, s: [1, 2.1] });
  semer(at, fleur(0xe2362f, 0x2b1a1a), vent, { n: 30, min: 4, max: 30, s: [1.1, 2.3] });
  const dalle = assembler([cyl(1.15, 1.2, 0.1, 0xb8b0a2, 9)]);
  semer(at, dalle, fixe, { n: 24, min: 0, max: 0, s: [0.8, 1.05], placer: (i, p) => p.set(Math.sin(i * 0.55) * 1.0, 0, i * (BOUCLE / 24)) });
  const galet = assembler([a(boule(0.4, 0x9a958c, 1), 0, 0.15, 0, 0, 0, 0, 1.2, 0.7, 0.9)]);
  semer(at, galet, fixe, { n: 70, min: 1.4, max: 22, s: [0.3, 1], teintes: [0xffffff, 0xd8d0c4, 0xb9b2aa] });
  // Clôture et haie au loin.
  const planche = assembler([boite(1.05, 4.4, 0.18, 0xf2ead8), a(cone(0.75, 0.7, 0xf2ead8, 4), 0, 4.4, 0, 0, Math.PI / 4, 0, 1, 1, 0.18), a(boite(1.4, 0.3, 0.2, 0xe2d8c2), 0, 1.2, -0.1), a(boite(1.4, 0.3, 0.2, 0xe2d8c2), 0, 3.2, -0.1)]);
  semer(at, planche, instances(at, 0, false), { n: 120, min: 0, max: 0, s: [1, 1], tourne: false, placer: (i, p) => p.set(i % 2 ? 23 : -23, 0, Math.floor(i / 2) * 1.4) });
  const buisson = assembler([a(boule(2.2, 0x3f8a35, 1), 0, 1.6, 0), a(boule(1.7, 0x57a344, 1), 1.6, 1.2, 0.5), a(boule(1.6, 0x357a2f, 1), -1.5, 1.1, -0.3), ...[0, 1, 2, 3, 4].map((i) => a(boule(0.2, 0xff8fb8, 0), Math.cos(i * 1.4) * 1.8, 2.2 + Math.sin(i * 3) * 0.6, 1.2 + Math.sin(i)))]);
  semer(at, buisson, fixe, { n: 42, min: 27, max: 46, s: [1.1, 2.5] });
  // Papillons, pour le plaisir de les voir changer d'avis.
  const papillon = assembler([a(boite(0.3, 0.02, 0.22, 0xffa62b, 0.3), 0.15, 0, 0, 0, 0, 0.6), a(boite(0.3, 0.02, 0.22, 0xffa62b, 0.3), -0.15, 0, 0, 0, 0, -0.6)]);
  semer(at, papillon, vent, { n: 12, min: 1, max: 9, y: [1.6, 3.8], s: [0.8, 1.2], teintes: [0xffffff, 0xffe0f0, 0xbfe0ff] });
  const ciel = peindreCiel(r, { haut: 0x2f86dc, milieu: 0xcfeaf6, bas: 0x8fbf74, nuages: 1, nuageCouleur: 0xffffff, astre: { couleur: 0xfff0c0, az: -0.65, el: 0.5, taille: 0.05, force: 0.55 } });
  return finir(at, ciel, {
    ciel: C(0xbfe2ff), sol: C(0x6f9a4a), hemi: 1.5, soleil: C(0xfff0d2), soleilForce: 2.3, soleilDir: direction(-0.65, 0.75),
    brume: C(0xc3e2e6), brumePres: 26, brumeLoin: 88, hauteur: 0.55, vitesse: 1.5, lueur: 0.5,
  }, (_dt, _t, d) => defiler(d));
}

// ---------------------------------------------------------------------------
// 1. Rue, fin d'après-midi
// ---------------------------------------------------------------------------
function rue(r: THREE.WebGLRenderer, u: UniformesMaree): Decor {
  const at = nouvelAtelier(u, 23);
  const h = at.hasard;
  const pelouse = toile(256, 256, (g, l, H) => {
    g.fillStyle = '#7d9a4c';
    g.fillRect(0, 0, l, H);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `hsla(${70 + h() * 40},${35 + h() * 20}%,${28 + h() * 24}%,.45)`; g.fillRect(h() * l, h() * H, 2 + h() * 4, 2 + h() * 4); }
  });
  const d1 = sol(at, pelouse, 200, 9, 9, 0);
  const route = toile(512, 1024, (g, l, H) => {
    g.fillStyle = '#c9c0b2'; g.fillRect(0, 0, l, H);
    g.strokeStyle = 'rgba(90,80,70,.35)'; g.lineWidth = 2;
    for (let y = 0; y < H; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(88, y); g.moveTo(l - 88, y); g.lineTo(l, y); g.stroke(); }
    g.fillStyle = '#8d867b'; g.fillRect(80, 0, 10, H); g.fillRect(l - 90, 0, 10, H);
    g.fillStyle = '#4a4b52'; g.fillRect(90, 0, l - 180, H);
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${h() < 0.5 ? '20,20,24' : '150,145,140'},${h() * 0.2})`; g.fillRect(90 + h() * (l - 180), h() * H, 2, 2); }
    g.fillStyle = '#f3ead2';
    for (let y = 0; y < H * 0.72; y += 146) g.fillRect(l / 2 - 5, y + 20, 10, 84);
    for (let x = 104; x < l - 120; x += 44) g.fillRect(x, H * 0.82, 26, 120);
  });
  const d2 = sol(at, route, 13, 13, 26, 0.03);
  const mur = instances(at);
  const maison = (m: number, t: number, w: number, hh: number) => assembler([
    boite(w, hh, 4.4, m), a(toit(5.2, 2.2, w + 0.6, t), 0, hh, 0, 0, Math.PI / 2),
    a(boite(0.6, 1.6, 0.6, 0x9a4a34), w * 0.28, hh + 0.8, -0.6), a(boite(0.95, 1.9, 0.1, 0x3f5f7a), 0, 0, 2.2),
    ...[-0.33, 0.33].flatMap((x) => [0.9, 3.1].filter((y) => y < hh - 0.8).map((y) => a(boite(1, 1.1, 0.1, 0xffdc8a, 1.1), x * w, y, 2.2))),
    ...[-0.33, 0.33].flatMap((x) => [0.9, 3.1].filter((y) => y < hh - 0.8).map((y) => a(boite(1.25, 0.12, 0.2, 0xffffff), x * w, y - 0.14, 2.24))),
  ]);
  const palette = [[0xf2dfbd, 0xb9503a, 5.4, 4.6], [0xe9b8a0, 0x6c5a68, 4.8, 4.8], [0xbcd3cf, 0x8c4a38, 5.8, 3], [0xf0cf8a, 0x5f6f80, 5, 4.8]] as const;
  palette.forEach(([m, t, w, hh], k) => {
    semer(at, maison(m, t, w, hh), mur, { n: 6, min: 0, max: 0, s: [0.95, 1.1], tourne: false, placer: (i, p) => { const j = i * 4 + k; p.set((j % 2 ? 1 : -1) * 11.6, 0, Math.floor(j / 2) * 7); } });
    semer(at, maison(m, t, w, hh), mur, { n: 7, min: 0, max: 0, s: [1, 1.5], tourne: false, placer: (i, p) => p.set((i % 2 ? 1 : -1) * (24 + h() * 14), 0, h() * BOUCLE) });
  });
  const vent = instances(at, 0.02);
  const arbre = assembler([cyl(0.16, 0.24, 1.8, 0x7a5a40, 7), a(boule(1.1, 0xc98a34, 1), 0, 2.7, 0), a(boule(0.8, 0xe0a63c, 1), 0.7, 2.3, 0.3), a(boule(0.8, 0xa8a03c, 1), -0.6, 2.2, -0.3), a(boule(0.65, 0xe8b84a, 1), 0.1, 3.5, 0)]);
  semer(at, arbre, vent, { n: 24, min: 0, max: 0, s: [0.85, 1.2], placer: (i, p) => p.set((i % 2 ? 1 : -1) * 7.6, 0, Math.floor(i / 2) * 7 + 3.5) });
  semer(at, arbre.clone(), vent, { n: 34, min: 17, max: 48, s: [1, 1.9] });
  const haie = assembler([boite(3.6, 0.9, 0.7, 0x5c8a3a)]);
  semer(at, haie, mur, { n: 22, min: 0, max: 0, s: [0.9, 1], tourne: false, placer: (i, p) => p.set((i % 2 ? 1 : -1) * 8.4, 0, Math.floor(i / 2) * 7.6) });
  const reverbere = assembler([cyl(0.05, 0.08, 3.4, 0x33403f, 6), a(boule(0.24, 0xffd58a, 1, 2.6), 0, 3.6, 0), a(cone(0.3, 0.22, 0x33403f, 8), 0, 3.78, 0)]);
  semer(at, reverbere, mur, { n: 14, min: 0, max: 0, s: [1, 1], placer: (i, p) => p.set((i % 2 ? 1 : -1) * 5.6, 0, i * 6) });
  const ciel = peindreCiel(r, { haut: 0x3c5fa8, milieu: 0xffb56a, bas: 0xb98a5c, nuages: 0.9, nuageCouleur: 0xffa98a, astre: { couleur: 0xffa040, az: 0.28, el: 0.12, taille: 0.06, force: 0.9 } });
  return finir(at, ciel, {
    ciel: C(0xc9b6e0), sol: C(0x9a7a50), hemi: 1.15, soleil: C(0xffb878), soleilForce: 2.5, soleilDir: direction(-0.7, 0.5),
    brume: C(0xf2b682), brumePres: 26, brumeLoin: 92, hauteur: 0.6, vitesse: 1.9, lueur: 1.2,
  }, (_dt, _t, d) => { d1(d); d2(d); });
}

// ---------------------------------------------------------------------------
// 2. Ville, la nuit
// ---------------------------------------------------------------------------
function ville(r: THREE.WebGLRenderer, u: UniformesMaree): Decor {
  const at = nouvelAtelier(u, 37);
  const h = at.hasard;
  const T = 14;
  const base = (lum: boolean) => toile(512, 512, (g, l, H) => {
    g.fillStyle = lum ? '#000' : '#20242f'; g.fillRect(0, 0, l, H);
    const R = 92;
    if (!lum) {
      g.fillStyle = '#12141c'; g.fillRect(l / 2 - R / 2, 0, R, H); g.fillRect(0, H / 2 - R / 2, l, R);
      for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(90,100,130,${h() * 0.18})`; g.fillRect(h() * l, h() * H, 4, 4); }
    } else {
      g.fillStyle = 'rgba(255,190,110,.55)';
      for (let i = 0; i < H; i += 32) { g.fillRect(l / 2 - 2, i, 4, 14); g.fillRect(i, H / 2 - 2, 14, 4); }
      for (let i = 0; i < 26; i++) {
        const s = h() < 0.5; const v = h() * l;
        const c = s ? '255,240,205' : '255,50,36';
        const dx = s ? -26 : 26;
        for (const [x, y] of [[l / 2 + dx, v], [v, H / 2 + dx]]) {
          const gr = g.createRadialGradient(x, y, 0, x, y, 11);
          gr.addColorStop(0, `rgba(${c},1)`); gr.addColorStop(1, `rgba(${c},0)`);
          g.fillStyle = gr; g.fillRect(x - 11, y - 11, 22, 22);
        }
      }
      for (const [x, y] of [[l / 2 - R / 2, H / 2 - R / 2], [l / 2 + R / 2, H / 2 + R / 2], [l / 2 + R / 2, 60], [60, H / 2 - R / 2]]) {
        const gr = g.createRadialGradient(x, y, 0, x, y, 62);
        gr.addColorStop(0, 'rgba(255,175,90,.55)'); gr.addColorStop(1, 'rgba(255,175,90,0)');
        g.fillStyle = gr; g.fillRect(x - 62, y - 62, 124, 124);
      }
    }
  });
  const d1 = sol(at, base(false), 210, T, T, 0, base(true));
  const mat = instances(at);
  const tour = (w: number, hh: number, c: number, lum: number, etages: number) => {
    const p: G[] = [boite(w, hh, w, c), a(boite(w * 0.6, 0.4, w * 0.6, c), 0, hh, 0)];
    for (let i = 0; i < etages; i++) {
      const y = 0.4 + (i * (hh - 0.5)) / etages;
      const n = 4;
      for (let k = 0; k < n; k++) {
        if (h() < 0.42) continue;
        const x = (k - (n - 1) / 2) * (w / n);
        p.push(a(boite(w * 0.15, (hh / etages) * 0.42, w + 0.05, lum, 0.7 + h()), x, y, 0));
        if (h() < 0.8) p.push(a(boite(w + 0.05, (hh / etages) * 0.42, w * 0.15, lum, 0.5 + h()), 0, y, x));
      }
    }
    return assembler(p);
  };
  const plan: Array<[number, number, number, number, number, number]> = [
    [2.7, 4, 0x3a4256, 0xffce86, 5, 46], [3, 6.5, 0x2e3a52, 0xffe2b0, 8, 44], [2.5, 9.5, 0x33415f, 0x9fd4ff, 11, 34], [2.8, 13, 0x28344d, 0xffd9a0, 14, 24],
  ];
  const cases: THREE.Vector3[] = [];
  for (let gx = -6; gx <= 6; gx++) for (let gz = 0; gz < 12; gz++) {
    const x = gx * 7 + (gx >= 0 ? 0 : 0);
    if (Math.abs(x) < 3) continue;
    cases.push(new THREE.Vector3(x + (h() - 0.5) * 1.2, 0, gz * 7 + (h() - 0.5) * 1.2));
  }
  for (let i = cases.length - 1; i > 0; i--) { const j = Math.floor(h() * (i + 1)); [cases[i], cases[j]] = [cases[j], cases[i]]; }
  cases.sort((p, q) => Math.abs(p.x) - Math.abs(q.x) + (h() - 0.5) * 22);
  let k = 0;
  for (const [w, hh, c, lum, et, n] of plan) {
    const debut = k;
    const nb = Math.min(n, cases.length - k);
    k += nb;
    if (nb > 0) semer(at, tour(w, hh, c, lum, et), mat, { n: nb, min: 0, max: 0, s: [0.85, 1.12], tourne: false, placer: (i, p) => p.copy(cases[debut + i]) });
  }
  const arbre = assembler([cyl(0.05, 0.07, 0.5, 0x4a3a30, 5), a(boule(0.42, 0x2f6a3c, 1), 0, 0.75, 0)]);
  semer(at, arbre, mat, { n: 70, min: 2.2, max: 24, s: [0.7, 1.1] });
  const ciel = peindreCiel(r, { haut: 0x060a1c, milieu: 0x3a2f5c, bas: 0x15162a, nuages: 0.5, nuageCouleur: 0x5a4468, astre: { couleur: 0xdfe8ff, az: 0.5, el: 0.42, taille: 0.045, force: 0.35 }, etoiles: 1 });
  return finir(at, ciel, {
    ciel: C(0x4a5a94), sol: C(0x4a3a3a), hemi: 1.1, soleil: C(0xa8bcff), soleilForce: 1.0, soleilDir: direction(0.5, 0.6),
    brume: C(0x2f2a4e), brumePres: 26, brumeLoin: 96, hauteur: 0.8, vitesse: 2.1, lueur: 2.6,
  }, (_dt, _t, d) => d1(d));
}

// ---------------------------------------------------------------------------
// 3. Continent, à l'aube
// ---------------------------------------------------------------------------
function continent(r: THREE.WebGLRenderer, u: UniformesMaree): Decor {
  const at = nouvelAtelier(u, 53);
  const nx = 130, nz = 130, lx = 190, lz = 190;
  const pas = lz / nz;
  const geo = new THREE.PlaneGeometry(lx, lz, nx, nz).rotateX(-Math.PI / 2).translate(0, 0, -62);
  const mat = new THREE.MeshLambertMaterial({ flatShading: true, color: 0xffffff });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    const bruit = /* glsl */ `
      float hT(vec2 p){ p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.0); }
      float nT(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hT(i), hT(i+vec2(1,0)), f.x), mix(hT(i+vec2(0,1)), hT(i+vec2(1,1)), f.x), f.y); }
      float relief(vec2 p){
        float g = nT(p * 0.045 + 3.0);
        float m = 1.0 - abs(nT(p * 0.10 + 9.0) * 2.0 - 1.0);
        float d = nT(p * 0.23) * 0.5 + nT(p * 0.51) * 0.25;
        return (g - 0.42) * 5.0 + pow(m, 3.0) * smoothstep(0.4, 0.75, g) * 6.5 * (0.5 + d) + d * 1.1 - 0.3;
      }`;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uTrou; uniform float uR; uniform float uForce; uniform float uTemps; uniform float uDefile; uniform float uSillage;
        varying float vH; varying vec3 vMonde; ${bruit}`)
      .replace('#include <project_vertex>', /* glsl */ `
        float dec = mod(uDefile, ${pas.toFixed(5)});
        vec3 q = transformed; q.z += dec;
        vec2 m = vec2(q.x, q.z - uDefile);
        float ht = relief(m);
        // Plaine dégagée devant le trou noir, relief sur les côtés.
        ht *= mix(0.35, 1.0, smoothstep(5.0, 16.0, abs(q.x)));
        vH = ht;
        q.y += max(ht, 0.0);
        vec4 mPos = modelMatrix * vec4(q, 1.0);
        vec3 rel = mPos.xyz - uTrou; float dd = length(rel);
        float qq = uR / max(dd, 0.01); qq *= qq;
        mPos.xyz = uTrou + rel * (1.0 - clamp(uForce * 0.5 * qq * 1.7, 0.0, 0.9));
        float tr = (1.0 - smoothstep(uSillage * 0.9, uSillage * 1.3, abs(rel.x))) * smoothstep(-uR * 1.6, uR, rel.z);
        mPos.y -= tr * (max(ht, 0.0) + 0.7) * step(0.9, length(modelMatrix[0].xyz));
        vMonde = mPos.xyz;
        vec4 mvPosition = viewMatrix * mPos;
        gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vH; ${GLSL_SOL}`)
      .replace('#include <color_fragment>', /* glsl */ `
        float v = nS((vMonde.xz - vec2(0.0, uDefile)) * 0.6);
        float hh = vH + (v - 0.5) * 0.7;
        vec3 mer = mix(vec3(0.02, 0.17, 0.36), vec3(0.07, 0.42, 0.55), smoothstep(-1.6, 0.0, vH));
        vec3 t = mix(vec3(0.86, 0.75, 0.5), vec3(0.30, 0.52, 0.18), smoothstep(0.12, 0.35, hh));
        t = mix(t, vec3(0.17, 0.37, 0.15), smoothstep(0.7, 1.5, hh));
        t = mix(t, vec3(0.42, 0.34, 0.28), smoothstep(1.8, 2.8, hh));
        t = mix(t, vec3(0.95, 0.97, 1.0), smoothstep(3.3, 3.9, hh));
        float eau = 1.0 - smoothstep(-0.02, 0.06, vH);
        diffuseColor.rgb = mix(t, mer, eau);
        diffuseColor.rgb += eau * smoothstep(-0.28, 0.0, vH) * 0.35 * step(0.42, nS(vMonde.xz * 3.0 + uTemps * 0.5));
        float braise = calciner(diffuseColor.rgb);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(1.0, 0.32, 0.06) * braise * 1.4;');
  };
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  at.groupe.add(m);
  at.poubelle.push(geo, mat);
  // Mer de nuages éparse.
  const nuageMat = matiereObjets(u, { boucle: BOUCLE, avalable: true });
  at.poubelle.push(nuageMat);
  const blanc = assembler([a(boule(1.1, 0xffffff, 1, 0.16), 0, 0, 0, 0, 0, 0, 1.3, 0.55, 1), a(boule(0.8, 0xffffff, 1, 0.16), 1.2, -0.05, 0.3, 0, 0, 0, 1.2, 0.5, 1), a(boule(0.7, 0xffffff, 1, 0.16), -1.2, -0.05, -0.2, 0, 0, 0, 1.2, 0.5, 1)]);
  semer(at, blanc, nuageMat, { n: 54, min: 4, max: 46, y: [2.8, 6.5], s: [0.5, 1.7], teintes: [0xffffff, 0xffe6dc, 0xf4e8ff] });
  const lueur = assembler([boite(0.12, 0.1, 0.12, 0xffd890, 2)]);
  semer(at, lueur, nuageMat, { n: 60, min: 3, max: 9, y: [0.7, 1.1], s: [0.6, 1.2] });
  const ciel = peindreCiel(r, { haut: 0x2a4f9c, milieu: 0xffc9b0, bas: 0x7f9fb8, nuages: 0.7, nuageCouleur: 0xffd9d0, astre: { couleur: 0xffd0a0, az: -0.35, el: 0.16, taille: 0.035, force: 0.8 }, etoiles: 0.5 });
  return finir(at, ciel, {
    ciel: C(0xbfd0ff), sol: C(0x8a7a70), hemi: 1.25, soleil: C(0xffd0a8), soleilForce: 2.4, soleilDir: direction(-1.1, 0.5),
    brume: C(0xf0c4b8), brumePres: 34, brumeLoin: 112, hauteur: 1.5, vitesse: 2.1, lueur: 1.4,
  }, () => undefined);
}

// ---------------------------------------------------------------------------
// Espace : champ d'étoiles qui défile
// ---------------------------------------------------------------------------
function poussieres(at: Atelier, n: number, cols: number[], taille: number, k: number, etale = 60, haut = 34, boucle = 130) {
  const mat = matierePoints(at.u, boucle, 1);
  at.poubelle.push(mat);
  const h = at.hasard;
  const pts = nuage(n, mat, (_i, p, c) => {
    p.set((h() - 0.5) * 2 * etale, (h() - 0.5) * 2 * haut, h() * boucle);
    c.set(cols[Math.floor(h() * cols.length)]).multiplyScalar(k * (0.3 + h()));
    return h() < 0.05 ? taille * 3 : taille * (0.6 + h());
  });
  at.groupe.add(pts);
  at.poubelle.push(pts.geometry);
  return mat;
}

const TERRE = /* glsl */ `
precision highp float; varying vec2 vUv;
float h(vec3 p){ p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
float n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb(vec3 p){ float s = 0.0, k = 0.5; for (int i = 0; i < 7; i++) { s += k * n(p); p = p * 2.03 + 1.7; k *= 0.5; } return s; }
void main(){
  float az = vUv.x * 6.2831853, el = (vUv.y - 0.5) * 3.1415927;
  vec3 d = vec3(-cos(az) * cos(el), sin(el), sin(az) * cos(el));
  float e = fb(d * 3.1 + 5.0);
  vec3 c = mix(vec3(0.015, 0.10, 0.30), vec3(0.05, 0.36, 0.56), smoothstep(0.30, 0.52, e));
  float terre = smoothstep(0.515, 0.525, e);
  float sec = fb(d * 5.0 + 20.0);
  vec3 t = mix(vec3(0.14, 0.32, 0.10), vec3(0.62, 0.50, 0.28), smoothstep(0.42, 0.62, sec));
  t = mix(t, vec3(0.40, 0.33, 0.27), smoothstep(0.60, 0.68, e));
  t = mix(t, vec3(0.95), smoothstep(0.70, 0.74, e));
  c = mix(c, t, terre);
  float nu = fb(d * vec3(5.0) + fb(d * 4.0) * 2.0 + 40.0);
  c = mix(c, vec3(1.0), smoothstep(0.52, 0.72, nu) * 0.95);
  gl_FragColor = vec4(sqrt(c), 1.0);
}`;

// ---------------------------------------------------------------------------
// 4. Planète vue de l'orbite
// ---------------------------------------------------------------------------
function planete(r: THREE.WebGLRenderer, u: UniformesMaree): Decor {
  const at = nouvelAtelier(u, 71);
  const R = 62;
  const cy = -R - 2.6;
  const tex = cuire(r, TERRE, {}, 2048, 1024);
  tex.texture.anisotropy = 8;
  const pivot = new THREE.Group();
  pivot.position.set(0, cy, -4);
  // L'axe des pôles est couché : la surface défile sous le trou noir.
  const geo = new THREE.SphereGeometry(R, 128, 96);
  const mat = new THREE.MeshLambertMaterial({ map: tex.texture });
  const uRot = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uRot });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMonde; varying vec3 vNW;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vMonde = (modelMatrix * vec4(transformed, 1.0)).xyz; vNW = normalize(mat3(modelMatrix) * normal);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vNW; ${GLSL_SOL}`)
      .replace('#include <map_fragment>', 'vec3 tx = texture2D(map, vMapUv).rgb; diffuseColor.rgb = tx * tx * 1.15;')
      .replace('#include <color_fragment>', `float braise = calciner(diffuseColor.rgb);
        vec3 vue = normalize(cameraPosition - vMonde);
        float bordAtm = pow(1.0 - max(0.0, dot(vue, vNW)), 2.6);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(1.0, 0.32, 0.06) * braise * 1.6 + vec3(0.25, 0.55, 1.0) * bordAtm * 1.1;');
  };
  const globe = new THREE.Mesh(geo, mat);
  globe.rotation.z = Math.PI / 2;
  globe.frustumCulled = false;
  pivot.add(globe);
  // Halo de l'atmosphère.
  const hg = new THREE.SphereGeometry(R * 1.035, 96, 64);
  const hm = new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vN, vP; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'varying vec3 vN, vP; void main(){ float f = max(0.0, -dot(normalize(cameraPosition - vP), vN)); gl_FragColor = vec4(vec3(0.3, 0.6, 1.0) * pow(f * 3.6, 2.4) * 1.3, 1.0); }',
  });
  pivot.add(new THREE.Mesh(hg, hm));
  at.groupe.add(pivot);
  at.poubelle.push(tex, geo, mat, hg, hm);
  poussieres(at, 900, [0xffffff, 0xbfd8ff], 14, 0.5, 70, 30);
  const roc = instances(at, 0, true);
  const g = astre(1, (p, c) => { c.set(0x8b8178).multiplyScalar(0.6 + fbm(p.x * 3, p.y * 3, p.z * 3)); return { h: (fbm(p.x * 1.6, p.y * 1.6, p.z * 1.6) - 0.45) * 0.9 }; });
  semer(at, g, roc, { n: 90, min: 3, max: 34, y: [-1, 11], s: [0.08, 0.5] });
  const ciel = peindreCiel(r, { haut: 0x02040c, milieu: 0x060a1a, bas: 0x02040c, nebuleuse: [0x12224a, 0x2a1f52, 0x3f6f9a], nebForce: 0.3, astre: { couleur: 0xfff4dc, az: 0.55, el: 0.36, taille: 0.03, force: 0.35 }, etoiles: 1.6 });
  return finir(at, ciel, {
    ciel: C(0x5f7fb8), sol: C(0x2f5f9a), hemi: 0.75, soleil: C(0xfff2dc), soleilForce: 2.8, soleilDir: direction(0.9, 0.7),
    brume: C(0x0a1430), brumePres: 120, brumeLoin: 420, hauteur: 1.7, vitesse: 1.6, lueur: 1.8,
  }, (_dt, _t, d) => { pivot.rotation.x = d / R; });
}

// ---------------------------------------------------------------------------
// 5. Système solaire
// ---------------------------------------------------------------------------
function systeme(r: THREE.WebGLRenderer, u: UniformesMaree): Decor {
  const at = nouvelAtelier(u, 89);
  const loin = new THREE.Group();
  const matL = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
  const matS = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  at.poubelle.push(matL, matS);
  const poser = (g: G, m: THREE.Material, x: number, y: number, z: number, s: number) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.scale.setScalar(s);
    o.frustumCulled = false;
    loin.add(o);
    at.poubelle.push(g);
    return o;
  };
  const etoile = poser(astre(16, (p, c) => { const n = fbm(p.x * 5, p.y * 5, p.z * 5); c.setRGB(3.4, 1.3 + n * 1.6, 0.3 + n * 0.9); return {}; }), matS, -46, 13, -118, 13);
  const bandes = (c1: number, c2: number) => astre(12, (p, c) => { c.set(c1).lerp(C(c2), 0.5 + 0.5 * Math.sin(p.y * 13 + fbm(p.x * 2, p.y * 5, p.z * 2) * 5)); return {}; });
  const p1 = poser(bandes(0xd9a878, 0x9a5a36), matL, 52, 8, -110, 6);
  const p2 = poser(bandes(0x3566e0, 0x8fb8ff), matL, 26, 22, -150, 4);
  at.groupe.add(loin);
  // Orbites : grands cercles lumineux autour de l'étoile.
  const orbites = new THREE.Group();
  orbites.position.copy(etoile.position);
  const ml = new THREE.LineBasicMaterial({ color: 0x5f8fd0, transparent: true, opacity: 0.35, fog: false, blending: THREE.AdditiveBlending, depthWrite: false });
  at.poubelle.push(ml);
  for (const ray of [26, 40, 58, 80, 108]) {
    const pts = Array.from({ length: 161 }, (_, i) => new THREE.Vector3(Math.cos((i / 160) * Math.PI * 2) * ray, 0, Math.sin((i / 160) * Math.PI * 2) * ray));
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const li = new THREE.Line(g, ml);
    li.frustumCulled = false;
    orbites.add(li);
    at.poubelle.push(g);
  }
  orbites.rotation.set(0.12, 0, 0.1);
  at.groupe.add(orbites);
  poussieres(at, 1400, [0xffffff, 0xffe0b0, 0xbfd8ff], 16, 0.6);
  const roc = instances(at, 0, true);
  const caillou = astre(1, (p, c) => { c.set(0xa08c78).multiplyScalar(0.55 + fbm(p.x * 3, p.y * 3, p.z * 3)); return { h: (fbm(p.x * 1.6 + 4, p.y * 1.6, p.z * 1.6) - 0.45) * 0.95 }; });
  semer(at, caillou, roc, { n: 260, min: 2, max: 46, y: [-7, 1.2], s: [0.1, 0.85] });
  const ciel = peindreCiel(r, { haut: 0x04040c, milieu: 0x07060f, bas: 0x050510, nebuleuse: [0x4a2a18, 0x2a2050, 0xc07a3a], nebForce: 0.32, astre: { couleur: 0xffa040, az: -0.37, el: 0.1, taille: 0.0, force: 0.35 }, etoiles: 2 });
  return finir(at, ciel, {
    ciel: C(0x6a5a8a), sol: C(0x3a2a3a), hemi: 0.8, soleil: C(0xffd9a0), soleilForce: 3, soleilDir: direction(-0.9, 0.35),
    brume: C(0x0c0a18), brumePres: 60, brumeLoin: 260, hauteur: 1.2, vitesse: 2.2, lueur: 1.8,
  }, (dt, _t, d) => { orbites.rotation.y = d * 0.003; etoile.rotation.y += dt * 0.04; p1.rotation.y += dt * 0.1; p2.rotation.y += dt * 0.08; });
}

// ---------------------------------------------------------------------------
// 6. Galaxie
// ---------------------------------------------------------------------------
function galaxie(r: THREE.WebGLRenderer, u: UniformesMaree): Decor {
  const at = nouvelAtelier(u, 101);
  const h = at.hasard;
  const g = () => (h() + h() + h() + h() - 2) * 0.7;
  const mat = matierePoints(u, 0, 1);
  at.poubelle.push(mat);
  const c2 = new THREE.Color();
  const disque = nuage(9000, mat, (i, p, c) => {
    const coeur = i % 5 === 0;
    const rr = coeur ? Math.abs(g()) * 14 : 8 + Math.pow(h(), 0.8) * 92;
    const t = (i % 2) * Math.PI + Math.log(rr / 6 + 1) * 2.7 + g() * (coeur ? 3 : 0.42 + (h() < 0.25 ? 1.6 : 0));
    p.set(Math.cos(t) * rr, g() * (coeur ? 5 : 1.1), Math.sin(t) * rr);
    c.set(0xffdca8).lerp(c2.set(0x6f9cff), Math.min(1, rr / 55));
    if (h() < 0.06) c.set(0xff6fa8);
    c.multiplyScalar(0.3 + h() * 0.6);
    return h() < 0.03 ? 420 : 110 + h() * 120;
  });
  const incl = new THREE.Group();
  incl.position.set(-10, -6, -80);
  incl.rotation.set(0.42, 0, -0.16);
  incl.add(disque);
  at.groupe.add(incl);
  at.poubelle.push(disque.geometry);
  // Nuages de gaz le long des bras.
  const gaz = matierePoints(u, 0, 1);
  gaz.uniforms.uOpacite.value = 0.045;
  at.poubelle.push(gaz);
  const nues = nuage(420, gaz, (i, p, c) => {
    const rr = 10 + Math.pow(h(), 0.8) * 80;
    const t = (i % 2) * Math.PI + Math.log(rr / 6 + 1) * 2.7 + g() * 0.5;
    p.set(Math.cos(t) * rr, g() * 1.2, Math.sin(t) * rr);
    c.set([0x7f5fff, 0xff5fa8, 0x4f8fff][i % 3]);
    return 3500 + h() * 5000;
  });
  incl.add(nues);
  at.poubelle.push(nues.geometry);
  poussieres(at, 2200, [0xffffff, 0xffd9a0, 0x9fc0ff, 0xffb0d0], 18, 0.75, 60, 26);
  const ciel = peindreCiel(r, { haut: 0x060312, milieu: 0x120a2c, bas: 0x05030f, nebuleuse: [0x3a1f8a, 0xa02f8a, 0xff9a6a], nebForce: 0.42, etoiles: 2.4 });
  return finir(at, ciel, {
    ciel: C(0x8a7ad0), sol: C(0x4a2a6a), hemi: 1.1, soleil: C(0xffe0c0), soleilForce: 1.6, soleilDir: direction(0.3, 0.9),
    brume: C(0x120a2c), brumePres: 80, brumeLoin: 320, hauteur: 1.2, vitesse: 2.4, lueur: 1.6,
  }, (_dt, t, d) => { disque.rotation.y = nues.rotation.y = t * 0.012 + d * 0.004; });
}

// ---------------------------------------------------------------------------
// 7. Univers : toile cosmique
// ---------------------------------------------------------------------------
function univers(r: THREE.WebGLRenderer, u: UniformesMaree): Decor {
  const at = nouvelAtelier(u, 131);
  const h = at.hasard;
  const g = () => (h() + h() + h() + h() - 2) * 0.7;
  const L = 130;
  const mat = matierePoints(u, L, 1);
  at.poubelle.push(mat);
  // Nœuds reliés par des filaments.
  const noeuds = Array.from({ length: 46 }, () => new THREE.Vector3((h() - 0.5) * 110, (h() - 0.5) * 60, h() * L));
  const liens: Array<[THREE.Vector3, THREE.Vector3]> = [];
  noeuds.forEach((a1, i) => {
    noeuds.map((b, j) => ({ b, j, d: a1.distanceTo(b) })).filter((x) => x.j > i).sort((x, y) => x.d - y.d).slice(0, 3).forEach((x) => liens.push([a1, x.b]));
  });
  const toileC = nuage(10500, mat, (i, p, c) => {
    if (i % 4 === 0) {
      const n = noeuds[Math.floor(h() * noeuds.length)];
      p.set(n.x + g() * 3, n.y + g() * 3, n.z + g() * 3);
      c.set(0xffc890);
    } else {
      const [a1, b] = liens[Math.floor(h() * liens.length)];
      const t = h();
      const e = 0.4 + 1.1 * Math.abs(t - 0.5);
      p.lerpVectors(a1, b, t);
      p.x += g() * e + Math.sin(t * 7) * 1.2;
      p.y += g() * e + Math.cos(t * 6) * 1.2;
      p.z += g() * e;
      c.set(h() < 0.5 ? 0x7f6fff : 0x4fa8ff);
    }
    c.multiplyScalar(0.25 + h() * 0.65);
    return h() < 0.03 ? 150 : 38 + h() * 48;
  });
  at.groupe.add(toileC);
  at.poubelle.push(toileC.geometry);
  // Petites galaxies proches, en rotation figée.
  const gm = matierePoints(u, L, 1);
  at.poubelle.push(gm);
  const centres = Array.from({ length: 34 }, () => ({ p: new THREE.Vector3((h() - 0.5) * 60, (h() - 0.5) * 28, h() * L), e: new THREE.Euler(h() * 3, h() * 3, 0), s: 0.8 + h() * 1.6, c: [0xffd9a0, 0x9fb8ff, 0xffa8c8][Math.floor(h() * 3)] }));
  const gals = nuage(34 * 90, gm, (i, p, c) => {
    const k = centres[i % 34];
    const rr = Math.sqrt(h()) * k.s;
    const t = (rr / k.s) * 5 + (i % 2) * Math.PI + g() * 0.5;
    p.set(Math.cos(t) * rr, g() * 0.05, Math.sin(t) * rr).applyEuler(k.e).add(k.p);
    c.set(k.c).multiplyScalar(0.9 - (rr / k.s) * 0.6);
    return rr < k.s * 0.12 ? 80 : 30;
  });
  at.groupe.add(gals);
  at.poubelle.push(gals.geometry);
  const ciel = peindreCiel(r, { haut: 0x01020a, milieu: 0x050818, bas: 0x01020a, nebuleuse: [0x0f2a6a, 0x3a1f7a, 0x4f8fd0], nebForce: 0.3, etoiles: 1 });
  return finir(at, ciel, {
    ciel: C(0x7a8ad8), sol: C(0x2a2a5a), hemi: 1.1, soleil: C(0xe0e8ff), soleilForce: 1.4, soleilDir: direction(0.4, 0.8),
    brume: C(0x050818), brumePres: 80, brumeLoin: 320, hauteur: 1.2, vitesse: 2.6, lueur: 1.6,
  }, () => undefined);
}

const FABRIQUES = [jardin, rue, ville, continent, planete, systeme, galaxie, univers];
export const construireDecor = (i: number, r: THREE.WebGLRenderer, u: UniformesMaree): Decor => FABRIQUES[i](r, u);
