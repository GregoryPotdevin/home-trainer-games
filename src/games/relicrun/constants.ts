export interface TerrainZone {
  name: string;
  lengthMeters: number;
  gradePercent: number;
  skyTint: number;
  fogColor: number;
  sunIntensity: number;
  hasStairs: boolean;
}

export const TERRAIN_ZONES: TerrainZone[] = [
  {
    name: 'Viaduc de la Jungle',
    lengthMeters: 150,
    gradePercent: 2,
    skyTint: 0x7fd4e6,
    fogColor: 0x8fc9b8,
    sunIntensity: 2.35,
    hasStairs: false,
  },
  {
    name: 'Escaliers du Temple',
    lengthMeters: 140,
    gradePercent: 7,
    skyTint: 0x8fd8d6,
    fogColor: 0x9ac8ad,
    sunIntensity: 2.55,
    hasStairs: true,
  },
  {
    name: 'Descente des Cascades',
    lengthMeters: 130,
    gradePercent: -2,
    skyTint: 0x72d4ea,
    fogColor: 0x82c7c2,
    sunIntensity: 2.25,
    hasStairs: false,
  },
  {
    name: 'Allée des Sentinelles',
    lengthMeters: 150,
    gradePercent: 4,
    skyTint: 0x93d4c2,
    fogColor: 0x9ac5a6,
    sunIntensity: 2.45,
    hasStairs: false,
  },
  {
    name: 'Sanctuaire du Soleil',
    lengthMeters: 140,
    gradePercent: 8,
    skyTint: 0xb0dbbe,
    fogColor: 0xb5cf9d,
    sunIntensity: 2.7,
    hasStairs: true,
  },
];

// World & bridge dimensions
export const BRIDGE_WIDTH = 5.4;
export const SEGMENT_LENGTH = 10.0;
export const SEGMENT_COUNT = 16; // covers z from +30 to -130
export const RECYCLE_Z_BEHIND = 26;
export const SPAWN_Z_AHEAD = -124;

// Explorer movement & action thresholds
export const MIN_RUN_SPEED = 9.5;
export const CRUISE_RUN_SPEED = 16.2;
export const MAX_RUN_SPEED = 23.0;

export const JUMP_FTP_THRESHOLD = 1.12;
export const JUMP_SURGE_WATTS = 48; // sharp +48W surge over ~0.6s triggers Sprint Jump
export const JUMP_VELOCITY = 11.4;
export const JUMP_GRAVITY = 23.8;
export const JUMP_COOLDOWN_SEC = 0.55;

export const SLIDE_ENTER_FTP = 0.62;
export const SLIDE_EXIT_FTP = 0.70;
export const SLIDE_MIN_HOLD_SEC = 0.48;

// Boulder pursuit tuning
export const BOULDER_START_DIST = 12.0;
export const BOULDER_MAX_DIST = 24.0;
export const BOULDER_RADIUS = 2.38;
export const ADRENALINE_RECOVERY_SEC = 2.5;
export const MAX_BOULDER_HITS = 3;

// Obstacles & coins
export type ObstacleKind = 'chasm' | 'spikes' | 'barricade' | 'lintel';

export const OBSTACLE_FIRST_Z = -48;
export const OBSTACLE_MIN_GAP = 36;
export const OBSTACLE_MAX_GAP = 48;
export const OBSTACLE_TELEGRAPH_DIST = 36;

export const MAX_COMBO = 12;

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Map current terrain distance to active zone and smooth grade */
export function getZoneForDistance(distanceMeters: number): {
  zone: TerrainZone;
  zoneIndex: number;
  localProgress: number;
  grade: number;
} {
  const totalCycle = TERRAIN_ZONES.reduce((acc, z) => acc + z.lengthMeters, 0);
  let d = ((distanceMeters % totalCycle) + totalCycle) % totalCycle;
  for (let i = 0; i < TERRAIN_ZONES.length; i++) {
    const zone = TERRAIN_ZONES[i];
    if (d < zone.lengthMeters) {
      const nextZone = TERRAIN_ZONES[(i + 1) % TERRAIN_ZONES.length];
      const localProgress = d / zone.lengthMeters;
      // Smoothly blend grade in the final 15% of each zone
      const blendT = smoothstep(0.85, 1.0, localProgress);
      const grade = lerp(zone.gradePercent, nextZone.gradePercent, blendT);
      return { zone, zoneIndex: i, localProgress, grade };
    }
    d -= zone.lengthMeters;
  }
  return {
    zone: TERRAIN_ZONES[0],
    zoneIndex: 0,
    localProgress: 0,
    grade: TERRAIN_ZONES[0].gradePercent,
  };
}
