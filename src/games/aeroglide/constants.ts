import * as THREE from 'three';

/** World & flight geometry constants for AeroGlide 3D */
export const CHUNK_LENGTH = 80;
export const CHUNKS_AHEAD = 9;
export const CHUNKS_BEHIND = 2;
export const TOTAL_CHUNKS = CHUNKS_AHEAD + CHUNKS_BEHIND;

/** Altitude mapping (FTP ratio -> World Y) */
export const FTP_MIN = 0.35;
export const FTP_MAX = 1.25;
export const ALT_MIN = 9.5;
export const ALT_MAX = 43.5;

/** Ring & stage progression */
export const RINGS_PER_STAGE = 20;
export const RING_SPACING_Z = 66;
export const RING_RADIUS = 5.4;
export const RING_PERFECT_RADIUS = 2.25;
export const MAX_COMBO = 8;

/** Cruise speed bounds (world units / sec) */
export const BASE_SPEED = 36;
export const MAX_SPEED = 66;
export const CADENCE_BOOST_RPM = 90;

/** Stage lighting & atmosphere palettes (subtle golden-hour progression) */
export interface StageTheme {
  name: string;
  skyTop: number;
  skyMid: number;
  skyHorizon: number;
  sunColor: number;
  fogColor: number;
  fogDensity: number;
  sunElevation: number; // radians
  sunAzimuth: number; // radians
  hemiSky: number;
  hemiGround: number;
  dirIntensity: number;
}

export const STAGE_THEMES: StageTheme[] = [
  {
    name: 'Golden Canyon',
    skyTop: 0xb67b56,
    skyMid: 0xe6a874,
    skyHorizon: 0xfde2b3,
    sunColor: 0xfff0c2,
    fogColor: 0xebc092,
    fogDensity: 0.00215,
    sunElevation: 0.31,
    sunAzimuth: 0.24,
    hemiSky: 0xffe2ba,
    hemiGround: 0x8a4531,
    dirIntensity: 2.35,
  },
  {
    name: 'Amber Sunspire',
    skyTop: 0x9b604e,
    skyMid: 0xde8d62,
    skyHorizon: 0xfdd09a,
    sunColor: 0xffe5a8,
    fogColor: 0xe2a87c,
    fogDensity: 0.00225,
    sunElevation: 0.24,
    sunAzimuth: 0.34,
    hemiSky: 0xffd2a4,
    hemiGround: 0x7b3828,
    dirIntensity: 2.45,
  },
  {
    name: 'Saffron Dusk',
    skyTop: 0x724c58,
    skyMid: 0xc9765e,
    skyHorizon: 0xf7bd8c,
    sunColor: 0xffd599,
    fogColor: 0xd69676,
    fogDensity: 0.0023,
    sunElevation: 0.18,
    sunAzimuth: -0.18,
    hemiSky: 0xf8c39b,
    hemiGround: 0x672e28,
    dirIntensity: 2.25,
  },
  {
    name: 'Radiant Dawn',
    skyTop: 0x8e8389,
    skyMid: 0xe4aa86,
    skyHorizon: 0xfff0c9,
    sunColor: 0xfff6d4,
    fogColor: 0xf0cfa6,
    fogDensity: 0.00205,
    sunElevation: 0.36,
    sunAzimuth: -0.26,
    hemiSky: 0xffedd2,
    hemiGround: 0x94523b,
    dirIntensity: 2.4,
  },
];

/** Warm sandstone palette inspired directly by aeroglide.jpg */
export const SANDSTONE_COLORS = {
  deepShadow: new THREE.Color(0x7c392b),
  terracotta: new THREE.Color(0xb1583d),
  warmSienna: new THREE.Color(0xc9704c),
  ochreSand: new THREE.Color(0xde9865),
  sunlitMesa: new THREE.Color(0xedc08c),
  valleyFloorLight: new THREE.Color(0xefc590),
  valleyFloorMid: new THREE.Color(0xdca06b),
  valleyFloorShade: new THREE.Color(0xbd734d),
  cactus: new THREE.Color(0x6d824b),
  cloudWarm: new THREE.Color(0xf9e5ca),
  cloudUnderside: new THREE.Color(0xdca882),
  stormCloud: new THREE.Color(0x886258),
};

/** Continuous smooth canyon centerline X as a function of world Z */
export function canyonCenterX(z: number): number {
  return Math.sin(z * 0.0042) * 19 + Math.sin(z * 0.0018 + 1.15) * 12;
}

/** Analytical derivative dX/dZ of the canyon centerline */
export function canyonSlopeX(z: number): number {
  return (
    Math.cos(z * 0.0042) * 19 * 0.0042 +
    Math.cos(z * 0.0018 + 1.15) * 12 * 0.0018
  );
}

/** Map normalized FTP ratio (0.35..1.25) to glider world altitude */
export function ftpToAltitude(ftpRatio: number): number {
  const t = THREE.MathUtils.clamp(
    (ftpRatio - FTP_MIN) / (FTP_MAX - FTP_MIN),
    0,
    1,
  );
  return THREE.MathUtils.lerp(ALT_MIN, ALT_MAX, t);
}

/** Map world altitude back to normalized 0..1 bar fraction */
export function altitudeToNorm(altitude: number): number {
  return THREE.MathUtils.clamp((altitude - ALT_MIN) / (ALT_MAX - ALT_MIN), 0, 1);
}

/** Deterministic fast pseudo-random generator for reproducible scenic canyon chunks */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
