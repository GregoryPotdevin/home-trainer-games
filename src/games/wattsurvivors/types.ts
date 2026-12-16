export type UpgradeId =
  | 'lightning_orbs'
  | 'spirit_blades'
  | 'chain_lightning'
  | 'frost_aura'
  | 'arcane_bolts'
  | 'aegis_magnet';

export interface UpgradeDefinition {
  id: UpgradeId;
  name: string;
  shortName: string;
  description: string;
  accentColor: string;
  iconSvg: string;
  maxLevel: number;
}

export type UpgradeLevels = Record<UpgradeId, number>;

export type EnemyKind = 'imp' | 'wraith' | 'golem' | 'boss';

export interface UpgradeChoiceState {
  left: UpgradeDefinition;
  right: UpgradeDefinition;
  leftProgress: number; // 0..1
  rightProgress: number; // 0..1
  timeRemainingSec: number;
  totalDurationSec: number;
  recommendedSide: 'left' | 'right';
}

export interface RunSummary {
  survivalTimeSec: number;
  kills: number;
  level: number;
  wave: number;
  bossesSlain: number;
  score: number;
  avgWatts: number;
  dodges: number;
  novasTriggered: number;
  restartCountdownSec: number;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  shieldRegenActive: boolean;
  powerWatts: number;
  ftpRatio: number;
  zone: 1 | 2 | 3 | 4 | 5 | 6;
  cadenceRpm: number;
  isAgileDodge: boolean;
  sprintCharge: number; // 0..1
  novaReady: boolean;
  novaFlash: number; // 0..1
  survivalTimeSec: number;
  wave: number;
  bossProgress: number; // 0..1 progress to next boss
  bossActive: boolean;
  bossName: string;
  bossHpRatio: number;
  appliedGrade: number;
  kills: number;
  level: number;
  score: number;
  xpRatio: number; // 0..1
  upgrades: UpgradeLevels;
  upgradeChoice: UpgradeChoiceState | null;
  runSummary: RunSummary | null;
  hazardWarning: boolean;
}

export const ARENA_RADIUS = 16.4;
export const HERO_MAX_PLAY_RADIUS = 12.6;
export const BOSS_INTERVAL_SEC = 90;
export const UPGRADE_CHOICE_DURATION_SEC = 4.0;
export const UPGRADE_FTP_SPLIT = 0.8;
export const RESTART_COUNTDOWN_SEC = 6.0;

export const UPGRADE_DEFS: Record<UpgradeId, UpgradeDefinition> = {
  lightning_orbs: {
    id: 'lightning_orbs',
    name: 'Orbes Foudroyantes',
    shortName: 'Orbes',
    description: '+1 orbe électrique orbitale & vitesse de rotation accrue',
    accentColor: '#7c6cff',
    maxLevel: 6,
    iconSvg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5" fill="currentColor" fill-opacity="0.3"/><circle cx="12" cy="12" r="9" stroke-dasharray="4 3"/><path d="M13 4l-2 5h3l-2 5" stroke="#e0f2fe" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  },
  spirit_blades: {
    id: 'spirit_blades',
    name: 'Lames Spirituelles',
    shortName: 'Lames',
    description: '+1 lame radiale lumineuse & balayage tranchant accéléré',
    accentColor: '#38e8ff',
    maxLevel: 6,
    iconSvg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4.5L19.5 9.5L9 20H4V15L14.5 4.5Z" fill="currentColor" fill-opacity="0.25"/><path d="M12 7l5 5"/><path d="M5 19l-1.5 1.5"/></svg>`,
  },
  chain_lightning: {
    id: 'chain_lightning',
    name: 'Éclair en Chaîne',
    shortName: 'Chaîne',
    description: '+2 arcs électriques sautant entre ennemis & +30% dégâts foudre',
    accentColor: '#60a5fa',
    maxLevel: 6,
    iconSvg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2" fill="currentColor" fill-opacity="0.28"/></svg>`,
  },
  frost_aura: {
    id: 'frost_aura',
    name: 'Anneau de Givre',
    shortName: 'Givre',
    description: 'Onde glaciale périodique qui gèle et ralentit les ennemis proches',
    accentColor: '#22d3ee',
    maxLevel: 5,
    iconSvg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2v20M4.93 7l14.14 10M19.07 7L4.93 17"/><circle cx="12" cy="12" r="3" fill="currentColor" fill-opacity="0.3"/></svg>`,
  },
  arcane_bolts: {
    id: 'arcane_bolts',
    name: 'Salve Arcanique',
    shortName: 'Salve',
    description: '+2 projectiles arcaniques à tête chercheuse sur les plus proches',
    accentColor: '#fbbf24',
    maxLevel: 6,
    iconSvg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.6 6.4L21 12l-6.4 2.6L12 21l-2.6-6.4L3 12l6.4-2.6L12 3z" fill="currentColor" fill-opacity="0.28"/></svg>`,
  },
  aegis_magnet: {
    id: 'aegis_magnet',
    name: 'Égide & Aimant',
    shortName: 'Égide',
    description: '+25 PV immédiat, régénération continue, aimant XP & Nova +30%',
    accentColor: '#f59e0b',
    maxLevel: 5,
    iconSvg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z" fill="currentColor" fill-opacity="0.25"/><path d="M12 8v8M8 12h8"/></svg>`,
  },
};

export const ALL_UPGRADE_IDS: UpgradeId[] = [
  'lightning_orbs',
  'spirit_blades',
  'chain_lightning',
  'frost_aura',
  'arcane_bolts',
  'aegis_magnet',
];
