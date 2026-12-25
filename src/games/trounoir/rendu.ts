import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Univers } from './constantes';

/**
 * Chaîne de rendu propre au jeu :
 *   scène → lentille gravitationnelle (rayons courbés, horizon, disque) → halo lumineux → étalonnage.
 * Le trou noir n'est pas un objet 3D : chaque pixel autour de lui suit un rayon dévié.
 */
export interface EtatTrou {
  position: THREE.Vector3;
  /** Rayon apparent de l'ombre (unités de scène). */
  rayon: number;
  /** Normale du disque. */
  normale: THREE.Vector3;
  /** 0 = pas de disque, 1 = normal, 2+ = emballé. */
  eclat: number;
  /** Rayon extérieur du disque, en rayons apparents. */
  etendue: number;
  jets: number;
  temps: number;
  couleur: THREE.Color;
}

interface Niveau { dpr: number; pas: number; halo: boolean; msaa: number }
const NIVEAUX: Niveau[] = [
  { dpr: 0.62, pas: 18, halo: false, msaa: 0 },
  { dpr: 0.8, pas: 22, halo: true, msaa: 0 },
  { dpr: 1, pas: 26, halo: true, msaa: 0 },
  { dpr: 1.25, pas: 32, halo: true, msaa: 4 },
  { dpr: 1.6, pas: 40, halo: true, msaa: 4 },
];
export const QUALITE_MAX = NIVEAUX.length - 1;

const PLEIN_ECRAN = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const LENTILLE = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tScene, tProf;
uniform mat4 uInvVP, uVP;
uniform vec3 uCam, uAvant, uTrou, uN, uCoul;
uniform float uR, uPres, uLoin, uTemps, uEclat, uExt, uJets;

float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }

vec4 disque(vec3 p, vec3 v, float r){
  // Repère du plan du disque.
  vec3 e1 = normalize(cross(uN, vec3(0.31, 0.0, 0.95)));
  vec3 e2 = cross(uN, e1);
  float rInt = 2.75, rExt = uExt;
  float t = (r - rInt) / (rExt - rInt);
  if (t < 0.0 || t > 1.0) return vec4(0.0);
  float ang = atan(dot(p, e2), dot(p, e1));
  float w = 5.5 * pow(r, -1.5) * (1.0 + 0.5 * uEclat);
  // Deux couches qui se relaient : la rotation différentielle ne s'enroule jamais à l'infini.
  float dens = 0.0;
  for (int k = 0; k < 2; k++) {
    float ph = fract(uTemps / 9.0 + float(k) * 0.5);
    float a = ang + w * (ph - 0.5) * 9.0;
    vec2 q = vec2(cos(a), sin(a));
    float n = n2(q * 1.6 + vec2(r * 2.3, float(k) * 7.0)) * 0.55 + n2(vec2(r * 5.5, 3.0) + q * 2.6) * 0.45;
    dens += n * (1.0 - abs(ph * 2.0 - 1.0));
  }
  dens = smoothstep(0.18, 0.85, dens);
  float bord = smoothstep(0.0, 0.07, t) * pow(1.0 - t, 1.25);
  // Le côté qui vient vers nous est plus lumineux.
  vec3 tang = normalize(cross(uN, p));
  float dop = pow(1.0 - 0.52 * dot(tang, v), 2.6);
  vec3 chaud = mix(vec3(1.0, 0.95, 0.86), uCoul, smoothstep(0.0, 0.3, t));
  chaud = mix(chaud, uCoul * vec3(0.75, 0.32, 0.3), smoothstep(0.4, 1.0, t));
  float lum = (0.12 + 1.6 * dens * dens) * bord * dop * (0.35 + 1.25 * uEclat);
  float al = clamp(bord * (0.45 + 0.9 * dens), 0.0, 0.96) * min(1.0, uEclat * 2.0);
  return vec4(chaud * lum * 0.95, al);
}

vec3 fond(vec2 uv){
  uv = 1.0 - abs(1.0 - mod(uv, 2.0));
  return texture2D(tScene, uv).rgb;
}

void main(){
  vec4 f = uInvVP * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 rd = normalize(f.xyz / f.w - uCam);
  float z = texture2D(tProf, vUv).x;
  float vz = (uPres * uLoin) / (uLoin - z * (uLoin - uPres));
  float dScene = z >= 0.99999 ? 1e6 : vz / max(0.05, dot(rd, uAvant));
  vec3 direct = texture2D(tScene, vUv).rgb;
  vec3 col = direct;

  float rs = uR / 2.6;
  vec3 o = (uCam - uTrou) / rs;
  float b = -dot(o, rd);
  float imp2 = dot(o, o) - b * b;
  float imp = sqrt(max(imp2, 0.0));
  const float RM = 15.0;
  float dTrou = length(uCam - uTrou);
  float ombre = 0.0;

  if (imp < RM && b > 0.0) {
    float t = max(0.0, b - sqrt(RM * RM - imp2));
    vec3 pos = o + rd * t;
    vec3 vel = rd;
    vec3 hv = cross(pos, vel);
    float h2 = dot(hv, hv);
    vec4 acc = vec4(0.0);
    bool pris = false;
    float s0 = dot(pos, uN);
    float rMin = 1e3;
    for (int i = 0; i < PAS; i++) {
      float r = length(pos);
      rMin = min(rMin, r);
      if (r < 1.02) { pris = true; break; }
      if (r > RM * 1.02 && dot(pos, vel) > 0.0) break;
      float dt = clamp(r * PASR, 0.12, 2.6);
      vec3 av = pos;
      float r2 = r * r;
      vel += -1.5 * h2 * pos / (r2 * r2 * r) * dt;
      pos += vel * dt;
      float s1 = dot(pos, uN);
      if (s0 * s1 < 0.0 && uEclat > 0.001) {
        vec3 pc = mix(av, pos, s0 / (s0 - s1));
        float rc = length(pc);
        if (rc < uExt) {
          float dc = length(pc * rs + uTrou - uCam);
          if (dc < dScene + uR * 0.3 || rMin < 5.0) {
            vec4 d = disque(pc, normalize(vel), rc);
            acc.rgb += (1.0 - acc.a) * d.rgb;
            acc.a += (1.0 - acc.a) * d.a;
          }
        }
      }
      s0 = s1;
    }
    if (rMin < 1.35 && dot(pos, pos) < 5.0) pris = true;
    vec3 lent = vec3(0.0);
    if (pris) ombre = 1.0;
    if (!pris) {
      vec3 P = uTrou + (pos + normalize(vel) * 22.0) * rs;
      vec4 c = uVP * vec4(P, 1.0);
      vec2 uv2 = c.w > 0.01 ? c.xy / c.w * 0.5 + 0.5 : vUv;
      uv2 = mix(vUv, uv2, smoothstep(RM, RM * 0.5, imp));
      lent = fond(clamp(uv2, -1.0, 2.0));
      // Anneau de photons.
      lent += uCoul * 0.5 * uEclat * smoothstep(0.5, 0.0, abs(imp - 2.75)) ;
    }
    float devant = 1.0 - smoothstep(dTrou - uR * 2.4, dTrou - uR * 0.9, dScene);
    vec3 bg = mix(lent, direct, devant);
    col = acc.rgb + (1.0 - acc.a) * bg;
  }

  // Lueur diffuse autour du trou, jamais dans l'ombre elle-même.
  float g = imp / 2.6;
  if (b > 0.0) col += (1.0 - ombre) * uCoul * uEclat * 0.13 * exp(-max(0.0, g - 1.0) * 0.85) * smoothstep(0.7, 1.3, g);

  // Jets : distance entre le rayon et l'axe du disque.
  if (uJets > 0.001) {
    vec3 cr = cross(rd, uN);
    float l = length(cr);
    float dj = abs(dot(o, cr / max(l, 1e-3)));
    vec3 nn = cross(uN, cr);
    float tj = -dot(o, nn) / dot(rd, nn);
    float s = dot(o + rd * tj, uN);
    float as_ = abs(s);
    float larg = 0.28 + as_ * 0.05;
    float cisaille = 0.65 + 0.35 * n2(vec2(as_ * 0.7 - uTemps * 9.0, 2.0));
    float q = dj * dj / (larg * larg);
    float j = (exp(-q * 9.0) * 1.3 + exp(-q) * 0.3) * smoothstep(2.4, 6.0, as_) * exp(-as_ * 0.11) * cisaille;
    vec3 cj = mix(vec3(0.45, 0.68, 1.0), uCoul, 0.15);
    if (tj > 0.0) col += cj * j * uJets * 1.5;
  }
  gl_FragColor = vec4(col, 1.0 - ombre * (1.0 - clamp(max(col.r, col.g), 0.0, 1.0)));
}`;

const SEUIL = /* glsl */ `
varying vec2 vUv; uniform sampler2D tIm; uniform vec2 uPx;
void main(){
  vec3 c = vec3(0.0);
  c += min(texture2D(tIm, vUv + uPx * vec2(-1.0,-1.0)).rgb, 6.0);
  c += min(texture2D(tIm, vUv + uPx * vec2( 1.0,-1.0)).rgb, 6.0);
  c += min(texture2D(tIm, vUv + uPx * vec2(-1.0, 1.0)).rgb, 6.0);
  c += min(texture2D(tIm, vUv + uPx * vec2( 1.0, 1.0)).rgb, 6.0);
  c *= 0.25;
  float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(0.85, 1.7, l), 1.0);
}`;
const FLOU = /* glsl */ `
varying vec2 vUv; uniform sampler2D tIm; uniform vec2 uDir;
void main(){
  vec3 c = texture2D(tIm, vUv).rgb * 0.227;
  c += (texture2D(tIm, vUv + uDir * 1.385).rgb + texture2D(tIm, vUv - uDir * 1.385).rgb) * 0.316;
  c += (texture2D(tIm, vUv + uDir * 3.231).rgb + texture2D(tIm, vUv - uDir * 3.231).rgb) * 0.0705;
  gl_FragColor = vec4(c, 1.0);
}`;

const FINAL = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tIm, tH1, tH2;
uniform float uHalo, uFlouRadial, uFlash, uNoir, uTeinte, uSat, uContraste, uNiveaux, uNegatif, uGrain;
uniform vec2 uCentre;
uniform vec3 uCoulFlash;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
vec3 teinter(vec3 c, float a){
  const vec3 k = vec3(0.57735);
  return c * cos(a) + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - cos(a));
}
void main(){
  vec3 c;
  if (uFlouRadial > 0.002) {
    c = vec3(0.0);
    vec2 d = (vUv - uCentre) * uFlouRadial;
    float j = fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453);
    for (int i = 0; i < 9; i++) c += texture2D(tIm, vUv - d * (float(i) + j) / 9.0).rgb;
    c /= 9.0;
  } else c = texture2D(tIm, vUv).rgb;
  // Le halo ne doit pas délaver l'ombre : le noir reste noir.
  float clair = mix(0.12, 1.0, texture2D(tIm, vUv).a);
  if (uHalo > 0.0) c += clair * (texture2D(tH1, vUv).rgb * 0.4 + texture2D(tH2, vUv).rgb * 0.38) * uHalo;
  c = aces(c * 0.92);
  c = pow(c, vec3(1.0 / 2.2));
  c = teinter(c, uTeinte);
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(vec3(l), c, uSat);
  c = (c - 0.5) * uContraste + 0.5;
  if (uNiveaux > 0.5) { float m = max(max(c.r, c.g), max(c.b, 0.001)); c *= (floor(m * uNiveaux + 0.5) / uNiveaux) / m; }
  c = mix(c, 1.0 - c, uNegatif);
  vec2 v = vUv - 0.5;
  c *= 1.0 - dot(v, v) * 0.55 * (1.0 - uNegatif);
  c = mix(c, uCoulFlash, uFlash);
  c *= 1.0 - uNoir;
  c += (fract(sin(dot(vUv + uGrain, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 160.0;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

export interface Rendu {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  dessiner: (trou: EtatTrou) => void;
  /** Effets d'image pilotés par la mise en scène. */
  effets: { flouRadial: number; flash: number; noir: number; couleurFlash: THREE.Color };
  reglerUnivers: (u: Univers) => void;
  mesurer: (dtReel: number) => void;
  qualite: () => number;
  taille: () => { l: number; h: number };
  dispose: () => void;
}

const quad = (frag: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, string> = {}) =>
  new THREE.ShaderMaterial({ vertexShader: PLEIN_ECRAN, fragmentShader: frag, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false });

export function creerRendu(conteneur: HTMLElement, qualiteForcee: number | null): Rendu {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setPixelRatio(1);
  const cv = renderer.domElement;
  cv.style.cssText = 'display:block;width:100%;height:100%;position:absolute;inset:0;';
  conteneur.appendChild(cv);
  const perdu = (e: Event) => e.preventDefault();
  cv.addEventListener('webglcontextlost', perdu);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 900);

  const tactile = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  let niveau = qualiteForcee ?? (tactile ? 2 : 3);
  /** Niveau qui a déjà ramé : on n'y remonte pas. */
  let plafond = QUALITE_MAX;

  const opts = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false } as const;
  let rtScene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  const rtLent = new THREE.WebGLRenderTarget(4, 4, opts);
  const rtA1 = new THREE.WebGLRenderTarget(4, 4, opts);
  const rtB1 = new THREE.WebGLRenderTarget(4, 4, opts);
  const rtA2 = new THREE.WebGLRenderTarget(4, 4, opts);
  const rtB2 = new THREE.WebGLRenderTarget(4, 4, opts);

  const V = () => new THREE.Vector3();
  const uL = {
    tScene: { value: null as THREE.Texture | null }, tProf: { value: null as THREE.Texture | null },
    uInvVP: { value: new THREE.Matrix4() }, uVP: { value: new THREE.Matrix4() },
    uCam: { value: V() }, uAvant: { value: V() }, uTrou: { value: V() }, uN: { value: V() },
    uCoul: { value: new THREE.Color(1, 0.55, 0.2) }, uR: { value: 1 }, uPres: { value: 0.3 }, uLoin: { value: 900 },
    uTemps: { value: 0 }, uEclat: { value: 1 }, uExt: { value: 8 }, uJets: { value: 0 },
  };
  const mLent = quad(LENTILLE, uL, { PAS: '32', PASR: '0.2' });
  const uS = { tIm: { value: null as THREE.Texture | null }, uPx: { value: new THREE.Vector2() } };
  const mSeuil = quad(SEUIL, uS);
  const uF = { tIm: { value: null as THREE.Texture | null }, uDir: { value: new THREE.Vector2() } };
  const mFlou = quad(FLOU, uF);
  const uO = {
    tIm: { value: rtLent.texture }, tH1: { value: rtA1.texture }, tH2: { value: rtA2.texture },
    uHalo: { value: 1 }, uFlouRadial: { value: 0 }, uFlash: { value: 0 }, uNoir: { value: 0 },
    uTeinte: { value: 0 }, uSat: { value: 1 }, uContraste: { value: 1 }, uNiveaux: { value: 0 }, uNegatif: { value: 0 },
    uGrain: { value: 0 }, uCentre: { value: new THREE.Vector2(0.5, 0.5) }, uCoulFlash: { value: new THREE.Color(1, 1, 1) },
  };
  const mFinal = quad(FINAL, uO);
  const fsq = new FullScreenQuad(mLent);

  let l = 1;
  let h = 1;
  const ajuster = () => {
    const n = NIVEAUX[niveau];
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * 1;
    const k = Math.min(dpr, n.dpr);
    l = Math.max(1, conteneur.clientWidth);
    h = Math.max(1, conteneur.clientHeight);
    const pl = Math.max(2, Math.round(l * k));
    const ph = Math.max(2, Math.round(h * k));
    renderer.setSize(pl, ph, false);
    if (rtScene.samples !== n.msaa || rtScene.width !== pl || rtScene.height !== ph) {
      rtScene.depthTexture?.dispose();
      rtScene.dispose();
      rtScene = new THREE.WebGLRenderTarget(pl, ph, { type: THREE.HalfFloatType, samples: n.msaa });
      rtScene.depthTexture = new THREE.DepthTexture(pl, ph, THREE.UnsignedIntType);
    }
    rtLent.setSize(pl, ph);
    const d = (r: THREE.WebGLRenderTarget, x: number) => r.setSize(Math.max(2, Math.round(pl / x)), Math.max(2, Math.round(ph / x)));
    d(rtA1, 4); d(rtB1, 4); d(rtA2, 12); d(rtB2, 12);
    if (mLent.defines.PAS !== String(n.pas)) {
      mLent.defines.PAS = String(n.pas);
      mLent.defines.PASR = (6.2 / n.pas).toFixed(3);
      mLent.needsUpdate = true;
    }
    uO.uHalo.value = n.halo ? 1 : 0;
    camera.aspect = l / h;
    camera.updateProjectionMatrix();
  };
  ajuster();
  const ro = new ResizeObserver(ajuster);
  ro.observe(conteneur);

  const passe = (m: THREE.ShaderMaterial, cible: THREE.WebGLRenderTarget | null) => {
    fsq.material = m;
    renderer.setRenderTarget(cible);
    fsq.render(renderer);
  };

  const effets = { flouRadial: 0, flash: 0, noir: 0, couleurFlash: uO.uCoulFlash.value };
  const proj = V();
  let cumul = 0;
  let images = 0;
  let aLAise = 0;

  return {
    renderer, scene, camera, effets,
    dessiner: (t) => {
      camera.updateMatrixWorld();
      renderer.setRenderTarget(rtScene);
      renderer.clear();
      renderer.render(scene, camera);

      uL.tScene.value = rtScene.texture;
      uL.tProf.value = rtScene.depthTexture;
      uL.uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      uL.uInvVP.value.copy(uL.uVP.value).invert();
      uL.uCam.value.copy(camera.position);
      camera.getWorldDirection(uL.uAvant.value);
      uL.uTrou.value.copy(t.position);
      uL.uN.value.copy(t.normale).normalize();
      uL.uCoul.value.copy(t.couleur);
      uL.uR.value = t.rayon;
      uL.uPres.value = camera.near;
      uL.uLoin.value = camera.far;
      uL.uTemps.value = t.temps;
      uL.uEclat.value = t.eclat;
      uL.uExt.value = Math.max(3.2, t.etendue * 2.6);
      uL.uJets.value = t.jets;
      passe(mLent, rtLent);

      if (NIVEAUX[niveau].halo) {
        uS.tIm.value = rtLent.texture;
        uS.uPx.value.set(1 / rtLent.width, 1 / rtLent.height);
        passe(mSeuil, rtA1);
        const flou = (src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget, x: number, y: number) => {
          uF.tIm.value = src.texture;
          uF.uDir.value.set(x / src.width, y / src.height);
          passe(mFlou, dst);
        };
        flou(rtA1, rtB1, 1, 0);
        flou(rtB1, rtA1, 0, 1);
        flou(rtA1, rtB2, 1.5, 0);
        flou(rtB2, rtA2, 0, 1);
        flou(rtA2, rtB2, 1.8, 0);
        flou(rtB2, rtA2, 0, 1.8);
      }
      proj.copy(t.position).project(camera);
      uO.uCentre.value.set(proj.x * 0.5 + 0.5, proj.y * 0.5 + 0.5);
      uO.uFlouRadial.value = effets.flouRadial;
      uO.uFlash.value = effets.flash;
      uO.uNoir.value = effets.noir;
      uO.uGrain.value = (t.temps * 0.37) % 1;
      passe(mFinal, null);
    },
    reglerUnivers: (u) => {
      uO.uTeinte.value = u.teinte;
      uO.uSat.value = u.saturation;
      uO.uContraste.value = u.contraste;
      uO.uNiveaux.value = u.niveaux;
      uO.uNegatif.value = u.negatif;
    },
    mesurer: (dt) => {
      if (qualiteForcee !== null || dt > 0.5) return;
      cumul += dt;
      images += 1;
      if (cumul < 2.5) return;
      const ms = (cumul / images) * 1000;
      cumul = 0;
      images = 0;
      if (ms > 29 && niveau > 0) {
        plafond = Math.min(plafond, niveau - 1);
        niveau -= 1;
        aLAise = 0;
        ajuster();
      } else if (ms < 19) {
        aLAise += 1;
        if (aLAise >= 5 && niveau < plafond) {
          niveau += 1;
          aLAise = 0;
          ajuster();
        }
      } else aLAise = 0;
    },
    qualite: () => niveau,
    taille: () => ({ l, h }),
    dispose: () => {
      ro.disconnect();
      cv.removeEventListener('webglcontextlost', perdu);
      rtScene.depthTexture?.dispose();
      for (const r of [rtScene, rtLent, rtA1, rtB1, rtA2, rtB2]) r.dispose();
      for (const m of [mLent, mSeuil, mFlou, mFinal]) m.dispose();
      fsq.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      cv.remove();
    },
  };
}
