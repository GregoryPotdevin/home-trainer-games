export const BOARD_COLS = 10;
export const BOARD_ROWS = 20;
export const CELL_SIZE = 1.0;

export type TetrominoType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

export const TETROMINO_TYPES: readonly TetrominoType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'] as const;

export interface CellOffset {
  readonly x: number;
  readonly y: number;
}

export interface CrystalColorSpec {
  readonly hex: number;
  readonly css: string;
  readonly rimCss: string;
  readonly coreHex: number;
  readonly glowCss: string;
}

/**
 * Stained-glass jewel palette tuned to match the translucent glowing crystal cubes
 * of PedalTris (sapphire, ice-cyan, amber, gold, emerald, amethyst, rose-magenta).
 */
export const CRYSTAL_PALETTE: Record<TetrominoType, CrystalColorSpec> = {
  I: {
    hex: 0x38e8ff,
    coreHex: 0x0e7490,
    css: '#38e8ff',
    rimCss: '#cffafe',
    glowCss: 'rgba(56, 232, 255, 0.55)',
  },
  J: {
    hex: 0x4f8eff,
    coreHex: 0x1d4ed8,
    css: '#4f8eff',
    rimCss: '#bfdbfe',
    glowCss: 'rgba(79, 142, 255, 0.55)',
  },
  L: {
    hex: 0xffa62b,
    coreHex: 0xb45309,
    css: '#ffa62b',
    rimCss: '#fde68a',
    glowCss: 'rgba(255, 166, 43, 0.55)',
  },
  O: {
    hex: 0xffd84d,
    coreHex: 0xa16207,
    css: '#ffd84d',
    rimCss: '#fef9c3',
    glowCss: 'rgba(255, 216, 77, 0.55)',
  },
  S: {
    hex: 0x2dd4a0,
    coreHex: 0x047857,
    css: '#2dd4a0',
    rimCss: '#a7f3d0',
    glowCss: 'rgba(45, 212, 160, 0.55)',
  },
  T: {
    hex: 0xb36bff,
    coreHex: 0x6b21a8,
    css: '#b36bff',
    rimCss: '#e9d5ff',
    glowCss: 'rgba(179, 107, 255, 0.55)',
  },
  Z: {
    hex: 0xf462b6,
    coreHex: 0xbe185d,
    css: '#f462b6',
    rimCss: '#fbcfe8',
    glowCss: 'rgba(244, 98, 182, 0.55)',
  },
};

/**
 * SRS tetromino rotation states in board coordinates where +x is right and +y is up.
 * Each state lists the 4 occupied cells relative to the piece's (col, row) origin.
 */
export const TETROMINO_SHAPES: Record<TetrominoType, readonly (readonly CellOffset[])[]> = {
  I: [
    [
      { x: 0, y: 2 },
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
    ],
    [
      { x: 2, y: 3 },
      { x: 2, y: 2 },
      { x: 2, y: 1 },
      { x: 2, y: 0 },
    ],
    [
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 3, y: 1 },
    ],
    [
      { x: 1, y: 3 },
      { x: 1, y: 2 },
      { x: 1, y: 1 },
      { x: 1, y: 0 },
    ],
  ],
  O: [
    [
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ],
    [
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ],
    [
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ],
    [
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ],
  ],
  T: [
    [
      { x: 1, y: 2 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ],
    [
      { x: 1, y: 2 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 1, y: 0 },
    ],
    [
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 1, y: 0 },
    ],
    [
      { x: 1, y: 2 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 1, y: 0 },
    ],
  ],
  S: [
    [
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ],
    [
      { x: 1, y: 2 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 2, y: 0 },
    ],
    [
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ],
    [
      { x: 0, y: 2 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 1, y: 0 },
    ],
  ],
  Z: [
    [
      { x: 0, y: 2 },
      { x: 1, y: 2 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ],
    [
      { x: 2, y: 2 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 1, y: 0 },
    ],
    [
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ],
    [
      { x: 1, y: 2 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 0, y: 0 },
    ],
  ],
  J: [
    [
      { x: 0, y: 2 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ],
    [
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 1, y: 1 },
      { x: 1, y: 0 },
    ],
    [
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 2, y: 0 },
    ],
    [
      { x: 1, y: 2 },
      { x: 1, y: 1 },
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ],
  ],
  L: [
    [
      { x: 2, y: 2 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ],
    [
      { x: 1, y: 2 },
      { x: 1, y: 1 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ],
    [
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 0, y: 0 },
    ],
    [
      { x: 0, y: 2 },
      { x: 1, y: 2 },
      { x: 1, y: 1 },
      { x: 1, y: 0 },
    ],
  ],
};

/** Compact SRS wall-kick offsets for clockwise rotations (fromRot -> (fromRot+1)%4) */
export const JLSTZ_KICKS_CW: readonly (readonly CellOffset[])[] = [
  [
    { x: 0, y: 0 },
    { x: -1, y: 0 },
    { x: -1, y: 1 },
    { x: 0, y: -2 },
    { x: -1, y: -2 },
  ],
  [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: -1 },
    { x: 0, y: 2 },
    { x: 1, y: 2 },
  ],
  [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: -2 },
    { x: 1, y: -2 },
  ],
  [
    { x: 0, y: 0 },
    { x: -1, y: 0 },
    { x: -1, y: -1 },
    { x: 0, y: 2 },
    { x: -1, y: 2 },
  ],
];

export const I_KICKS_CW: readonly (readonly CellOffset[])[] = [
  [
    { x: 0, y: 0 },
    { x: -2, y: 0 },
    { x: 1, y: 0 },
    { x: -2, y: -1 },
    { x: 1, y: 2 },
  ],
  [
    { x: 0, y: 0 },
    { x: -1, y: 0 },
    { x: 2, y: 0 },
    { x: -1, y: 2 },
    { x: 2, y: -1 },
  ],
  [
    { x: 0, y: 0 },
    { x: 2, y: 0 },
    { x: -1, y: 0 },
    { x: 2, y: 1 },
    { x: -1, y: -2 },
  ],
  [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: -2, y: 0 },
    { x: 1, y: -2 },
    { x: -2, y: 1 },
  ],
];

/** Zone 2-3 endurance flow power window (fraction of FTP) */
export const FLOW_FTP_MIN = 0.55;
export const FLOW_FTP_MAX = 0.88;
export const MAX_FLOW_MULTIPLIER = 8;

/** Seconds of steady Zone 2-3 pedaling to advance one flow multiplier tier */
export const FLOW_CHARGE_RATE = 0.125; // ~8s per multiplier tier
export const FLOW_DECAY_RATE = 0.045; // gentle, forgiving decay outside window

/** Cadence thresholds for smart slots A / B / C */
export const CADENCE_SLOT_A_MAX = 80;
export const CADENCE_SLOT_B_MAX = 92;
export const CADENCE_HYSTERESIS = 2.0;

/** Quick wattage pulse (above baseline EMA) that triggers a hard drop */
export const SURGE_WATT_DELTA = 35;
export const SURGE_COOLDOWN_SEC = 0.72;

export const LINE_CLEAR_SCORES = [0, 100, 300, 500, 800] as const;

export const CLEAR_ANIMATION_SEC = 0.42;
export const COSMIC_RESET_ANIM_SEC = 0.78;
export const LOCK_DELAY_SEC = 0.58;

export type SmartSlotIndex = 0 | 1 | 2;
export const SMART_SLOT_LABELS = ['A', 'B', 'C'] as const;
