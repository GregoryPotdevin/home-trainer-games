import type { GameId, GameRecord, RiderProfile } from './types';

const PROFILE_KEY = 'htg_rider_profile_v2';
const LEGACY_PROFILE_KEY = 'htg_rider_profile_v1';
const RECORDS_KEY = 'htg_game_records_v1';

export const DEFAULT_PROFILE: RiderProfile = {
  ftp: 230,
  weightKg: 75,
  smoothingSec: 1.0,
  resistanceMode: 'fixed',
  fixedGrade: 0,
  resistanceScale: 0.4,
  effortScale: 1,
  soundEnabled: true,
};

export function loadProfile(): RiderProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) {
      // Preserve FTP / weight / sound from v1, but reset resistance to gentle fixed 0%
      const legacyRaw = localStorage.getItem(LEGACY_PROFILE_KEY);
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw) as Partial<RiderProfile>;
        return {
          ...DEFAULT_PROFILE,
          ftp: clampNum(legacy.ftp, 80, 500, DEFAULT_PROFILE.ftp),
          weightKg: clampNum(legacy.weightKg, 40, 150, DEFAULT_PROFILE.weightKg),
          smoothingSec: clampNum(legacy.smoothingSec, 0.4, 3.0, DEFAULT_PROFILE.smoothingSec),
          soundEnabled: typeof legacy.soundEnabled === 'boolean' ? legacy.soundEnabled : DEFAULT_PROFILE.soundEnabled,
        };
      }
      return { ...DEFAULT_PROFILE };
    }
    const parsed = JSON.parse(raw) as Partial<RiderProfile>;
    return {
      ftp: clampNum(parsed.ftp, 80, 500, DEFAULT_PROFILE.ftp),
      weightKg: clampNum(parsed.weightKg, 40, 150, DEFAULT_PROFILE.weightKg),
      smoothingSec: clampNum(parsed.smoothingSec, 0.4, 3.0, DEFAULT_PROFILE.smoothingSec),
      resistanceMode: parsed.resistanceMode === 'dynamic' ? 'dynamic' : 'fixed',
      fixedGrade: clampNum(parsed.fixedGrade, -4, 12, DEFAULT_PROFILE.fixedGrade),
      resistanceScale: clampNum(parsed.resistanceScale, 0, 1.3, DEFAULT_PROFILE.resistanceScale),
      effortScale: clampNum(parsed.effortScale, 0.6, 1.3, DEFAULT_PROFILE.effortScale),
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : DEFAULT_PROFILE.soundEnabled,
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveProfile(profile: RiderProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota/private-mode errors
  }
}

export function loadRecords(): Partial<Record<GameId, GameRecord>> {
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<Record<GameId, GameRecord>>;
  } catch {
    return {};
  }
}

export function saveGameScore(gameId: GameId, score: number): GameRecord {
  const records = loadRecords();
  const prev = records[gameId];
  const next: GameRecord = {
    bestScore: Math.max(prev?.bestScore ?? 0, Math.round(score)),
    sessionsPlayed: (prev?.sessionsPlayed ?? 0) + 1,
    lastPlayedAt: new Date().toISOString(),
  };
  records[gameId] = next;
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch {
    // ignore
  }
  return next;
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}
