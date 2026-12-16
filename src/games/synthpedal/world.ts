import * as THREE from 'three';
import {
  HIGHWAY_HALF_WIDTH,
  HIGHWAY_Z_FAR,
  HIGHWAY_Z_NEAR,
  LANE_WIDTH,
  LANES,
  sampleHighwayCenter,
  type HighwayCurveState,
  type LaneIndex,
} from './constants';

const ROAD_SEGMENTS = 78;
const MOUNTAIN_TILE_LENGTH = 38;
const MOUNTAIN_TILE_COUNT = 7;

export interface SynthWorld {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    scrollZ: number,
    beatPhase: number,
    activeLane: LaneIndex,
    curveState: HighwayCurveState
  ) => void;
  triggerPadFlare: (lane: LaneIndex, strength?: number) => void;
  dispose: () => void;
}

interface RibbonHandle {
  geometry: THREE.BufferGeometry;
  leftX: number;
  rightX: number;
  yOffset: number;
}

function createCurvedRibbonGeometry(segments: number): THREE.BufferGeometry {
  const vertexCount = (segments + 1) * 2;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    normals[i * 6 + 1] = 1;
    normals[i * 6 + 4] = 1;
    uvs[i * 4 + 0] = 0;
    uvs[i * 4 + 1] = t;
    uvs[i * 4 + 2] = 1;
    uvs[i * 4 + 3] = t;

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  return geom;
}

function updateRibbonGeometry(
  handle: RibbonHandle,
  curveState: HighwayCurveState,
  tmpCenter: THREE.Vector3
): void {
  const posAttr = handle.geometry.getAttribute('position') as THREE.BufferAttribute;
  const arr = posAttr.array as Float32Array;

  for (let i = 0; i <= ROAD_SEGMENTS; i++) {
    const t = i / ROAD_SEGMENTS;
    const z = THREE.MathUtils.lerp(HIGHWAY_Z_NEAR, HIGHWAY_Z_FAR, t);
    sampleHighwayCenter(z, curveState, tmpCenter);
    const y = tmpCenter.y + handle.yOffset;
    const idx = i * 6;
    arr[idx + 0] = tmpCenter.x + handle.leftX;
    arr[idx + 1] = y;
    arr[idx + 2] = z;
    arr[idx + 3] = tmpCenter.x + handle.rightX;
    arr[idx + 4] = y;
    arr[idx + 5] = z;
  }

  posAttr.needsUpdate = true;
}

/** Deterministic pseudo-noise for craggy geometric synthwave mountains */
function hash2(x: number, z: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function buildMountainSideGeometry(
  side: -1 | 1,
  tileIndex: number
): THREE.BufferGeometry {
  const xSegs = 9;
  const zSegs = 6;
  const minX = 16.5;
  const maxX = 115;

  const positions: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= zSegs; iz++) {
    const tz = iz / zSegs;
    const localZ = -tz * MOUNTAIN_TILE_LENGTH;
    // Wrap seam seamlessly so tile N's back matches tile N+1's front
    const worldGridZ = iz === zSegs ? 0 : iz;

    for (let ix = 0; ix <= xSegs; ix++) {
      const tx = ix / xSegs;
      const distX = THREE.MathUtils.lerp(minX, maxX, Math.pow(tx, 1.18));
      const x = side * distX;

      let height = -0.35;
      if (ix > 0) {
        // Rise into dramatic faceted peaks outside the corridor
        const ridgeProfile =
          Math.sin(tx * Math.PI * 0.92) * (0.45 + 0.55 * Math.sin(tx * Math.PI * 1.9));
        const seedA = hash2(ix * 1.7 + side * 13, worldGridZ * 2.3 + (iz === 0 || iz === zSegs ? 7 : tileIndex * 11));
        const seedB = hash2(ix * 3.1 - side * 5, worldGridZ * 1.3 + (iz === 0 || iz === zSegs ? 3 : tileIndex * 17));
        const peakBoost = tx > 0.2 && tx < 0.72 ? 26 : 16;
        height =
          -0.35 +
          Math.max(0, ridgeProfile) * (6.5 + seedA * peakBoost) +
          seedB * (tx < 0.18 ? 2.4 : 6.2);
      }

      positions.push(x, height, localZ);
    }
  }

  const rowStride = xSegs + 1;
  for (let iz = 0; iz < zSegs; iz++) {
    for (let ix = 0; ix < xSegs; ix++) {
      const a = iz * rowStride + ix;
      const b = a + 1;
      const c = a + rowStride;
      const d = c + 1;
      if (side === 1) {
        indices.push(a, b, c, b, d, c);
      } else {
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export function createSynthWorld(): SynthWorld {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Lighting for subtle metallic glints on road deck, mountains, and hover-chevron
  const hemiLight = new THREE.HemisphereLight(0x8866ff, 0x16072d, 0.85);
  group.add(hemiLight);

  const sunKeyLight = new THREE.DirectionalLight(0xff74c4, 1.35);
  sunKeyLight.position.set(0, 34, -140);
  group.add(sunKeyLight);

  const cyanRimLight = new THREE.DirectionalLight(0x38e8ff, 0.75);
  cyanRimLight.position.set(-22, 18, 24);
  group.add(cyanRimLight);

  // =========================================================================
  // 1. SYNTHWAVE SKY DOME + TWINKLING STARS + OVERHEAD CYBER GRID
  // =========================================================================
  const skyGeom = new THREE.SphereGeometry(340, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform float uTime;

      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        // Deep cosmic indigo zenith -> violet mid -> glowing magenta horizon
        vec3 zenith = vec3(0.03, 0.015, 0.11);
        vec3 midSky = vec3(0.11, 0.04, 0.25);
        vec3 horizon = vec3(0.46, 0.09, 0.42);
        vec3 sunGlowColor = vec3(0.95, 0.26, 0.56);

        vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.28, h));
        col = mix(col, zenith, smoothstep(0.24, 0.78, h));

        // Radial sunset glow centered behind the sun on -Z horizon
        vec3 sunDir = normalize(vec3(0.0, 0.13, -1.0));
        float sunDot = max(0.0, dot(normalize(vDir), sunDir));
        col += sunGlowColor * pow(sunDot, 7.0) * 0.55;
        col += vec3(1.0, 0.52, 0.28) * pow(sunDot, 28.0) * 0.35;

        // Subtle horizon band pulse
        float horizonBand = exp(-abs(vDir.y - 0.015) * 14.0);
        col += vec3(0.55, 0.12, 0.48) * horizonBand * (0.35 + 0.06 * sin(uTime * 1.2));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeom, skyMat);
  group.add(skyDome);
  disposables.push(skyGeom, skyMat);

  // Twinkling stars in upper hemisphere
  const starCount = 420;
  const starPos = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.14 + Math.random() * 0.85);
    const r = 270 + Math.random() * 45;
    starPos[i * 3 + 0] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const tint = Math.random();
    const brightness = 0.45 + Math.random() * 0.55;
    starColors[i * 3 + 0] = (tint > 0.7 ? 1.0 : 0.78) * brightness;
    starColors[i * 3 + 1] = (tint < 0.3 ? 0.94 : 0.8) * brightness;
    starColors[i * 3 + 2] = 1.0 * brightness;
  }
  const starGeom = new THREE.BufferGeometry();
  starGeom.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeom.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const starMat = new THREE.PointsMaterial({
    size: 1.45,
    vertexColors: true,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const stars = new THREE.Points(starGeom, starMat);
  group.add(stars);
  disposables.push(starGeom, starMat);

  // Subtle overhead perspective violet cyber grid (matches top of synthpedal.jpg!)
  const ceilingGeom = new THREE.PlaneGeometry(340, 260);
  const ceilingMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uScroll: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldPos;
      uniform float uScroll;

      float gridLine(vec2 coord, float width) {
        vec2 grid = abs(fract(coord - 0.5) - 0.5) / max(fwidth(coord), 0.0001);
        float line = min(grid.x, grid.y);
        return 1.0 - min(line / width, 1.0);
      }

      void main() {
        vec2 uv = vec2(vWorldPos.x * 0.065, (vWorldPos.z - uScroll * 0.55) * 0.055);
        float g = gridLine(uv, 1.15);
        float distFade = smoothstep(-245.0, -55.0, vWorldPos.z) * (1.0 - smoothstep(-20.0, 20.0, vWorldPos.z));
        float sideFade = 1.0 - smoothstep(45.0, 155.0, abs(vWorldPos.x));
        float alpha = g * distFade * sideFade * 0.24;
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(0.62, 0.32, 0.96, alpha);
      }
    `,
  });
  const ceilingMesh = new THREE.Mesh(ceilingGeom, ceilingMat);
  ceilingMesh.rotation.x = Math.PI / 2;
  ceilingMesh.position.set(0, 56, -110);
  group.add(ceilingMesh);
  disposables.push(ceilingGeom, ceilingMat);

  // =========================================================================
  // 2. RETRO STRIPED SUNSET SUN + CORONA HALO
  // =========================================================================
  const sunGeom = new THREE.CircleGeometry(42, 64);
  const sunMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uBeat: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uBeat;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;

        // Vertical sunset gradient: cream-yellow -> warm gold -> coral -> hot magenta
        float y = clamp(vUv.y, 0.0, 1.0);
        vec3 topCol = vec3(1.18, 1.10, 0.58);
        vec3 midCol = vec3(1.12, 0.55, 0.34);
        vec3 botCol = vec3(1.02, 0.14, 0.56);

        vec3 col = mix(botCol, midCol, smoothstep(0.08, 0.54, y));
        col = mix(col, topCol, smoothstep(0.50, 0.92, y));

        // Classic retro horizontal cutout stripes on lower half
        float stripeMask = 1.0;
        if (y < 0.56) {
          float depth = (0.56 - y) / 0.56; // 0 at middle, 1 at bottom
          float freq = 10.5;
          float phase = fract(depth * freq - uTime * 0.22);
          float gapWidth = mix(0.10, 0.44, pow(depth, 1.15));
          stripeMask = smoothstep(gapWidth - 0.03, gapWidth + 0.03, phase);
        }

        // Crisp anti-aliased edge
        float edge = 1.0 - smoothstep(0.975, 1.0, r);
        float pulse = 1.0 + 0.05 * uBeat;
        float alpha = edge * stripeMask;
        if (alpha < 0.02) discard;

        gl_FragColor = vec4(col * pulse, alpha);
      }
    `,
  });
  const sunMesh = new THREE.Mesh(sunGeom, sunMat);
  sunMesh.position.set(0, 31, -242);
  group.add(sunMesh);
  disposables.push(sunGeom, sunMat);

  // Soft sunset aura behind the striped sun
  const haloGeom = new THREE.PlaneGeometry(165, 165);
  const haloMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uBeat: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uBeat;
      void main() {
        float d = length(vUv * 2.0 - 1.0);
        float glow = exp(-d * 3.1) * (0.42 + 0.08 * uBeat);
        vec3 col = mix(vec3(0.95, 0.14, 0.55), vec3(1.0, 0.62, 0.26), clamp(1.0 - d * 1.4, 0.0, 1.0));
        gl_FragColor = vec4(col * glow, glow);
      }
    `,
  });
  const haloMesh = new THREE.Mesh(haloGeom, haloMat);
  haloMesh.position.set(0, 31, -246);
  group.add(haloMesh);
  disposables.push(haloGeom, haloMat);

  // =========================================================================
  // 3. PERSPECTIVE HORIZON SYNTH GRID FLOOR
  // =========================================================================
  const gridFloorGeom = new THREE.PlaneGeometry(360, 290);
  const gridFloorMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uScroll: { value: 0 },
      uBeat: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldPos;
      uniform float uScroll;
      uniform float uBeat;

      float grid(vec2 coord, float lineWidth) {
        vec2 g = abs(fract(coord - 0.5) - 0.5) / max(fwidth(coord), 0.0001);
        float l = min(g.x, g.y);
        return 1.0 - min(l / lineWidth, 1.0);
      }

      void main() {
        // World-space synth grid scrolling toward camera
        vec2 coord = vec2(vWorldPos.x / 5.4, (vWorldPos.z - uScroll) / 5.4);
        float mainGrid = grid(coord, 1.25);

        // Dark indigo ground fill + crisp neon purple-magenta lines
        vec3 baseFill = vec3(0.035, 0.014, 0.09);
        vec3 lineCol = mix(vec3(0.62, 0.22, 0.96), vec3(0.98, 0.24, 0.84), smoothstep(10.0, 55.0, abs(vWorldPos.x)));
        lineCol *= (0.82 + 0.14 * uBeat);

        // Fade cleanly into the horizon glow
        float farFade = smoothstep(-252.0, -70.0, vWorldPos.z);
        float sideFade = 1.0 - smoothstep(85.0, 165.0, abs(vWorldPos.x));
        float vis = farFade * sideFade;

        vec3 col = mix(baseFill, lineCol, mainGrid * 0.9);
        // Subtle glow halo along grid intersections
        gl_FragColor = vec4(col, vis * 0.95);
      }
    `,
  });
  const gridFloor = new THREE.Mesh(gridFloorGeom, gridFloorMat);
  gridFloor.rotation.x = -Math.PI / 2;
  gridFloor.position.set(0, -0.36, -118);
  group.add(gridFloor);
  disposables.push(gridFloorGeom, gridFloorMat);

  // =========================================================================
  // 4. SCROLLING WIREFRAME GEOMETRIC MOUNTAINS
  // =========================================================================
  const mountainSolidMat = new THREE.MeshStandardMaterial({
    color: 0x0a041c,
    emissive: 0x14062c,
    emissiveIntensity: 0.55,
    roughness: 0.62,
    metalness: 0.28,
    flatShading: true,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const mountainWireMat = new THREE.LineBasicMaterial({
    color: 0xc94bff,
    transparent: true,
    opacity: 0.78,
  });
  disposables.push(mountainSolidMat, mountainWireMat);

  const mountainTiles: THREE.Group[] = [];
  for (let i = 0; i < MOUNTAIN_TILE_COUNT; i++) {
    const tile = new THREE.Group();
    const leftGeom = buildMountainSideGeometry(-1, i);
    const rightGeom = buildMountainSideGeometry(1, i);
    const leftWireGeom = new THREE.WireframeGeometry(leftGeom);
    const rightWireGeom = new THREE.WireframeGeometry(rightGeom);

    tile.add(new THREE.Mesh(leftGeom, mountainSolidMat));
    tile.add(new THREE.Mesh(rightGeom, mountainSolidMat));
    tile.add(new THREE.LineSegments(leftWireGeom, mountainWireMat));
    tile.add(new THREE.LineSegments(rightWireGeom, mountainWireMat));

    tile.position.z = 26 - i * MOUNTAIN_TILE_LENGTH;
    group.add(tile);
    mountainTiles.push(tile);
    disposables.push(leftGeom, rightGeom, leftWireGeom, rightWireGeom);
  }

  // =========================================================================
  // 5. 4-LANE CURVING TRANSLUCENT CYBER HIGHWAY
  // =========================================================================
  const ribbons: RibbonHandle[] = [];

  // Dark satin road deck underneath all 4 lanes (matte enough to prevent white sun glare streaks)
  const deckGeom = createCurvedRibbonGeometry(ROAD_SEGMENTS);
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x070516,
    emissive: 0x09041c,
    emissiveIntensity: 0.32,
    roughness: 0.86,
    metalness: 0.1,
  });
  const deckMesh = new THREE.Mesh(deckGeom, deckMat);
  group.add(deckMesh);
  ribbons.push({
    geometry: deckGeom,
    leftX: -HIGHWAY_HALF_WIDTH,
    rightX: HIGHWAY_HALF_WIDTH,
    yOffset: -0.05,
  });
  disposables.push(deckGeom, deckMat);

  // Subtle dashed center divider line between Lane 1 and Lane 2 (like synthpedal.jpg)
  const centerDashGeom = createCurvedRibbonGeometry(ROAD_SEGMENTS);
  const centerDashMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uScroll: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uScroll;
      void main() {
        float dash = step(0.45, fract(vUv.y * 28.0 + uScroll * 0.14));
        float fade = 1.0 - smoothstep(0.75, 1.0, vUv.y);
        float alpha = dash * fade * 0.58;
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(0.82, 0.85, 1.0, alpha);
      }
    `,
  });
  const centerDashMesh = new THREE.Mesh(centerDashGeom, centerDashMat);
  group.add(centerDashMesh);
  ribbons.push({
    geometry: centerDashGeom,
    leftX: -0.06,
    rightX: 0.06,
    yOffset: 0.02,
  });
  disposables.push(centerDashGeom, centerDashMat);

  // 4 Translucent color-coded lane ribbons + twin neon rails per lane
  const laneMaterials: THREE.ShaderMaterial[] = [];
  const railMaterials: THREE.MeshBasicMaterial[] = [];
  const baseRailColors: THREE.Color[] = [];

  for (let i = 0; i < 4; i++) {
    const lane = LANES[i];
    const halfW = LANE_WIDTH * 0.5;
    const laneColor = new THREE.Color(lane.colorNum);
    baseRailColors.push(laneColor);

    // Translucent lane body ribbon with glowing inner edges & beat scanlines
    const laneGeom = createCurvedRibbonGeometry(ROAD_SEGMENTS);
    const laneMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: laneColor },
        uScroll: { value: 0 },
        uActive: { value: 0 },
        uBeat: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform vec3 uColor;
        uniform float uScroll;
        uniform float uActive;
        uniform float uBeat;

        void main() {
          // Lateral edge glow + translucent tinted center
          float edgeDist = min(vUv.x, 1.0 - vUv.x);
          float edgeGlow = exp(-edgeDist * 11.0) * 0.58;
          float centerGlow = exp(-abs(vUv.x - 0.5) * 3.8) * (0.14 + 0.16 * uActive);

          // Scrolling subtle beat grid bars along each lane toward camera
          float beatLine = pow(max(0.0, cos((vUv.y * 12.667 + uScroll * 0.0606) * 6.2831853)), 28.0);
          float farFade = 1.0 - smoothstep(0.76, 1.0, vUv.y);
          float nearFade = smoothstep(0.0, 0.04, vUv.y);

          float intensity = (0.12 + 0.14 * uActive + edgeGlow + centerGlow + beatLine * (0.22 + 0.14 * uBeat)) * farFade * nearFade;
          vec3 col = mix(uColor, vec3(1.0), edgeGlow * 0.35 + beatLine * 0.25);
          gl_FragColor = vec4(col * intensity * 1.15, clamp(intensity, 0.0, 0.92));
        }
      `,
    });
    const laneMesh = new THREE.Mesh(laneGeom, laneMat);
    group.add(laneMesh);
    laneMaterials.push(laneMat);
    ribbons.push({
      geometry: laneGeom,
      leftX: lane.centerX - halfW,
      rightX: lane.centerX + halfW,
      yOffset: 0.015,
    });
    disposables.push(laneGeom, laneMat);

    // Twin bright neon edge rails (bloom nicely above threshold 0.78!)
    const railColor = laneColor.clone().multiplyScalar(1.25);
    const railMat = new THREE.MeshBasicMaterial({
      color: railColor,
      transparent: true,
      opacity: 0.95,
    });
    railMaterials.push(railMat);
    disposables.push(railMat);

    const railHalf = 0.065;
    for (const side of [-1, 1] as const) {
      const rx = lane.centerX + side * halfW;
      const railGeom = createCurvedRibbonGeometry(ROAD_SEGMENTS);
      const railMesh = new THREE.Mesh(railGeom, railMat);
      group.add(railMesh);
      ribbons.push({
        geometry: railGeom,
        leftX: rx - railHalf,
        rightX: rx + railHalf,
        yOffset: 0.045,
      });
      disposables.push(railGeom);
    }
  }

  // =========================================================================
  // 6. HIT-LINE RECEPTOR BAR AT Z = 0
  // =========================================================================
  const receptorGroup = new THREE.Group();
  receptorGroup.position.set(0, 0.04, 0);
  group.add(receptorGroup);

  // Translucent cyan glass-neon horizontal receptor frame spanning all 4 lanes
  const barWidth = HIGHWAY_HALF_WIDTH * 2 + 1.1;
  const barFrameGeom = new THREE.BoxGeometry(barWidth, 0.06, 1.48);
  const barFrameMat = new THREE.MeshBasicMaterial({
    color: 0x164e70,
    transparent: true,
    opacity: 0.36,
  });
  const barFrame = new THREE.Mesh(barFrameGeom, barFrameMat);
  receptorGroup.add(barFrame);
  disposables.push(barFrameGeom, barFrameMat);

  // Front & back glowing cyan trim lines of the receptor bar
  const trimGeom = new THREE.BoxGeometry(barWidth, 0.055, 0.08);
  const trimMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x5ef2ff).multiplyScalar(1.22),
  });
  const frontTrim = new THREE.Mesh(trimGeom, trimMat);
  frontTrim.position.set(0, 0.03, 0.72);
  const backTrim = new THREE.Mesh(trimGeom, trimMat);
  backTrim.position.set(0, 0.03, -0.72);
  receptorGroup.add(frontTrim, backTrim);
  disposables.push(trimGeom, trimMat);

  // 4 reactive glowing receptor pads
  interface PadVisual {
    coreMat: THREE.MeshBasicMaterial;
    haloMat: THREE.MeshBasicMaterial;
    haloMesh: THREE.Mesh;
    baseColor: THREE.Color;
    flare: number;
  }

  const pads: PadVisual[] = [];
  const padCoreGeom = new THREE.BoxGeometry(LANE_WIDTH * 0.82, 0.09, 0.92);
  const padHaloGeom = new THREE.RingGeometry(1.15, 1.55, 32);
  disposables.push(padCoreGeom, padHaloGeom);

  for (let i = 0; i < 4; i++) {
    const lane = LANES[i];
    const baseColor = new THREE.Color(lane.colorNum);

    const coreMat = new THREE.MeshBasicMaterial({
      color: baseColor.clone().multiplyScalar(0.85),
      transparent: true,
      opacity: 0.88,
    });
    const coreMesh = new THREE.Mesh(padCoreGeom, coreMat);
    coreMesh.position.set(lane.centerX, 0.05, 0);
    receptorGroup.add(coreMesh);

    const haloMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(lane.glowNum).multiplyScalar(1.3),
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloMesh = new THREE.Mesh(padHaloGeom, haloMat);
    haloMesh.rotation.x = -Math.PI / 2;
    haloMesh.position.set(lane.centerX, 0.07, 0);
    receptorGroup.add(haloMesh);

    pads.push({ coreMat, haloMat, haloMesh, baseColor, flare: 0 });
    disposables.push(coreMat, haloMat);
  }

  const activeLaneSmoothed = [0, 0, 0, 0];
  const tmpCenter = new THREE.Vector3();
  const whiteColor = new THREE.Color(0xffffff);

  // Initial highway layout
  const initState: HighwayCurveState = { phase: 0, grade: 0 };
  for (const r of ribbons) {
    updateRibbonGeometry(r, initState, tmpCenter);
  }

  const triggerPadFlare = (lane: LaneIndex, strength = 1.0): void => {
    pads[lane].flare = Math.min(1.4, Math.max(pads[lane].flare, strength));
  };

  const update = (
    dt: number,
    elapsed: number,
    scrollZ: number,
    beatPhase: number,
    activeLane: LaneIndex,
    curveState: HighwayCurveState
  ): void => {
    // Beat envelope: sharp spike on downbeat, fast decay
    const beatPulse = Math.pow(1 - beatPhase, 3.2);

    skyMat.uniforms.uTime.value = elapsed;
    sunMat.uniforms.uTime.value = elapsed;
    sunMat.uniforms.uBeat.value = beatPulse;
    haloMat.uniforms.uBeat.value = beatPulse;
    ceilingMat.uniforms.uScroll.value = scrollZ;
    gridFloorMat.uniforms.uScroll.value = scrollZ;
    gridFloorMat.uniforms.uBeat.value = beatPulse;
    centerDashMat.uniforms.uScroll.value = scrollZ;

    // Subtle wireframe brightness breath on beat
    mountainWireMat.opacity = 0.68 + beatPulse * 0.18;

    // Recycle scrolling wireframe mountain tiles seamlessly
    const totalDepth = MOUNTAIN_TILE_LENGTH * MOUNTAIN_TILE_COUNT;
    const wrappedOffset = ((scrollZ % totalDepth) + totalDepth) % totalDepth;
    for (let i = 0; i < MOUNTAIN_TILE_COUNT; i++) {
      let z = 26 - i * MOUNTAIN_TILE_LENGTH + wrappedOffset;
      while (z > 26 + MOUNTAIN_TILE_LENGTH) {
        z -= totalDepth;
      }
      mountainTiles[i].position.z = z;
    }

    // Update curved highway ribbons
    for (const r of ribbons) {
      updateRibbonGeometry(r, curveState, tmpCenter);
    }

    // Update lane active highlights & receptor pads
    const lerpRate = 1 - Math.exp(-12 * dt);
    for (let i = 0; i < 4; i++) {
      const targetActive = i === activeLane ? 1 : 0;
      activeLaneSmoothed[i] += (targetActive - activeLaneSmoothed[i]) * lerpRate;

      const laneMat = laneMaterials[i];
      laneMat.uniforms.uScroll.value = scrollZ;
      laneMat.uniforms.uActive.value = activeLaneSmoothed[i];
      laneMat.uniforms.uBeat.value = beatPulse;

      // Brighten rails slightly for active lane without per-frame allocation
      railMaterials[i].color
        .copy(baseRailColors[i])
        .multiplyScalar(1.05 + activeLaneSmoothed[i] * 0.42 + beatPulse * 0.12);

      // Receptor pad flare & shockwave ring animation
      const pad = pads[i];
      pad.flare = Math.max(0, pad.flare - dt * 3.4);
      const glowMult = 0.55 + activeLaneSmoothed[i] * 0.45 + beatPulse * 0.16 + pad.flare * 1.1;
      pad.coreMat.color
        .copy(pad.baseColor)
        .lerp(whiteColor, Math.min(0.72, pad.flare * 0.55))
        .multiplyScalar(glowMult);

      if (pad.flare > 0.02) {
        const ringT = 1 - Math.min(1, pad.flare);
        const scale = 0.7 + ringT * 1.55;
        pad.haloMesh.scale.set(scale, scale, 1);
        pad.haloMat.opacity = Math.min(0.9, pad.flare * 0.85);
      } else {
        pad.haloMat.opacity = 0;
      }
    }
  };

  const dispose = (): void => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return {
    group,
    update,
    triggerPadFlare,
    dispose,
  };
}
