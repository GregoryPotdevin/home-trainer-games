export const TRENCH_WIDTH = 22;
export const TRENCH_HEIGHT = 12;
export const TRENCH_SEGMENT_LENGTH = 36;
export const TRENCH_SEGMENT_COUNT = 8;
export const TRENCH_TOTAL_LENGTH = TRENCH_SEGMENT_LENGTH * TRENCH_SEGMENT_COUNT;

/** Playable vertical altitude range inside the orbital trench */
export const SHIP_MIN_Y = 1.65;
export const SHIP_MAX_Y = 8.45;
export const SHIP_Z = 2.0;

/** Cycling control tuning */
export const ALTITUDE_FTP_MIN = 0.35; // <= 35% FTP => lowest trench altitude (dive under girders)
export const ALTITUDE_FTP_MAX = 1.25; // >= 125% FTP => highest trench altitude (climb over barriers)

export const LOCK_CADENCE_MIN_RPM = 78; // >= 78 RPM enables target lock-on & plasma cannon fire
export const LOCK_CADENCE_OPT_MIN = 80; // Optimal lock-on sweet spot start
export const LOCK_CADENCE_OPT_MAX = 98; // Optimal lock-on sweet spot end

export const SPRINT_FTP_TRIGGER = 1.15; // >= 115% FTP or telemetry.isSurging triggers Sprint Missile Salvo
export const MISSILE_CHARGE_RATE_BASE = 0.085; // Passive charge/sec
export const MISSILE_CHARGE_LOCK_BONUS = 0.065; // Extra charge/sec while in optimal cadence band
export const BARREL_ROLL_DURATION = 0.85; // Seconds of invulnerable 360° roll + laser deflection

/** Gameplay pacing */
export const BOSS_INTERVAL_SEC = 45;
export const MAX_LOCK_TARGETS = 4;
export const SHIELD_RECHARGE_DELAY = 2.2; // Seconds without hit before watts recharge shield

/** Visual palette matching starwatt.jpg */
export const PALETTE = {
  bgDeep: 0x050e1a,
  fogColor: 0x071726,
  hullDark: 0x26313f,
  hullMid: 0x3b495c,
  hullLight: 0x62748b,
  amberGlow: 0xffb347,
  amberHot: 0xff8c1a,
  cyanBright: 0x38e8ff,
  cyanCore: 0x8ef7ff,
  cyanDeep: 0x0ea5e9,
  shipWhite: 0xe6eff8,
  shipTrim: 0x22d3ee,
  enemySteel: 0x334155,
  enemyCoreRed: 0xff4d2e,
  enemyCoreOrange: 0xff9f1c,
  laserRed: 0xff3b30,
  laserCyan: 0x4df5ff,
  missileGold: 0xffd166,
} as const;
