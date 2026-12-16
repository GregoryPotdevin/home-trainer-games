import * as THREE from 'three';
import {
  curvatureToSafeSpeedKmh,
  TRACK_WIDTH,
  type HyperTubeTrack,
  type TrackFrame,
  wrapU,
} from './track';

export interface HovercraftVisuals {
  root: THREE.Group;
  body: THREE.Group;
  leftSidePlume: THREE.Mesh;
  rightSidePlume: THREE.Mesh;
  leftCenterFlame: THREE.Mesh;
  rightCenterFlame: THREE.Mesh;
  underglowLight: THREE.PointLight | null;
  setHullFeedback: (scrapeIntensity: number, overloadNorm: number, timeSec: number) => void;
  dispose: () => void;
}

export interface HovercraftPalette {
  primary: number;
  accent: number;
  dark: number;
  sideJet: number;
  centerFlame: number;
  trailColor: number;
}

export const HERO_PALETTE: HovercraftPalette = {
  primary: 0xeaf2fa,
  accent: 0x20b9d8,
  dark: 0x192334,
  sideJet: 0x6af7ff,
  centerFlame: 0xff8b2e,
  trailColor: 0x52ecff,
};

export interface RivalLivery {
  name: string;
  palette: HovercraftPalette;
  /** Baseline pace expressed in equivalent FTP ratio (0.64 .. 1.14) */
  baseFtp: number;
  /** Preferred lateral lane (-1..1 normalized) */
  prefLane: number;
  /** Variant wing geometry style */
  variant: 0 | 1 | 2;
}

export const RIVAL_LIVERIES: RivalLivery[] = [
  {
    name: 'VEX-01',
    baseFtp: 1.13,
    prefLane: -0.35,
    variant: 1,
    palette: { primary: 0x223866, accent: 0x38bdf8, dark: 0x121928, sideJet: 0xff52d9, centerFlame: 0xff9238, trailColor: 0xe855ff },
  },
  {
    name: 'KAI-09',
    baseFtp: 1.07,
    prefLane: 0.42,
    variant: 0,
    palette: { primary: 0xb91c1c, accent: 0xfb7185, dark: 0x1e141c, sideJet: 0xff7b29, centerFlame: 0xffe066, trailColor: 0xff6238 },
  },
  {
    name: 'SOL-77',
    baseFtp: 1.01,
    prefLane: -0.58,
    variant: 2,
    palette: { primary: 0xd97706, accent: 0xfde047, dark: 0x211b14, sideJet: 0xffb732, centerFlame: 0xfff099, trailColor: 0xffaa2b },
  },
  {
    name: 'NYX-42',
    baseFtp: 0.96,
    prefLane: 0.12,
    variant: 1,
    palette: { primary: 0x5b21b6, accent: 0xe879f9, dark: 0x161228, sideJet: 0xe879f9, centerFlame: 0x67e8f9, trailColor: 0xd946ef },
  },
  {
    name: 'ZEN-04',
    baseFtp: 0.91,
    prefLane: 0.56,
    variant: 0,
    palette: { primary: 0x047857, accent: 0x34d399, dark: 0x112220, sideJet: 0x34f5c5, centerFlame: 0x99f6e4, trailColor: 0x2dd4bf },
  },
  {
    name: 'ARC-18',
    baseFtp: 0.87,
    prefLane: -0.22,
    variant: 2,
    palette: { primary: 0x475569, accent: 0xfb923c, dark: 0x181f2b, sideJet: 0xff8a2b, centerFlame: 0xffcf70, trailColor: 0xf97316 },
  },
  {
    name: 'LUX-63',
    baseFtp: 0.83,
    prefLane: 0.3,
    variant: 1,
    palette: { primary: 0x9d174d, accent: 0xf472b6, dark: 0x201322, sideJet: 0xff5ec4, centerFlame: 0xffb36b, trailColor: 0xf43f5e },
  },
  {
    name: 'ION-21',
    baseFtp: 0.79,
    prefLane: -0.48,
    variant: 0,
    palette: { primary: 0xcbd5e1, accent: 0xfacc15, dark: 0x1e2536, sideJet: 0x56f0ff, centerFlame: 0xffa040, trailColor: 0x38bdf8 },
  },
  {
    name: 'OBX-88',
    baseFtp: 0.74,
    prefLane: 0.05,
    variant: 2,
    palette: { primary: 0x1e293b, accent: 0x22d3ee, dark: 0x0d1421, sideJet: 0x22d3ee, centerFlame: 0x67e8f9, trailColor: 0x06b6d4 },
  },
  {
    name: 'VLT-55',
    baseFtp: 0.69,
    prefLane: 0.48,
    variant: 1,
    palette: { primary: 0x3f6212, accent: 0xa3e635, dark: 0x162014, sideJet: 0xbef264, centerFlame: 0xfde047, trailColor: 0x84cc16 },
  },
  {
    name: 'IND-12',
    baseFtp: 0.64,
    prefLane: -0.62,
    variant: 0,
    palette: { primary: 0x312e81, accent: 0x818cf8, dark: 0x141530, sideJet: 0x818cf8, centerFlame: 0xe879f9, trailColor: 0x6366f1 },
  },
];

function createSweptWingGeometry(
  span: number,
  sweepBack: number,
  thickness: number,
  side: -1 | 1
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  if (side === 1) {
    shape.moveTo(0, 0.9);
    shape.lineTo(span, -sweepBack);
    shape.lineTo(span * 0.94, -sweepBack - 0.58);
    shape.lineTo(0, -0.75);
  } else {
    shape.moveTo(0, -0.75);
    shape.lineTo(-span * 0.94, -sweepBack - 0.58);
    shape.lineTo(-span, -sweepBack);
    shape.lineTo(0, 0.9);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 1,
  });
  // Rotate so shape X stays +X, shape Y becomes -Z (forward), depth becomes +Y
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(0, -thickness * 0.5, 0);
  return geo;
}

/**
 * Builds a sleek Wipeout-style anti-gravity hovercraft.
 * Local coordinates: -Z = forward nose, +Z = rear exhausts, +Y = up, +X = right.
 */
export function createHovercraftMesh(
  palette: HovercraftPalette,
  options: { isHero?: boolean; variant?: 0 | 1 | 2 } = {}
): HovercraftVisuals {
  const isHero = options.isHero ?? false;
  const variant = options.variant ?? 0;
  const disposables: Array<{ dispose: () => void }> = [];

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const primaryMat = new THREE.MeshStandardMaterial({
    color: palette.primary,
    metalness: 0.58,
    roughness: 0.22,
    envMapIntensity: 1.45,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: palette.accent,
    metalness: 0.62,
    roughness: 0.24,
    envMapIntensity: 1.5,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: palette.dark,
    metalness: 0.78,
    roughness: 0.32,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x091322,
    metalness: 0.92,
    roughness: 0.08,
    envMapIntensity: 2.0,
  });
  const sideJetMat = new THREE.MeshBasicMaterial({
    color: palette.sideJet,
  });
  const sidePlumeMat = new THREE.MeshBasicMaterial({
    color: palette.sideJet,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const centerCoreMat = new THREE.MeshBasicMaterial({
    color: 0xfff4d4,
  });
  const centerFlameMat = new THREE.MeshBasicMaterial({
    color: palette.centerFlame,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposables.push(
    primaryMat,
    accentMat,
    darkMat,
    canopyMat,
    sideJetMat,
    sidePlumeMat,
    centerCoreMat,
    centerFlameMat
  );

  // 1. Sleek central fuselage spine
  const hullGeo = new THREE.BoxGeometry(1.16, 0.52, 3.6);
  const hullMesh = new THREE.Mesh(hullGeo, primaryMat);
  hullMesh.position.set(0, 0.1, 0.05);
  body.add(hullMesh);
  disposables.push(hullGeo);

  // Tapered swept nose cone (pointing along -Z)
  const noseGeo = new THREE.ConeGeometry(0.68, 2.35, 4);
  noseGeo.rotateY(Math.PI * 0.25);
  noseGeo.rotateX(-Math.PI * 0.5);
  noseGeo.scale(1.18, 0.52, 1.0);
  const noseMesh = new THREE.Mesh(noseGeo, primaryMat);
  noseMesh.position.set(0, 0.04, -2.75);
  body.add(noseMesh);
  disposables.push(noseGeo);

  // Accent nose & dorsal racing stripe
  const stripeGeo = new THREE.BoxGeometry(0.54, 0.14, 2.95);
  const stripeMesh = new THREE.Mesh(stripeGeo, accentMat);
  stripeMesh.position.set(0, 0.34, -0.5);
  body.add(stripeMesh);
  disposables.push(stripeGeo);

  // Recessed rear spine mechanical armor ridge
  const spineGeo = new THREE.BoxGeometry(0.62, 0.24, 1.6);
  const spineMesh = new THREE.Mesh(spineGeo, darkMat);
  spineMesh.position.set(0, 0.34, 1.05);
  body.add(spineMesh);
  disposables.push(spineGeo);

  // 2. Obsidian bubble cockpit canopy
  const canopyGeo = new THREE.SphereGeometry(0.56, 16, 12);
  canopyGeo.scale(0.86, 0.56, 1.85);
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
  canopyMesh.position.set(0, 0.38, -0.78);
  body.add(canopyMesh);
  disposables.push(canopyGeo);

  // Forward twin air-intake side cheeks
  const cheekGeo = new THREE.BoxGeometry(0.42, 0.34, 2.35);
  disposables.push(cheekGeo);
  for (const side of [-1, 1] as const) {
    const cheek = new THREE.Mesh(cheekGeo, accentMat);
    cheek.position.set(side * 0.72, 0.06, -0.72);
    cheek.rotation.y = side * 0.14;
    body.add(cheek);
  }

  // 3. Heavy Twin Rear-Flanking Plasma Thruster Nacelles (iconic Wipeout silhouette from hypertube.jpg)
  const podGeo = new THREE.BoxGeometry(0.92, 0.62, 2.25);
  const podArmorGeo = new THREE.BoxGeometry(0.98, 0.2, 1.85);
  const ventFrameGeo = new THREE.BoxGeometry(0.76, 0.44, 0.24);
  const ventGlowGeo = new THREE.PlaneGeometry(0.62, 0.32);
  const plumeGeo = new THREE.ConeGeometry(0.32, 2.4, 8, 1, true);
  plumeGeo.rotateX(Math.PI * 0.5); // tip points along +Z (backward)
  plumeGeo.translate(0, 0, 1.2);

  disposables.push(podGeo, podArmorGeo, ventFrameGeo, ventGlowGeo, plumeGeo);

  let leftSidePlume!: THREE.Mesh;
  let rightSidePlume!: THREE.Mesh;

  for (const side of [-1, 1] as const) {
    const podGroup = new THREE.Group();
    podGroup.position.set(side * 1.18, 0.08, 0.78);
    podGroup.rotation.z = -side * 0.14;

    const pod = new THREE.Mesh(podGeo, primaryMat);
    podGroup.add(pod);

    const armor = new THREE.Mesh(podArmorGeo, accentMat);
    armor.position.set(0, 0.27, -0.05);
    podGroup.add(armor);

    const frame = new THREE.Mesh(ventFrameGeo, darkMat);
    frame.position.set(0, 0, 1.08);
    podGroup.add(frame);

    const glow = new THREE.Mesh(ventGlowGeo, sideJetMat);
    glow.position.set(0, 0, 1.21);
    podGroup.add(glow);

    const plume = new THREE.Mesh(plumeGeo, sidePlumeMat);
    plume.position.set(0, 0, 1.18);
    podGroup.add(plume);

    if (side === -1) leftSidePlume = plume;
    else rightSidePlume = plume;

    body.add(podGroup);
  }

  // 4. Swept Angled Delta Winglets
  const wingSpan = variant === 1 ? 1.55 : variant === 2 ? 1.2 : 1.42;
  const wingSweep = variant === 1 ? 1.15 : 1.45;
  const tipGeo = new THREE.BoxGeometry(0.14, 0.16, 0.85);
  disposables.push(tipGeo);

  for (const side of [-1, 1] as const) {
    const wingGeo = createSweptWingGeometry(wingSpan, wingSweep, 0.11, side);
    disposables.push(wingGeo);
    const wing = new THREE.Mesh(wingGeo, primaryMat);
    wing.position.set(side * 1.42, 0.02, 0.7);
    wing.rotation.z = -side * (variant === 2 ? -0.18 : 0.2);
    body.add(wing);

    // Subtle accent edge fin on wingtip
    const tip = new THREE.Mesh(tipGeo, accentMat);
    tip.position.set(side * (1.42 + wingSpan * 0.92), variant === 2 ? 0.24 : -0.22, 0.7 + wingSweep * 0.85);
    body.add(tip);
  }

  // 5. Twin Central Circular Afterburner Nozzles + Fiery Flame Cones
  const nozzleGeo = new THREE.CylinderGeometry(0.24, 0.3, 0.56, 12);
  nozzleGeo.rotateX(Math.PI * 0.5);
  const coreGeo = new THREE.CircleGeometry(0.2, 12);
  const flameGeo = new THREE.ConeGeometry(0.22, 2.8, 10, 1, true);
  flameGeo.rotateX(Math.PI * 0.5);
  flameGeo.translate(0, 0, 1.4);
  disposables.push(nozzleGeo, coreGeo, flameGeo);

  let leftCenterFlame!: THREE.Mesh;
  let rightCenterFlame!: THREE.Mesh;

  for (const side of [-1, 1] as const) {
    const nozzle = new THREE.Mesh(nozzleGeo, darkMat);
    nozzle.position.set(side * 0.31, 0.04, 1.92);
    body.add(nozzle);

    const core = new THREE.Mesh(coreGeo, centerCoreMat);
    core.position.set(side * 0.31, 0.04, 2.21);
    body.add(core);

    const flame = new THREE.Mesh(flameGeo, centerFlameMat);
    flame.position.set(side * 0.31, 0.04, 2.15);
    body.add(flame);

    if (side === -1) leftCenterFlame = flame;
    else rightCenterFlame = flame;
  }

  // 6. Anti-gravity underglow pad + dynamic light on Hero craft
  const repulsorGeo = new THREE.PlaneGeometry(1.8, 3.2);
  const repulsorMat = new THREE.MeshBasicMaterial({
    color: palette.sideJet,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposables.push(repulsorGeo, repulsorMat);
  const repulsor = new THREE.Mesh(repulsorGeo, repulsorMat);
  repulsor.rotation.x = Math.PI * 0.5;
  repulsor.position.set(0, -0.22, 0.1);
  body.add(repulsor);

  let underglowLight: THREE.PointLight | null = null;
  if (isHero) {
    underglowLight = new THREE.PointLight(0x4bf0ff, 22, 24, 1.5);
    underglowLight.position.set(0, -0.1, 1.8);
    body.add(underglowLight);
  }

  // Hero craft is slightly larger for heroic Wipeout camera framing
  if (isHero) {
    body.scale.setScalar(1.06);
  } else {
    body.scale.setScalar(0.96);
  }

  const setHullFeedback = (scrapeIntensity: number, overloadNorm: number, timeSec: number) => {
    if (overloadNorm > 0.01) {
      // Menacing rapid red/crimson glitch pulse during Shield Overload
      const glitch = Math.sin(timeSec * 46) > -0.15 ? 1.0 : 0.25;
      primaryMat.emissive.setHex(0xff1434);
      primaryMat.emissiveIntensity = 0.85 * glitch;
      accentMat.emissive.setHex(0xff2a1a);
      accentMat.emissiveIntensity = 1.25 * glitch;
      repulsorMat.color.setHex(0xff2842);
      repulsorMat.opacity = 0.55 * glitch;
    } else if (scrapeIntensity > 0.01) {
      // Intense pulsing red/orange hull damage flash while grinding the guardrail
      const pulse = 0.45 + 0.55 * Math.sin(timeSec * 36);
      primaryMat.emissive.setHex(0xff2414);
      primaryMat.emissiveIntensity = scrapeIntensity * (0.45 + 0.65 * pulse);
      accentMat.emissive.setHex(0xff4a18);
      accentMat.emissiveIntensity = scrapeIntensity * (0.7 + 0.8 * pulse);
      repulsorMat.color.setHex(0xff5228);
      repulsorMat.opacity = 0.5;
    } else {
      primaryMat.emissive.setHex(0x000000);
      primaryMat.emissiveIntensity = 0;
      accentMat.emissive.setHex(0x000000);
      accentMat.emissiveIntensity = 0;
      repulsorMat.color.setHex(palette.sideJet);
      repulsorMat.opacity = 0.38;
    }
  };

  return {
    root,
    body,
    leftSidePlume,
    rightSidePlume,
    leftCenterFlame,
    rightCenterFlame,
    underglowLight,
    setHullFeedback,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Dynamic 3D ribbon trail behind each rival hovercraft for vivid Wipeout plasma streaks.
 */
class PlasmaTrailRibbon {
  readonly mesh: THREE.Mesh;
  private readonly maxPoints = 22;
  private readonly positions: Float32Array;
  private readonly centerHistory: THREE.Vector3[] = [];
  private readonly rightHistory: THREE.Vector3[] = [];
  private initialized = false;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.MeshBasicMaterial;
  private readonly halfWidth: number;

  constructor(colorHex: number, halfWidth = 0.45) {
    this.halfWidth = halfWidth;
    const vertCount = this.maxPoints * 2;
    this.positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const indices: number[] = [];

    const col = new THREE.Color(colorHex);
    for (let i = 0; i < this.maxPoints; i++) {
      const fade = Math.pow(1 - i / (this.maxPoints - 1), 1.65);
      for (let side = 0; side < 2; side++) {
        const idx = i * 2 + side;
        colors[idx * 3] = col.r * fade;
        colors[idx * 3 + 1] = col.g * fade;
        colors[idx * 3 + 2] = col.b * fade;
      }
      if (i < this.maxPoints - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = (i + 1) * 2;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
      this.centerHistory.push(new THREE.Vector3());
      this.rightHistory.push(new THREE.Vector3(1, 0, 0));
    }

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.geo.setIndex(indices);

    this.mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  reset(pos: THREE.Vector3, right: THREE.Vector3): void {
    for (let i = 0; i < this.maxPoints; i++) {
      this.centerHistory[i].copy(pos);
      this.rightHistory[i].copy(right);
    }
    this.initialized = true;
    this.rebuildVertices();
  }

  push(pos: THREE.Vector3, right: THREE.Vector3): void {
    if (!this.initialized) {
      this.reset(pos, right);
      return;
    }
    for (let i = this.maxPoints - 1; i > 0; i--) {
      this.centerHistory[i].copy(this.centerHistory[i - 1]);
      this.rightHistory[i].copy(this.rightHistory[i - 1]);
    }
    this.centerHistory[0].copy(pos);
    this.rightHistory[0].copy(right);
    this.rebuildVertices();
  }

  private rebuildVertices(): void {
    for (let i = 0; i < this.maxPoints; i++) {
      const c = this.centerHistory[i];
      const r = this.rightHistory[i];
      const taper = 1 - (i / (this.maxPoints - 1)) * 0.72;
      const hw = this.halfWidth * taper;

      const iL = i * 2 * 3;
      this.positions[iL] = c.x - r.x * hw;
      this.positions[iL + 1] = c.y - r.y * hw;
      this.positions[iL + 2] = c.z - r.z * hw;

      const iR = (i * 2 + 1) * 3;
      this.positions[iR] = c.x + r.x * hw;
      this.positions[iR + 1] = c.y + r.y * hw;
      this.positions[iR + 2] = c.z + r.z * hw;
    }
    const attr = this.geo.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}

export interface RivalRacer {
  id: number;
  name: string;
  colorHex: string;
  visuals: HovercraftVisuals;
  trail: PlasmaTrailRibbon;
  /** Continuous progress in laps (e.g. 1.35 = lap 2, 35% around) */
  totalProgress: number;
  /** Current speed in km/h */
  speedKmh: number;
  /** Current lateral offset in world units */
  laneOffset: number;
  targetLaneOffset: number;
  laneTimer: number;
  baseFtp: number;
  surgePhase: number;
  worldPos: THREE.Vector3;
}

export interface RivalField {
  group: THREE.Group;
  rivals: RivalRacer[];
  resetGrid: (track: HyperTubeTrack) => void;
  update: (
    dt: number,
    timeSec: number,
    track: HyperTubeTrack,
    playerProgress: number,
    kmhToUnitsPerSec: (kmh: number) => number
  ) => void;
  dispose: () => void;
}

const tmpFrame: TrackFrame = {
  u: 0,
  position: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
  up: new THREE.Vector3(),
  bankAngle: 0,
  slope: 0,
  curvature: 0,
  inTube: false,
};
const tmpNegTan = new THREE.Vector3();
const tmpBasis = new THREE.Matrix4();
const tmpTrailPos = new THREE.Vector3();

/** Helper to orient a hovercraft along a TrackFrame with dynamic banking and hover bob */
export function placeHovercraftOnTrack(
  visuals: HovercraftVisuals,
  frame: TrackFrame,
  laneOffset: number,
  hoverHeight: number,
  extraBankRad: number,
  pitchRad: number,
  outWorldPos?: THREE.Vector3
): void {
  visuals.root.position
    .copy(frame.position)
    .addScaledVector(frame.right, laneOffset)
    .addScaledVector(frame.up, hoverHeight);

  if (outWorldPos) {
    outWorldPos.copy(visuals.root.position);
  }

  tmpNegTan.copy(frame.tangent).negate();
  tmpBasis.makeBasis(frame.right, frame.up, tmpNegTan);
  visuals.root.quaternion.setFromRotationMatrix(tmpBasis);

  visuals.body.rotation.set(pitchRad, 0, extraBankRad);
}

export function createRivalField(track: HyperTubeTrack): RivalField {
  const group = new THREE.Group();
  const rivals: RivalRacer[] = [];

  for (let i = 0; i < RIVAL_LIVERIES.length; i++) {
    const liv = RIVAL_LIVERIES[i];
    const visuals = createHovercraftMesh(liv.palette, {
      isHero: false,
      variant: liv.variant,
    });
    const trail = new PlasmaTrailRibbon(liv.palette.trailColor, 0.52);
    group.add(visuals.root);
    group.add(trail.mesh);

    rivals.push({
      id: i,
      name: liv.name,
      colorHex: `#${liv.palette.accent.toString(16).padStart(6, '0')}`,
      visuals,
      trail,
      totalProgress: 0,
      speedKmh: 580,
      laneOffset: liv.prefLane * (TRACK_WIDTH * 0.34),
      targetLaneOffset: liv.prefLane * (TRACK_WIDTH * 0.34),
      laneTimer: 1.5 + i * 0.6,
      baseFtp: liv.baseFtp,
      surgePhase: i * 1.37,
      worldPos: new THREE.Vector3(),
    });
  }

  const resetGrid = (trk: HyperTubeTrack) => {
    // Place 11 rivals staggered ahead and just behind the player (player starts at u = 0.004 in P8!)
    // So immediately on frame 1 you see sleek rivals blazing ahead through the sweeping glass tube!
    for (let i = 0; i < rivals.length; i++) {
      const r = rivals[i];
      // Top 7 rivals staggered ahead of player (u = 0.011 .. 0.048), 4 rivals close behind (u = -0.002 .. -0.018)
      const isAhead = i < 7;
      const startProgress = isAhead
        ? 0.012 + (6 - i) * 0.0058
        : -0.004 - (i - 7) * 0.0052;

      r.totalProgress = startProgress;
      r.speedKmh = 460 + r.baseFtp * 220;
      const side = i % 2 === 0 ? -1 : 1;
      r.laneOffset = side * (2.6 + (i % 3) * 1.85);
      r.targetLaneOffset = r.laneOffset;
      r.laneTimer = 1.2 + (i % 4) * 0.7;

      trk.sample(wrapU(r.totalProgress), tmpFrame);
      placeHovercraftOnTrack(r.visuals, tmpFrame, r.laneOffset, 1.45, 0, 0, r.worldPos);
      tmpTrailPos.copy(r.worldPos).addScaledVector(tmpFrame.tangent, -2.2);
      r.trail.reset(tmpTrailPos, tmpFrame.right);
    }
  };

  resetGrid(track);

  const update = (
    dt: number,
    timeSec: number,
    trk: HyperTubeTrack,
    playerProgress: number,
    kmhToUnitsPerSec: (kmh: number) => number
  ) => {
    const maxLane = TRACK_WIDTH * 0.36;

    for (let i = 0; i < rivals.length; i++) {
      const r = rivals[i];

      // Natural pacing variation + subtle pack elasticity so close battles keep happening
      const wave = Math.sin(timeSec * 0.42 + r.surgePhase) * 0.045;
      const gap = r.totalProgress - playerProgress;
      // Gentle pack cohesion so front-runners don't disappear 2 laps ahead and tail-enders stay relevant
      let packAdjust = 0;
      if (gap > 0.24) packAdjust = -Math.min(0.11, (gap - 0.24) * 0.35);
      else if (gap < -0.22) packAdjust = Math.min(0.14, (-0.22 - gap) * 0.4);

      const effFtp = THREE.MathUtils.clamp(r.baseFtp + wave + packAdjust, 0.52, 1.28);
      const baseTargetKmh = 385 + effFtp * 395;

      // Boost slightly when crossing boost zones
      const curU = wrapU(r.totalProgress);
      let onBoost = false;
      for (let b = 0; b < trk.boostZones.length; b++) {
        const bz = trk.boostZones[b];
        if (Math.abs(curU - bz.u) < 0.012) {
          onBoost = true;
          break;
        }
      }

      // Sample upcoming track curvature so AI rivals also lift smoothly for tight corners
      trk.sample(wrapU(r.totalProgress + 0.012), tmpFrame);
      const rivalSafeKmh = curvatureToSafeSpeedKmh(Math.abs(tmpFrame.curvature));
      const cornerCappedKmh =
        rivalSafeKmh < 900 ? Math.min(baseTargetKmh, rivalSafeKmh + 22) : baseTargetKmh;
      const finalTargetKmh = onBoost ? cornerCappedKmh + 95 : cornerCappedKmh;
      const rivalAccelRate = finalTargetKmh < r.speedKmh ? 3.2 : 2.4;
      r.speedKmh += (finalTargetKmh - r.speedKmh) * Math.min(1, dt * rivalAccelRate);

      const unitsPerSec = kmhToUnitsPerSec(r.speedKmh);
      r.totalProgress += (unitsPerSec * dt) / trk.length;

      // Smooth lateral lane weaving + apex hugging in corners
      r.laneTimer -= dt;
      if (r.laneTimer <= 0) {
        r.laneTimer = 2.4 + ((i * 1.7 + timeSec) % 3.2);
        const pref = RIVAL_LIVERIES[i].prefLane * maxLane;
        const swing = Math.sin(timeSec * 0.7 + i * 2.1) * 3.8;
        r.targetLaneOffset = THREE.MathUtils.clamp(pref + swing, -maxLane, maxLane);
      }

      const prevLane = r.laneOffset;
      r.laneOffset += (r.targetLaneOffset - r.laneOffset) * Math.min(1, dt * 1.9);
      const laneVel = (r.laneOffset - prevLane) / Math.max(dt, 0.001);

      trk.sample(wrapU(r.totalProgress), tmpFrame);
      const hoverBob = 1.45 + Math.sin(timeSec * 4.2 + i * 1.1) * 0.16;
      const bank = THREE.MathUtils.clamp(-laneVel * 0.055 - tmpFrame.curvature * 14, -0.42, 0.42);
      const pitch = THREE.MathUtils.clamp(tmpFrame.slope * 0.18, -0.15, 0.15);

      placeHovercraftOnTrack(r.visuals, tmpFrame, r.laneOffset, hoverBob, bank, pitch, r.worldPos);

      // Pulse exhaust plumes
      const flameScale = 0.7 + (r.speedKmh / 900) * 0.85 + Math.sin(timeSec * 24 + i) * 0.12;
      r.visuals.leftCenterFlame.scale.set(1, 1, flameScale);
      r.visuals.rightCenterFlame.scale.set(1, 1, flameScale);
      r.visuals.leftSidePlume.scale.set(1, 1, flameScale * 0.85);
      r.visuals.rightSidePlume.scale.set(1, 1, flameScale * 0.85);

      tmpTrailPos
        .copy(r.worldPos)
        .addScaledVector(tmpFrame.tangent, -2.35)
        .addScaledVector(tmpFrame.up, 0.04);
      r.trail.push(tmpTrailPos, tmpFrame.right);
    }
  };

  const dispose = () => {
    for (const r of rivals) {
      r.visuals.dispose();
      r.trail.dispose();
    }
  };

  return { group, rivals, resetGrid, update, dispose };
}

/**
 * Hero thruster fiery sparks + high-speed warp lines + blue slipstream drafting streaks
 * + directional orange/red wall-scrape grinding sparks.
 */
export interface HeroVfx {
  group: THREE.Group;
  update: (
    dt: number,
    timeSec: number,
    heroPos: THREE.Vector3,
    frame: TrackFrame,
    speedKmh: number,
    boostIntensity: number,
    slipstreamIntensity: number,
    wallScrapeSide?: -1 | 0 | 1,
    wallScrapeIntensity?: number
  ) => void;
  reset: () => void;
  dispose: () => void;
}

interface SparkParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface SpeedStreak {
  angle: number;
  radius: number;
  zOffset: number;
  speedMul: number;
}

export function createHeroVfx(): HeroVfx {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Fiery afterburner sparks spraying behind hero craft (matching hypertube.jpg!)
  const sparkCount = 130;
  const sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 1.45);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(sparkGeo, sparkMat);

  const sparkInst = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
  sparkInst.frustumCulled = false;
  sparkInst.renderOrder = 5;
  group.add(sparkInst);

  const sparks: SparkParticle[] = [];
  const sparkColor = new THREE.Color();
  for (let i = 0; i < sparkCount; i++) {
    sparks.push({
      pos: new THREE.Vector3(0, -9999, 0),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 0.35,
    });
    sparkColor.setHex(i % 4 === 0 ? 0x6ff8ff : i % 2 === 0 ? 0xffa63d : 0xff6b1a);
    sparkInst.setColorAt(i, sparkColor);
  }
  if (sparkInst.instanceColor) sparkInst.instanceColor.needsUpdate = true;

  // 1b. High-intensity Wall-Scrape Grinding Sparks (erupting from scraping wingtip!)
  const scrapeSparkCount = 96;
  const scrapeSparkGeo = new THREE.BoxGeometry(0.14, 0.14, 2.25);
  const scrapeSparkMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(scrapeSparkGeo, scrapeSparkMat);

  const scrapeSparkInst = new THREE.InstancedMesh(scrapeSparkGeo, scrapeSparkMat, scrapeSparkCount);
  scrapeSparkInst.frustumCulled = false;
  scrapeSparkInst.renderOrder = 6;
  group.add(scrapeSparkInst);

  const scrapeSparks: SparkParticle[] = [];
  for (let i = 0; i < scrapeSparkCount; i++) {
    scrapeSparks.push({
      pos: new THREE.Vector3(0, -9999, 0),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 0.36,
    });
    const hex = i % 5 === 0 ? 0xfff4c2 : i % 3 === 0 ? 0xff2c24 : 0xff7b1c;
    sparkColor.setHex(hex);
    scrapeSparkInst.setColorAt(i, sparkColor);
  }
  if (scrapeSparkInst.instanceColor) scrapeSparkInst.instanceColor.needsUpdate = true;

  // 2. Peripheral 3D Speed / Hyper Boost Warp Lines around camera tunnel
  const streakCount = 72;
  const streakGeo = new THREE.BoxGeometry(0.06, 0.06, 9.5);
  const streakMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(streakGeo, streakMat);

  const streakInst = new THREE.InstancedMesh(streakGeo, streakMat, streakCount);
  streakInst.frustumCulled = false;
  streakInst.renderOrder = 6;
  group.add(streakInst);

  const streaks: SpeedStreak[] = [];
  for (let i = 0; i < streakCount; i++) {
    streaks.push({
      angle: (i / streakCount) * Math.PI * 2 + (i % 5) * 0.19,
      radius: 4.8 + (i % 7) * 0.95,
      zOffset: -20 + (i / streakCount) * 65,
      speedMul: 0.8 + (i % 5) * 0.18,
    });
    sparkColor.setHex(i % 3 === 0 ? 0xff9d3b : 0x56f0ff);
    streakInst.setColorAt(i, sparkColor);
  }
  if (streakInst.instanceColor) streakInst.instanceColor.needsUpdate = true;

  // 3. Blue Slipstream Wind Drafting Ribbons streaming around the hero craft
  const slipCount = 24;
  const slipGeo = new THREE.BoxGeometry(0.07, 0.04, 4.4);
  const slipMat = new THREE.MeshBasicMaterial({
    color: 0x62f2ff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(slipGeo, slipMat);

  const slipInst = new THREE.InstancedMesh(slipGeo, slipMat, slipCount);
  slipInst.frustumCulled = false;
  slipInst.renderOrder = 6;
  group.add(slipInst);

  const dummy = new THREE.Object3D();
  const negTan = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const frameQuat = new THREE.Quaternion();
  let spawnCursor = 0;
  let scrapeCursor = 0;

  const reset = () => {
    for (let i = 0; i < sparkCount; i++) {
      sparks[i].life = 0;
      dummy.position.set(0, -9999, 0);
      dummy.scale.set(0, 0, 0);
      dummy.updateMatrix();
      sparkInst.setMatrixAt(i, dummy.matrix);
    }
    sparkInst.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < scrapeSparkCount; i++) {
      scrapeSparks[i].life = 0;
      dummy.position.set(0, -9999, 0);
      dummy.scale.set(0, 0, 0);
      dummy.updateMatrix();
      scrapeSparkInst.setMatrixAt(i, dummy.matrix);
    }
    scrapeSparkInst.instanceMatrix.needsUpdate = true;
    streakMat.opacity = 0;
    slipMat.opacity = 0;
  };

  const update = (
    dt: number,
    timeSec: number,
    heroPos: THREE.Vector3,
    frame: TrackFrame,
    speedKmh: number,
    boostIntensity: number,
    slipstreamIntensity: number,
    wallScrapeSide: -1 | 0 | 1 = 0,
    wallScrapeIntensity = 0
  ) => {
    negTan.copy(frame.tangent).negate();
    basis.makeBasis(frame.right, frame.up, negTan);
    frameQuat.setFromRotationMatrix(basis);

    // Spawn sparks from the twin central exhausts
    const spawnPerFrame = Math.min(8, Math.floor(2 + speedKmh / 260 + boostIntensity * 5));
    for (let s = 0; s < spawnPerFrame; s++) {
      const p = sparks[spawnCursor];
      spawnCursor = (spawnCursor + 1) % sparkCount;
      const nozzleSide = spawnCursor % 2 === 0 ? -0.32 : 0.32;

      p.pos
        .copy(heroPos)
        .addScaledVector(frame.tangent, -2.35)
        .addScaledVector(frame.right, nozzleSide + (Math.random() - 0.5) * 0.25)
        .addScaledVector(frame.up, (Math.random() - 0.5) * 0.2);

      const jetSpeed = 28 + speedKmh * 0.045 + boostIntensity * 35;
      p.vel
        .copy(frame.tangent)
        .multiplyScalar(-jetSpeed)
        .addScaledVector(frame.right, (Math.random() - 0.5) * (6 + boostIntensity * 8))
        .addScaledVector(frame.up, (Math.random() - 0.5) * (4 + boostIntensity * 5));

      p.maxLife = 0.22 + Math.random() * (0.24 + boostIntensity * 0.16);
      p.life = p.maxLife;
    }

    for (let i = 0; i < sparkCount; i++) {
      const p = sparks[i];
      if (p.life > 0) {
        p.life -= dt;
        p.pos.addScaledVector(p.vel, dt);
        const frac = Math.max(0, p.life / p.maxLife);
        dummy.position.copy(p.pos);
        dummy.quaternion.copy(frameQuat);
        const lenScale = (0.6 + boostIntensity * 1.2) * frac;
        dummy.scale.set(frac, frac, Math.max(0.15, lenScale));
      } else {
        dummy.position.set(0, -9999, 0);
        dummy.scale.set(0, 0, 0);
      }
      dummy.updateMatrix();
      sparkInst.setMatrixAt(i, dummy.matrix);
    }
    sparkInst.instanceMatrix.needsUpdate = true;

    // Spawn explosive orange/red wall-scrape grinding sparks on the scraping side of the hovercraft
    if (wallScrapeSide !== 0 && wallScrapeIntensity > 0.05) {
      const scrapeSpawn = Math.min(12, Math.floor(5 + wallScrapeIntensity * 7));
      for (let s = 0; s < scrapeSpawn; s++) {
        const p = scrapeSparks[scrapeCursor];
        scrapeCursor = (scrapeCursor + 1) % scrapeSparkCount;

        p.pos
          .copy(heroPos)
          .addScaledVector(frame.right, wallScrapeSide * (1.85 + Math.random() * 0.35))
          .addScaledVector(frame.tangent, (Math.random() - 0.35) * 3.4)
          .addScaledVector(frame.up, (Math.random() - 0.2) * 0.75);

        const backSpeed = 36 + speedKmh * 0.06 + Math.random() * 24;
        const inwardBounce = -wallScrapeSide * (4.5 + Math.random() * 11.5);
        const upwardSpray = 3.5 + Math.random() * 12.5;

        p.vel
          .copy(frame.tangent)
          .multiplyScalar(-backSpeed)
          .addScaledVector(frame.right, inwardBounce)
          .addScaledVector(frame.up, upwardSpray);

        p.maxLife = 0.24 + Math.random() * 0.26;
        p.life = p.maxLife;
      }
    }

    for (let i = 0; i < scrapeSparkCount; i++) {
      const p = scrapeSparks[i];
      if (p.life > 0) {
        p.life -= dt;
        p.vel.addScaledVector(frame.up, -28 * dt);
        p.pos.addScaledVector(p.vel, dt);
        const frac = Math.max(0, p.life / p.maxLife);
        dummy.position.copy(p.pos);
        dummy.quaternion.copy(frameQuat);
        dummy.scale.set(0.75 + frac * 0.65, 0.75 + frac * 0.65, Math.max(0.25, frac * 1.6));
      } else {
        dummy.position.set(0, -9999, 0);
        dummy.scale.set(0, 0, 0);
      }
      dummy.updateMatrix();
      scrapeSparkInst.setMatrixAt(i, dummy.matrix);
    }
    scrapeSparkInst.instanceMatrix.needsUpdate = true;

    // Update high-speed & HYPER BOOST peripheral warp streaks
    const speedFactor = THREE.MathUtils.clamp((speedKmh - 560) / 360, 0, 1);
    const streakAlpha = THREE.MathUtils.clamp(speedFactor * 0.36 + boostIntensity * 0.62, 0, 0.85);
    streakMat.opacity = streakAlpha;

    if (streakAlpha > 0.01) {
      const streakVel = (75 + speedKmh * 0.12 + boostIntensity * 115) * dt;
      for (let i = 0; i < streakCount; i++) {
        const st = streaks[i];
        st.zOffset -= streakVel * st.speedMul;
        if (st.zOffset < -18) {
          st.zOffset += 65;
        }
        const cx = Math.cos(st.angle) * st.radius;
        const cy = Math.sin(st.angle) * st.radius * 0.72 + 2.6;
        dummy.position
          .copy(heroPos)
          .addScaledVector(frame.right, cx)
          .addScaledVector(frame.up, cy)
          .addScaledVector(frame.tangent, st.zOffset);
        dummy.quaternion.copy(frameQuat);
        dummy.scale.set(1, 1, 0.7 + speedFactor * 0.8 + boostIntensity * 1.4);
        dummy.updateMatrix();
        streakInst.setMatrixAt(i, dummy.matrix);
      }
      streakInst.instanceMatrix.needsUpdate = true;
    }

    // Update electric blue slipstream wind streaks when drafting a rival
    slipMat.opacity = slipstreamIntensity * 0.72;
    if (slipstreamIntensity > 0.02) {
      for (let i = 0; i < slipCount; i++) {
        const phase = (timeSec * 3.8 + i * 0.37) % 1;
        const along = THREE.MathUtils.lerp(18, -8, phase);
        const angle = (i / slipCount) * Math.PI * 2 + timeSec * 0.6;
        const rad = 1.65 + Math.sin(phase * Math.PI) * 1.25;
        dummy.position
          .copy(heroPos)
          .addScaledVector(frame.tangent, along)
          .addScaledVector(frame.right, Math.cos(angle) * rad)
          .addScaledVector(frame.up, 0.4 + Math.abs(Math.sin(angle)) * 1.25);
        dummy.quaternion.copy(frameQuat);
        dummy.scale.set(1, 1, 0.8 + slipstreamIntensity * 0.9);
        dummy.updateMatrix();
        slipInst.setMatrixAt(i, dummy.matrix);
      }
      slipInst.instanceMatrix.needsUpdate = true;
    }
  };

  const dispose = () => {
    for (const d of disposables) d.dispose();
  };

  return { group, update, reset, dispose };
}
