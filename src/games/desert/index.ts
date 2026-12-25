import type { GameModule } from '../../core/types';
import { monterDesert } from './jeu';

export const desertGame: GameModule = {
  meta: {
    id: 'desert',
    title: 'Reverdir le désert',
    subtitle: 'Séance zen',
    classicInspiration: 'Jeux de jardin et jeux d’évolution',
    description:
      'Tes watts font tourner la roue et remontent l’eau d’un oued oublié. Le sable devient oasis, puis prairie, puis forêt, et les animaux reviennent. Ton désert grandit de séance en séance et rien ne fane.',
    previewImage: './previews/desert.jpg',
    workoutType: 'Endurance douce · 20 à 90 min',
    accentColor: '#9fc46a',
    controlsSummary: {
      power: 'Plus de watts, plus la roue tourne, au prorata de ta FTP',
      cadence: 'Sans effet : seuls les watts comptent',
      resistance: 'Le relief la fait varier en douceur, sans changer de vitesse',
    },
  },
  mount: monterDesert,
};
