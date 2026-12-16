import type { GameId, GameModule } from '../core/types';
import { aeroglideGame } from './aeroglide';
import { hypertubeGame } from './hypertube';
import { wattbreakerGame } from './wattbreaker';

export const GAMES: GameModule[] = [
  aeroglideGame,
  wattbreakerGame,
  hypertubeGame,
];

export function getGameById(id: GameId): GameModule | undefined {
  return GAMES.find((g) => g.meta.id === id);
}
