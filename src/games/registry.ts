import type { GameId, GameModule } from '../core/types';
import { aeroglideGame } from './aeroglide';
import { bouleANeigeGame } from './bouleaneige';
import { desertGame } from './desert';
import { etoileNoelGame } from './etoilenoel';
import { hypertubeGame } from './hypertube';
import { interstellaireGame } from './interstellaire';
import { pedalTrisGame } from './pedaltris';
import { relicRunGame } from './relicrun';
import { santaRushGame } from './santarush';
import { skiGame } from './ski';
import { skyCourierGame } from './skycourier';
import { starwattGame } from './starwatt';
import { synthpedalGame } from './synthpedal';
import { trouNoirGame } from './trounoir';
import { wattBastionGame } from './wattbastion';
import { wattbreakerGame } from './wattbreaker';
import { wattSurvivorsGame } from './wattsurvivors';

export const GAMES: GameModule[] = [
  trouNoirGame,
  interstellaireGame,
  desertGame,
  skiGame,
  aeroglideGame,
  wattbreakerGame,
  hypertubeGame,
  synthpedalGame,
  wattSurvivorsGame,
  starwattGame,
  relicRunGame,
  wattBastionGame,
  skyCourierGame,
  pedalTrisGame,
  etoileNoelGame,
  bouleANeigeGame,
  santaRushGame,
];

export function getGameById(id: GameId): GameModule | undefined {
  return GAMES.find((g) => g.meta.id === id);
}
