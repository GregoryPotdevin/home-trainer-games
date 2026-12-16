import * as THREE from 'three';
import { COZY_PALETTE, TABLE_Y } from './constants';
import type { BouleTextures } from './textures';

export interface ParlorSystem {
  group: THREE.Group;
  update: (time: number, swirlBoost: number) => void;
  dispose: () => void;
}

const BACKDROP_VERTEX = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

/**
 * Warm candlelit winter parlor backdrop dome:
 * - Rich dark mahogany interior base
 * - Soft frosty-blue twilight winter window glow on the left (-X / -Z)
 * - Warm crackling amber fireplace hearth glow on the right (+X / -Z)
 * - Cozy warm candlelit glow near table horizon
 */
const BACKDROP_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uSwirl;
  varying vec3 vWorldDir;

  void main() {
    vec3 dir = normalize(vWorldDir);

    // Base dark cozy parlor mahogany-brown gradient
    float upFactor = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 baseBottom = vec3(0.085, 0.045, 0.025);
    vec3 baseMid = vec3(0.135, 0.075, 0.044);
    vec3 baseTop = vec3(0.065, 0.038, 0.028);
    vec3 col = mix(baseBottom, baseMid, smoothstep(0.0, 0.48, upFactor));
    col = mix(col, baseTop, smoothstep(0.48, 0.96, upFactor));

    // Cool winter twilight window glow on the left-back (-X, -Z)
    vec3 windowDir = normalize(vec3(-0.78, 0.16, -0.58));
    float winGlow = pow(max(0.0, dot(dir, windowDir)), 3.5);
    vec3 coolBlue = vec3(0.24, 0.37, 0.56);
    col += coolBlue * winGlow * 0.72;

    // Warm fireplace hearth glow on the right-back (+X, -Z)
    vec3 hearthDir = normalize(vec3(0.76, 0.06, -0.62));
    float flicker = 0.92 + 0.08 * sin(uTime * 4.3) + 0.05 * sin(uTime * 9.7);
    float hearthGlow = pow(max(0.0, dot(dir, hearthDir)), 3.0);
    vec3 warmFire = vec3(0.88, 0.42, 0.12);
    col += warmFire * hearthGlow * 0.75 * flicker;

    // Subtle warm golden crown behind globe
    vec3 centerBack = normalize(vec3(0.0, 0.12, -1.0));
    float centerGlow = pow(max(0.0, dot(dir, centerBack)), 4.5);
    col += vec3(0.32, 0.18, 0.08) * centerGlow * (0.55 + uSwirl * 0.35);

    // Gentle warm candle glow near left windowsill and right mantle
    vec3 leftCandle = normalize(vec3(-0.62, -0.05, -0.78));
    float lcGlow = pow(max(0.0, dot(dir, leftCandle)), 10.0);
    col += vec3(0.95, 0.62, 0.24) * lcGlow * 0.55 * flicker;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createParlorSystem(textures: BouleTextures): ParlorSystem {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // 1. Cozy Parlor Backdrop Sphere
  const skyGeo = trackGeo(new THREE.SphereGeometry(52, 32, 24));
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: BACKDROP_VERTEX,
      fragmentShader: BACKDROP_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uSwirl: { value: 0 },
      },
      side: THREE.BackSide,
      depthWrite: false,
    }),
  );
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyDome);

  // 2. Warm Walnut Parlor Tabletop Surface
  const tableTex = textures.walnut.clone();
  tableTex.needsUpdate = true;
  tableTex.repeat.set(4, 4);

  const tableGeo = trackGeo(new THREE.CylinderGeometry(24, 24.5, 0.8, 48));
  const tableMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tableTex,
      color: 0x8f6142,
      roughness: 0.42,
      metalness: 0.08,
    }),
  );
  const tabletop = new THREE.Mesh(tableGeo, tableMat);
  tabletop.position.set(0, TABLE_Y - 0.4, 0);
  tabletop.receiveShadow = true;
  group.add(tabletop);

  // 3. Decorative Evergreen Pine Sprigs & Tiny Warm Fairy Berries on Tabletop Corners
  const pineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: COZY_PALETTE.pineDark,
      roughness: 0.85,
      metalness: 0.02,
    }),
  );
  const needleGeo = trackGeo(new THREE.ConeGeometry(0.14, 0.72, 5));
  const berryGeo = trackGeo(new THREE.SphereGeometry(0.065, 8, 8));
  const fairyDotMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff3c8,
      emissive: 0xffb84d,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    }),
  );

  const buildTableSprig = (x: number, z: number, rotY: number) => {
    const sprig = new THREE.Group();
    sprig.position.set(x, TABLE_Y + 0.06, z);
    sprig.rotation.y = rotY;
    for (let i = 0; i < 11; i++) {
      const needle = new THREE.Mesh(needleGeo, pineMat);
      const t = i / 10;
      needle.position.set((t - 0.5) * 2.2, 0.04, (i % 2 === 0 ? 0.22 : -0.22));
      needle.rotation.z = Math.PI * 0.48;
      needle.rotation.y = (i % 2 === 0 ? 0.55 : -0.55) + (t - 0.5) * 0.2;
      needle.scale.setScalar(0.85 + Math.sin(t * Math.PI) * 0.45);
      sprig.add(needle);

      if (i % 3 === 1) {
        const dot = new THREE.Mesh(berryGeo, fairyDotMat);
        dot.position.set((t - 0.5) * 2.1, 0.14, i % 2 === 0 ? 0.16 : -0.16);
        sprig.add(dot);
      }
    }
    group.add(sprig);
  };

  buildTableSprig(-6.9, 5.2, 0.42);
  buildTableSprig(6.9, 5.1, -0.45);
  buildTableSprig(-6.6, -5.5, -0.6);
  buildTableSprig(6.8, -5.2, 0.55);

  // 4. Distant Cozy Pillar Candles (soft glowing ambiance in the parlor background)
  const waxMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf7e6c4,
      emissive: 0x804215,
      emissiveIntensity: 0.35,
      roughness: 0.65,
    }),
  );
  const flameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffe49c,
    }),
  );
  const candleGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.46, 1.8, 12));
  const flameGeo = trackGeo(new THREE.SphereGeometry(0.18, 10, 10));
  const flames: THREE.Mesh[] = [];

  const candleSpots = [
    { x: -11.5, y: TABLE_Y + 0.9, z: -8.5, s: 1.0 },
    { x: -10.2, y: TABLE_Y + 0.65, z: -9.8, s: 0.72 },
    { x: 11.2, y: TABLE_Y + 0.95, z: -8.2, s: 1.05 },
    { x: 12.6, y: TABLE_Y + 0.6, z: -7.0, s: 0.68 },
    { x: 9.8, y: TABLE_Y + 1.15, z: 9.5, s: 0.9 },
    { x: -9.8, y: TABLE_Y + 0.95, z: 9.2, s: 0.85 },
  ];

  for (const spot of candleSpots) {
    const body = new THREE.Mesh(candleGeo, waxMat);
    body.position.set(spot.x, spot.y, spot.z);
    body.scale.set(spot.s, spot.s, spot.s);
    group.add(body);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(spot.x, spot.y + 1.02 * spot.s, spot.z);
    flame.scale.set(0.75 * spot.s, 1.55 * spot.s, 0.75 * spot.s);
    group.add(flame);
    flames.push(flame);
  }

  // 5. Soft Floating Parlor Bokeh Light Orbs (mimicking blurred mantle & windowsill fairy lights)
  const bokehCount = 68;
  const bokehPositions = new Float32Array(bokehCount * 3);
  const bokehColors = new Float32Array(bokehCount * 3);
  const bokehBaseY = new Float32Array(bokehCount);

  const warmGold = new THREE.Color(0xffc975);
  const softAmber = new THREE.Color(0xff9b44);
  const paleBlue = new THREE.Color(0xa6c8f5);

  for (let i = 0; i < bokehCount; i++) {
    const angle = (i / bokehCount) * Math.PI * 2 + (i % 5) * 0.13;
    const radius = 14.5 + ((i * 37) % 11);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = TABLE_Y + 1.2 + ((i * 53) % 100) * 0.115;

    bokehPositions[i * 3] = x;
    bokehPositions[i * 3 + 1] = y;
    bokehPositions[i * 3 + 2] = z;
    bokehBaseY[i] = y;

    // Left-back side gets occasional cool window-frost bokeh; right side gets warm mantle bokeh
    const tint = x < -4 && i % 4 === 0 ? paleBlue : i % 2 === 0 ? warmGold : softAmber;
    bokehColors[i * 3] = tint.r;
    bokehColors[i * 3 + 1] = tint.g;
    bokehColors[i * 3 + 2] = tint.b;
  }

  const bokehGeo = trackGeo(new THREE.BufferGeometry());
  bokehGeo.setAttribute('position', new THREE.BufferAttribute(bokehPositions, 3));
  bokehGeo.setAttribute('color', new THREE.BufferAttribute(bokehColors, 3));

  const bokehMat = trackMat(
    new THREE.PointsMaterial({
      size: 1.55,
      map: textures.bokeh,
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    }),
  );
  const bokehPoints = new THREE.Points(bokehGeo, bokehMat);
  group.add(bokehPoints);

  return {
    group,
    update(time, swirlBoost) {
      skyMat.uniforms.uTime.value = time;
      skyMat.uniforms.uSwirl.value = swirlBoost;

      // Subtle cozy flame breathing
      for (let i = 0; i < flames.length; i++) {
        const f = flames[i];
        const pulse = 1 + Math.sin(time * 6.2 + i * 1.9) * 0.1 + Math.cos(time * 11.4 + i) * 0.05;
        f.scale.y = 1.45 * pulse;
      }

      // Gentle breathing drift on background bokeh orbs
      const posAttr = bokehGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < bokehCount; i++) {
        posAttr.setY(i, bokehBaseY[i] + Math.sin(time * 0.55 + i * 0.9) * 0.22);
      }
      posAttr.needsUpdate = true;
      bokehMat.opacity = 0.38 + Math.sin(time * 1.4) * 0.05 + swirlBoost * 0.14;
    },
    dispose() {
      tableTex.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
