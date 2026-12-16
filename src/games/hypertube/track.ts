import * as THREE from 'three';

export interface TrackFrame {
  u: number;
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  bankAngle: number;
  /** Vertical slope sin(pitch), positive = uphill */
  slope: number;
  /** Signed horizontal curvature (rad per unit) */
  curvature: number;
  inTube: boolean;
}

export interface BoostZone {
  id: number;
  /** Center normalized position [0..1) */
  u: number;
  /** Start normalized position [0..1) */
  uStart: number;
  /** End normalized position [0..1) */
  uEnd: number;
  /** Side of wall chevrons (-1 left, 1 right, 0 both) */
  wallSide: -1 | 0 | 1;
  /** Animated chevron materials for sequential pulse */
  chevronMaterials: THREE.MeshBasicMaterial[];
  /** Deck strip material */
  deckMaterial: THREE.MeshBasicMaterial;
  /** World position of center for pooled lighting */
  centerPos: THREE.Vector3;
}

export type CornerSeverity = 'none' | 'medium' | 'tight';

export interface CornerLookahead {
  /** Maximum |curvature| encountered in the upcoming/current corner */
  maxCurvature: number;
  /** Signed turn direction: -1 = left turn, +1 = right turn, 0 = straight */
  direction: -1 | 0 | 1;
  /** Distance in world units until corner entry (0 if currently inside) */
  distanceUnits: number;
  /** Recommended safe speed in km/h (999+ on straights/gentle bends) */
  safeSpeedKmh: number;
  /** Corner severity tier */
  severity: CornerSeverity;
  /** True when the craft is currently inside the corner's active zone */
  inCorner: boolean;
}

export interface MinimapPoint {
  x: number;
  y: number;
}

export interface HyperTubeTrack {
  group: THREE.Group;
  length: number;
  width: number;
  tubeRadius: number;
  boostZones: BoostZone[];
  minimapPoints: MinimapPoint[];
  /** Sample interpolated track frame at any u (wraps cleanly) */
  sample: (u: number, out?: TrackFrame) => TrackFrame;
  /** Scan ahead (~130-240 units) for upcoming tight/medium corners */
  getCornerLookahead: (u: number, lookaheadUnits?: number) => CornerLookahead;
  /** Convert track u & lateral offset to 2D minimap [0..100] coordinates */
  toMinimap: (u: number) => MinimapPoint;
  /** Fast check if point is far enough from track centerline (used by city builder) */
  minDistanceToTrack: (x: number, y: number, z: number) => number;
  /** Animate boost chevron wave pulses and corner braking warnings */
  update: (timeSec: number) => void;
  dispose: () => void;
}

export const TRACK_WIDTH = 22;
export const TUBE_RADIUS = 12.6;
export const MEDIUM_CURVATURE_THRESHOLD = 0.0056;
export const TIGHT_CURVATURE_THRESHOLD = 0.0085;
const SAMPLE_COUNT = 720;

/**
 * Map absolute horizontal track curvature (rad/unit) to safe cornering speed (km/h):
 * - Straights / gentle bends (<= 0.0054): 999 km/h (mash watts freely!)
 * - Medium bends (0.0056..0.0084): ~730-800 km/h
 * - Tight corners / hairpins (>= 0.0085): ~540-600 km/h
 */
export function curvatureToSafeSpeedKmh(absCurvature: number): number {
  if (absCurvature <= 0.0054) {
    return 999;
  }
  if (absCurvature < TIGHT_CURVATURE_THRESHOLD) {
    const t = (absCurvature - 0.0054) / (TIGHT_CURVATURE_THRESHOLD - 0.0054);
    return Math.round(THREE.MathUtils.lerp(810, 725, t));
  }
  const t = THREE.MathUtils.clamp((absCurvature - TIGHT_CURVATURE_THRESHOLD) / 0.006, 0, 1);
  return Math.round(THREE.MathUtils.lerp(600, 540, t));
}

interface TubeInterval {
  start: number;
  end: number;
}

// Glass tube canopy sections along the closed loop (wraps across 0.94..1.0 and 0.0..0.34
// so the opening view & sweeping left turn match the iconic glass HyperTube vista).
const TUBE_INTERVALS: TubeInterval[] = [
  { start: 0.0, end: 0.34 },
  { start: 0.44, end: 0.64 },
  { start: 0.72, end: 0.87 },
  { start: 0.93, end: 1.0 },
];

function isInTube(u: number): boolean {
  const wu = ((u % 1) + 1) % 1;
  for (let i = 0; i < TUBE_INTERVALS.length; i++) {
    const iv = TUBE_INTERVALS[i];
    if (wu >= iv.start && wu <= iv.end) return true;
  }
  return false;
}

export function wrapU(u: number): number {
  const r = u % 1;
  return r < 0 ? r + 1 : r;
}

/** Signed shortest delta on [0, 1) ring from a to b in (-0.5, 0.5] */
export function deltaU(fromU: number, toU: number): number {
  let d = wrapU(toU) - wrapU(fromU);
  if (d > 0.5) d -= 1;
  if (d < -0.5) d += 1;
  return d;
}

function createRoadTextures(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 1024;

  // Color / specular deck canvas
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base dark glossy futuristic asphalt gradient across width
  const baseGrad = ctx.createLinearGradient(0, 0, w, 0);
  baseGrad.addColorStop(0.0, '#141c2c');
  baseGrad.addColorStop(0.08, '#1e283c');
  baseGrad.addColorStop(0.22, '#222c40');
  baseGrad.addColorStop(0.5, '#1c2436');
  baseGrad.addColorStop(0.78, '#222c40');
  baseGrad.addColorStop(0.92, '#1e283c');
  baseGrad.addColorStop(1.0, '#141c2c');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle brushed longitudinal tire / hover energy streaks
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const len = 40 + Math.random() * 190;
    const alpha = 0.02 + Math.random() * 0.05;
    ctx.fillStyle = i % 3 === 0 ? `rgba(110, 185, 235, ${alpha})` : `rgba(255, 255, 255, ${alpha * 0.7})`;
    ctx.fillRect(x, y, 1 + Math.random() * 2, len);
  }

  // Subtle transverse expansion seams for high-speed motion feel
  ctx.fillStyle = 'rgba(8, 12, 22, 0.45)';
  for (let y = 0; y < h; y += 64) {
    ctx.fillRect(0, y, w, 2);
  }

  // Soft edge cyan bounce light strips along deck perimeter
  const leftGlow = ctx.createLinearGradient(0, 0, 52, 0);
  leftGlow.addColorStop(0, 'rgba(65, 235, 255, 0.55)');
  leftGlow.addColorStop(0.25, 'rgba(56, 189, 248, 0.16)');
  leftGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = leftGlow;
  ctx.fillRect(0, 0, 52, h);

  const rightGlow = ctx.createLinearGradient(w, 0, w - 52, 0);
  rightGlow.addColorStop(0, 'rgba(65, 235, 255, 0.55)');
  rightGlow.addColorStop(0.25, 'rgba(56, 189, 248, 0.16)');
  rightGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = rightGlow;
  ctx.fillRect(w - 52, 0, 52, h);

  // Crisp bright side guide lines
  ctx.fillStyle = 'rgba(130, 240, 255, 0.85)';
  ctx.fillRect(14, 0, 5, h);
  ctx.fillRect(w - 19, 0, 5, h);

  // Subtle dual inner lane guide stripes
  ctx.fillStyle = 'rgba(120, 195, 240, 0.22)';
  for (let y = 0; y < h; y += 128) {
    ctx.fillRect(w * 0.33, y + 16, 3, 64);
    ctx.fillRect(w * 0.67, y + 16, 3, 64);
  }

  // Center dashed luminous guide
  ctx.fillStyle = 'rgba(160, 230, 255, 0.42)';
  for (let y = 0; y < h; y += 96) {
    ctx.fillRect(w * 0.5 - 2, y + 14, 4, 42);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  map.colorSpace = THREE.SRGBColorSpace;

  // Roughness map (darker = glossier wet reflection, lighter = matte)
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 256;
  rCanvas.height = 512;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#383838'; // glossy baseline ~0.22
  rCtx.fillRect(0, 0, 256, 512);

  // Glossy wet sheen patches
  for (let i = 0; i < 180; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 512;
    const rw = 10 + Math.random() * 34;
    const rh = 40 + Math.random() * 140;
    const v = 24 + Math.floor(Math.random() * 48);
    rCtx.fillStyle = `rgb(${v},${v},${v})`;
    rCtx.fillRect(x, y, rw, rh);
  }

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 4;

  return { map, roughnessMap };
}

function createGlassCanopyTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Translucent sky-cyan glass sheen with subtle vertical curvature highlight
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0.0, 'rgba(90, 215, 255, 0.48)');
  grad.addColorStop(0.18, 'rgba(130, 225, 255, 0.22)');
  grad.addColorStop(0.38, 'rgba(200, 242, 255, 0.14)');
  grad.addColorStop(0.5, 'rgba(235, 250, 255, 0.26)');
  grad.addColorStop(0.62, 'rgba(200, 242, 255, 0.14)');
  grad.addColorStop(0.82, 'rgba(130, 225, 255, 0.22)');
  grad.addColorStop(1.0, 'rgba(90, 215, 255, 0.48)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle curved specular reflection bands
  ctx.fillStyle = 'rgba(220, 248, 255, 0.18)';
  ctx.fillRect(w * 0.23, 0, 14, h);
  ctx.fillRect(w * 0.74, 0, 10, h);

  // Fine architectural mullion seams along the glass panes
  ctx.fillStyle = 'rgba(18, 36, 58, 0.55)';
  for (let i = 1; i <= 5; i++) {
    ctx.fillRect((w * i) / 6 - 2, 0, 4, h);
  }
  ctx.fillStyle = 'rgba(120, 235, 255, 0.38)';
  for (let y = 0; y < h; y += 128) {
    ctx.fillRect(0, y, w, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChevronTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Glowing neon orange triple-layered chevron pointing right (+X)
  const drawChevron = (xOff: number, lineWidth: number, color: string, blur: number) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    ctx.shadowColor = '#ff6a00';
    ctx.shadowBlur = blur;
    ctx.beginPath();
    ctx.moveTo(xOff, 32);
    ctx.lineTo(xOff + 76, 128);
    ctx.lineTo(xOff, 224);
    ctx.stroke();
    ctx.restore();
  };

  // Outer fiery halo
  drawChevron(34, 34, 'rgba(255, 85, 0, 0.65)', 26);
  drawChevron(108, 34, 'rgba(255, 85, 0, 0.65)', 26);
  // Mid bright orange
  drawChevron(34, 22, '#ff7b1c', 14);
  drawChevron(108, 22, '#ff7b1c', 14);
  // Hot incandescent inner core
  drawChevron(34, 10, '#fff2cf', 6);
  drawChevron(108, 10, '#fff2cf', 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDeckBoostTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Glowing orange pad aura
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, 'rgba(255, 110, 20, 0)');
  bg.addColorStop(0.18, 'rgba(255, 110, 20, 0.34)');
  bg.addColorStop(0.5, 'rgba(255, 145, 40, 0.48)');
  bg.addColorStop(0.82, 'rgba(255, 110, 20, 0.34)');
  bg.addColorStop(1, 'rgba(255, 110, 20, 0)');
  ctx.fillStyle = bg;
  ctx.fillRect(14, 0, w - 28, h);

  // Stacked upward-pointing chevrons along road travel direction
  for (let i = 0; i < 4; i++) {
    const y = 78 + i * 108;
    ctx.save();
    ctx.strokeStyle = '#ff7b1a';
    ctx.lineWidth = 22;
    ctx.shadowColor = '#ff5e00';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.moveTo(36, y + 48);
    ctx.lineTo(w * 0.5, y - 10);
    ctx.lineTo(w - 36, y + 48);
    ctx.stroke();

    ctx.strokeStyle = '#fff1c9';
    ctx.lineWidth = 8;
    ctx.shadowBlur = 6;
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStartBannerTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(8, 22, 42, 0.85)';
  ctx.fillRect(0, 0, w, h);

  // Checkered neon edge bars
  const sq = 16;
  for (let x = 0; x < w; x += sq) {
    const even = ((x / sq) | 0) % 2 === 0;
    ctx.fillStyle = even ? '#6cf7ff' : 'rgba(15, 32, 56, 0.6)';
    ctx.fillRect(x, 0, sq, 14);
    ctx.fillStyle = even ? 'rgba(15, 32, 56, 0.6)' : '#6cf7ff';
    ctx.fillRect(x, h - 14, sq, 14);
  }

  ctx.fillStyle = '#e0fbff';
  ctx.shadowColor = '#22d3ee';
  ctx.shadowBlur = 16;
  ctx.font = '900 44px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HYPERTUBE GP', w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCornerWarningTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Subtle translucent crimson warning backing band
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, 'rgba(255, 24, 48, 0)');
  bg.addColorStop(0.18, 'rgba(255, 28, 52, 0.28)');
  bg.addColorStop(0.5, 'rgba(255, 62, 34, 0.36)');
  bg.addColorStop(0.82, 'rgba(255, 28, 52, 0.28)');
  bg.addColorStop(1, 'rgba(255, 24, 48, 0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Top & bottom amber hazard stripes
  ctx.fillStyle = '#ff9f1c';
  ctx.shadowColor = '#ff3838';
  ctx.shadowBlur = 12;
  ctx.fillRect(8, 22, w - 16, 12);
  ctx.fillRect(8, h - 34, w - 16, 12);

  // Sharp crimson-red + amber braking warning chevrons pointing toward apex turn direction
  const drawWarnChevron = (xOff: number, lineWidth: number, color: string, blur: number) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    ctx.shadowColor = '#ff1e38';
    ctx.shadowBlur = blur;
    ctx.beginPath();
    ctx.moveTo(xOff, 52);
    ctx.lineTo(xOff + 68, 128);
    ctx.lineTo(xOff, 204);
    ctx.stroke();
    ctx.restore();
  };

  drawWarnChevron(26, 30, 'rgba(255, 24, 50, 0.72)', 24);
  drawWarnChevron(98, 30, 'rgba(255, 24, 50, 0.72)', 24);
  drawWarnChevron(166, 26, 'rgba(255, 130, 20, 0.65)', 20);

  drawWarnChevron(26, 18, '#ff2640', 12);
  drawWarnChevron(98, 18, '#ff5522', 12);
  drawWarnChevron(166, 15, '#ffaa22', 10);

  drawWarnChevron(26, 7, '#ffe8d6', 4);
  drawWarnChevron(98, 7, '#fff2c2', 4);
  drawWarnChevron(166, 6, '#fff8d6', 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createControlPoints(): THREE.Vector3[] {
  // Dramatic elevated closed-loop skyline circuit (~3010 units long)
  // Designed so you start heading -Z into a sweeping left banked glass tube curve
  // with visible upcoming tube curves snaking across the twilight skyline,
  // plus 5-6 distinct tight skill-cornering hairpins distributed across the lap!
  return [
    new THREE.Vector3(0, 48, 0),          // 0: Start/Finish straight heading -Z
    new THREE.Vector3(-8, 49, -155),      // 1: Entering iconic sweeping left glass tube curve
    new THREE.Vector3(-88, 54, -305),     // 2: Sweeping left apex (visible tube ahead!)
    new THREE.Vector3(-235, 62, -390),    // 3: Long sweeping arc toward skyline
    new THREE.Vector3(-420, 76, -395),    // 4: Pushing deeper into skyline climb (+grade!)
    new THREE.Vector3(-485, 92, -285),    // 5: Tight skyline hairpin LEFT (high altitude!)
    new THREE.Vector3(-565, 102, -135),   // 6: Skybridge summit vista
    new THREE.Vector3(-495, 96, 45),      // 7: Swooping banked descent entry
    new THREE.Vector3(-360, 74, 155),     // 8: Fast banked drop (-grade!)
    new THREE.Vector3(-235, 48, 120),     // 9: Diving inner city canyon S-bend LEFT
    new THREE.Vector3(-155, 36, 225),     // 10: Low-altitude neon billboard trench hairpin RIGHT
    new THREE.Vector3(-210, 38, 385),     // 11: Wide glowing glass carousel turn LEFT
    new THREE.Vector3(-85, 44, 515),      // 12: Sweeping back-stretch acceleration
    new THREE.Vector3(95, 58, 520),       // 13: Mid-circuit climb
    new THREE.Vector3(245, 74, 420),      // 14: High banked right overpass
    new THREE.Vector3(295, 70, 250),      // 15: Fast flowing downhill chicane
    new THREE.Vector3(195, 54, 130),      // 16: Final glass tube banked swoop LEFT
    new THREE.Vector3(70, 47, 150),       // 17: Final tight chicane RIGHT onto main straight
    new THREE.Vector3(8, 48, 95),         // 18: Aligning cleanly to Start/Finish
  ];
}

function buildTrackFrames(curve: THREE.CatmullRomCurve3, totalLength: number): TrackFrame[] {
  const worldUp = new THREE.Vector3(0, 1, 0);
  const rawPos: THREE.Vector3[] = [];
  const rawTan: THREE.Vector3[] = [];
  const rawRight: THREE.Vector3[] = [];

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const u = i / SAMPLE_COUNT;
    const pos = curve.getPointAt(u);
    const tan = curve.getTangentAt(u).normalize();
    const right = new THREE.Vector3().crossVectors(tan, worldUp).normalize();
    rawPos.push(pos);
    rawTan.push(tan);
    rawRight.push(right);
  }

  // Compute signed horizontal curvature for realistic Wipeout banking
  const ds = totalLength / SAMPLE_COUNT;
  const rawCurvature = new Float32Array(SAMPLE_COUNT);
  const tmpDiff = new THREE.Vector3();

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prev = (i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT;
    const next = (i + 1) % SAMPLE_COUNT;
    tmpDiff.subVectors(rawTan[next], rawTan[prev]).divideScalar(2 * ds);
    rawCurvature[i] = tmpDiff.dot(rawRight[i]);
  }

  // Multi-pass circular smoothing so banking flows seamlessly with zero snap
  let smoothed = Float32Array.from(rawCurvature);
  const scratch = new Float32Array(SAMPLE_COUNT);
  for (let pass = 0; pass < 7; pass++) {
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      let sum = 0;
      for (let k = -4; k <= 4; k++) {
        sum += smoothed[(i + k + SAMPLE_COUNT) % SAMPLE_COUNT];
      }
      scratch[i] = sum / 9;
    }
    smoothed.set(scratch);
  }

  const frames: TrackFrame[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const u = i / SAMPLE_COUNT;
    const tan = rawTan[i];
    const baseRight = rawRight[i];
    const baseUp = new THREE.Vector3().crossVectors(baseRight, tan).normalize();
    const curvature = smoothed[i];

    // Bank into turns (turning left => curvature < 0 => bank rolls left side down)
    const bankAngle = THREE.MathUtils.clamp(-curvature * 58, -0.44, 0.44);
    const cosB = Math.cos(bankAngle);
    const sinB = Math.sin(bankAngle);

    const right = new THREE.Vector3()
      .addScaledVector(baseRight, cosB)
      .addScaledVector(baseUp, sinB)
      .normalize();
    const up = new THREE.Vector3().crossVectors(right, tan).normalize();

    frames.push({
      u,
      position: rawPos[i],
      tangent: tan,
      right,
      up,
      bankAngle,
      slope: tan.y,
      curvature,
      inTube: isInTube(u),
    });
  }

  return frames;
}

/** Build a continuous ribbon mesh along the closed track given a 2D cross-section profile in (right, up) */
function buildClosedProfileGeometry(
  frames: TrackFrame[],
  profile: Array<{ x: number; y: number; v: number }>,
  uRepeatScale: number,
  totalLength: number,
  doubleSided = false
): THREE.BufferGeometry {
  const n = frames.length;
  const pLen = profile.length;
  const vertCount = (n + 1) * pLen;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const pt = new THREE.Vector3();

  for (let i = 0; i <= n; i++) {
    const f = frames[i % n];
    const dist = (i / n) * totalLength;
    const uCoord = dist / uRepeatScale;

    for (let j = 0; j < pLen; j++) {
      const idx = i * pLen + j;
      const pr = profile[j];
      pt.copy(f.position)
        .addScaledVector(f.right, pr.x)
        .addScaledVector(f.up, pr.y);

      positions[idx * 3] = pt.x;
      positions[idx * 3 + 1] = pt.y;
      positions[idx * 3 + 2] = pt.z;

      uvs[idx * 2] = pr.v;
      uvs[idx * 2 + 1] = uCoord;
    }
  }

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < pLen - 1; j++) {
      const a = i * pLen + j;
      const b = (i + 1) * pLen + j;
      const c = (i + 1) * pLen + (j + 1);
      const d = i * pLen + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
      if (doubleSided) {
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Build an open-ended extruded profile geometry between sample index iStart..iEnd */
function buildIntervalProfileGeometry(
  frames: TrackFrame[],
  iStart: number,
  iEnd: number,
  profile: Array<{ x: number; y: number; v: number }>,
  uRepeatScale: number,
  totalLength: number
): THREE.BufferGeometry {
  const n = frames.length;
  const count = iEnd - iStart;
  const pLen = profile.length;
  const vertCount = (count + 1) * pLen;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];
  const pt = new THREE.Vector3();

  for (let step = 0; step <= count; step++) {
    const f = frames[(iStart + step) % n];
    const dist = ((iStart + step) / n) * totalLength;
    const uCoord = dist / uRepeatScale;

    for (let j = 0; j < pLen; j++) {
      const idx = step * pLen + j;
      const pr = profile[j];
      pt.copy(f.position)
        .addScaledVector(f.right, pr.x)
        .addScaledVector(f.up, pr.y);

      positions[idx * 3] = pt.x;
      positions[idx * 3 + 1] = pt.y;
      positions[idx * 3 + 2] = pt.z;

      uvs[idx * 2] = pr.v;
      uvs[idx * 2 + 1] = uCoord;
    }
  }

  for (let step = 0; step < count; step++) {
    for (let j = 0; j < pLen - 1; j++) {
      const a = step * pLen + j;
      const b = (step + 1) * pLen + j;
      const c = (step + 1) * pLen + (j + 1);
      const d = step * pLen + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Build a single semi-circular metallic arch rib geometry in local frame (X=right, Y=up, Z=forward) */
function createArchRibGeometry(
  radiusInner: number,
  radiusOuter: number,
  depth: number,
  segments = 28
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const startAngle = -0.14;
  const endAngle = Math.PI + 0.14;

  for (let i = 0; i <= segments; i++) {
    const a = THREE.MathUtils.lerp(startAngle, endAngle, i / segments);
    const x = Math.cos(a) * radiusOuter;
    const y = Math.sin(a) * radiusOuter + 1.4;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segments; i >= 0; i--) {
    const a = THREE.MathUtils.lerp(startAngle, endAngle, i / segments);
    const x = Math.cos(a) * radiusInner;
    const y = Math.sin(a) * radiusInner + 1.4;
    shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2,
    curveSegments: 1,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

export function createHyperTubeTrack(): HyperTubeTrack {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const controlPoints = createControlPoints();
  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.45);
  const length = curve.getLength();
  const frames = buildTrackFrames(curve, length);

  const halfW = TRACK_WIDTH * 0.5;

  // 1. Glossy reflective road deck
  const { map: roadMap, roughnessMap: roadRoughness } = createRoadTextures();
  disposables.push(roadMap, roadRoughness);

  const roadProfile = [
    { x: -halfW, y: 0, v: 0 },
    { x: -halfW * 0.5, y: -0.06, v: 0.25 },
    { x: 0, y: -0.09, v: 0.5 },
    { x: halfW * 0.5, y: -0.06, v: 0.75 },
    { x: halfW, y: 0, v: 1 },
  ];
  const roadGeo = buildClosedProfileGeometry(frames, roadProfile, 26, length);
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadMap,
    roughnessMap: roadRoughness,
    metalness: 0.62,
    roughness: 0.24,
    envMapIntensity: 1.55,
  });
  disposables.push(roadGeo, roadMat);
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // 2. Sculpted side guardrails & heavy viaduct underside truss
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x1b2538,
    metalness: 0.76,
    roughness: 0.28,
    envMapIntensity: 1.25,
  });
  disposables.push(railMat);

  const leftBarrierProfile = [
    { x: -halfW - 1.55, y: -2.2, v: 0 },
    { x: -halfW - 1.7, y: 2.35, v: 0.35 },
    { x: -halfW - 0.5, y: 2.45, v: 0.55 },
    { x: -halfW + 0.15, y: 1.45, v: 0.78 },
    { x: -halfW, y: 0, v: 1 },
  ];
  const rightBarrierProfile = [
    { x: halfW, y: 0, v: 0 },
    { x: halfW - 0.15, y: 1.45, v: 0.22 },
    { x: halfW + 0.5, y: 2.45, v: 0.45 },
    { x: halfW + 1.7, y: 2.35, v: 0.65 },
    { x: halfW + 1.55, y: -2.2, v: 1 },
  ];
  const undersideProfile = [
    { x: halfW + 1.55, y: -2.2, v: 0 },
    { x: halfW * 0.72, y: -4.2, v: 0.25 },
    { x: -halfW * 0.72, y: -4.2, v: 0.75 },
    { x: -halfW - 1.55, y: -2.2, v: 1 },
  ];

  const leftBarrierGeo = buildClosedProfileGeometry(frames, leftBarrierProfile, 20, length);
  const rightBarrierGeo = buildClosedProfileGeometry(frames, rightBarrierProfile, 20, length);
  const undersideGeo = buildClosedProfileGeometry(frames, undersideProfile, 20, length);
  disposables.push(leftBarrierGeo, rightBarrierGeo, undersideGeo);

  group.add(new THREE.Mesh(leftBarrierGeo, railMat));
  group.add(new THREE.Mesh(rightBarrierGeo, railMat));
  group.add(new THREE.Mesh(undersideGeo, railMat));

  // 3. Glowing cyan LED edge strips along both curb walls (InstancedMesh)
  const ledGeo = new THREE.BoxGeometry(0.24, 0.34, 8.8);
  const ledMat = new THREE.MeshBasicMaterial({
    color: 0x7df9ff,
  });
  disposables.push(ledGeo, ledMat);

  const ledStride = 4; // every ~17 units
  const ledCount = Math.floor(SAMPLE_COUNT / ledStride) * 2;
  const ledInstanced = new THREE.InstancedMesh(ledGeo, ledMat, ledCount);
  const dummy = new THREE.Object3D();
  const mat4Basis = new THREE.Matrix4();
  const negTan = new THREE.Vector3();
  let ledIdx = 0;

  for (let i = 0; i < SAMPLE_COUNT; i += ledStride) {
    const f = frames[i];
    negTan.copy(f.tangent).negate();
    mat4Basis.makeBasis(f.right, f.up, negTan);
    for (const side of [-1, 1] as const) {
      if (ledIdx >= ledCount) break;
      dummy.position
        .copy(f.position)
        .addScaledVector(f.right, side * (halfW - 0.02))
        .addScaledVector(f.up, 0.92);
      dummy.quaternion.setFromRotationMatrix(mat4Basis);
      dummy.updateMatrix();
      ledInstanced.setMatrixAt(ledIdx++, dummy.matrix);
    }
  }
  ledInstanced.instanceMatrix.needsUpdate = true;
  group.add(ledInstanced);

  // 4. Transparent Glass HyperTube Canopy & Glowing Arched Ribs
  const glassTex = createGlassCanopyTexture();
  disposables.push(glassTex);

  const glassMat = new THREE.MeshStandardMaterial({
    map: glassTex,
    color: 0xb6ecff,
    emissive: 0x164a6c,
    emissiveIntensity: 0.34,
    transparent: true,
    opacity: 0.28,
    metalness: 0.28,
    roughness: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
    envMapIntensity: 1.6,
  });
  disposables.push(glassMat);

  const glassSegments = 18;
  const glassProfile: Array<{ x: number; y: number; v: number }> = [];
  for (let s = 0; s <= glassSegments; s++) {
    const frac = s / glassSegments;
    const angle = THREE.MathUtils.lerp(0.06, Math.PI - 0.06, frac);
    glassProfile.push({
      x: Math.cos(angle) * TUBE_RADIUS,
      y: Math.sin(angle) * TUBE_RADIUS + 1.4,
      v: frac,
    });
  }

  // Longitudinal glowing spine rails inside the glass canopy
  const spineMat = new THREE.MeshBasicMaterial({ color: 0x62eeff, side: THREE.DoubleSide });
  const outerSpineMat = new THREE.MeshStandardMaterial({
    color: 0x19283e,
    metalness: 0.85,
    roughness: 0.2,
    side: THREE.DoubleSide,
  });
  disposables.push(spineMat, outerSpineMat);

  const spineAngles = [Math.PI * 0.22, Math.PI * 0.5, Math.PI * 0.78];

  for (const iv of TUBE_INTERVALS) {
    const iStart = Math.floor(iv.start * SAMPLE_COUNT);
    const iEnd = Math.min(SAMPLE_COUNT, Math.ceil(iv.end * SAMPLE_COUNT));
    if (iEnd <= iStart + 2) continue;

    const canopyGeo = buildIntervalProfileGeometry(frames, iStart, iEnd, glassProfile, 38, length);
    disposables.push(canopyGeo);
    const canopyMesh = new THREE.Mesh(canopyGeo, glassMat);
    canopyMesh.renderOrder = 2;
    group.add(canopyMesh);

    // Add 3 sleek longitudinal structural struts with glowing inner cyan strips
    for (const ang of spineAngles) {
      const cx = Math.cos(ang) * (TUBE_RADIUS - 0.06);
      const cy = Math.sin(ang) * (TUBE_RADIUS - 0.06) + 1.4;
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);

      const railProf = [
        { x: cx - nx * 0.32, y: cy - ny * 0.32, v: 0 },
        { x: cx + nx * 0.32, y: cy + ny * 0.32, v: 1 },
      ];
      const railGeo = buildIntervalProfileGeometry(frames, iStart, iEnd, railProf, 24, length);
      disposables.push(railGeo);
      const railMesh = new THREE.Mesh(railGeo, outerSpineMat);
      group.add(railMesh);

      const glowProf = [
        { x: cx * 0.985 - nx * 0.12, y: (cy - 1.4) * 0.985 + 1.4 - ny * 0.12, v: 0 },
        { x: cx * 0.985 + nx * 0.12, y: (cy - 1.4) * 0.985 + 1.4 + ny * 0.12, v: 1 },
      ];
      const glowGeo = buildIntervalProfileGeometry(frames, iStart, iEnd, glowProf, 24, length);
      disposables.push(glowGeo);
      group.add(new THREE.Mesh(glowGeo, spineMat));
    }
  }

  // Periodic arched metallic ribs + glowing cyan inner rings
  const archOuterGeo = createArchRibGeometry(TUBE_RADIUS - 0.42, TUBE_RADIUS + 0.56, 0.92, 30);
  const archGlowGeo = createArchRibGeometry(TUBE_RADIUS - 0.62, TUBE_RADIUS - 0.34, 0.38, 30);
  const archOuterMat = new THREE.MeshStandardMaterial({
    color: 0x1a263a,
    metalness: 0.84,
    roughness: 0.22,
    envMapIntensity: 1.5,
  });
  const archGlowMat = new THREE.MeshBasicMaterial({
    color: 0x7bf5ff,
  });
  disposables.push(archOuterGeo, archGlowGeo, archOuterMat, archGlowMat);

  const archIndices: number[] = [];
  const archStride = 6; // every ~25 units
  for (let i = 0; i < SAMPLE_COUNT; i += archStride) {
    if (frames[i].inTube) {
      archIndices.push(i);
    }
  }

  const archOuterInst = new THREE.InstancedMesh(archOuterGeo, archOuterMat, archIndices.length);
  const archGlowInst = new THREE.InstancedMesh(archGlowGeo, archGlowMat, archIndices.length);

  for (let k = 0; k < archIndices.length; k++) {
    const f = frames[archIndices[k]];
    negTan.copy(f.tangent).negate();
    mat4Basis.makeBasis(f.right, f.up, negTan);
    dummy.position.copy(f.position);
    dummy.quaternion.setFromRotationMatrix(mat4Basis);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    archOuterInst.setMatrixAt(k, dummy.matrix);
    archGlowInst.setMatrixAt(k, dummy.matrix);
  }
  archOuterInst.instanceMatrix.needsUpdate = true;
  archGlowInst.instanceMatrix.needsUpdate = true;
  group.add(archOuterInst);
  group.add(archGlowInst);

  // 5. Glowing Neon Orange Boost Chevron Zones (12 around the circuit!)
  const chevronTex = createChevronTexture();
  const deckBoostTex = createDeckBoostTexture();
  disposables.push(chevronTex, deckBoostTex);

  // Strategically placed on straights & tight-corner exits so the opening sweeping glass tube
  // (u=0.055) keeps the iconic orange chevrons and clean apex exits immediately reward boosting!
  const boostZoneSpecs: Array<{ u: number; wallSide: -1 | 0 | 1 }> = [
    { u: 0.055, wallSide: 1 },
    { u: 0.135, wallSide: 1 },
    { u: 0.272, wallSide: -1 },
    { u: 0.345, wallSide: 0 },
    { u: 0.402, wallSide: 1 },
    { u: 0.640, wallSide: -1 },
    { u: 0.708, wallSide: 0 },
    { u: 0.775, wallSide: -1 },
    { u: 0.835, wallSide: 1 },
    { u: 0.982, wallSide: 0 },
  ];

  const chevronGeo = new THREE.PlaneGeometry(5.6, 4.9);
  disposables.push(chevronGeo);

  const boostZones: BoostZone[] = [];

  for (let zIdx = 0; zIdx < boostZoneSpecs.length; zIdx++) {
    const spec = boostZoneSpecs[zIdx];
    const centerIdx = Math.floor(spec.u * SAMPLE_COUNT) % SAMPLE_COUNT;
    const centerFrame = frames[centerIdx];
    const chevronMaterials: THREE.MeshBasicMaterial[] = [];

    const sides: Array<-1 | 1> = spec.wallSide === 0 ? [-1, 1] : [spec.wallSide];
    const panelCount = 4;

    for (let p = 0; p < panelCount; p++) {
      const mat = new THREE.MeshBasicMaterial({
        map: chevronTex,
        color: 0xff9238,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      disposables.push(mat);
      chevronMaterials.push(mat);

      const sampleOffset = (p - 1.5) * 2;
      const sIdx = (centerIdx + Math.round(sampleOffset) + SAMPLE_COUNT) % SAMPLE_COUNT;
      const f = frames[sIdx];

      for (const side of sides) {
        const mesh = new THREE.Mesh(chevronGeo, mat);
        // Curve slightly inward along glass tube wall
        const wallR = halfW + 0.18;
        mesh.position
          .copy(f.position)
          .addScaledVector(f.right, side * wallR)
          .addScaledVector(f.up, 4.45);

        // Local +X of plane points along forward tangent (so chevron points ahead!),
        // local +Y points along curved wall up, local +Z completes right-handed basis.
        const inward = f.right.clone().multiplyScalar(-side);
        const wallUp = f.up.clone().addScaledVector(inward, 0.24).normalize();
        const forward = f.tangent.clone().normalize();
        const normal = new THREE.Vector3().crossVectors(forward, wallUp).normalize();
        const basis = new THREE.Matrix4().makeBasis(forward, wallUp, normal);
        mesh.quaternion.setFromRotationMatrix(basis);
        mesh.renderOrder = 3;
        group.add(mesh);
      }
    }

    // Matching glowing orange boost chevron strip flush on the reflective deck
    const iStart = (centerIdx - 4 + SAMPLE_COUNT) % SAMPLE_COUNT;
    const deckMat = new THREE.MeshBasicMaterial({
      map: deckBoostTex,
      color: 0xff8a24,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    disposables.push(deckMat);

    // Build small curved deck patch following 9 frames so it hugs elevation/banking seamlessly
    const deckProf = [
      { x: -halfW * 0.72, y: 0.08, v: 0 },
      { x: 0, y: 0.02, v: 0.5 },
      { x: halfW * 0.72, y: 0.08, v: 1 },
    ];
    const patchSpan = 8;
    const patchGeo = new THREE.BufferGeometry();
    const pVerts = new Float32Array((patchSpan + 1) * 3 * 3);
    const pUvs = new Float32Array((patchSpan + 1) * 3 * 2);
    const pIndices: number[] = [];
    const tmpP = new THREE.Vector3();

    for (let s = 0; s <= patchSpan; s++) {
      const f = frames[(iStart + s) % SAMPLE_COUNT];
      const vFrac = s / patchSpan; // chevrons point forward along tangent toward v = 1
      for (let j = 0; j < 3; j++) {
        const idx = s * 3 + j;
        tmpP
          .copy(f.position)
          .addScaledVector(f.right, deckProf[j].x)
          .addScaledVector(f.up, deckProf[j].y);
        pVerts[idx * 3] = tmpP.x;
        pVerts[idx * 3 + 1] = tmpP.y;
        pVerts[idx * 3 + 2] = tmpP.z;
        pUvs[idx * 2] = deckProf[j].v;
        pUvs[idx * 2 + 1] = vFrac;
      }
    }
    for (let s = 0; s < patchSpan; s++) {
      for (let j = 0; j < 2; j++) {
        const a = s * 3 + j;
        const b = (s + 1) * 3 + j;
        const c = (s + 1) * 3 + (j + 1);
        const d = s * 3 + (j + 1);
        pIndices.push(a, d, b, b, d, c);
      }
    }
    patchGeo.setAttribute('position', new THREE.BufferAttribute(pVerts, 3));
    patchGeo.setAttribute('uv', new THREE.BufferAttribute(pUvs, 2));
    patchGeo.setIndex(pIndices);
    disposables.push(patchGeo);

    const deckMesh = new THREE.Mesh(patchGeo, deckMat);
    deckMesh.renderOrder = 1;
    group.add(deckMesh);

    const halfSpanU = 0.011;
    boostZones.push({
      id: zIdx,
      u: spec.u,
      uStart: wrapU(spec.u - halfSpanU),
      uEnd: wrapU(spec.u + halfSpanU),
      wallSide: spec.wallSide,
      chevronMaterials,
      deckMaterial: deckMat,
      centerPos: centerFrame.position.clone().addScaledVector(centerFrame.up, 4.5),
    });
  }

  // 5b. 3D Corner Braking Warning Chevrons & Red/Amber Hazard Curbs on Tight Turns
  const cornerWarningTex = createCornerWarningTexture();
  const cornerWarnPanelGeo = new THREE.PlaneGeometry(6.8, 3.3);
  const cornerWarnCurbMat = new THREE.MeshBasicMaterial({
    color: 0xff3b2f,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposables.push(cornerWarningTex, cornerWarnPanelGeo, cornerWarnCurbMat);

  interface CornerWarningZone {
    materials: THREE.MeshBasicMaterial[];
  }
  const cornerWarningZones: CornerWarningZone[] = [];

  // Detect contiguous tight-corner segments (|curvature| >= TIGHT_CURVATURE_THRESHOLD)
  interface TightCornerSegment {
    startIdx: number;
    endIdx: number;
    peakCurv: number;
  }
  const tightSegments: TightCornerSegment[] = [];
  {
    let inSeg = false;
    let segStart = 0;
    let peakCurv = 0;
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const c = frames[i].curvature;
      const ac = Math.abs(c);
      if (ac >= TIGHT_CURVATURE_THRESHOLD) {
        if (!inSeg) {
          inSeg = true;
          segStart = i;
          peakCurv = c;
        } else if (Math.sign(c) !== Math.sign(peakCurv)) {
          // Sign flip inside an S-bend: close previous corner and start next
          tightSegments.push({ startIdx: segStart, endIdx: i, peakCurv });
          segStart = i;
          peakCurv = c;
        } else if (ac > Math.abs(peakCurv)) {
          peakCurv = c;
        }
      } else if (inSeg) {
        tightSegments.push({ startIdx: segStart, endIdx: i, peakCurv });
        inSeg = false;
      }
    }
    if (inSeg) {
      tightSegments.push({ startIdx: segStart, endIdx: SAMPLE_COUNT - 1, peakCurv });
    }
  }

  // Merge adjacent tight segments with same sign separated by <= 18 samples (double-apex hairpins)
  const mergedTightSegments: TightCornerSegment[] = [];
  for (let i = 0; i < tightSegments.length; i++) {
    const seg = tightSegments[i];
    const prev = mergedTightSegments[mergedTightSegments.length - 1];
    if (
      prev &&
      Math.sign(prev.peakCurv) === Math.sign(seg.peakCurv) &&
      seg.startIdx - prev.endIdx <= 18
    ) {
      prev.endIdx = seg.endIdx;
      if (Math.abs(seg.peakCurv) > Math.abs(prev.peakCurv)) {
        prev.peakCurv = seg.peakCurv;
      }
    } else {
      mergedTightSegments.push({ ...seg });
    }
  }

  for (let sIdx = 0; sIdx < mergedTightSegments.length; sIdx++) {
    const seg = mergedTightSegments[sIdx];
    // Turning LEFT (curvature < 0) => outer guardrail is RIGHT (+1); turning RIGHT => outer is LEFT (-1)
    const outerSide: -1 | 1 = seg.peakCurv < 0 ? 1 : -1;
    // Start visual braking chevrons ~15 samples (~63 units) BEFORE corner entry through corner exit
    const warnStart = Math.max(0, seg.startIdx - 15);
    const warnEnd = Math.min(SAMPLE_COUNT - 1, seg.endIdx + 3);
    const zoneMats: THREE.MeshBasicMaterial[] = [];

    // Glowing red/amber outer guardrail hazard strip along braking + corner zone
    const curbProfile = [
      { x: outerSide * (halfW - 0.12), y: 1.55, v: 0 },
      { x: outerSide * (halfW + 0.35), y: 2.52, v: 1 },
    ];
    if (warnEnd > warnStart + 1) {
      const curbGeo = buildIntervalProfileGeometry(frames, warnStart, warnEnd, curbProfile, 12, length);
      disposables.push(curbGeo);
      const curbMesh = new THREE.Mesh(curbGeo, cornerWarnCurbMat);
      curbMesh.renderOrder = 3;
      group.add(curbMesh);
    }

    // Place glowing red/amber braking warning chevron billboards spaced every 3 samples along outer wall
    let panelIdx = 0;
    for (let idx = warnStart; idx <= warnEnd; idx += 3) {
      const f = frames[idx % SAMPLE_COUNT];
      // Blend from amber on early braking approach to intense crimson red at apex
      const approachFrac = THREE.MathUtils.clamp((idx - warnStart) / Math.max(1, warnEnd - warnStart), 0, 1);
      const col = new THREE.Color().setHex(0xff8c1a).lerp(new THREE.Color(0xff2036), approachFrac);

      const mat = new THREE.MeshBasicMaterial({
        map: cornerWarningTex,
        color: col,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      disposables.push(mat);
      zoneMats.push(mat);

      const mesh = new THREE.Mesh(cornerWarnPanelGeo, mat);
      const wallR = halfW + 0.22;
      mesh.position
        .copy(f.position)
        .addScaledVector(f.right, outerSide * wallR)
        .addScaledVector(f.up, 3.65);

      const inward = f.right.clone().multiplyScalar(-outerSide);
      const wallUp = f.up.clone().addScaledVector(inward, 0.16).normalize();
      const forward = f.tangent.clone().normalize();
      const normal = new THREE.Vector3().crossVectors(forward, wallUp).normalize();
      const basis = new THREE.Matrix4().makeBasis(forward, wallUp, normal);
      mesh.quaternion.setFromRotationMatrix(basis);
      mesh.renderOrder = 3;
      group.add(mesh);
      panelIdx += 1;
    }

    if (panelIdx > 0) {
      cornerWarningZones.push({ materials: zoneMats });
    }
  }

  // 6. Start / Finish Holographic Archway at u = 0
  {
    const f0 = frames[0];
    const startGroup = new THREE.Group();
    negTan.copy(f0.tangent).negate();
    mat4Basis.makeBasis(f0.right, f0.up, negTan);
    startGroup.position.copy(f0.position);
    startGroup.quaternion.setFromRotationMatrix(mat4Basis);

    const pillarGeo = new THREE.BoxGeometry(1.1, 13.5, 1.5);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x18253a,
      metalness: 0.85,
      roughness: 0.2,
    });
    const pillarGlowGeo = new THREE.BoxGeometry(0.28, 12.6, 0.35);
    const pillarGlowMat = new THREE.MeshBasicMaterial({ color: 0x6ff8ff });
    disposables.push(pillarGeo, pillarMat, pillarGlowGeo, pillarGlowMat);

    for (const side of [-1, 1] as const) {
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(side * (halfW + 1.15), 6.2, 0);
      startGroup.add(pillar);

      const pGlow = new THREE.Mesh(pillarGlowGeo, pillarGlowMat);
      pGlow.position.set(side * (halfW + 0.55), 6.2, 0);
      startGroup.add(pGlow);
    }

    const bannerTex = createStartBannerTexture();
    const bannerGeo = new THREE.PlaneGeometry(TRACK_WIDTH + 2.2, 3.2);
    const bannerMat = new THREE.MeshBasicMaterial({
      map: bannerTex,
      transparent: true,
      side: THREE.DoubleSide,
    });
    disposables.push(bannerTex, bannerGeo, bannerMat);

    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 11.4, 0);
    startGroup.add(banner);

    // Checkered start line glowing bar flush on road
    const lineGeo = new THREE.PlaneGeometry(TRACK_WIDTH - 0.6, 2.2);
    const lineMat = new THREE.MeshBasicMaterial({
      color: 0x9cfaff,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(lineGeo, lineMat);
    const lineMesh = new THREE.Mesh(lineGeo, lineMat);
    lineMesh.rotation.x = -Math.PI * 0.5;
    lineMesh.position.set(0, 0.06, 0);
    startGroup.add(lineMesh);

    group.add(startGroup);
  }

  // 7. Build normalized 2D minimap points
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const p = frames[i].position;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const span = Math.max(maxX - minX, maxZ - minZ) || 1;
  const pad = 12;
  const usable = 100 - pad * 2;
  const offsetX = pad + (usable - ((maxX - minX) / span) * usable) * 0.5;
  const offsetY = pad + (usable - ((maxZ - minZ) / span) * usable) * 0.5;

  const projectToMinimap = (pos: THREE.Vector3): MinimapPoint => ({
    x: offsetX + ((pos.x - minX) / span) * usable,
    y: offsetY + ((pos.z - minZ) / span) * usable,
  });

  const minimapPoints: MinimapPoint[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i += 6) {
    minimapPoints.push(projectToMinimap(frames[i].position));
  }

  // Pre-build coarse collision points for city clearance checks
  const clearancePoints: THREE.Vector3[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i += 3) {
    clearancePoints.push(frames[i].position);
  }

  const sample = (u: number, out?: TrackFrame): TrackFrame => {
    const wu = wrapU(u);
    const exact = wu * SAMPLE_COUNT;
    const i0 = Math.floor(exact) % SAMPLE_COUNT;
    const i1 = (i0 + 1) % SAMPLE_COUNT;
    const alpha = exact - Math.floor(exact);
    const f0 = frames[i0];
    const f1 = frames[i1];

    const res: TrackFrame = out ?? {
      u: wu,
      position: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      bankAngle: 0,
      slope: 0,
      curvature: 0,
      inTube: false,
    };

    res.u = wu;
    res.position.lerpVectors(f0.position, f1.position, alpha);
    res.tangent.lerpVectors(f0.tangent, f1.tangent, alpha).normalize();
    res.right.lerpVectors(f0.right, f1.right, alpha).normalize();
    res.up.crossVectors(res.right, res.tangent).normalize();
    res.bankAngle = THREE.MathUtils.lerp(f0.bankAngle, f1.bankAngle, alpha);
    res.slope = THREE.MathUtils.lerp(f0.slope, f1.slope, alpha);
    res.curvature = THREE.MathUtils.lerp(f0.curvature, f1.curvature, alpha);
    res.inTube = alpha < 0.5 ? f0.inTube : f1.inTube;
    return res;
  };

  const unitsPerSample = length / SAMPLE_COUNT;

  const getCornerLookahead = (u: number, lookaheadUnits = 235): CornerLookahead => {
    const wu = wrapU(u);
    const baseIdx = Math.floor(wu * SAMPLE_COUNT) % SAMPLE_COUNT;
    const maxSteps = Math.max(1, Math.round(lookaheadUnits / unitsPerSample));
    const currentCurv = frames[baseIdx].curvature;
    const currentAbs = Math.abs(currentCurv);

    // 1. If already inside a tight corner, report its remaining peak until curvature eases
    if (currentAbs >= 0.0072) {
      const curDir: -1 | 1 = currentCurv < 0 ? -1 : 1;
      let peakAbs = currentAbs;
      for (let s = 1; s <= Math.min(26, maxSteps); s++) {
        const c = frames[(baseIdx + s) % SAMPLE_COUNT].curvature;
        if (Math.sign(c) !== curDir || Math.abs(c) < 0.005) break;
        if (Math.abs(c) > peakAbs) peakAbs = Math.abs(c);
      }
      const isTight = peakAbs >= TIGHT_CURVATURE_THRESHOLD;
      return {
        maxCurvature: peakAbs,
        direction: curDir,
        distanceUnits: 0,
        safeSpeedKmh: curvatureToSafeSpeedKmh(peakAbs),
        severity: isTight ? 'tight' : 'medium',
        inCorner: true,
      };
    }

    // 2. Scan ahead for the earliest upcoming tight corner within lookaheadUnits
    let tightEntryStep = -1;
    let tightDir: -1 | 0 | 1 = 0;
    let tightPeakAbs = 0;

    let medBestAbs = 0;
    let medEntryStep = -1;
    let medDir: -1 | 0 | 1 = 0;

    for (let s = 1; s <= maxSteps; s++) {
      const c = frames[(baseIdx + s) % SAMPLE_COUNT].curvature;
      const ac = Math.abs(c);

      if (ac >= TIGHT_CURVATURE_THRESHOLD) {
        if (tightEntryStep === -1) {
          tightEntryStep = s;
          tightDir = c < 0 ? -1 : 1;
          tightPeakAbs = ac;
          // Scan slightly further through this corner's apex so target safe speed stays stable
          for (let k = s + 1; k <= s + 22; k++) {
            const ck = frames[(baseIdx + k) % SAMPLE_COUNT].curvature;
            if (Math.sign(ck) !== tightDir || Math.abs(ck) < 0.0065) break;
            if (Math.abs(ck) > tightPeakAbs) tightPeakAbs = Math.abs(ck);
          }
          break;
        }
      } else if (ac >= MEDIUM_CURVATURE_THRESHOLD && s <= Math.round(180 / unitsPerSample)) {
        if (ac > medBestAbs) {
          medBestAbs = ac;
          medEntryStep = s;
          medDir = c < 0 ? -1 : 1;
        }
      }
    }

    if (tightEntryStep !== -1) {
      return {
        maxCurvature: tightPeakAbs,
        direction: tightDir,
        distanceUnits: tightEntryStep * unitsPerSample,
        safeSpeedKmh: curvatureToSafeSpeedKmh(tightPeakAbs),
        severity: 'tight',
        inCorner: false,
      };
    }

    if (medEntryStep !== -1) {
      return {
        maxCurvature: medBestAbs,
        direction: medDir,
        distanceUnits: medEntryStep * unitsPerSample,
        safeSpeedKmh: curvatureToSafeSpeedKmh(medBestAbs),
        severity: 'medium',
        inCorner: false,
      };
    }

    return {
      maxCurvature: currentAbs,
      direction: 0,
      distanceUnits: lookaheadUnits,
      safeSpeedKmh: 999,
      severity: 'none',
      inCorner: false,
    };
  };

  const tmpSamplePos = new THREE.Vector3();
  const toMinimap = (u: number): MinimapPoint => {
    const wu = wrapU(u);
    const exact = wu * SAMPLE_COUNT;
    const i0 = Math.floor(exact) % SAMPLE_COUNT;
    const i1 = (i0 + 1) % SAMPLE_COUNT;
    const alpha = exact - Math.floor(exact);
    tmpSamplePos.lerpVectors(frames[i0].position, frames[i1].position, alpha);
    return projectToMinimap(tmpSamplePos);
  };

  const minDistanceToTrack = (x: number, y: number, z: number): number => {
    let bestSq = Infinity;
    for (let i = 0; i < clearancePoints.length; i++) {
      const p = clearancePoints[i];
      const dx = x - p.x;
      const dy = (y - p.y) * 0.45; // bias horizontal clearance so buildings don't pierce below/above track
      const dz = z - p.z;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq < bestSq) bestSq = dSq;
    }
    return Math.sqrt(bestSq);
  };

  const update = (timeSec: number) => {
    for (let z = 0; z < boostZones.length; z++) {
      const zone = boostZones[z];
      const mats = zone.chevronMaterials;
      for (let p = 0; p < mats.length; p++) {
        // Sequential wave sweeping forward along the 4 chevron gates
        const phase = timeSec * 6.5 - p * 0.9 - z * 0.4;
        const pulse = 0.62 + 0.38 * Math.pow(0.5 + 0.5 * Math.sin(phase), 2);
        mats[p].opacity = pulse;
      }
      zone.deckMaterial.opacity = 0.68 + 0.28 * (0.5 + 0.5 * Math.sin(timeSec * 5.2 - z));
    }

    // Urgent crimson/amber sequential strobe along tight-corner braking chevrons
    cornerWarnCurbMat.opacity = 0.72 + 0.26 * (0.5 + 0.5 * Math.sin(timeSec * 10.5));
    for (let z = 0; z < cornerWarningZones.length; z++) {
      const mats = cornerWarningZones[z].materials;
      for (let p = 0; p < mats.length; p++) {
        const phase = timeSec * 11.0 - p * 0.75 - z * 0.9;
        mats[p].opacity = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(phase), 2);
      }
    }
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return {
    group,
    length,
    width: TRACK_WIDTH,
    tubeRadius: TUBE_RADIUS,
    boostZones,
    minimapPoints,
    sample,
    getCornerLookahead,
    toMinimap,
    minDistanceToTrack,
    update,
    dispose,
  };
}
