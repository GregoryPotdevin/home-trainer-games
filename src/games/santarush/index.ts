import type { GameModule } from '../../core/types';
import { mountSantaRush } from './engine';

export const santaRushGame: GameModule = {
  meta: {
    id: 'santarush',
    title: 'Santa Rush 3D',
    subtitle: 'Le Père Noël poursuivi par une horde d’enfants',
    classicInspiration: 'Zombie Escape (MyWhoosh) × Noël',
    description:
      "Tu es le Père Noël sur son tricycle, la hotte pleine… et toute l'école du village te court après ! Tiens la cadence en Rush Zone pour garder la horde à distance, accélère pour faire pleuvoir les cadeaux (et faire hurler de joie les enfants), puis souffle dans les Zones Sûres où les lutins remplissent la hotte.",
    previewImage: './previews/santarush.jpg',
    workoutType: 'Intervalles Rush / Récup (Z3–Z5)',
    accentColor: '#e53935',
    controlsSummary: {
      power: 'Garde la horde derrière toi ; au-dessus de la cible, les cadeaux tombent de la hotte',
      cadence: 'Accélère au-dessus de la cible pour faire pleuvoir les cadeaux !',
      resistance: 'Pente +1,8 % à +4 % par vague, +0,8 % en Sprint Sucre d’Orge',
    },
  },
  mount: mountSantaRush,
};
