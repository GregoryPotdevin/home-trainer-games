import * as THREE from 'three';

export type LaneIndex = 0 | 1 | 2 | 3;

export interface LaneSpec {
  index: LaneIndex;
  zoneLabel: string;
  shortName: string;
  colorHex: string;
  colorNum: number;
  glowHex: string;
  glowNum: number;
  minFtpRatio: number;
  maxFtpRatio: number;
  /** Local X offset from highway center */
  centerX: number;
}

export const LANE_WIDTH = 3.15;
export const LANE_GAP = 0.28;
export const LANE_STEP = LANE_WIDTH + LANE_GAP; // 3.43
export const HIGHWAY_HALF_WIDTH = LANE_STEP * 2 + 0.55; // ~7.41

export const LANES: readonly [LaneSpec, LaneSpec, LaneSpec, LaneSpec] = [
  {
    index: 0,
    zoneLabel: 'Z2',
    shortName: 'ENDURANCE',
    colorHex: '#00e8ff',
    colorNum: 0x00e8ff,
    glowHex: '#7ef6ff',
    glowNum: 0x7ef6ff,
    minFtpRatio: 0,
    maxFtpRatio: 0.72,
    centerX: -1.5 * LANE_STEP,
  },
  {
    index: 1,
    zoneLabel: 'Z3',
    shortName: 'TEMPO',
    colorHex: '#00ff7a',
    colorNum: 0x00ff7a,
    glowHex: '#8affbd',
    glowNum: 0x8affbd,
    minFtpRatio: 0.72,
    maxFtpRatio: 0.90,
    centerX: -0.5 * LANE_STEP,
  },
  {
    index: 2,
    zoneLabel: 'Z4',
    shortName: 'THRESHOLD',
    colorHex: '#ffaa00',
    colorNum: 0xffaa00,
    glowHex: '#ffe07d',
    glowNum: 0xffe07d,
    minFtpRatio: 0.90,
    maxFtpRatio: 1.08,
    centerX: 0.5 * LANE_STEP,
  },
  {
    index: 3,
    zoneLabel: 'Z5',
    shortName: 'VO2MAX',
    colorHex: '#ff24dc',
    colorNum: 0xff24dc,
    glowHex: '#ff9cf0',
    glowNum: 0xff9cf0,
    minFtpRatio: 1.08,
    maxFtpRatio: 2.0,
    centerX: 1.5 * LANE_STEP,
  },
] as const;

export const CADENCE_HARMONY_MIN = 82;
export const CADENCE_HARMONY_MAX = 98;
export const CADENCE_HARMONY_MULTIPLIER = 1.5;

/** Highway spatial layout along -Z (0 = hit-line receptor bar) */
export const HIGHWAY_Z_NEAR = 14;
export const HIGHWAY_Z_FAR = -195;
export const HIGHWAY_LENGTH = HIGHWAY_Z_NEAR - HIGHWAY_Z_FAR;

/** Number of world units traveled per musical beat (gives snappy readable note spacing) */
export const UNITS_PER_BEAT = 16.5;

/** Exact discrete power-zone lane from FTP ratio */
export function ftpRatioToLaneIndex(ftpRatio: number): LaneIndex {
  if (ftpRatio < 0.72) return 0;
  if (ftpRatio < 0.90) return 1;
  if (ftpRatio < 1.08) return 2;
  return 3;
}

/**
 * Continuous lane coordinate in [-0.22, 3.22] where:
 * - Lane 0 covers [-0.22, 0.50)  (< 72% FTP, centered near 56% FTP)
 * - Lane 1 covers [0.50, 1.50)   (72% – 90% FTP, centered at 81% FTP)
 * - Lane 2 covers [1.50, 2.50)   (90% – 108% FTP, centered at 99% FTP)
 * - Lane 3 covers [2.50, 3.22]   (>= 108% FTP, centered at 120% FTP)
 */
export function ftpRatioToLaneCoord(ftpRatio: number): number {
  const r = Math.max(0, ftpRatio);
  if (r < 0.72) {
    // 0.0 -> -0.18, 0.56 -> 0.0, 0.72 -> 0.5
    if (r < 0.56) {
      return THREE.MathUtils.lerp(-0.18, 0.0, r / 0.56);
    }
    return ((r - 0.56) / 0.16) * 0.5;
  }
  if (r < 0.90) {
    return 0.5 + (r - 0.72) / 0.18;
  }
  if (r < 1.08) {
    return 1.5 + (r - 0.90) / 0.18;
  }
  // 1.08 -> 2.5, 1.22 -> 3.0, 1.45+ -> 3.22
  if (r < 1.22) {
    return 2.5 + ((r - 1.08) / 0.14) * 0.5;
  }
  return Math.min(3.22, 3.0 + ((r - 1.22) / 0.28) * 0.22);
}

/** Convert continuous lane coordinate [0..3] to highway local X */
export function laneCoordToLocalX(laneCoord: number): number {
  return (laneCoord - 1.5) * LANE_STEP;
}

/** Format the target watt range for a lane given the rider's FTP */
export function formatLaneWatts(lane: LaneIndex, ftp: number): string {
  const f = Math.max(60, Math.round(ftp));
  const w72 = Math.round(f * 0.72);
  const w90 = Math.round(f * 0.90);
  const w108 = Math.round(f * 1.08);
  switch (lane) {
    case 0:
      return `< ${w72} W`;
    case 1:
      return `${w72}–${w90} W`;
    case 2:
      return `${w90}–${w108} W`;
    case 3:
      return `${w108}+ W`;
  }
}

export interface HighwayCurveState {
  phase: number;
  grade: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Analytic gentle S-curve & elevation for the distant highway.
 * Completely flat & straight near z = 0 (receptor bar) so note reading is razor sharp,
 * then sweeps gracefully toward the synthwave sunset just like the concept art.
 */
export function sampleHighwayCenter(
  z: number,
  state: HighwayCurveState,
  out: THREE.Vector3
): THREE.Vector3 {
  const distAhead = Math.max(0, -z);
  const curveRamp = smoothstep(14, 78, distAhead);
  const farDamp = 1 - 0.35 * smoothstep(135, 195, distAhead);

  const bendX =
    curveRamp *
    farDamp *
    (Math.sin(distAhead * 0.025 + state.phase * 0.42) * 7.2 +
      Math.sin(distAhead * 0.013 - state.phase * 0.21) * 3.8);

  const hillRamp = smoothstep(16, 95, distAhead);
  const gradeLift = hillRamp * state.grade * 0.72;
  const gentleWaveY = hillRamp * Math.sin(distAhead * 0.021 + state.phase * 0.3) * 1.15;

  out.set(bendX, Math.max(-2.2, gradeLift + gentleWaveY), z);
  return out;
}

/** Sample a point on the highway at local lateral offset `localX` and depth `z` */
export function sampleHighwayPoint(
  z: number,
  localX: number,
  yOffset: number,
  state: HighwayCurveState,
  out: THREE.Vector3
): THREE.Vector3 {
  sampleHighwayCenter(z, state, out);
  out.x += localX;
  out.y += yOffset;
  return out;
}
