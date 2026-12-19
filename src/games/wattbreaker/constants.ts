export const PLAYFIELD_HALF_W = 10.4;
export const PLAYFIELD_TOP = 6.75;
export const PLAYFIELD_BOTTOM = -6.75;
export const PADDLE_Y = -5.15;

export const FTP_MIN = 0.35;
export const FTP_MAX = 1.25;
export const PADDLE_LERP_60HZ = 0.22;

export const PADDLE_BASE_HALF_W = 1.65;
export const PADDLE_WIDE_HALF_W = 2.55;
export const PADDLE_HALF_H = 0.34;

export const BALL_RADIUS = 0.31;
export const BALL_BASE_SPEED = 11.4;
export const BALL_SMASH_SPEED_MULT = 1.32;
export const BALL_MAX_SPEED = 18.5;

export const SMASH_CADENCE_THRESHOLD = 92;
export const MAX_SHIELDS = 3;
export const RELAUNCH_DELAY_SEC = 3.0;

export type PowerupKind = 'wide' | 'multiball' | 'fireball' | 'shield';

export interface PowerupSpec {
  kind: PowerupKind;
  label: string;
  color: number;
  hex: string;
  durationSec: number;
}

export const POWERUP_SPECS: Record<PowerupKind, PowerupSpec> = {
  wide: {
    kind: 'wide',
    label: 'WIDE PADDLE!',
    color: 0x22e4ff,
    hex: '#22e4ff',
    durationSec: 14,
  },
  multiball: {
    kind: 'multiball',
    label: 'MULTI-BALL!',
    color: 0xff46c8,
    hex: '#ff46c8',
    durationSec: 0,
  },
  fireball: {
    kind: 'fireball',
    label: 'FIREBALL OVERDRIVE!',
    color: 0xff9f2e,
    hex: '#ff9f2e',
    durationSec: 9,
  },
  shield: {
    kind: 'shield',
    label: 'SHIELD BARRIER!',
    color: 0x28f09a,
    hex: '#28f09a',
    durationSec: 16,
  },
};

export const BRICK_PALETTE = {
  magenta: 0xff3b9a,
  cyan: 0x26e2ff,
  emerald: 0x24e898,
  amber: 0xff9a2e,
  violet: 0x9c5bff,
  azure: 0x3b8dff,
  gold: 0xffc83d,
} as const;

export type BrickColorKey = keyof typeof BRICK_PALETTE;
