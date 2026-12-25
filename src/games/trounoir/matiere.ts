import * as THREE from 'three';

/**
 * Matériaux « maréisés » : tous les objets partagent la même déformation gravitationnelle.
 * Plus un point est proche du trou noir, plus il est tiré et enroulé autour : c'est la spaghettification.
 */
export interface UniformesMaree {
  uTrou: { value: THREE.Vector3 };
  uR: { value: number };
  uForce: { value: number };
  uTemps: { value: number };
  /** Distance parcourue, pour le défilement du décor. */
  uDefile: { value: number };
  /** Demi-largeur de la trace dévorée derrière le trou noir. */
  uSillage: { value: number };
  /** Zone dégagée autour du gros morceau : x, z, rayon. */
  uDegage: { value: THREE.Vector3 };
  /** Taille des points selon la hauteur de l'écran. */
  uPoint: { value: number };
}

export const GLSL_MAREE = /* glsl */ `
uniform vec3 uTrou; uniform float uR; uniform float uForce; uniform float uTemps;
uniform float uDefile; uniform float uSillage; uniform vec3 uDegage;
vec3 maree(vec3 p, float force){
  vec3 rel = p - uTrou;
  float d = length(rel) + 1e-4;
  float q = uR / d; q *= q;
  float tir = clamp(force * q * 1.7, 0.0, 0.97);
  float a = force * 1.5 * q;
  a = min(a, 2.6);
  float c = cos(a), s = sin(a);
  rel.xz = mat2(c, -s, s, c) * rel.xz;
  return uTrou + rel * (1.0 - tir);
}
`;

/** Ombre portée, trace brûlée et braises laissées sur le sol. */
export const GLSL_SOL = /* glsl */ `
uniform vec3 uTrou; uniform float uR; uniform float uSillage; uniform float uDefile; uniform float uTemps;
varying vec3 vMonde;
float hS(vec2 p){ p = mod(p, 289.0); return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float nS(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hS(i), hS(i+vec2(1,0)), f.x), mix(hS(i+vec2(0,1)), hS(i+vec2(1,1)), f.x), f.y); }
float calciner(inout vec3 c){
  vec2 q = vMonde.xz - uTrou.xz;
  vec2 m = vec2(vMonde.x, vMonde.z - uDefile);
  float n = nS(m * 0.9) * 0.6 + nS(m * 2.7) * 0.4;
  float bord = uSillage * (0.75 + 0.5 * n);
  float trace = (1.0 - smoothstep(bord * 0.8, bord, abs(q.x))) * smoothstep(-uR * 1.6, uR * 0.6, q.y);
  float rond = 1.0 - smoothstep(bord * 0.7, bord * 1.1, length(q));
  float k = max(trace, rond);
  c = mix(c, vec3(0.035, 0.028, 0.032) * (0.5 + n), k * 0.92);
  c *= 1.0 - 0.6 * exp(-dot(q, q) / (uR * uR * 5.0 + 0.1));
  float lisere = smoothstep(0.55, 0.95, k) * (1.0 - smoothstep(0.95, 1.0, k));
  float fissure = smoothstep(0.045, 0.0, abs(n - 0.5)) * k;
  float vieux = exp(-max(q.y, 0.0) / (3.0 + uR * 3.0));
  return (lisere * 1.6 + fissure * 1.1) * vieux * (0.8 + 0.2 * sin(uTemps * 3.0 + n * 9.0));
}
`;

export interface OptionsMaree {
  /** Force relative de la déformation (1 = objets). */
  force?: number;
  /** Longueur de la boucle de défilement pour les décors instanciés (0 = pas de défilement). */
  boucle?: number;
  /** Les instances sur la trajectoire sont avalées au passage. */
  avalable?: boolean;
  /** Balancement au vent. */
  vent?: number;
  /** Sol : ombre sous le trou noir et trace calcinée derrière lui. */
  sol?: boolean;
}

/** Remplace la projection standard par une projection qui passe par la marée. */
export function mareiser<T extends THREE.Material>(mat: T, u: UniformesMaree, o: OptionsMaree = {}): T {
  const force = (o.force ?? 1).toFixed(3);
  const boucle = o.boucle ?? 0;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    const projection = /* glsl */ `
      vec4 mPos = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        mPos = instanceMatrix * mPos;
        ${boucle > 0 ? `
        float z0 = instanceMatrix[3].z;
        float z1 = mod(z0 + uDefile + ${(boucle * 0.75).toFixed(2)}, ${boucle.toFixed(2)}) - ${(boucle * 0.75).toFixed(2)};
        mPos.z += z1 - z0;
        // Naissance en douceur au loin.
        float nait = smoothstep(${(-boucle * 0.75).toFixed(2)}, ${(-boucle * 0.75 + 7).toFixed(2)}, z1);
        mPos.xyz = mix(vec3(instanceMatrix[3].x, 0.0, z1), mPos.xyz, nait);` : ''}
      #endif
      ${o.vent ? `mPos.x += sin(uTemps * 1.7 + mPos.z * 0.8 + mPos.x) * ${o.vent.toFixed(3)} * mPos.y;` : ''}
      mPos = modelMatrix * mPos;
      #if defined(USE_INSTANCING)
        ${o.avalable ? `
        vec3 org = (modelMatrix * vec4(instanceMatrix[3].x, instanceMatrix[3].y, ${boucle > 0 ? 'z1' : 'instanceMatrix[3].z'}, 1.0)).xyz;
        float lat = abs(org.x - uTrou.x);
        float av = smoothstep(uTrou.z - uR * 2.4, uTrou.z - uR * 0.2, org.z) * (1.0 - smoothstep(uSillage * 0.8, uSillage * 1.15, lat));
        mPos.xyz = mix(mPos.xyz, uTrou, av);
        float dg = 1.0 - smoothstep(uDegage.z * 0.75, uDegage.z + 0.01, distance(org.xz, uDegage.xy));
        mPos.xyz = mix(mPos.xyz, org, dg);` : ''}
      #endif
      mPos.xyz = maree(mPos.xyz, uForce * ${force});
      ${o.sol ? 'vMonde = mPos.xyz;' : ''}
      vec4 mvPosition = viewMatrix * mPos;
      gl_Position = projectionMatrix * mvPosition;
    `;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${GLSL_MAREE}\n${o.sol ? 'varying vec3 vMonde; float lueur = 0.0;' : 'attribute float lueur;'} varying float vLueur;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vLueur = lueur;')
      .replace('#include <project_vertex>', projection);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vLueur;${o.sol ? GLSL_SOL : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${o.sol ? '\n float braise = calciner(diffuseColor.rgb);' : ''}`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         totalEmissiveRadiance += ${o.sol ? 'vec3(1.0, 0.32, 0.06) * braise' : 'diffuseColor.rgb * vLueur'};`,
      );
  };
  mat.customProgramCacheKey = () => `maree-${force}-${boucle}-${o.avalable ? 1 : 0}-${o.vent ?? 0}-${o.sol ? 1 : 0}`;
  return mat;
}

/** Matériau commun de tous les objets : couleurs par sommet, facettes, lueur par sommet. */
export const matiereObjets = (u: UniformesMaree, o: OptionsMaree = {}): THREE.MeshLambertMaterial =>
  mareiser(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), u, o);

// ---------------------------------------------------------------------------
// Points lumineux (étoiles, galaxies, poussières)
// ---------------------------------------------------------------------------
export function matierePoints(u: UniformesMaree, boucle = 0, force = 1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...u, uOpacite: { value: 1 } },
    vertexShader: /* glsl */ `
      ${GLSL_MAREE}
      attribute vec3 teinte; attribute float grain;
      uniform float uPoint;
      varying vec3 vC; varying float vA;
      void main(){
        vec3 p = position;
        ${boucle > 0 ? `p.z = mod(p.z + uDefile + ${(boucle * 0.75).toFixed(1)}, ${boucle.toFixed(1)}) - ${(boucle * 0.75).toFixed(1)};` : ''}
        vec4 w = modelMatrix * vec4(p, 1.0);
        w.xyz = maree(w.xyz, uForce * ${force.toFixed(2)});
        vec4 mv = viewMatrix * w;
        gl_Position = projectionMatrix * mv;
        float taille = length(modelMatrix[0].xyz);
        gl_PointSize = clamp(grain * taille * uPoint / max(0.1, -mv.z), 1.0, 150.0);
        vC = teinte;
        vA = ${boucle > 0 ? `smoothstep(${(-boucle * 0.75).toFixed(1)}, ${(-boucle * 0.6).toFixed(1)}, p.z)` : '1.0'};
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC; varying float vA; uniform float uOpacite;
      void main(){
        vec2 q = gl_PointCoord - 0.5;
        float d = length(q) * 2.0;
        float a = exp(-d * d * 5.0) * smoothstep(1.0, 0.7, d);
        gl_FragColor = vec4(vC * a * vA * uOpacite, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** Fabrique un nuage de points à partir d'une fonction (index → position, couleur, taille). */
export function nuage(
  n: number,
  mat: THREE.Material,
  f: (i: number, pos: THREE.Vector3, col: THREE.Color) => number,
): THREE.Points {
  const p = new Float32Array(n * 3);
  const c = new Float32Array(n * 3);
  const g = new Float32Array(n);
  const pos = new THREE.Vector3();
  const col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    g[i] = f(i, pos, col);
    pos.toArray(p, i * 3);
    col.toArray(c, i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  geo.setAttribute('teinte', new THREE.BufferAttribute(c, 3));
  geo.setAttribute('grain', new THREE.BufferAttribute(g, 1));
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}
