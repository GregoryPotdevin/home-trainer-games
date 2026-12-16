import type { GameId, GameModule } from '../core/types';
import { aeroglideGame } from './aeroglide';
import { hypertubeGame } from './hypertube';
import { starwattGame } from './starwatt';
import { synthpedalGame } from './synthpedal';
import { wattbreakerGame } from './wattbreaker';
import { wattSurvivorsGame } from './wattsurvivors';

export const GAMES: GameModule[] = [
  aeroglideGame,
  wattbreakerGame,
  hypertubeGame,
  synthpedalGame,
  wattSurvivorsGame,
  starwattGame,
];

export function getGameById(id: GameId): GameModule | undefined {
  return GAMES.find((g) => g.meta.id === id);
}
