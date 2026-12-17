import type { GameId, GameModule } from '../core/types';
import { aeroglideGame } from './aeroglide';
import { bouleANeigeGame } from './bouleaneige';
import { etoileNoelGame } from './etoilenoel';
import { hypertubeGame } from './hypertube';
import { santaRushGame } from './santarush';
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
  etoileNoelGame,
  bouleANeigeGame,
  santaRushGame,
];

export function getGameById(id: GameId): GameModule | undefined {
  return GAMES.find((g) => g.meta.id === id);
}
