import type { GameModule } from '../../core/types';
import { mountTrouNoir } from './engine';

export const trouNoirGame: GameModule = {
  meta: {
    id: 'trounoir',
    title: 'Trou noir',
    subtitle: 'Un caillou, une voiture, une ville, une galaxie',
    classicInspiration: 'Jeu à progression infinie',
    description:
      'Vous héritez d’un trou noir d’un gramme. Vos watts nourrissent sa gravité : il avale le jardin, la rue, la ville, puis tout le reste, jusqu’au Big Bang. La progression est conservée d’une séance à l’autre.',
    previewImage: './previews/trounoir.jpg',
    workoutType: 'Endurance et relances courtes (Z2 à Z4)',
    accentColor: '#ff8a3c',
    controlsSummary: {
      power: 'Vos watts nourrissent la gravité ; il attire tout seul ce qui passe à portée',
      cadence: 'Cadence régulière = bonus ; cadence libre quand le disque s’emballe',
      resistance: 'Puissance imposée en douceur, plus forte sur les gros morceaux, toujours suivie d’une récupération',
    },
  },
  mount: mountTrouNoir,
};
