import type { EffortPhase, EffortRequest } from './effort';

export type { EffortPhase, EffortRequest };

export type GameId =
  | 'aeroglide'
  | 'wattbreaker'
  | 'hypertube'
  | 'synthpedal'
  | 'wattsurvivors'
  | 'starwatt'
  | 'etoilenoel'
  | 'bouleaneige'
  | 'santarush'
  | 'relicrun'
  | 'wattbastion'
  | 'skycourier'
  | 'pedaltris'
  | 'interstellaire'
  | 'desert'
  | 'trounoir'
  | 'ski';

export type ResistanceMode = 'fixed' | 'dynamic';

export interface RiderProfile {
  /** Functional Threshold Power in Watts (used to normalize difficulty across riders) */
  ftp: number;
  /** Rider + bike weight in kg */
  weightKg: number;
  /** Power smoothing window in seconds (0.8 = ultra reactive, 2.0 = balanced, 3.0 = smooth) */
  smoothingSec: number;
  /** Fixed base resistance mode vs dynamic game hills */
  resistanceMode: ResistanceMode;
  /** Fixed road grade (%) used in 'fixed' mode (and baseline in 'dynamic' mode) */
  fixedGrade: number;
  /** Multiplier for dynamic game resistance / grade feedback (0 = off, 0.5 = 50%, 1.0 = 100%) */
  resistanceScale: number;
  /** Dosage personnel des efforts imposés par les grands jeux (1 = 100 %) */
  effortScale: number;
  /** Master sound toggle */
  soundEnabled: boolean;
}

export interface TelemetrySnapshot {
  /** Raw instantaneous power in Watts */
  rawPower: number;
  /** User-smoothed power in Watts */
  power: number;
  /** Fast 0.8s smoothed power in Watts (ideal for real-time game controls) */
  fastPower: number;
  /** Instantaneous cadence in RPM */
  cadence: number;
  /** Speed in km/h */
  speedKmh: number;
  /** Optional heart rate in bpm if broadcast */
  heartRate: number | null;
  /** Ratio of fastPower / FTP (e.g. 0.85 = 85% FTP) */
  ftpRatio: number;
  /** Power training zone 1..6 */
  zone: 1 | 2 | 3 | 4 | 5 | 6;
  /** True during short sprint / surge efforts */
  isSurging: boolean;
  /** Current simulated road grade (%) sent to trainer */
  appliedGrade: number;
  /** État du pilotage de la résistance (voir core/effort.ts) */
  effortPhase: EffortPhase;
  /** Watts imposés en mode ERG, null sinon */
  ergWatts: number | null;
  /** Active telemetry source */
  source: 'bluetooth' | 'simulator';
  /** Connected BLE device name */
  deviceName: string | null;
  /** True when actively pedaling */
  isPedaling: boolean;
  /** Timestamp of latest sample */
  timestamp: number;
}

export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface SoundEngine {
  isEnabled: () => boolean;
  setEnabled: (enabled: boolean) => void;
  unlock: () => void;
  playRing: (combo?: number) => void;
  playBrickHit: (combo?: number, hard?: boolean) => void;
  playPaddleBounce: (smash?: boolean) => void;
  playBoost: () => void;
  playImpact: () => void;
  playCountdown: (go?: boolean) => void;
  playLevelUp: () => void;
  playPowerup: () => void;
}

export interface GameBridge {
  getTelemetry: () => TelemetrySnapshot;
  getProfile: () => RiderProfile;
  setGrade: (gradePercent: number, windMps?: number) => void;
  /** Effort voulu par le jeu. Le socle gère le départ, l'arrêt et les cadences trop basses. */
  setEffort: (request: EffortRequest) => void;
  audio: SoundEngine;
  reportScore: (score: number, stats?: Record<string, number | string>) => void;
  exitToHub: () => void;
  isPaused: () => boolean;
}

export interface MountedGame {
  dispose: () => void;
  restart?: () => void;
}

export interface GameMeta {
  id: GameId;
  title: string;
  subtitle: string;
  classicInspiration: string;
  description: string;
  previewImage: string;
  workoutType: string;
  accentColor: string;
  controlsSummary: {
    power: string;
    cadence: string;
    resistance: string;
  };
}

export interface GameModule {
  meta: GameMeta;
  mount: (container: HTMLElement, bridge: GameBridge) => MountedGame;
}

export interface GameRecord {
  bestScore: number;
  sessionsPlayed: number;
  lastPlayedAt: string;
}
