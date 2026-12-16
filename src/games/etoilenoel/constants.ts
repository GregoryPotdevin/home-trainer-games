export interface ChapterConfig {
  id: number;
  name: string;
  subtitle: string;
  zenithColor: number;
  midSkyColor: number;
  horizonColor: number;
  fogColor: number;
  auroraPrimary: number;
  auroraSecondary: number;
  auroraGold: number;
  iceTint: number;
  lakeWidth: number;
}

export const LANDMARKS_PER_CHAPTER = 25;

export const CHUNK_LENGTH = 56;
export const CHUNK_COUNT = 8;
export const TOTAL_TRACK_LENGTH = CHUNK_LENGTH * CHUNK_COUNT;

export const SLEIGH_BASE_Y = 7.4;
export const SLEIGH_Z = 0;

export const CHAPTERS: readonly ChapterConfig[] = [
  {
    id: 0,
    name: 'Hameau Enneigé',
    subtitle: 'Vallée paisible sous les premières étoiles',
    zenithColor: 0x0b1630,
    midSkyColor: 0x22385c,
    horizonColor: 0xd9a88c,
    fogColor: 0x2a4063,
    auroraPrimary: 0x3ef0a8,
    auroraSecondary: 0x45d6df,
    auroraGold: 0xf8d98b,
    iceTint: 0x2e5874,
    lakeWidth: 16,
  },
  {
    id: 1,
    name: 'Lac des Aurores',
    subtitle: 'Reflets émeraude sur la glace cristalline',
    zenithColor: 0x081a2c,
    midSkyColor: 0x1a3f5c,
    horizonColor: 0xb9d4c4,
    fogColor: 0x21445e,
    auroraPrimary: 0x2effb4,
    auroraSecondary: 0x5be8ff,
    auroraGold: 0xffe49e,
    iceTint: 0x29627d,
    lakeWidth: 20,
  },
  {
    id: 2,
    name: 'Grand Marché de Noël',
    subtitle: 'Chalets dorés et guirlandes féeriques',
    zenithColor: 0x121636,
    midSkyColor: 0x2f3761,
    horizonColor: 0xe6a882,
    fogColor: 0x353d63,
    auroraPrimary: 0x5df2a6,
    auroraSecondary: 0x70d2e8,
    auroraGold: 0xffd573,
    iceTint: 0x355370,
    lakeWidth: 15,
  },
  {
    id: 3,
    name: 'Nuit Étoilée',
    subtitle: 'Silences d’argent et poussière d’étoiles',
    zenithColor: 0x071026,
    midSkyColor: 0x1b2c54,
    horizonColor: 0xc29eb5,
    fogColor: 0x223257,
    auroraPrimary: 0x4ef5b8,
    auroraSecondary: 0x6ea8ff,
    auroraGold: 0xffe08a,
    iceTint: 0x284a6e,
    lakeWidth: 18,
  },
] as const;

/**
 * Gentle winding Alpine valley centerline as a function of world distance along the route.
 * Keeps turns wide, graceful, and motion-sickness-free.
 */
export function valleyCenterX(worldDist: number): number {
  return (
    Math.sin(worldDist * 0.0068) * 14.5 +
    Math.sin(worldDist * 0.0029 + 1.1) * 7.5
  );
}

/**
 * First derivative dX/dDist of the valley centerline, used for subtle sleigh banking and tangent heading.
 */
export function valleySlopeX(worldDist: number): number {
  return (
    Math.cos(worldDist * 0.0068) * 14.5 * 0.0068 +
    Math.cos(worldDist * 0.0029 + 1.1) * 7.5 * 0.0029
  );
}

/**
 * Gentle rolling snow height offset along the valley for whisper-light FTMS grade feel.
 */
export function valleyElevation(worldDist: number): number {
  return Math.sin(worldDist * 0.009) * 1.1 + Math.cos(worldDist * 0.0042) * 0.65;
}

/**
 * Ultra-gentle FTMS grade in [0.0, 1.5]% so the ride always feels cozy and effortless.
 */
export function computeGentleGrade(
  worldDist: number,
  blessingActive: boolean,
): number {
  if (blessingActive) {
    return 0.0;
  }
  const wave = 0.5 + 0.5 * Math.sin(worldDist * 0.0085 + 0.4);
  const microWave = 0.5 + 0.5 * Math.cos(worldDist * 0.021);
  return Math.min(1.5, Math.max(0.0, 0.25 + wave * 0.95 + microWave * 0.3));
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function damp(
  current: number,
  target: number,
  lambda: number,
  dt: number,
): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}
