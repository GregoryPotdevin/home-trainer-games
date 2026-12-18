export const ALT_MIN = 8;
export const ALT_MAX = 40;
export const ALT_DEFAULT = 21;

export const BASE_SPEED = 36;
export const MAX_SPEED = 58;
export const BOOST_SPEED_BONUS = 10;

export const CADENCE_SPLIT_RPM = 88;
export const DELIVERIES_PER_TOUR = 10;
export const INITIAL_TIMER_SEC = 95;
export const MAX_TIMER_SEC = 180;

export const DELIVERY_TIME_NORMAL = 12;
export const DELIVERY_TIME_EXPRESS = 16;
export const TOUR_CLEAR_TIME_BONUS = 18;

export const SPLIT_LATERAL_OFFSET = 20;
export const SPLIT_APPROACH_DIST = 115;

export const RING_CHECKPOINT_SPACING = 96;
export const RING_RADIUS_NORMAL = 7.4;
export const RING_RADIUS_DELIVERY = 8.4;

export const PALETTE = {
  skyZenith: 0x358ae6,
  skyMid: 0x73bef2,
  skyHorizon: 0xdff2fc,
  fogColor: 0xcbe8f8,
  sunColor: 0xfff6dc,
  hemiSky: 0x9ad8ff,
  hemiGround: 0x6ca85a,
  grassTop: 0x7ec048,
  grassEdge: 0x5c9b38,
  cliffRock: 0x7f725e,
  cliffDark: 0x5f5548,
  plaster: 0xf4eee0,
  terracotta: 0xc95a3e,
  woodWarm: 0x9e6334,
  woodDark: 0x6b3f1e,
  brass: 0xd8a848,
  canvasCream: 0xf5ebd5,
  waterBlue: 0x4fc3e8,
  waterFoam: 0xe6f9ff,
  ringGold: 0xffd666,
  ringCyan: 0x55f0ff,
  ringExpress: 0xffae34,
  ringScenic: 0x5fe392,
} as const;

/**
 * Gentle sinuous centerline along the -Z flight axis so the floating
 * archipelago winds gracefully across the sky.
 */
export function skyCenterX(z: number): number {
  return Math.sin(z * 0.0024) * 34 + Math.cos(z * 0.00095) * 18;
}

/**
 * Spatial derivative dx/dz of the skyway centerline (used for banking & camera lookahead).
 */
export function skySlopeX(z: number): number {
  return Math.cos(z * 0.0024) * 34 * 0.0024 - Math.sin(z * 0.00095) * 18 * 0.00095;
}

/**
 * Maps fastPower / FTP ratio (0.25 .. 1.25) to smooth flying altitude (ALT_MIN .. ALT_MAX).
 */
export function ftpToAltitude(ftpRatio: number): number {
  const clamped = Math.max(0.25, Math.min(1.25, ftpRatio));
  const norm = (clamped - 0.25) / 1.0;
  // Slightly responsive S-curve in the aerobic zone (0.55 - 1.05 FTP)
  const shaped = Math.pow(norm, 0.92);
  return ALT_MIN + shaped * (ALT_MAX - ALT_MIN);
}

/**
 * Converts world altitude to 0..1 normalized gauge value.
 */
export function altitudeToNorm(y: number): number {
  return Math.max(0, Math.min(1, (y - ALT_MIN) / (ALT_MAX - ALT_MIN)));
}

/**
 * Inverse mapping: converts target altitude to recommended FTP percentage for HUD hint.
 */
export function altitudeToFtpPercent(y: number): number {
  const norm = altitudeToNorm(y);
  const ratio = 0.25 + Math.pow(norm, 1 / 0.92);
  return Math.round(ratio * 100);
}

/**
 * Deterministic pseudo-random helper for repeatable island & cloud scattering.
 */
export function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
