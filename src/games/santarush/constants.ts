export type GamePhase = 'rush' | 'safe';

export interface RushWaveConfig {
  waveNumber: number;
  title: string;
  subtitle: string;
  /** Horde base target FTP ratio needed to stay GREEN (0.76 = 76% FTP) */
  baseFtpRatio: number;
  /** Additional FTP ratio during the 10-second mid-wave Candy Cane Surge */
  surgeBonusFtpRatio: number;
  /** Base FTMS road grade (%) during this rush wave */
  baseGrade: number;
}

export const RUSH_DURATION_SEC = 42;
export const SAFE_DURATION_SEC = 24;
export const SURGE_TRIGGER_ELAPSED_SEC = 18;
export const SURGE_DURATION_SEC = 10;
export const RESCUE_DURATION_SEC = 3.0;

export const MAX_SACK_HEARTS = 3;
export const MAX_GAP_METERS = 24;
export const START_GAP_METERS = 11.5;
export const DANGER_GAP_METERS = 4.5;

export const STREET_HALF_WIDTH = 4.6;
export const ROAD_SEGMENT_LENGTH = 26;
export const ROAD_SEGMENT_COUNT = 8;

export const RUSH_WAVES: RushWaveConfig[] = [
  {
    waveNumber: 1,
    title: "Vague 1 : La Sortie d'École",
    subtitle: 'Ils viennent de sonner la cloche !',
    baseFtpRatio: 0.76,
    surgeBonusFtpRatio: 0.16,
    baseGrade: 1.8,
  },
  {
    waveNumber: 2,
    title: "Vague 2 : Alerte Sucre d'Orge",
    subtitle: 'Attention, ils ont trouvé les bonbons !',
    baseFtpRatio: 0.82,
    surgeBonusFtpRatio: 0.18,
    baseGrade: 2.3,
  },
  {
    waveNumber: 3,
    title: 'Vague 3 : Rush du Réveillon',
    subtitle: 'Minuit approche, tout le village court !',
    baseFtpRatio: 0.87,
    surgeBonusFtpRatio: 0.19,
    baseGrade: 2.8,
  },
  {
    waveNumber: 4,
    title: 'Vague 4 : Overdose de Chocolat',
    subtitle: 'Trop de bûche et de papillotes !',
    baseFtpRatio: 0.92,
    surgeBonusFtpRatio: 0.2,
    baseGrade: 3.3,
  },
  {
    waveNumber: 5,
    title: 'Vague 5 : Matinée du 25 Décembre !',
    subtitle: 'Chaos joyeux maximal au pied du sapin !',
    baseFtpRatio: 0.96,
    surgeBonusFtpRatio: 0.22,
    baseGrade: 3.8,
  },
];

export function getWaveConfig(waveIndex: number): RushWaveConfig {
  if (waveIndex < RUSH_WAVES.length) {
    return RUSH_WAVES[waveIndex];
  }
  const extra = waveIndex - (RUSH_WAVES.length - 1);
  return {
    waveNumber: waveIndex + 1,
    title: `Vague ${waveIndex + 1} : Tournée Sans Fin !`,
    subtitle: 'Les lutins ne suivent plus la cadence !',
    baseFtpRatio: Math.min(1.06, 0.96 + extra * 0.03),
    surgeBonusFtpRatio: 0.22,
    baseGrade: Math.min(4.2, 3.8 + extra * 0.15),
  };
}

/**
 * Converts FTP ratio into a lively, authentic cycling speed in km/h.
 * Fairly normalized across all riders so ~75% FTP ~ 30 km/h, 100% FTP ~ 36 km/h, 130% sprint ~ 43 km/h.
 */
export function ftpRatioToSpeedKmh(ftpRatio: number, isPedaling: boolean): number {
  if (!isPedaling && ftpRatio < 0.05) return 0;
  const clamped = clamp(ftpRatio, 0, 1.85);
  if (clamped <= 0.05) return clamped * 160;
  return 10.5 + 25.5 * Math.pow(clamped, 0.78);
}

export const HAPPY_KID_QUOTES = [
  'OUAIIIIS ! ❤️',
  'MERCI PÈRE NOËL !',
  'UN VÉLO !!',
  'TROP BIEN !',
  'ENCORE !!',
  'YOUPI !! ⭐',
  'C’EST LE MIEN !',
  'MON RÊVE !!',
  'OH TROP COOL !',
  'MEILLEUR NOËL !',
];

export const CHASE_KID_QUOTES = [
  'CADEAAAU !',
  "J'AI ÉTÉ SAGE !",
  'PÈRE NOËL !!',
  'ATTENDS-NOUS !',
  'MOI D’ABORD !',
  'MON JOUET !!',
  'PLUS VITE !!',
  'S’IL TE PLAÎT !!',
];

export const SAFE_KID_QUOTES = [
  'REGARDE MON CADEAU !',
  'MERCI LUTINS !',
  'ON T’AIME PÈRE NOËL !',
  'OUAIIIIS ! 🎄',
];

export const KID_COAT_COLORS = [
  0xf5c42e, // Sunny yellow parka
  0x24a49c, // Festive teal parka
  0xd9383a, // Cherry red parka
  0x8b56cf, // Berry violet parka
  0xf07a2c, // Tangerine orange parka
  0x3b86d6, // Winter sky blue parka
  0xe8558c, // Raspberry pink parka
  0x3da65d, // Pine mint parka
];

export const KID_BEANIE_COLORS = [
  0xe84855,
  0xf8d147,
  0x4ecdc4,
  0xff8c42,
  0xa26bfa,
  0x57cc99,
  0xff6b9d,
  0x66b2ff,
];

export const GIFT_PALETTES: Array<{ box: number; ribbon: number }> = [
  { box: 0xe63946, ribbon: 0xffd166 }, // Classic crimson + gold
  { box: 0x2a9d8f, ribbon: 0xff5c77 }, // Emerald teal + rose
  { box: 0x457b9d, ribbon: 0xffe066 }, // Winter blue + gold
  { box: 0xf4a261, ribbon: 0xe63946 }, // Tangerine + red
  { box: 0x9b5de5, ribbon: 0x72efdd }, // Plum violet + ice mint
  { box: 0xf15bb5, ribbon: 0xfff3b0 }, // Candy pink + cream gold
  { box: 0x38b000, ribbon: 0xffd166 }, // Holly green + gold
];

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}
