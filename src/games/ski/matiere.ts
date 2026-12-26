import * as THREE from 'three';

/** Lumière, brume et heure : partagées par toutes les matières du jeu. */
export interface Lumiere {
  uSoleil: { value: THREE.Vector3 };
  uBrume: { value: THREE.Color };
  uBrumeSoleil: { value: THREE.Color };
  uDensite: { value: number };
  uNuit: { value: number };
  uTemps: { value: number };
  uNuage: { value: THREE.Color };
  uNuageOmbre: { value: THREE.Color };
  uTorche: { value: THREE.Vector4 };
  uTorcheCoul: { value: THREE.Color };
  uVillage: { value: number };
  uNocturne: { value: number };
  uPistes: { value: THREE.Vector3 };
  uDame: { value: number };
  uBruit: { value: THREE.DataTexture };
}

/** Bruit répétable : hauteur en R, second bruit en G, pentes de R en B et A. */
function textureBruit(): THREE.DataTexture {
  const n = 256;
  const h = new Float32Array(n * n);
  const g = new Float32Array(n * n);
  const couche = (dest: Float32Array, pas: number, amp: number) => {
    const m = n / pas;
    const r = Float32Array.from({ length: m * m }, Math.random);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = Math.floor(x / pas);
        const j = Math.floor(y / pas);
        let u = x / pas - i;
        let v = y / pas - j;
        u = u * u * (3 - 2 * u);
        v = v * v * (3 - 2 * v);
        const a = r[j * m + i];
        const b = r[j * m + ((i + 1) % m)];
        const c = r[((j + 1) % m) * m + i];
        const d = r[((j + 1) % m) * m + ((i + 1) % m)];
        dest[y * n + x] += amp * (a + (b - a) * u + (c - a + (a - b - c + d) * u) * v);
      }
  };
  for (const [pas, amp] of [[64, 0.42], [32, 0.27], [16, 0.15], [8, 0.09], [4, 0.05], [2, 0.02]]) {
    couche(h, pas, amp);
    couche(g, pas, amp);
  }
  const t = new Uint8Array(n * n * 4);
  const o = (v: number) => Math.max(0, Math.min(255, v * 255));
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const dx = h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)];
      const dy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x];
      t.set([o((h[i] - 0.5) * 1.7 + 0.5), o((g[i] - 0.5) * 1.7 + 0.5), o(dx * 5 + 0.5), o(dy * 5 + 0.5)], i * 4);
    }
  const tex = new THREE.DataTexture(t, n, n);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function creerLumiere(): Lumiere {
  return {
    uSoleil: { value: new THREE.Vector3(0, 1, 0) },
    uBrume: { value: new THREE.Color() },
    uBrumeSoleil: { value: new THREE.Color() },
    uDensite: { value: 0.00015 },
    uNuit: { value: 0 },
    uTemps: { value: 0 },
    uNuage: { value: new THREE.Color() },
    uNuageOmbre: { value: new THREE.Color() },
    uTorche: { value: new THREE.Vector4(0, 0, 0, 0) },
    uTorcheCoul: { value: new THREE.Color(1, 0.5, 0.18) },
    uVillage: { value: 0 },
    uNocturne: { value: 0 },
    uPistes: { value: new THREE.Vector3(1, 0, 0) },
    uDame: { value: 0.6 },
    uBruit: { value: textureBruit() },
  };
}

export const GLSL_LUMIERE = /* glsl */ `
  uniform vec3 uSoleil, uBrume, uBrumeSoleil, uNuage, uNuageOmbre, uTorcheCoul, uPistes;
  uniform vec4 uTorche;
  uniform float uDensite, uNuit, uTemps, uVillage, uNocturne, uDame;
  uniform sampler2D uBruit;
  vec3 brumer(vec3 c, vec3 p) {
    vec3 v = p - cameraPosition;
    float d = length(v);
    float s = max(dot(v / max(d, 0.01), uSoleil), 0.0);
    float b = 1.0 - exp(-d * uDensite);
    return mix(c, mix(uBrume, uBrumeSoleil, s * s * s), b);
  }
  vec3 torche(vec3 p) {
    vec3 v = p - uTorche.xyz;
    return uTorcheCoul * uTorche.w / (1.0 + dot(v, v) * 0.08);
  }`;

interface Options {
  /** Lignes ajoutées à la couleur de base, avant l'éclairage. */
  couleur?: string;
  /** Lignes qui modifient `normal` (repère caméra). */
  normale?: string;
  /** Lignes ajoutées à `outgoingLight`. */
  fin?: string;
  attributs?: string;
  varyings?: string;
  sommet?: string;
  lueur?: boolean;
}

/** Branche une matière Lambert de three sur la lumière commune, dans l'espace linéaire, avant le rendu des tons. */
export function brancher(m: THREE.MeshLambertMaterial, u: Lumiere, o: Options = {}): THREE.MeshLambertMaterial {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    const va = `varying vec3 vMonde;\nvarying vec3 vNorm;\n${o.lueur ? 'varying vec3 vLueur;\n' : ''}${o.varyings ?? ''}`;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${va}\n${o.lueur ? 'attribute vec3 lueur;\n' : ''}${o.attributs ?? ''}`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 pMonde = vec4(transformed, 1.0);
        vec3 nMonde = objectNormal;
        #ifdef USE_INSTANCING
          pMonde = instanceMatrix * pMonde;
          nMonde = mat3(instanceMatrix) * nMonde;
        #endif
        vMonde = (modelMatrix * pMonde).xyz;
        vNorm = mat3(modelMatrix) * nMonde;
        ${o.lueur ? 'vLueur = lueur;' : ''}
        ${o.sommet ?? ''}`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL_LUMIERE}\n${va}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${o.couleur ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.normale ?? ''}`)
      .replace(
        '#include <opaque_fragment>',
        `outgoingLight += diffuseColor.rgb * torche(vMonde);
        ${o.lueur ? 'outgoingLight += vLueur * (0.04 + 1.5 * uNuit);' : ''}
        ${o.fin ?? ''}
        outgoingLight = brumer(outgoingLight, vMonde);
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `ski${o.couleur ?? ''}${o.fin ?? ''}${o.lueur ? 1 : 0}`;
  return m;
}

/** Neige, roche et pistes damées. Sert aussi aux montagnes lointaines. */
export function matiereNeige(u: Lumiere): THREE.MeshLambertMaterial {
  return brancher(new THREE.MeshLambertMaterial({ color: 0xffffff }), u, {
    attributs: 'attribute vec4 zones;\n',
    varyings: 'varying vec4 vZones;\n',
    sommet: 'vZones = zones;',
    couleur: /* glsl */ `
      vec3 nm = normalize(vNorm);
      float dist = length(vMonde - cameraPosition);
      vec4 b1 = texture2D(uBruit, vMonde.xz * 0.0011);
      vec4 b2 = texture2D(uBruit, vMonde.xz * 0.0083 + 0.37);
      vec4 b3 = texture2D(uBruit, vMonde.xz * 0.061);
      vec4 b4 = texture2D(uBruit, vMonde.xz * 0.37);
      vec4 b5 = texture2D(uBruit, mat2(0.8, 0.6, -0.6, 0.8) * vMonde.xz * 0.0031 + vMonde.y * 0.0017);
      // De loin, le grain fin laisse la place au grand : sinon le motif se répète à l'œil
      float fin = 1.0 - smoothstep(90.0, 520.0, dist);
      float grain = mix(b5.r, b3.r, fin);
      float grain2 = mix(b5.g, b3.g, fin);
      float dame = clamp(dot(vZones.xyz, uPistes), 0.0, 1.0);
      float roche = smoothstep(0.27, 0.36, 1.0 - nm.y + (b2.r - 0.5) * 0.16 + (grain - 0.5) * 0.22 + (b1.g - 0.5) * 0.16);
      roche *= 1.0 - max(max(vZones.x, vZones.y), vZones.z);
      float strates = texture2D(uBruit, vec2(vMonde.y * 0.017 + b2.g * 0.3, vMonde.x * 0.0009)).r;
      vec3 pierre = mix(vec3(0.075, 0.075, 0.095), vec3(0.25, 0.225, 0.215), strates * 0.65 + grain2 * 0.5);
      // La neige s'accroche aux vires
      pierre = mix(pierre, vec3(0.80, 0.85, 0.93), smoothstep(0.58, 0.72, grain + nm.y * 0.22));
      vec3 poudre = mix(vec3(0.70, 0.78, 0.92), vec3(0.90, 0.92, 0.96), b2.r * 0.55 + grain2 * 0.45);
      vec3 velours = vec3(0.77, 0.83, 0.94);
      float cotes = sin(vMonde.x * 21.0) * (1.0 - smoothstep(6.0, 34.0, dist)) * uDame;
      // Plaques de neige soufflée, étirées en travers : elles défilent sous les skis
      float plaques = texture2D(uBruit, vMonde.xz * vec2(0.035, 0.11)).g;
      velours *= 1.0 + cotes * 0.075 + (plaques - 0.5) * 0.30 * (1.0 - smoothstep(40.0, 160.0, dist)) + (b4.r - 0.5) * 0.10 * (1.0 - smoothstep(8.0, 40.0, dist));
      diffuseColor.rgb = mix(mix(poudre, velours, dame), pierre, roche);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.51, 0.70), vZones.w * 0.42 * (1.0 - roche));`,
    normale: /* glsl */ `
      {
        vec2 g = (b3.ba - 0.5) * (1.0 - smoothstep(120.0, 500.0, dist)) * 0.8
               + (b4.ba - 0.5) * (1.0 - smoothstep(10.0, 70.0, dist)) * 0.9
               + (b2.ba - 0.5) * 0.9;
        g *= mix(1.0, 0.22, dame) * (1.0 + roche * 1.6);
        normal = normalize(normal - (viewMatrix * vec4(g.x, 0.0, g.y, 0.0)).xyz);
      }`,
    fin: /* glsl */ `
      {
        // Cristaux qui scintillent tout près
        float pres = 1.0 - smoothstep(6.0, 26.0, dist);
        if (pres > 0.0) {
          vec2 c = floor(vMonde.xz * 24.0);
          float h = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453);
          vec3 v = normalize(cameraPosition - vMonde);
          float s = pow(max(0.0, sin(h * 700.0 + dot(v, vec3(41.0, 23.0, 37.0)))), 24.0);
          outgoingLight += step(0.972, h) * s * pres * (1.0 - roche) * reflectedLight.directDiffuse * 2.6;
        }
        // Lumières du village et des pistes éclairées
        vec2 q = (vMonde.xz - vec2(0.0, -25.0)) / vec2(120.0, 90.0);
        outgoingLight += diffuseColor.rgb * vec3(1.0, 0.58, 0.26) * uVillage * uNuit * 0.55 * exp(-dot(q, q) * 1.4) * (0.55 + 0.9 * b3.r);
        float poteau = 0.35 + 0.65 * pow(0.5 + 0.5 * cos(vMonde.z * 0.1047), 1.5);
        outgoingLight += diffuseColor.rgb * vec3(1.0, 0.86, 0.66) * dame * uNocturne * uNuit * 0.75 * poteau;
        // Le relief se noie dans la mer de nuages
        float nu = smoothstep(-22.0, -66.0, vMonde.y + (b2.r - 0.5) * 34.0 + (b1.r - 0.5) * 30.0);
        outgoingLight = mix(outgoingLight, mix(uNuageOmbre, uNuage, 0.55 + 0.4 * b2.g), nu);
      }`,
  });
}

/** Bâtiments, remontées, personnages : couleurs par sommet et fenêtres qui s'allument. */
export const matiereObjets = (u: Lumiere) =>
  brancher(new THREE.MeshLambertMaterial({ vertexColors: true }), u, {
    lueur: true,
    // La neige renvoie la lumière : à contre-jour, le skieur garde ses couleurs
    fin: `outgoingLight += diffuseColor.rgb * uNuage * 0.30 * (1.0 - 0.75 * uNuit);
      vec2 qv = (vMonde.xz - vec2(0.0, -25.0)) / vec2(150.0, 110.0);
      outgoingLight += diffuseColor.rgb * vec3(1.0, 0.6, 0.3) * uVillage * uNuit * 0.42 * exp(-dot(qv, qv));`,
  });

/** Halos des lampes : remplace un effet de flou plein écran, trop lourd sur téléphone. */
export function matiereHalos(u: Lumiere): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...u, uEchelle: { value: 600 }, uForce: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 teinte; attribute float taille;
      uniform float uEchelle, uTemps; varying vec3 vC;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * p;
        float d = max(1.0, -p.z);
        gl_PointSize = clamp(taille * uEchelle / d, 1.6, 420.0);
        vC = teinte * (0.93 + 0.07 * sin(uTemps * 7.0 + position.x * 3.1 + position.z)) * min(1.0, 900.0 / d + 0.25);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNuit, uForce; varying vec3 vC;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        if (r > 1.0) discard;
        float a = pow(1.0 - r, 2.6) * 0.55 + smoothstep(0.17, 0.05, r) * 1.2;
        gl_FragColor = vec4(vC * a * uForce * smoothstep(0.05, 0.6, uNuit), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}
