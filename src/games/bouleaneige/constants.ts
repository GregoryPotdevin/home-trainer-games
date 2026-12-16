export const GLOBE_RADIUS = 5.0;
export const GLOBE_CENTER_Y = 4.35;
export const COLLAR_TOP_Y = 1.24;
export const BASE_TOP_Y = 0.72;
export const TABLE_Y = -2.25;

export const TOTAL_STRUCTURES = 30;
export const STRUCTURES_PER_LEVEL = 3;

export type CameraViewMode = 'global' | 'village';

export type MilestoneCategory =
  | 'tree'
  | 'gifts'
  | 'chalet'
  | 'lamps'
  | 'pines'
  | 'rink'
  | 'skaters'
  | 'viaduct'
  | 'track'
  | 'train'
  | 'stall'
  | 'snowman'
  | 'garland'
  | 'props'
  | 'stairs'
  | 'bridge'
  | 'bandstand'
  | 'sleigh'
  | 'chapel'
  | 'halo';

export interface VillageMilestone {
  readonly id: string;
  readonly name: string;
  readonly category: MilestoneCategory;
  readonly focusX: number;
  readonly focusY: number;
  readonly focusZ: number;
}

/**
 * 30 handcrafted Christmas village structures unlocked progressively across Cozy Levels 1–10.
 * Positions are in world coordinates inside the snow globe (center X=0, Z=0, floor Y ~1.8–2.5).
 */
export const VILLAGE_MILESTONES: readonly VillageMilestone[] = [
  { id: 'tree', name: 'Grand Sapin de Noël', category: 'tree', focusX: 0, focusY: 3.1, focusZ: -0.15 },
  { id: 'gifts', name: 'Cadeaux au Pied du Sapin', category: 'gifts', focusX: 0.2, focusY: 2.35, focusZ: 0.3 },
  { id: 'chalet1', name: 'Chalet du Boulanger', category: 'chalet', focusX: -1.45, focusY: 2.85, focusZ: -1.95 },
  { id: 'lamps', name: 'Réverbères de la Place', category: 'lamps', focusX: 0, focusY: 2.5, focusZ: 0.8 },
  { id: 'pinesNorth', name: 'Sapins Enneigés du Nord', category: 'pines', focusX: -0.2, focusY: 2.7, focusZ: -2.8 },
  { id: 'chalet2', name: 'Chalet de l’Horloger', category: 'chalet', focusX: 1.55, focusY: 2.8, focusZ: -1.8 },
  { id: 'rink', name: 'Patinoire Gelée', category: 'rink', focusX: 1.1, focusY: 2.1, focusZ: 1.35 },
  { id: 'skaters', name: 'Patineurs sur Glace', category: 'skaters', focusX: 1.1, focusY: 2.35, focusZ: 1.35 },
  { id: 'chalet3', name: 'Chalet aux Lanternes', category: 'chalet', focusX: -2.6, focusY: 2.65, focusZ: -0.55 },
  { id: 'viaduct', name: 'Viaduc en Pierre', category: 'viaduct', focusX: 1.4, focusY: 1.85, focusZ: 3.05 },
  { id: 'track', name: 'Voie Ferrée de Noël', category: 'track', focusX: 2.0, focusY: 2.15, focusZ: 2.3 },
  { id: 'train', name: 'Petit Train de Noël', category: 'train', focusX: 2.4, focusY: 2.45, focusZ: 1.9 },
  { id: 'chalet4', name: 'Chalet du Luthier', category: 'chalet', focusX: 2.55, focusY: 2.65, focusZ: -0.3 },
  { id: 'stall1', name: 'Étal du Marché de Noël', category: 'stall', focusX: -1.35, focusY: 2.35, focusZ: 0.85 },
  { id: 'snowman1', name: 'Bonhomme de Neige Joyeux', category: 'snowman', focusX: -0.65, focusY: 2.3, focusZ: 1.85 },
  { id: 'chalet5', name: 'Chalet de la Forêt', category: 'chalet', focusX: -1.85, focusY: 2.45, focusZ: 1.95 },
  { id: 'garlandEast', name: 'Guirlandes Féeriques Est', category: 'garland', focusX: 1.3, focusY: 3.2, focusZ: -0.8 },
  { id: 'pinesWest', name: 'Bosquet de Sapins Blancs', category: 'pines', focusX: -2.9, focusY: 2.55, focusZ: 1.15 },
  { id: 'chalet6', name: 'Chalet du Pain d’Épices', category: 'chalet', focusX: -0.05, focusY: 2.9, focusZ: -2.45 },
  { id: 'stall2', name: 'Étal de Vin Chaud', category: 'stall', focusX: 1.75, focusY: 2.35, focusZ: -0.95 },
  { id: 'props', name: 'Bancs et Barrières de Bois', category: 'props', focusX: -0.7, focusY: 2.25, focusZ: 1.2 },
  { id: 'stairs', name: 'Escalier de Pierre', category: 'stairs', focusX: -1.25, focusY: 2.35, focusZ: -0.95 },
  { id: 'garlandWest', name: 'Guirlandes Féeriques Ouest', category: 'garland', focusX: -1.4, focusY: 3.2, focusZ: -0.7 },
  { id: 'snowman2', name: 'Famille de Bonshommes', category: 'snowman', focusX: 0.15, focusY: 2.2, focusZ: 2.35 },
  { id: 'bridge', name: 'Pont de Bois Enneigé', category: 'bridge', focusX: -0.75, focusY: 2.15, focusZ: 2.65 },
  { id: 'bandstand', name: 'Kiosque à Musique', category: 'bandstand', focusX: 2.65, focusY: 2.55, focusZ: 0.95 },
  { id: 'sleigh', name: 'Traîneau et Sapins d’Or', category: 'sleigh', focusX: 0.55, focusY: 2.25, focusZ: -1.1 },
  { id: 'chapel', name: 'Clocher de la Chapelle', category: 'chapel', focusX: -2.5, focusY: 3.1, focusZ: -1.9 },
  { id: 'garlandCanopy', name: 'Grande Guirlande du Village', category: 'garland', focusX: 0, focusY: 4.1, focusZ: -0.2 },
  { id: 'halo', name: 'Étoile Polaire du Dôme', category: 'halo', focusX: 0, focusY: 5.55, focusZ: -0.15 },
];

export const COZY_PALETTE = {
  goldLight: 0xffe4a8,
  goldMid: 0xd9a853,
  brassDark: 0x7c5722,
  walnutDark: 0x3b2214,
  walnutMid: 0x56321d,
  snowWhite: 0xf4f7fc,
  snowShadow: 0xcbd9ec,
  pineDark: 0x1e442c,
  pineMid: 0x2b5c3a,
  warmWindow: 0xffbf5e,
  crimson: 0xb92b27,
  iceBlue: 0xaad9f5,
  parlorAmber: 0xff9d47,
  parlorBlue: 0x6b90c8,
} as const;

/**
 * Deterministic snow terrain height inside the globe for any (x, z) point.
 * Creates a cozy terraced Alpine village: elevated crescent in the back,
 * flat central town square, slightly recessed skating rink on the front-right,
 * and gentle slope down to the viaduct ledge in front.
 */
export function getTerrainHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);

  // Base floor height
  let y = 2.04;

  // Back crescent hillside elevation (for the chalets)
  const backRamp = Math.max(0, Math.min(1, (-z - 0.35) / 2.35));
  y += backRamp * backRamp * 0.46;

  // Gentle side hills on the far left and far right back
  const outerRing = Math.max(0, Math.min(1, (r - 1.55) / 2.2));
  const backBias = Math.max(0, Math.min(1, (-z + 1.6) / 3.2));
  y += outerRing * backBias * 0.24;

  // Front-right lower ledge under the stone viaduct (z > 1.75, x > -0.8)
  const frontSlope = Math.max(0, Math.min(1, (z - 1.65) / 2.15));
  const viaductArc = Math.max(0, Math.min(1, (x + 1.2) / 2.6));
  y -= frontSlope * frontSlope * (0.28 + 0.34 * viaductArc);

  // Soft organic snowdrifts
  y += Math.sin(x * 1.15 + 0.4) * Math.cos(z * 1.05 - 0.3) * 0.055;

  // Flatten central town square nicely around (0, -0.15)
  const plazaDist = Math.hypot(x, z + 0.15);
  if (plazaDist < 1.55) {
    const t = Math.max(0, Math.min(1, (1.55 - plazaDist) / 0.65));
    const smooth = t * t * (3 - 2 * t);
    y = y * (1 - smooth) + 2.08 * smooth;
  }

  // Flatten skating rink oval around (1.1, 1.35)
  const rinkDx = (x - 1.1) / 1.02;
  const rinkDz = (z - 1.35) / 0.72;
  const rinkDist = Math.hypot(rinkDx, rinkDz);
  if (rinkDist < 1.2) {
    const t = Math.max(0, Math.min(1, (1.2 - rinkDist) / 0.4));
    const smooth = t * t * (3 - 2 * t);
    y = y * (1 - smooth) + 1.98 * smooth;
  }

  // Taper outer edge gently down toward the glass perimeter collar
  if (r > 3.75) {
    const edgeT = Math.min(1, (r - 3.75) / 0.9);
    y -= edgeT * edgeT * 0.68;
  }

  return y;
}
