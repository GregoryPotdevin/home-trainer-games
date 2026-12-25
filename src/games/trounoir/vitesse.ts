import * as THREE from 'three';
import { GLSL_MAREE, type UniformesMaree } from './matiere';

/** Réglages de la sensation de vitesse. Purement visuels : ils ne changent ni les gains ni l'effort. */
export const ALLURE = {
  /** Défilement = vitesse du décor × (base + gain × part de FTP). */
  base: 2.2,
  gain: 5.4,
  menu: 1.6,
  /** Le gros morceau freine à peine : on le remorque. */
  morceau: 0.85,
  emballement: 1.7,
  transition: 0.8,
  /** Coup d'accélérateur quand un gros morceau cède. */
  elan: 0.9,
  /** Facteur de défilement considéré comme « vite » (allure = 1). */
  repere: 6.5,
} as const;

const NB = 260;
const LONGUEUR = 96;
const BLANC = new THREE.Color(1, 1, 1);

export interface Filets {
  mesh: THREE.Mesh;
  regler: (allure: number, couleur: THREE.Color, force: number, spatial: boolean, l: number, h: number) => void;
  dispose: () => void;
}

/** Filets de matière qui filent le long du trajet et s'enroulent autour du trou noir. Un seul appel de dessin. */
export function creerFilets(u: UniformesMaree): Filets {
  const pos = new Float32Array(NB * 4 * 3);
  const coin = new Float32Array(NB * 4 * 3);
  const idx: number[] = [];
  for (let i = 0; i < NB; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 3 + Math.pow(Math.random(), 0.8) * 13;
    const z = Math.random() * LONGUEUR;
    const alea = Math.random();
    for (let k = 0; k < 4; k++) {
      pos.set([Math.cos(a) * r, Math.sin(a) * r * 0.7, z], (i * 4 + k) * 3);
      coin.set([k & 1 ? 1 : -1, k >> 1, alea], (i * 4 + k) * 3);
    }
    const b = i * 4;
    idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('coin', new THREE.BufferAttribute(coin, 3));
  geo.setIndex(idx);
  const uF = {
    uLong: { value: 1 }, uAlpha: { value: 0 }, uCoulF: { value: new THREE.Color(1, 1, 1) },
    uEcran: { value: new THREE.Vector2(1, 1) }, uSpatial: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...u, ...uF },
    vertexShader: /* glsl */ `
      ${GLSL_MAREE}
      attribute vec3 coin;
      uniform float uLong, uSpatial; uniform vec2 uEcran;
      varying float vA; varying float vB;
      void main(){
        float z = mod(position.z + uDefile * (1.15 + coin.z * 0.5), ${LONGUEUR.toFixed(1)}) - ${(LONGUEUR * 0.78).toFixed(2)};
        float y = uSpatial > 0.5 ? uTrou.y + position.y : 0.25 + abs(position.y);
        vec3 a = vec3(position.x, y, z);
        vec3 b = a - vec3(0.0, 0.0, uLong * (0.5 + coin.z));
        vec4 va = viewMatrix * vec4(maree(a, uForce * 0.8), 1.0);
        vec4 vb = viewMatrix * vec4(maree(b, uForce * 0.8), 1.0);
        float pres = min(-va.z, -vb.z);
        vec4 ca = projectionMatrix * va, cb = projectionMatrix * vb;
        vec2 d = (ca.xy / ca.w - cb.xy / cb.w) * uEcran;
        vec2 n = normalize(vec2(-d.y, d.x) + 1e-5);
        vec4 c = coin.y < 0.5 ? ca : cb;
        c.xy += n * coin.x * clamp(uSpatial > 0.5 ? 34.0 / max(pres, 0.1) : 24.0 / max(pres, 0.1), 0.8, 3.6) / uEcran * c.w;
        // Trop près de la caméra : le filet disparaît au lieu de barrer l'écran.
        gl_Position = pres < 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : c;
        vA = smoothstep(1.0, 3.5, pres) * smoothstep(${(-LONGUEUR * 0.78).toFixed(1)}, ${(-LONGUEUR * 0.45).toFixed(1)}, z) * (0.45 + 0.55 * coin.z);
        vB = coin.y;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAlpha; uniform vec3 uCoulF; varying float vA; varying float vB;
      void main(){ gl_FragColor = vec4(uCoulF * vA * uAlpha * (1.0 - vB) * (1.0 - vB * 0.6), 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return {
    mesh,
    regler: (allure, couleur, force, spatial, l, h) => {
      const k = Math.max(0, Math.min(1.8, allure - 0.25));
      mesh.visible = k > 0.02 && force > 0.01;
      uF.uLong.value = 0.8 + k * (spatial ? 7.5 : 4.2);
      uF.uAlpha.value = Math.min(1, k) * force;
      uF.uCoulF.value.copy(couleur).lerp(BLANC, 0.45);
      uF.uEcran.value.set(l, h);
      uF.uSpatial.value = spatial ? 1 : 0;
    },
    dispose: () => { geo.dispose(); mat.dispose(); },
  };
}
