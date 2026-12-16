import * as THREE from 'three';
import { PADDLE_Y, PLAYFIELD_BOTTOM, PLAYFIELD_HALF_W, PLAYFIELD_TOP } from './constants';

export interface ArenaController {
  group: THREE.Group;
  envMap: THREE.Texture;
  update: (time: number, dt: number, paddleX: number, combo: number, shieldTimer: number, bossActive: boolean) => void;
  pulseWall: (side: 'left' | 'right' | 'top') => void;
  dispose: () => void;
}

const NEBULA_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const NEBULA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uBossIntensity;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 5; i++) {
      v += amp * noise(p);
      p = rot * p * 2.02 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    vec2 centered = (uv - 0.5) * vec2(1.78, 1.0);

    float t = uTime * 0.035;
    float n1 = fbm(centered * 2.6 + vec2(t, -t * 0.6));
    float n2 = fbm(centered * 4.4 - vec2(t * 0.8, t * 0.4) + n1 * 0.85);
    float ridge = pow(max(0.0, 1.0 - abs(n2 * 2.0 - 1.0)), 2.2);

    vec3 deepSpace = vec3(0.015, 0.028, 0.068);
    vec3 cyanNebula = vec3(0.04, 0.30, 0.48);
    vec3 violetNebula = vec3(0.24, 0.09, 0.42);
    vec3 amberNebula = vec3(0.55, 0.25, 0.07);

    float leftMask = smoothstep(0.65, -0.55, centered.x);
    float rightMask = smoothstep(-0.25, 0.85, centered.x);
    float centerGlow = exp(-dot(centered - vec2(0.02, 0.06), centered - vec2(0.02, 0.06)) * 2.2);

    vec3 col = deepSpace;
    col += cyanNebula * n1 * (0.45 + 0.55 * leftMask) * 0.65;
    col += violetNebula * smoothstep(0.32, 0.82, n2) * 0.52;
    col += amberNebula * smoothstep(0.38, 0.88, n1 * 0.65 + n2 * 0.45) * rightMask * (0.58 + 0.35 * uBossIntensity);
    col += vec3(0.18, 0.44, 0.72) * ridge * 0.22;
    col += vec3(0.08, 0.16, 0.32) * centerGlow * 0.35;

    // Subtle distant starburst on far right like concept art
    float starDist = length(centered - vec2(0.68, 0.04));
    col += vec3(1.0, 0.68, 0.32) * exp(-starDist * 9.0) * 0.45;
    col += vec3(0.32, 0.78, 1.0) * exp(-length(centered - vec2(-0.62, -0.14)) * 7.5) * 0.32;

    // Fine background star dust
    vec2 cell = floor(uv * 170.0);
    vec2 local = fract(uv * 170.0) - 0.5;
    float rnd = hash(cell);
    if (rnd > 0.965) {
      float twinkle = 0.65 + 0.35 * sin(uTime * (2.0 + rnd * 6.0) + rnd * 40.0);
      float star = smoothstep(0.24, 0.02, length(local)) * twinkle;
      vec3 starCol = mix(vec3(0.65, 0.88, 1.0), vec3(1.0, 0.85, 0.62), fract(rnd * 37.0));
      col += starCol * star * 0.9;
    }

    // Soft vignette to keep arena edges crisp and space deeply dark
    float vig = smoothstep(1.35, 0.38, length(centered));
    col *= (0.48 + 0.24 * vig);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const RAIL_CORE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RAIL_CORE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uMarkerNorm;
  varying vec2 vUv;

  void main() {
    // Cylinder UV.y goes along length from 0 (left) to 1 (right) after rotation
    float x = vUv.y;
    vec3 cyan = vec3(0.14, 0.92, 1.0);
    vec3 ice = vec3(0.62, 0.95, 1.0);
    vec3 amber = vec3(1.0, 0.64, 0.22);

    vec3 grad = x < 0.55
      ? mix(cyan, ice, smoothstep(0.0, 0.55, x))
      : mix(ice, amber, smoothstep(0.55, 1.0, x));

    // Glowing highlight centered at current paddle wattage position
    float distMarker = abs(x - uMarkerNorm);
    float markerGlow = exp(-distMarker * 20.0);
    float shimmer = 0.92 + 0.08 * sin(x * 38.0 - uTime * 3.5);

    vec3 col = grad * (0.95 * shimmer) + vec3(1.0, 0.86, 0.55) * markerGlow * 1.15;
    gl_FragColor = vec4(col, 0.92);
  }
`;

const SHIELD_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHIELD_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    float wave = 0.65 + 0.35 * sin(vUv.x * 55.0 - uTime * 7.0);
    float edgeFade = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x);
    float core = exp(-abs(vUv.y - 0.5) * 9.0);
    vec3 col = mix(vec3(0.12, 0.92, 0.72), vec3(0.55, 1.0, 0.95), core);
    float alpha = (core * 0.9 + 0.22) * wave * edgeFade * uOpacity;
    gl_FragColor = vec4(col * 1.65, alpha);
  }
`;

function createEnvironmentMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x060b18);

  const addPanel = (
    color: number,
    intensity: number,
    pos: [number, number, number],
    rot: [number, number, number],
    size: [number, number],
  ) => {
    const geo = new THREE.PlaneGeometry(size[0], size[1]);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    envScene.add(mesh);
  };

  // Left cyan strip, right warm amber strip, top crisp white-cyan, back violet
  addPanel(0x30ecff, 3.2, [-12, 0, 0], [0, Math.PI / 2, 0], [14, 10]);
  addPanel(0xff9b38, 3.0, [12, 0, 0], [0, -Math.PI / 2, 0], [14, 10]);
  addPanel(0x7beeff, 2.4, [0, 10, 2], [Math.PI / 2, 0, 0], [20, 6]);
  addPanel(0xb84dff, 2.0, [6, 8, -8], [0.4, -0.5, 0], [10, 6]);
  addPanel(0xffffff, 2.2, [0, 2, 12], [0, Math.PI, 0], [8, 3]);

  const rt = pmrem.fromScene(envScene, 0.04);
  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      (obj.material as THREE.Material).dispose();
    }
  });
  pmrem.dispose();
  return rt.texture;
}

function createRailTickTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Subtle glowing horizontal center baseline
  const lineGrad = ctx.createLinearGradient(0, 0, canvas.width, 0);
  lineGrad.addColorStop(0, 'rgba(65, 240, 255, 0.85)');
  lineGrad.addColorStop(0.55, 'rgba(195, 248, 255, 0.92)');
  lineGrad.addColorStop(1, 'rgba(255, 178, 86, 0.9)');
  ctx.fillStyle = lineGrad;
  ctx.fillRect(16, 61, canvas.width - 32, 6);

  // 36 subdivisions spanning 35% FTP to 125% FTP (each tick = 2.5% FTP, major every 10% FTP)
  const totalTicks = 36;
  const padX = 24;
  const span = canvas.width - padX * 2;

  for (let i = 0; i <= totalTicks; i++) {
    const t = i / totalTicks;
    const x = padX + t * span;
    const isMajor = i % 4 === 0;
    const isFtp100 = i === 26; // 35 + 26*2.5 = 100% FTP!
    const h = isFtp100 ? 64 : isMajor ? 46 : 24;
    const w = isFtp100 ? 5 : isMajor ? 3 : 2;

    if (isFtp100) {
      ctx.fillStyle = '#ffd166';
      ctx.shadowColor = '#ffae33';
      ctx.shadowBlur = 12;
    } else if (t < 0.58) {
      ctx.fillStyle = isMajor ? 'rgba(175, 248, 255, 0.95)' : 'rgba(92, 232, 255, 0.65)';
      ctx.shadowColor = '#34e8ff';
      ctx.shadowBlur = isMajor ? 8 : 3;
    } else {
      ctx.fillStyle = isMajor ? 'rgba(255, 214, 148, 0.95)' : 'rgba(255, 170, 82, 0.68)';
      ctx.shadowColor = '#ff9838';
      ctx.shadowBlur = isMajor ? 8 : 3;
    }

    ctx.fillRect(x - w / 2, 64 - h / 2, w, h);
  }

  ctx.shadowBlur = 0;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function createBeamBetween(
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  material: THREE.Material,
  radialSegments = 8,
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, radialSegments);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

export function createArena(renderer: THREE.WebGLRenderer): ArenaController {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const envMap = createEnvironmentMap(renderer);
  disposables.push(envMap);

  // 1. Cosmic Nebula Backdrop Plane
  const nebulaUniforms = {
    uTime: { value: 0 },
    uBossIntensity: { value: 0 },
  };
  const nebulaMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: NEBULA_VERT,
      fragmentShader: NEBULA_FRAG,
      uniforms: nebulaUniforms,
      depthWrite: false,
    }),
  );
  const nebulaPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(54, 34)), nebulaMat);
  nebulaPlane.position.set(0, 0.2, -11.5);
  group.add(nebulaPlane);

  // 2. 3D Starfield + Floating Cosmic Dust
  const starCount = 420;
  const starPositions = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  const cCyan = new THREE.Color(0x6cecff);
  const cWhite = new THREE.Color(0xeef6ff);
  const cAmber = new THREE.Color(0xffbd70);
  const cViolet = new THREE.Color(0xc88cff);

  for (let i = 0; i < starCount; i++) {
    starPositions[i * 3] = (Math.random() - 0.5) * 38;
    starPositions[i * 3 + 1] = (Math.random() - 0.5) * 24;
    starPositions[i * 3 + 2] = -2.2 - Math.random() * 8.5;

    const r = Math.random();
    const pick = r < 0.45 ? cWhite : r < 0.72 ? cCyan : r < 0.88 ? cAmber : cViolet;
    const bright = 0.55 + Math.random() * 0.45;
    starColors[i * 3] = pick.r * bright;
    starColors[i * 3 + 1] = pick.g * bright;
    starColors[i * 3 + 2] = pick.b * bright;
  }
  const starGeo = trackGeo(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const starMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.14,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const starPoints = new THREE.Points(starGeo, starMat);
  group.add(starPoints);

  // 3. Angled Dark Metallic Sci-Fi Octagonal Chamber
  const hullMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x121926,
      metalness: 0.86,
      roughness: 0.28,
      envMap,
      envMapIntensity: 1.3,
    }),
  );

  const trimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c273a,
      metalness: 0.78,
      roughness: 0.24,
      envMap,
      envMapIntensity: 1.4,
    }),
  );

  const cyanNeonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7ef8ff,
      emissive: new THREE.Color(0x1ce6ff),
      emissiveIntensity: 2.1,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );

  const violetNeonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6a8ff,
      emissive: new THREE.Color(0xc44dff),
      emissiveIntensity: 2.0,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );

  const amberNeonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd08c,
      emissive: new THREE.Color(0xff942e),
      emissiveIntensity: 2.15,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );

  const sideGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0a1324,
      metalness: 0.15,
      roughness: 0.08,
      transparent: true,
      opacity: 0.34,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMap,
      envMapIntensity: 2.0,
      side: THREE.DoubleSide,
    }),
  );

  // Inner octagonal playfield window coordinates (slightly outside playfield bounds)
  const w = PLAYFIELD_HALF_W + 0.42;
  const top = PLAYFIELD_TOP + 0.42;
  const bot = PLAYFIELD_BOTTOM - 0.35;
  const ch = 1.45; // octagonal corner chamfer

  // 8 vertices clockwise starting from top-left chamfer top
  const innerOct: THREE.Vector3[] = [
    new THREE.Vector3(-w + ch, top, 0),      // 0: top-left-top
    new THREE.Vector3(w - ch, top, 0),       // 1: top-right-top
    new THREE.Vector3(w, top - ch, 0),       // 2: top-right-side
    new THREE.Vector3(w, bot + ch, 0),       // 3: bot-right-side
    new THREE.Vector3(w - ch, bot, 0),       // 4: bot-right-bot
    new THREE.Vector3(-w + ch, bot, 0),      // 5: bot-left-bot
    new THREE.Vector3(-w, bot + ch, 0),      // 6: bot-left-side
    new THREE.Vector3(-w, top - ch, 0),      // 7: top-left-side
  ];

  // Outer flared cockpit frame closer to camera (creates dramatic angled chamber perspective!)
  const flareX = 3.9;
  const flareY = 2.4;
  const frontZ = 6.2;
  const outerOct: THREE.Vector3[] = innerOct.map((v) => {
    const sx = Math.sign(v.x);
    const sy = Math.sign(v.y);
    return new THREE.Vector3(
      v.x + sx * flareX * (Math.abs(v.x) > w * 0.5 ? 1.0 : 0.72),
      v.y + sy * flareY * (Math.abs(v.y) > top * 0.5 ? 1.0 : 0.72),
      frontZ,
    );
  });

  // Segment neon color assignments matching wattbreaker.jpg:
  // 0: top edge (cyan), 1: top-right chamfer (violet), 2: right edge (amber), 3: bot-right chamfer (amber)
  // 4: bottom edge (cyan/dark), 5: bot-left chamfer (cyan), 6: left edge (cyan), 7: top-left chamfer (cyan)
  const getEdgeNeonMat = (edgeIdx: number) => {
    if (edgeIdx === 1) return violetNeonMat;
    if (edgeIdx === 2 || edgeIdx === 3) return amberNeonMat;
    return cyanNeonMat;
  };

  for (let i = 0; i < 8; i++) {
    const next = (i + 1) % 8;
    const a = innerOct[i];
    const b = innerOct[next];
    const oa = outerOct[i];
    const ob = outerOct[next];

    // Heavy structural metallic frame beam around playfield window
    const structBeam = createBeamBetween(a, b, 0.24, hullMat, 8);
    trackGeo(structBeam.geometry);
    group.add(structBeam);

    // Outer cockpit structural rib
    const outerBeam = createBeamBetween(oa, ob, 0.34, hullMat, 8);
    trackGeo(outerBeam.geometry);
    group.add(outerBeam);

    // Angled radial rib connecting inner window corner to outer cockpit corner
    const radialBeam = createBeamBetween(a, oa, 0.26, trimMat, 8);
    trackGeo(radialBeam.geometry);
    group.add(radialBeam);

    // Glowing neon tube hugging the inner playfield frame edge
    const neonMat = getEdgeNeonMat(i);
    if (i !== 4) {
      // Keep bottom center clean below the wattage rail; glow all other 7 edges!
      const innerDir = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5).normalize();
      const offset = innerDir.multiplyScalar(-0.14);
      const na = a.clone().add(offset).setZ(0.16);
      const nb = b.clone().add(offset).setZ(0.16);
      const neonTube = createBeamBetween(na, nb, 0.068, neonMat, 8);
      trackGeo(neonTube.geometry);
      group.add(neonTube);
    }

    // Secondary glowing neon accent framing the angled left & right cockpit side windows
    if (i === 2 || i === 6 || i === 7 || i === 1 || i === 3 || i === 5) {
      const sideNeonMat = i === 1 ? violetNeonMat : i === 2 || i === 3 ? amberNeonMat : cyanNeonMat;
      // Mid-depth framed glowing window rib on angled cockpit walls
      const midA = a.clone().lerp(oa, 0.14);
      const midB = b.clone().lerp(ob, 0.14);
      const farA = a.clone().lerp(oa, 0.78);
      const farB = b.clone().lerp(ob, 0.78);

      const inset = (p: THREE.Vector3, target: THREE.Vector3, amt: number) => p.clone().lerp(target, amt);
      const w0 = inset(midA, midB, 0.06);
      const w1 = inset(midB, midA, 0.06);
      const w2 = inset(farB, farA, 0.06);
      const w3 = inset(farA, farB, 0.06);

      const segs: [THREE.Vector3, THREE.Vector3][] = [
        [w0, w1],
        [w1, w2],
        [w2, w3],
        [w3, w0],
      ];
      for (const [p0, p1] of segs) {
        const rib = createBeamBetween(p0, p1, 0.055, sideNeonMat, 6);
        trackGeo(rib.geometry);
        group.add(rib);
      }

      // Translucent reflective side glass panel inside the angled window
      const panelGeo = trackGeo(new THREE.BufferGeometry());
      const verts = new Float32Array([
        w0.x, w0.y, w0.z,
        w1.x, w1.y, w1.z,
        w2.x, w2.y, w2.z,
        w0.x, w0.y, w0.z,
        w2.x, w2.y, w2.z,
        w3.x, w3.y, w3.z,
      ]);
      panelGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      panelGeo.computeVertexNormals();
      const glassPanel = new THREE.Mesh(panelGeo, sideGlassMat);
      group.add(glassPanel);
    }

    // Solid dark metallic shroud behind the outer beams so edges feel enclosed like a cockpit
    const shroudGeo = trackGeo(new THREE.BufferGeometry());
    const shroudBackA = a.clone().setZ(-1.4);
    const shroudBackB = b.clone().setZ(-1.4);
    const shroudVerts = new Float32Array([
      a.x, a.y, a.z,
      b.x, b.y, b.z,
      shroudBackB.x, shroudBackB.y, shroudBackB.z,
      a.x, a.y, a.z,
      shroudBackB.x, shroudBackB.y, shroudBackB.z,
      shroudBackA.x, shroudBackA.y, shroudBackA.z,
    ]);
    shroudGeo.setAttribute('position', new THREE.BufferAttribute(shroudVerts, 3));
    shroudGeo.computeVertexNormals();
    const shroudMesh = new THREE.Mesh(shroudGeo, hullMat);
    group.add(shroudMesh);
  }

  // 4. Calibrated Luminous Glass Wattage Rail
  const railLength = PLAYFIELD_HALF_W * 2 + 0.2;
  const railGroup = new THREE.Group();
  railGroup.position.set(0, PADDLE_Y, 0);
  group.add(railGroup);

  // Inner luminous plasma core
  const railCoreUniforms = {
    uTime: { value: 0 },
    uMarkerNorm: { value: 0.5 },
  };
  const railCoreMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: RAIL_CORE_VERT,
      fragmentShader: RAIL_CORE_FRAG,
      uniforms: railCoreUniforms,
      transparent: true,
    }),
  );
  const railCoreGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.085, railLength, 16, 1, true));
  const railCoreMesh = new THREE.Mesh(railCoreGeo, railCoreMat);
  railCoreMesh.rotation.z = -Math.PI / 2;
  railGroup.add(railCoreMesh);

  // Outer frosted translucent glass tube
  const railGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x99d8ff,
      metalness: 0.08,
      roughness: 0.09,
      transparent: true,
      opacity: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMap,
      envMapIntensity: 2.2,
    }),
  );
  const railGlassGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.32, railLength, 24, 1, true));
  const railGlassMesh = new THREE.Mesh(railGlassGeo, railGlassMat);
  railGlassMesh.rotation.z = -Math.PI / 2;
  railGroup.add(railGlassMesh);

  // Crisp calibrated tick-mark holographic strip inside the glass tube
  const tickTexture = createRailTickTexture();
  disposables.push(tickTexture);
  const tickMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: tickTexture,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const tickPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(railLength - 0.4, 0.56)), tickMat);
  tickPlane.position.set(0, 0, 0.14);
  railGroup.add(tickPlane);

  // Left (Cyan) and Right (Amber) metallic end-cap sockets
  const buildEndCap = (xPos: number, neonMat: THREE.Material) => {
    const capGroup = new THREE.Group();
    capGroup.position.set(xPos, 0, 0);

    const collar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.46, 0.52, 0.68, 20)), hullMat);
    collar.rotation.z = Math.PI / 2;
    capGroup.add(collar);

    const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.37, 0.065, 12, 24)), neonMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = xPos > 0 ? -0.32 : 0.32;
    capGroup.add(ring);

    railGroup.add(capGroup);
  };
  buildEndCap(-PLAYFIELD_HALF_W - 0.12, cyanNeonMat);
  buildEndCap(PLAYFIELD_HALF_W + 0.12, amberNeonMat);

  // Live glowing wattage marker ring on rail beneath paddle
  const railMarkerMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffb94d,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
    }),
  );
  const railMarker = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.36, 0.042, 10, 24)), railMarkerMat);
  railMarker.rotation.y = Math.PI / 2;
  railGroup.add(railMarker);

  // 5. Shield Barrier Energy Beam (activated by SHIELD powerup)
  const shieldUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
  };
  const shieldMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: SHIELD_VERT,
      fragmentShader: SHIELD_FRAG,
      uniforms: shieldUniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const shieldMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(PLAYFIELD_HALF_W * 2 - 0.4, 0.62)), shieldMat);
  shieldMesh.position.set(0, -6.22, 0.1);
  shieldMesh.visible = false;
  group.add(shieldMesh);

  // 6. Arena Lighting (Cyan left rim, Amber right rim, soft ambient + cool key)
  const hemiLight = new THREE.HemisphereLight(0x88d8ff, 0x1a1026, 0.9);
  group.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xeef8ff, 1.35);
  keyLight.position.set(2, 8, 14);
  group.add(keyLight);

  const leftRimLight = new THREE.PointLight(0x2ceeff, 18, 28, 1.4);
  leftRimLight.position.set(-11.5, 1.2, 4.5);
  group.add(leftRimLight);

  const rightRimLight = new THREE.PointLight(0xff9636, 18, 28, 1.4);
  rightRimLight.position.set(11.5, 0.5, 4.5);
  group.add(rightRimLight);

  const topVioletLight = new THREE.PointLight(0xb95cff, 10, 22, 1.5);
  topVioletLight.position.set(4.5, 8.2, 3.5);
  group.add(topVioletLight);

  // Wall bounce flash timers
  let leftFlash = 0;
  let rightFlash = 0;
  let topFlash = 0;

  return {
    group,
    envMap,
    pulseWall(side) {
      if (side === 'left') leftFlash = 1.0;
      else if (side === 'right') rightFlash = 1.0;
      else topFlash = 1.0;
    },
    update(time, dt, paddleX, combo, shieldTimer, bossActive) {
      nebulaUniforms.uTime.value = time;
      const bossTarget = bossActive ? 1.0 : 0.0;
      nebulaUniforms.uBossIntensity.value += (bossTarget - nebulaUniforms.uBossIntensity.value) * Math.min(1, dt * 3);

      // Gentle cosmic drift on starfield
      starPoints.rotation.z = Math.sin(time * 0.04) * 0.035;
      starPoints.position.x = Math.sin(time * 0.09) * 0.28;

      // Update wattage rail live marker
      const norm = THREE.MathUtils.clamp((paddleX + PLAYFIELD_HALF_W) / (PLAYFIELD_HALF_W * 2), 0, 1);
      railCoreUniforms.uTime.value = time;
      railCoreUniforms.uMarkerNorm.value = norm;
      railMarker.position.x = paddleX;
      railMarker.scale.setScalar(1 + Math.sin(time * 8) * 0.04);

      // Decay wall pulse flashes + combo neon excitement
      leftFlash = Math.max(0, leftFlash - dt * 4.5);
      rightFlash = Math.max(0, rightFlash - dt * 4.5);
      topFlash = Math.max(0, topFlash - dt * 4.5);

      const comboBoost = Math.min(0.65, combo * 0.045);
      cyanNeonMat.emissiveIntensity = 1.95 + comboBoost + leftFlash * 1.6 + topFlash * 0.9;
      amberNeonMat.emissiveIntensity = 2.0 + comboBoost + rightFlash * 1.6 + (bossActive ? 0.45 * Math.sin(time * 5) : 0);
      violetNeonMat.emissiveIntensity = 1.9 + comboBoost + topFlash * 1.2;

      leftRimLight.intensity = 17 + leftFlash * 14 + comboBoost * 6;
      rightRimLight.intensity = 17 + rightFlash * 14 + comboBoost * 6;

      // Shield barrier visibility & flicker warning when < 3s left
      if (shieldTimer > 0) {
        shieldMesh.visible = true;
        shieldUniforms.uTime.value = time;
        const warnFlicker = shieldTimer < 3 ? 0.55 + 0.45 * Math.sin(time * 24) : 1.0;
        shieldUniforms.uOpacity.value = Math.min(1, shieldTimer * 2) * warnFlicker;
      } else {
        shieldMesh.visible = false;
      }
    },
    dispose() {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
