import * as THREE from 'three';
import { GLSL_LUMIERE, type Lumiere } from './matiere';
import { lisser, mixer } from './relief';

interface Teinte {
  h: number;
  zenith: string;
  horizon: string;
  soleil: string;
  force: number;
  /** Hauteur du soleil (degrés). */
  elev: number;
  ambiance: string;
  amb: number;
  rebond: string;
  nuage: string;
  nuageOmbre: string;
  nuit: number;
}

const HEURES: Teinte[] = [
  { h: 0, zenith: '#2c56a4', horizon: '#ffb898', soleil: '#ffc6a0', force: 3.6, elev: 8, ambiance: '#7c98e0', amb: 1.1, rebond: '#c3b4c6', nuage: '#ffd3c0', nuageOmbre: '#8f9cc8', nuit: 0.25 },
  { h: 0.14, zenith: '#0f4fb4', horizon: '#8fc0ec', soleil: '#ffe9c6', force: 4.3, elev: 23, ambiance: '#6fa0f0', amb: 1.05, rebond: '#a8bfe6', nuage: '#ffffff', nuageOmbre: '#a9c0e0', nuit: 0 },
  { h: 0.48, zenith: '#0a46aa', horizon: '#84baec', soleil: '#fff1da', force: 4.3, elev: 32, ambiance: '#6ea2f4', amb: 1.05, rebond: '#a8c0ea', nuage: '#ffffff', nuageOmbre: '#a9c4e6', nuit: 0 },
  { h: 0.68, zenith: '#1a4ca4', horizon: '#ffd49a', soleil: '#ffdba6', force: 4.6, elev: 17, ambiance: '#6c90e4', amb: 1.0, rebond: '#dccfc6', nuage: '#ffeccb', nuageOmbre: '#a0acd0', nuit: 0.08 },
  { h: 0.81, zenith: '#2a3f8e', horizon: '#ffa05c', soleil: '#ffb576', force: 4.2, elev: 8, ambiance: '#6a7cd4', amb: 1.0, rebond: '#b58ca8', nuage: '#ffb48c', nuageOmbre: '#7a78b4', nuit: 0.55 },
  { h: 0.9, zenith: '#1d2860', horizon: '#c26a86', soleil: '#ff7d5a', force: 0.25, elev: -1, ambiance: '#5a68b4', amb: 1.05, rebond: '#5a4c80', nuage: '#a87aa4', nuageOmbre: '#4b4e8c', nuit: 0.9 },
  { h: 0.97, zenith: '#0a1235', horizon: '#2c3f7c', soleil: '#a9c0ff', force: 0.85, elev: -12, ambiance: '#4158a8', amb: 0.75, rebond: '#2c3a70', nuage: '#5468a4', nuageOmbre: '#1e2c5c', nuit: 1 },
  { h: 1.2, zenith: '#0a1235', horizon: '#2c3f7c', soleil: '#a9c0ff', force: 0.85, elev: -12, ambiance: '#4158a8', amb: 0.75, rebond: '#2c3a70', nuage: '#5468a4', nuageOmbre: '#1e2c5c', nuit: 1 },
];
HEURES.push({ ...HEURES[0], h: 1.28 });

const LUNE = new THREE.Vector3(-0.42, 0.55, -0.72).normalize();

export interface Ciel {
  groupe: THREE.Group;
  soleil: THREE.DirectionalLight;
  regler: (h: number) => void;
  suivre: (cam: THREE.Vector3) => void;
}

export function creerCiel(u: Lumiere): Ciel {
  const groupe = new THREE.Group();
  const zenith = { value: new THREE.Color() };
  const horizon = { value: new THREE.Color() };
  const cSoleil = { value: new THREE.Color() };
  const eclat = { value: 1 };
  const lune = { value: LUNE };

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(15000, 32, 20),
    new THREE.ShaderMaterial({
      uniforms: { ...u, uZenith: zenith, uHorizon: horizon, uCSoleil: cSoleil, uEclat: eclat, uLune: lune },
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        ${GLSL_LUMIERE}
        uniform vec3 uZenith, uHorizon, uCSoleil, uLune; uniform float uEclat; varying vec3 vD;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          vec3 d = normalize(vD);
          float y = max(d.y, 0.0);
          vec3 c = mix(uHorizon, uZenith, 1.0 - exp(-y * 4.2));
          float s = max(dot(d, uSoleil), 0.0);
          // Lueur du couchant, puis disque
          c += uCSoleil * uEclat * (pow(s, 5.0) * 0.16 + pow(s, 60.0) * 0.45 + smoothstep(0.9993, 0.9997, s) * 9.0);
          vec2 q = d.xz / (d.y + 0.16);
          float voile = texture2D(uBruit, q * vec2(0.055, 0.13) + uTemps * 0.0006).r * 0.62 + texture2D(uBruit, q * vec2(0.21, 0.4) - uTemps * 0.0009).g * 0.38;
          float cirrus = smoothstep(0.50, 0.82, voile) * smoothstep(0.02, 0.3, d.y);
          c = mix(c, uNuage * 0.95 + uCSoleil * uEclat * pow(s, 8.0) * 0.5, cirrus * mix(0.6, 0.28, uNuit));
          if (uNuit > 0.3) {
            float n = smoothstep(0.3, 1.0, uNuit);
            vec2 e = vec2(atan(d.x, d.z) * 95.0, d.y * 190.0);
            vec2 k = floor(e);
            float h = h2(k);
            vec2 o = fract(e) - vec2(h2(k + 7.0), h2(k + 13.0)) * 0.7 - 0.15;
            float et = step(0.93, h) * smoothstep(0.13, 0.0, length(o)) * (0.65 + 0.35 * sin(uTemps * 2.2 + h * 90.0));
            c += vec3(0.85, 0.92, 1.0) * et * n * smoothstep(0.0, 0.2, d.y) * (1.0 - cirrus) * (0.5 + h2(k + 3.0) * 1.6);
            float l = max(dot(d, uLune), 0.0);
            c += vec3(0.75, 0.84, 1.0) * n * (pow(l, 420.0) * 0.5 + pow(l, 22.0) * 0.07 + smoothstep(0.99965, 0.9998, l) * 1.7);
            // Aurore discrète au-dessus de la Cime
            float a = atan(d.x, d.z);
            float r = texture2D(uBruit, vec2(a * 0.32 + uTemps * 0.0022, uTemps * 0.003)).r;
            float bande = 0.24 + (r - 0.5) * 0.5;
            float ri = d.y - bande;
            float plis = 0.35 + 0.65 * texture2D(uBruit, vec2(a * 2.6 + r, uTemps * 0.011)).g;
            float au = smoothstep(-0.02, 0.03, ri) * exp(-max(ri, 0.0) * 6.5) * plis * smoothstep(1.7, 0.5, abs(a));
            c += mix(vec3(0.10, 0.95, 0.55), vec3(0.45, 0.25, 0.95), smoothstep(0.0, 0.3, ri)) * au * 0.34 * smoothstep(0.75, 1.0, uNuit);
          }
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb += (h2(gl_FragCoord.xy) - 0.5) / 255.0;
        }`,
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = -2;

  const mer = new THREE.Mesh(
    new THREE.PlaneGeometry(29000, 29000).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { ...u, uCSoleil: cSoleil, uEclat: eclat },
      vertexShader: 'varying vec3 vP; void main(){ vec4 m = modelMatrix * vec4(position, 1.0); vP = m.xyz; gl_Position = projectionMatrix * viewMatrix * m; }',
      fragmentShader: /* glsl */ `
        ${GLSL_LUMIERE}
        uniform vec3 uCSoleil; uniform float uEclat; varying vec3 vP;
        void main() {
          vec2 p = vP.xz + vec2(uTemps * 2.4, uTemps * 0.9);
          vec4 a = texture2D(uBruit, p * 0.00017);
          vec4 b = texture2D(uBruit, p * 0.0009 + 0.3);
          vec4 e = texture2D(uBruit, p * 0.0041);
          float loin = 1.0 - smoothstep(500.0, 4500.0, length(vP - cameraPosition));
          vec2 g = (a.ba - 0.5) * 2.2 + (b.ba - 0.5) * 1.5 + (e.ba - 0.5) * 0.8 * loin;
          vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
          float l = clamp(dot(n, uSoleil) * 0.75 + 0.42, 0.0, 1.0);
          float bosse = a.r * 0.5 + b.r * 0.35 + e.r * 0.15;
          vec3 c = mix(uNuageOmbre, uNuage, clamp(l * 0.62 + (bosse - 0.35) * 0.9, 0.0, 1.0));
          vec3 v = normalize(vP - cameraPosition);
          c += uCSoleil * uEclat * pow(max(dot(v, uSoleil), 0.0), 9.0) * 0.28;
          gl_FragColor = vec4(brumer(c, vP), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  mer.position.set(0, -62, 1500);
  mer.renderOrder = 3;

  const soleil = new THREE.DirectionalLight(0xffffff, 3);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  groupe.add(dome, mer, soleil, soleil.target, hemi);

  const a = new THREE.Color();
  const melange = (dest: THREE.Color, x: string, y: string, t: number) => dest.set(x).lerp(a.set(y), t);

  return {
    groupe,
    soleil,
    suivre: (cam) => {
      dome.position.copy(cam);
    },
    regler: (h0) => {
      const h = ((h0 % 1.28) + 1.28) % 1.28;
      let i = 0;
      while (i < HEURES.length - 2 && HEURES[i + 1].h <= h) i++;
      const p = HEURES[i];
      const q = HEURES[i + 1];
      const t = lisser(p.h, q.h, h);
      melange(zenith.value, p.zenith, q.zenith, t);
      melange(horizon.value, p.horizon, q.horizon, t);
      melange(cSoleil.value, p.soleil, q.soleil, t);
      melange(u.uNuage.value, p.nuage, q.nuage, t);
      melange(u.uNuageOmbre.value, p.nuageOmbre, q.nuageOmbre, t);
      melange(hemi.color, p.ambiance, q.ambiance, t);
      melange(hemi.groundColor, p.rebond, q.rebond, t);
      hemi.intensity = mixer(p.amb, q.amb, t);
      u.uNuit.value = mixer(p.nuit, q.nuit, t);
      // Le soleil traverse le ciel côté vallée : on descend face à lui
      const elev = (mixer(p.elev, q.elev, t) * Math.PI) / 180;
      const az = mixer(-1.25, 0.95, Math.min(1, h / 0.85));
      const force = mixer(p.force, q.force, t);
      eclat.value = Math.min(1, force / 3.4) * (elev > -0.05 ? 1 : 0);
      const sol = u.uSoleil.value;
      sol.set(Math.sin(az) * Math.cos(elev), Math.sin(elev), -Math.cos(az) * Math.cos(elev));
      u.uBrume.value.copy(horizon.value).lerp(zenith.value, 0.35);
      u.uBrumeSoleil.value.copy(horizon.value).lerp(cSoleil.value, 0.45 * eclat.value);
      soleil.color.copy(cSoleil.value);
      soleil.intensity = force;
      if (elev < -0.02) soleil.position.copy(LUNE);
      else soleil.position.copy(sol);
      soleil.position.y = Math.max(0.09, soleil.position.y);
      soleil.position.normalize();
    },
  };
}
