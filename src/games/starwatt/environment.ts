import * as THREE from 'three';
import {
  PALETTE,
  TRENCH_HEIGHT,
  TRENCH_SEGMENT_COUNT,
  TRENCH_SEGMENT_LENGTH,
  TRENCH_TOTAL_LENGTH,
  TRENCH_WIDTH,
} from './constants';
import type { StarWattTextures } from './textures';

interface SkyAsteroid {
  mesh: THREE.Mesh;
  rotSpeed: THREE.Vector3;
  driftSpeed: number;
  baseY: number;
  bobPhase: number;
}

export interface StarWattEnvironment {
  group: THREE.Group;
  update: (dt: number, elapsed: number, forwardSpeed: number, shipY: number, shipX: number) => void;
  setBossAtmosphere: (intensity: number) => void;
  dispose: () => void;
}

/** Custom GLSL cosmic nebula sky dome (turquoise-emerald rift + violet/indigo clouds) */
function createNebulaSkyDome(): {
  mesh: THREE.Mesh;
  uniforms: {
    uTime: { value: number };
    uBossTint: { value: number };
  };
} {
  const uniforms = {
    uTime: { value: 0 },
    uBossTint: { value: 0 },
  };

  const vertexShader = /* glsl */ `
    varying vec3 vWorldDir;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldDir = normalize(position);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const fragmentShader = /* glsl */ `
    uniform float uTime;
    uniform float uBossTint;
    varying vec3 vWorldDir;

    float hash(vec3 p) {
      p = fract(p * 0.3183099 + 0.1);
      p *= 17.0;
      return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
    }

    float noise(vec3 x) {
      vec3 i = floor(x);
      vec3 f = fract(x);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
            mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
        mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
            mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
        f.z
      );
    }

    float fbm(vec3 p) {
      float v = 0.0;
      float a = 0.52;
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = p * 2.04 + vec3(1.7, -2.3, 0.9);
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec3 d = normalize(vWorldDir);
      vec3 drift = vec3(uTime * 0.012, uTime * 0.006, -uTime * 0.018);

      float n1 = fbm(d * 3.2 + drift);
      float n2 = fbm(d * 6.5 - drift * 0.7 + vec3(n1 * 1.4));

      // Deep space indigo base
      vec3 col = vec3(0.02, 0.04, 0.09);

      // Violet / magenta outer nebula bands
      float violetMask = smoothstep(0.36, 0.78, n1) * smoothstep(-0.1, 0.75, d.y + 0.2);
      vec3 violetCol = mix(vec3(0.24, 0.09, 0.36), vec3(0.46, 0.14, 0.38), n2);
      col += violetCol * violetMask * 0.65;

      // Turquoise / emerald cosmic rift concentrated ahead (-Z) and overhead (+Y)
      float forwardFocus = smoothstep(-0.2, 0.95, -d.z) * smoothstep(-0.15, 0.65, d.y + 0.15);
      float tealCloud = smoothstep(0.32, 0.82, n2) * (0.45 + 0.85 * forwardFocus);
      vec3 tealCol = mix(vec3(0.05, 0.42, 0.54), vec3(0.22, 0.82, 0.78), n1);
      col += tealCol * tealCloud * 0.82;

      // Bright luminous cyan-mint nebula core down the trench horizon
      float coreGlow = pow(max(0.0, dot(d, normalize(vec3(0.05, 0.24, -0.97)))), 5.0);
      col += vec3(0.32, 0.86, 0.84) * coreGlow * (0.45 + 0.55 * n2);

      // Subtle warm golden cosmic dust highlights near the upper sides
      float warmDust = pow(max(0.0, n1 * n2), 2.4) * smoothstep(0.05, 0.6, d.y);
      col += vec3(0.75, 0.42, 0.22) * warmDust * 0.32;

      // Boss dreadnought crimson atmospheric tension tint
      col = mix(col, col + vec3(0.35, 0.04, 0.06) * (0.35 + 0.65 * forwardFocus), uBossTint * 0.55);

      // Crisp micro-stars baked into sky dome
      float starCell = hash(floor(d * 210.0));
      float starMask = smoothstep(0.992, 0.9995, starCell);
      col += vec3(0.85, 0.96, 1.0) * starMask * (0.7 + 0.3 * sin(uTime * 3.0 + starCell * 90.0));

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const geo = new THREE.SphereGeometry(290, 32, 20);
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  return { mesh, uniforms };
}

/** Deterministic craggy low-poly asteroid geometry */
function createCraggyAsteroidGeometry(seed: number, radius: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 1);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = v.clone().normalize();
    const bump =
      1.0 +
      0.22 * Math.sin(n.x * 4.3 + seed) * Math.cos(n.y * 3.7 - seed * 0.7) +
      0.16 * Math.cos(n.z * 5.1 + seed * 1.3);
    v.multiplyScalar(bump);
    // Slightly flatten along one axis for realistic rock silhouette
    v.y *= 0.84;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Build one detailed modular orbital station trench segment */
function buildTrenchSegment(
  geometries: {
    floorGeo: THREE.BoxGeometry;
    skirtGeo: THREE.BoxGeometry;
    wallGeo: THREE.BoxGeometry;
    upperLipGeo: THREE.BoxGeometry;
    pillarGeo: THREE.BoxGeometry;
    shoulderGeo: THREE.BoxGeometry;
    pipeGeo: THREE.CylinderGeometry;
    trussBeamGeo: THREE.BoxGeometry;
    trussDiagGeo: THREE.BoxGeometry;
    amberStripGeo: THREE.BoxGeometry;
    floorLightGeo: THREE.BoxGeometry;
    railGeo: THREE.BoxGeometry;
  },
  materials: {
    hullMat: THREE.MeshStandardMaterial;
    hullDarkMat: THREE.MeshStandardMaterial;
    floorMat: THREE.MeshStandardMaterial;
    pipeMat: THREE.MeshStandardMaterial;
    amberGlowMat: THREE.MeshStandardMaterial;
    cyanGlowMat: THREE.MeshStandardMaterial;
  },
): THREE.Group {
  const seg = new THREE.Group();
  const halfW = TRENCH_WIDTH * 0.5;

  // 1. Main armored floor deck
  const floor = new THREE.Mesh(geometries.floorGeo, materials.floorMat);
  floor.position.set(0, -0.35, 0);
  seg.add(floor);

  // Center raised metal rails
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(geometries.railGeo, materials.hullDarkMat);
    rail.position.set(side * 2.8, 0.08, 0);
    seg.add(rail);
  }

  // 2. Left & Right lower 45-deg chamfer skirts + vertical bulkhead walls + upper lips
  for (const side of [-1, 1]) {
    // Chamfered lower bulkhead skirt
    const skirt = new THREE.Mesh(geometries.skirtGeo, materials.hullMat);
    skirt.position.set(side * (halfW - 1.55), 1.05, 0);
    skirt.rotation.z = side * (Math.PI * 0.25);
    seg.add(skirt);

    // Lower main bulkhead wall
    const wall = new THREE.Mesh(geometries.wallGeo, materials.hullMat);
    wall.position.set(side * (halfW + 0.25), TRENCH_HEIGHT * 0.5 + 0.8, 0);
    seg.add(wall);

    // Heavy armored upper trench coping / rim ledge
    const upperLip = new THREE.Mesh(geometries.upperLipGeo, materials.hullDarkMat);
    upperLip.position.set(side * (halfW - 0.45), TRENCH_HEIGHT - 0.15, 0);
    seg.add(upperLip);

    // 3 horizontal industrial steel pipes tucked into the wall recess
    const pipeYs = [3.6, 4.35, 7.6, 8.35];
    for (let p = 0; p < pipeYs.length; p++) {
      const pipe = new THREE.Mesh(geometries.pipeGeo, materials.pipeMat);
      pipe.rotation.x = Math.PI * 0.5;
      pipe.position.set(side * (halfW - 0.65), pipeYs[p], 0);
      seg.add(pipe);
    }

    // Subtle floor cyan guide strip
    const cyanStrip = new THREE.Mesh(geometries.floorLightGeo, materials.cyanGlowMat);
    cyanStrip.position.set(side * (halfW - 3.3), 0.06, 0);
    seg.add(cyanStrip);
  }

  // 3. Structural ribbed buttress arches + overhead open-frame steel truss girders (2 per segment)
  const archOffsets = [-TRENCH_SEGMENT_LENGTH * 0.25, TRENCH_SEGMENT_LENGTH * 0.25];
  for (let a = 0; a < archOffsets.length; a++) {
    const az = archOffsets[a];
    const archGroup = new THREE.Group();
    archGroup.position.z = az;

    for (const side of [-1, 1]) {
      // Massive vertical buttress column
      const pillar = new THREE.Mesh(geometries.pillarGeo, materials.hullDarkMat);
      pillar.position.set(side * (halfW - 1.15), TRENCH_HEIGHT * 0.5 + 0.4, 0);
      archGroup.add(pillar);

      // Angled upper shoulder knee brace framing the sky
      const shoulder = new THREE.Mesh(geometries.shoulderGeo, materials.hullDarkMat);
      shoulder.position.set(side * (halfW - 2.3), TRENCH_HEIGHT - 1.15, 0);
      shoulder.rotation.z = side * -0.58;
      archGroup.add(shoulder);

      // Warm amber maintenance strip light mounted inside shoulder chamfer (signature starwatt.jpg detail!)
      const upperAmber = new THREE.Mesh(geometries.amberStripGeo, materials.amberGlowMat);
      upperAmber.position.set(side * (halfW - 2.75), TRENCH_HEIGHT - 1.45, 0);
      upperAmber.rotation.z = side * -0.58;
      archGroup.add(upperAmber);

      // Mid-wall warm amber beacon strip
      const midAmber = new THREE.Mesh(geometries.amberStripGeo, materials.amberGlowMat);
      midAmber.scale.set(0.7, 0.55, 1.0);
      midAmber.position.set(side * (halfW - 1.78), 5.65, 0);
      archGroup.add(midAmber);
    }

    // Overhead open-frame steel truss bridge (every other arch for open cosmic sky breathing room!)
    if (a === 0) {
      const topChord = new THREE.Mesh(geometries.trussBeamGeo, materials.hullDarkMat);
      topChord.position.set(0, TRENCH_HEIGHT + 0.55, 0);
      archGroup.add(topChord);

      const botChord = new THREE.Mesh(geometries.trussBeamGeo, materials.hullDarkMat);
      botChord.position.set(0, TRENCH_HEIGHT - 0.55, 0);
      archGroup.add(botChord);

      // Diagonal truss web X-struts across the girder
      const bays = 6;
      const span = TRENCH_WIDTH - 4.4;
      const bayW = span / bays;
      for (let b = 0; b < bays; b++) {
        const bx = -span * 0.5 + (b + 0.5) * bayW;
        const diag = new THREE.Mesh(geometries.trussDiagGeo, materials.hullMat);
        diag.position.set(bx, TRENCH_HEIGHT, 0);
        diag.rotation.z = b % 2 === 0 ? 0.42 : -0.42;
        archGroup.add(diag);
      }
    }

    seg.add(archGroup);
  }

  return seg;
}

export function createStarWattEnvironment(textures: StarWattTextures): StarWattEnvironment {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Nebula Sky Dome
  const nebula = createNebulaSkyDome();
  group.add(nebula.mesh);
  disposables.push(nebula.mesh.geometry, nebula.mesh.material as THREE.Material);

  // 2. Twinkling 3D Starfield overhead
  const starCount = 460;
  const starPositions = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  const paletteStars = [
    new THREE.Color(0xe0f7ff),
    new THREE.Color(0x67e8f9),
    new THREE.Color(0xfef3c7),
    new THREE.Color(0xc4b5fd),
  ];

  for (let i = 0; i < starCount; i++) {
    const theta = ((i * 73.13) % 360) * (Math.PI / 180);
    const elev = 0.08 + ((i * 19.7) % 100) * 0.0085;
    const dist = 165 + ((i * 41.3) % 85);
    starPositions[i * 3] = Math.cos(theta) * Math.cos(elev) * dist;
    starPositions[i * 3 + 1] = Math.sin(elev) * dist + 6;
    starPositions[i * 3 + 2] = -Math.abs(Math.sin(theta) * Math.cos(elev) * dist) - 18;

    const c = paletteStars[i % paletteStars.length];
    starColors[i * 3] = c.r;
    starColors[i * 3 + 1] = c.g;
    starColors[i * 3 + 2] = c.b;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const starMat = new THREE.PointsMaterial({
    size: 2.4,
    map: textures.glowSprite,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  group.add(stars);
  disposables.push(starGeo, starMat);

  // 3. Shared Trench Geometries & Materials
  const geometries = {
    floorGeo: new THREE.BoxGeometry(TRENCH_WIDTH - 2.4, 0.7, TRENCH_SEGMENT_LENGTH),
    skirtGeo: new THREE.BoxGeometry(3.4, 0.85, TRENCH_SEGMENT_LENGTH),
    wallGeo: new THREE.BoxGeometry(1.1, TRENCH_HEIGHT + 1.2, TRENCH_SEGMENT_LENGTH),
    upperLipGeo: new THREE.BoxGeometry(2.3, 1.1, TRENCH_SEGMENT_LENGTH),
    pillarGeo: new THREE.BoxGeometry(1.5, TRENCH_HEIGHT + 0.6, 2.2),
    shoulderGeo: new THREE.BoxGeometry(1.2, 4.2, 2.0),
    pipeGeo: new THREE.CylinderGeometry(0.28, 0.28, TRENCH_SEGMENT_LENGTH, 8),
    trussBeamGeo: new THREE.BoxGeometry(TRENCH_WIDTH - 3.6, 0.48, 1.25),
    trussDiagGeo: new THREE.BoxGeometry(3.2, 0.26, 0.85),
    amberStripGeo: new THREE.BoxGeometry(0.24, 1.55, 0.42),
    floorLightGeo: new THREE.BoxGeometry(0.16, 0.08, TRENCH_SEGMENT_LENGTH * 0.48),
    railGeo: new THREE.BoxGeometry(0.42, 0.18, TRENCH_SEGMENT_LENGTH),
  };

  const materials = {
    hullMat: new THREE.MeshStandardMaterial({
      color: 0xb9cadc,
      map: textures.hullMap,
      roughnessMap: textures.hullRoughness,
      bumpMap: textures.hullBump,
      bumpScale: 0.14,
      metalness: 0.74,
      roughness: 0.42,
    }),
    hullDarkMat: new THREE.MeshStandardMaterial({
      color: PALETTE.hullDark,
      map: textures.hullMap,
      bumpMap: textures.hullBump,
      bumpScale: 0.12,
      metalness: 0.82,
      roughness: 0.34,
    }),
    floorMat: new THREE.MeshStandardMaterial({
      color: 0xaabed4,
      map: textures.floorMap,
      bumpMap: textures.floorBump,
      bumpScale: 0.16,
      metalness: 0.78,
      roughness: 0.32,
    }),
    pipeMat: new THREE.MeshStandardMaterial({
      color: 0x5d728a,
      metalness: 0.86,
      roughness: 0.28,
    }),
    amberGlowMat: new THREE.MeshStandardMaterial({
      color: 0xffe4a3,
      emissive: PALETTE.amberGlow,
      emissiveIntensity: 2.1,
      roughness: 0.2,
      metalness: 0.1,
    }),
    cyanGlowMat: new THREE.MeshStandardMaterial({
      color: 0x9df7ff,
      emissive: PALETTE.cyanBright,
      emissiveIntensity: 1.55,
      roughness: 0.2,
      metalness: 0.1,
    }),
  };

  for (const g of Object.values(geometries)) disposables.push(g);
  for (const m of Object.values(materials)) disposables.push(m);

  const segments: THREE.Group[] = [];
  for (let i = 0; i < TRENCH_SEGMENT_COUNT; i++) {
    const seg = buildTrenchSegment(geometries, materials);
    seg.position.z = 16 - i * TRENCH_SEGMENT_LENGTH;
    group.add(seg);
    segments.push(seg);
  }

  // 4. Drifting Overhead Cosmic Asteroids (above the open trench roof)
  const asteroidMat = new THREE.MeshStandardMaterial({
    color: 0x6f7f91,
    map: textures.asteroidMap,
    roughness: 0.88,
    metalness: 0.16,
  });
  disposables.push(asteroidMat);

  const asteroidGeos = [
    createCraggyAsteroidGeometry(1.1, 1.0),
    createCraggyAsteroidGeometry(2.7, 1.0),
    createCraggyAsteroidGeometry(4.3, 1.0),
  ];
  for (const ag of asteroidGeos) disposables.push(ag);

  const skyAsteroids: SkyAsteroid[] = [];
  const asteroidCount = 26;
  for (let i = 0; i < asteroidCount; i++) {
    const geo = asteroidGeos[i % asteroidGeos.length];
    const mesh = new THREE.Mesh(geo, asteroidMat);
    const scale = 1.15 + ((i * 17) % 10) * 0.28;
    mesh.scale.setScalar(scale);

    const sideBias = i % 2 === 0 ? -1 : 1;
    const x = sideBias * (4.5 + ((i * 31) % 24));
    const y = TRENCH_HEIGHT + 4.5 + ((i * 19) % 18);
    const z = -12 - (i / asteroidCount) * 235;
    mesh.position.set(x, y, z);

    group.add(mesh);
    skyAsteroids.push({
      mesh,
      rotSpeed: new THREE.Vector3(
        0.18 + ((i * 7) % 5) * 0.07,
        0.22 + ((i * 11) % 5) * 0.06,
        0.12 + ((i * 13) % 5) * 0.05,
      ),
      driftSpeed: 0.24 + ((i * 5) % 4) * 0.08,
      baseY: y,
      bobPhase: i * 1.1,
    });
  }

  // 5. Scene Lighting tuned for crisp metallic reflections + turquoise sky + warm amber accents
  const hemiLight = new THREE.HemisphereLight(0x7de8e0, 0x162436, 1.15);
  group.add(hemiLight);

  const nebulaKey = new THREE.DirectionalLight(0xaef7f0, 1.65);
  nebulaKey.position.set(12, 34, -28);
  group.add(nebulaKey);

  const rimBackLight = new THREE.DirectionalLight(0x818cf8, 0.72);
  rimBackLight.position.set(-18, 16, 22);
  group.add(rimBackLight);

  // Dynamic cyan bounce light riding near the player starfighter to illuminate metallic trench walls & floor
  const shipBounceLight = new THREE.PointLight(0x38e8ff, 14, 34, 1.5);
  shipBounceLight.position.set(0, 4, 2);
  group.add(shipBounceLight);

  // Warm amber bounce light mid-trench
  const amberAccentLight = new THREE.PointLight(0xffa93a, 10, 42, 1.4);
  amberAccentLight.position.set(0, 9.5, -24);
  group.add(amberAccentLight);

  let currentBossTint = 0;

  return {
    group,
    update(dt: number, elapsed: number, forwardSpeed: number, shipY: number, shipX: number) {
      nebula.uniforms.uTime.value = elapsed;
      nebula.uniforms.uBossTint.value = currentBossTint;

      // Subtle starfield drift
      stars.rotation.z = Math.sin(elapsed * 0.04) * 0.04;

      // Stream trench segments smoothly forward (+Z toward camera)
      const moveZ = forwardSpeed * dt;
      for (const seg of segments) {
        seg.position.z += moveZ;
        if (seg.position.z > TRENCH_SEGMENT_LENGTH + 12) {
          seg.position.z -= TRENCH_TOTAL_LENGTH;
        }
      }

      // Drift & tumble overhead asteroids
      for (const ast of skyAsteroids) {
        ast.mesh.position.z += moveZ * ast.driftSpeed;
        ast.mesh.position.y = ast.baseY + Math.sin(elapsed * 0.65 + ast.bobPhase) * 0.75;
        ast.mesh.rotation.x += ast.rotSpeed.x * dt;
        ast.mesh.rotation.y += ast.rotSpeed.y * dt;
        ast.mesh.rotation.z += ast.rotSpeed.z * dt;

        if (ast.mesh.position.z > 24) {
          ast.mesh.position.z -= 260;
        }
      }

      // Keep dynamic cyan engine light tracking the player fighter
      shipBounceLight.position.set(shipX, Math.max(1.2, shipY - 0.3), 1.6);
      amberAccentLight.intensity = 9 + Math.sin(elapsed * 2.4) * 1.5;
    },
    setBossAtmosphere(intensity: number) {
      currentBossTint = THREE.MathUtils.clamp(intensity, 0, 1);
      amberAccentLight.color.setHex(intensity > 0.35 ? 0xff4b2b : 0xffa93a);
    },
    dispose() {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
