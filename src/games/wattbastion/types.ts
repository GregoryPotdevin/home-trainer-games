export type TowerType = 'tesla' | 'cannon' | 'mortar';

export type EnemyType = 'spider' | 'trooper' | 'golem' | 'boss';

export type PowerZoneState = 'brownout' | 'low' | 'optimal' | 'tempo' | 'overcharge' | 'cooling';

export interface Waypoint {
  x: number;
  y: number;
  z: number;
}

export interface TowerPadDef {
  id: number;
  x: number;
  y: number;
  z: number;
  priority: number;
}

export interface TowerSpec {
  type: TowerType;
  label: string;
  shortLabel: string;
  cost: number;
  upgradeCosts: readonly [number, number];
  range: number;
  damage: number;
  fireRate: number; // shots per second at 100% power
  splashRadius: number;
  chainCount: number;
  slowFactor: number;
  slowDuration: number;
  accentHex: string;
  description: string;
}

export interface EnemySpec {
  type: EnemyType;
  label: string;
  baseHp: number;
  speed: number;
  reward: number;
  scoreValue: number;
  fortressDamage: number;
  armor: number; // fraction damage reduction vs physical cannon (Tesla ignores armor!)
  scale: number;
}

export interface WaveSpawnGroup {
  type: EnemyType;
  count: number;
  interval: number;
  lane: 0 | 1 | 'alternate';
  delay: number;
}

export interface WaveDefinition {
  wave: number;
  title: string;
  isBoss: boolean;
  bonusCoins: number;
  groups: WaveSpawnGroup[];
}

export interface AutoBuildChoiceState {
  active: boolean;
  remainingSec: number;
  durationSec: number;
  suggestedType: TowerType;
  actionKind: 'build' | 'upgrade';
  targetPadId: number;
  cost: number;
  cadenceDriven: boolean;
}

export interface RunSummary {
  victory: boolean;
  wavesCleared: number;
  enemiesDefeated: number;
  bossesDefeated: number;
  towersBuilt: number;
  overchargesTriggered: number;
  maxPower: number;
  avgPower: number;
  elapsedSec: number;
  score: number;
}

export interface HudSnapshot {
  wave: number;
  totalWaves: number;
  endless: boolean;
  waveProgress: number; // 0..1
  waveTitle: string;
  isBossWave: boolean;
  fortressHp: number;
  fortressMaxHp: number;
  coins: number;
  score: number;
  towersBuilt: number;
  maxPads: number;
  watts: number;
  ftp: number;
  ftpRatio: number;
  cadence: number;
  zoneState: PowerZoneState;
  gridEfficiency: number; // 0.18..1.6
  overchargeMeter: number; // 0..100
  overchargeActive: boolean;
  coilHeat: number; // 0..100
  coolingActive: boolean;
  appliedGrade: number;
  selectedPriority: TowerType | 'auto';
  effectivePriority: TowerType;
  autoChoice: AutoBuildChoiceState;
  bannerText: string | null;
  bannerTone: 'wave' | 'boss' | 'overcharge' | 'cooling' | 'victory';
  bossHpRatio: number | null;
  bossName: string | null;
  isBrownout: boolean;
  runSummary: RunSummary | null;
}

export const TOTAL_CAMPAIGN_WAVES = 15;
export const FORTRESS_MAX_HP = 20;
export const STARTING_COINS = 75;
export const CADENCE_TESLA_THRESHOLD = 88;
export const BROWNOUT_WATTS = 25;
export const AUTO_CHOICE_DURATION_SEC = 3.0;
export const WAVE_PREP_SEC = 4.2;

export const TOWER_SPECS: Record<TowerType, TowerSpec> = {
  tesla: {
    type: 'tesla',
    label: 'Tour Tesla',
    shortLabel: 'Tesla',
    cost: 55,
    upgradeCosts: [75, 115],
    range: 7.4,
    damage: 28,
    fireRate: 1.05,
    splashRadius: 0,
    chainCount: 2,
    slowFactor: 0,
    slowDuration: 0,
    accentHex: '#4be4ff',
    description: 'Arcs en chaîne perce-armure',
  },
  cannon: {
    type: 'cannon',
    label: 'Canon Laiton',
    shortLabel: 'Canon',
    cost: 45,
    upgradeCosts: [65, 100],
    range: 7.8,
    damage: 46,
    fireRate: 0.92,
    splashRadius: 1.25,
    chainCount: 0,
    slowFactor: 0,
    slowDuration: 0,
    accentHex: '#f5b342',
    description: 'Boulets lourds à fort impact',
  },
  mortar: {
    type: 'mortar',
    label: 'Mortier Cryo',
    shortLabel: 'Mortier',
    cost: 65,
    upgradeCosts: [85, 125],
    range: 9.2,
    damage: 36,
    fireRate: 0.56,
    splashRadius: 2.8,
    chainCount: 0,
    slowFactor: 0.42,
    slowDuration: 3.2,
    accentHex: '#7cc8ff',
    description: 'Zone glaciale + ralentissement',
  },
};

export const ENEMY_SPECS: Record<EnemyType, EnemySpec> = {
  spider: {
    type: 'spider',
    label: 'Araignée Mécanique',
    baseHp: 56,
    speed: 3.25,
    reward: 9,
    scoreValue: 35,
    fortressDamage: 1,
    armor: 0.05,
    scale: 1.0,
  },
  trooper: {
    type: 'trooper',
    label: 'Automate Vapeur',
    baseHp: 118,
    speed: 2.15,
    reward: 13,
    scoreValue: 60,
    fortressDamage: 1,
    armor: 0.16,
    scale: 1.0,
  },
  golem: {
    type: 'golem',
    label: 'Golem de Laiton',
    baseHp: 285,
    speed: 1.38,
    reward: 24,
    scoreValue: 130,
    fortressDamage: 2,
    armor: 0.34,
    scale: 1.0,
  },
  boss: {
    type: 'boss',
    label: 'Colosse de Siège',
    baseHp: 1180,
    speed: 0.96,
    reward: 95,
    scoreValue: 650,
    fortressDamage: 5,
    armor: 0.38,
    scale: 1.0,
  },
};

// Twin winding cobblestone roads entering from the front bridges and climbing the bastion stairs
export const LEFT_LANE_WAYPOINTS: readonly Waypoint[] = [
  { x: -14.2, y: 0.06, z: 8.6 },
  { x: -10.5, y: 0.06, z: 6.3 },
  { x: -6.0, y: 0.06, z: 7.2 },
  { x: -2.4, y: 0.06, z: 5.4 },
  { x: -5.8, y: 0.06, z: 3.1 },
  { x: -9.6, y: 0.06, z: 1.3 },
  { x: -9.2, y: 0.06, z: -2.1 },
  { x: -6.9, y: 0.08, z: -2.3 },
  { x: -5.5, y: 2.66, z: -3.2 },
];

export const RIGHT_LANE_WAYPOINTS: readonly Waypoint[] = [
  { x: 14.2, y: 0.06, z: 8.6 },
  { x: 10.5, y: 0.06, z: 6.3 },
  { x: 6.0, y: 0.06, z: 7.2 },
  { x: 2.4, y: 0.06, z: 5.4 },
  { x: 5.8, y: 0.06, z: 3.1 },
  { x: 9.6, y: 0.06, z: 1.3 },
  { x: 9.2, y: 0.06, z: -2.1 },
  { x: 6.9, y: 0.08, z: -2.3 },
  { x: 5.5, y: 2.66, z: -3.2 },
];

export const TOWER_PADS: readonly TowerPadDef[] = [
  { id: 0, x: 0.0, y: 0.0, z: 6.0, priority: 10 },
  { id: 1, x: 0.0, y: 0.0, z: 2.6, priority: 9 },
  { id: 2, x: -6.5, y: 0.0, z: 5.1, priority: 8 },
  { id: 3, x: 6.5, y: 0.0, z: 5.1, priority: 8 },
  { id: 4, x: -3.2, y: 0.0, z: 1.7, priority: 7 },
  { id: 5, x: 3.2, y: 0.0, z: 1.7, priority: 7 },
  { id: 6, x: -6.4, y: 0.0, z: 0.3, priority: 6 },
  { id: 7, x: 6.4, y: 0.0, z: 0.3, priority: 6 },
  { id: 8, x: -11.3, y: 0.0, z: 3.4, priority: 5 },
  { id: 9, x: 11.3, y: 0.0, z: 3.4, priority: 5 },
  { id: 10, x: -10.8, y: 0.0, z: -3.5, priority: 4 },
  { id: 11, x: 10.8, y: 0.0, z: -3.5, priority: 4 },
];

export const BOSS_TITLES: readonly string[] = [
  'COLOSSE DE BRONZE',
  'TITAN À VAPEUR',
  'JUGGERNAUT D’AIRAIN',
  'DREADNOUGHT CHRONO',
  'EMPEREUR MÉCANIQUE',
];

export function buildWaveDefinition(wave: number): WaveDefinition {
  const isBoss = wave % 3 === 0;
  const bonusCoins = 28 + wave * 6 + (isBoss ? 35 : 0);

  if (wave === 1) {
    return {
      wave,
      title: 'ÉCLAIREURS MÉCANIQUES',
      isBoss: false,
      bonusCoins,
      groups: [
        { type: 'spider', count: 5, interval: 1.1, lane: 'alternate', delay: 0 },
        { type: 'trooper', count: 4, interval: 1.5, lane: 'alternate', delay: 4.5 },
      ],
    };
  }
  if (wave === 2) {
    return {
      wave,
      title: 'COLONNE À VAPEUR',
      isBoss: false,
      bonusCoins,
      groups: [
        { type: 'trooper', count: 6, interval: 1.25, lane: 'alternate', delay: 0 },
        { type: 'spider', count: 6, interval: 0.78, lane: 0, delay: 4.0 },
        { type: 'spider', count: 6, interval: 0.78, lane: 1, delay: 6.0 },
      ],
    };
  }
  if (wave === 3) {
    return {
      wave,
      title: `BOSS — ${BOSS_TITLES[0]}`,
      isBoss: true,
      bonusCoins,
      groups: [
        { type: 'trooper', count: 6, interval: 1.1, lane: 'alternate', delay: 0 },
        { type: 'boss', count: 1, interval: 2.0, lane: 0, delay: 4.0 },
        { type: 'spider', count: 8, interval: 0.7, lane: 1, delay: 5.5 },
        { type: 'golem', count: 2, interval: 2.2, lane: 'alternate', delay: 8.5 },
      ],
    };
  }

  const tier = Math.floor((wave - 1) / 3);
  const spiders = Math.round(7 + wave * 1.4);
  const troopers = Math.round(5 + wave * 1.15);
  const golems = Math.max(2, Math.round(1 + wave * 0.65));
  const bossCount = isBoss ? (wave >= 12 ? 2 : 1) : 0;

  const groups: WaveSpawnGroup[] = [
    { type: 'spider', count: Math.ceil(spiders * 0.55), interval: Math.max(0.42, 0.85 - wave * 0.025), lane: 'alternate', delay: 0 },
    { type: 'trooper', count: troopers, interval: Math.max(0.55, 1.15 - wave * 0.03), lane: 'alternate', delay: 2.6 },
    { type: 'golem', count: golems, interval: Math.max(1.15, 2.0 - wave * 0.045), lane: 'alternate', delay: 5.2 },
  ];

  if (bossCount > 0) {
    groups.push({
      type: 'boss',
      count: bossCount,
      interval: 3.5,
      lane: bossCount > 1 ? 'alternate' : (wave % 2 === 0 ? 1 : 0),
      delay: 7.0,
    });
  }

  groups.push({
    type: 'spider',
    count: Math.floor(spiders * 0.45),
    interval: Math.max(0.38, 0.72 - wave * 0.02),
    lane: 'alternate',
    delay: 9.0,
  });

  const waveTitles = [
    'MARÉE D’ENGRENAGES',
    'ASSAUT CUIVRÉ',
    'PHALANGE BLINDÉE',
    'TEMPÊTE DE VAPEUR',
    'LÉGION D’HORLOGERIE',
    'SIÈGE DE LA DYNAMO',
    'ARMADA D’AIRAIN',
    'OFFENSIVE DES GOLEMS',
    'DÉFERLANTE CHRONO',
    'ASSAUT FINAL',
  ];

  const title = isBoss
    ? `BOSS — ${BOSS_TITLES[Math.min(BOSS_TITLES.length - 1, Math.floor(wave / 3) - 1)]}`
    : wave > TOTAL_CAMPAIGN_WAVES
      ? `VAGUE INFINIE ${wave}`
      : waveTitles[(wave + tier) % waveTitles.length];

  return {
    wave,
    title,
    isBoss,
    bonusCoins,
    groups,
  };
}
