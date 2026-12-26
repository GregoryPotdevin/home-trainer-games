import type { GameModule } from '../../core/types';
import { monterSki } from './jeu';

export const skiGame: GameModule = {
  meta: {
    id: 'ski',
    title: 'La station de ski',
    subtitle: 'Télésiège et poudreuse',
    classicInspiration: 'Jeux de gestion et jeux de glisse',
    description:
      'Tes watts font tourner le télésiège et construisent ta station : chalets, pistes, télécabine, sommets. Puis tu redescends dans la poudreuse, jambes légères, avec un sprint avant le grand saut.',
    previewImage: './previews/ski.jpg',
    workoutType: 'Intervalles longs · 20 à 90 min',
    accentColor: '#d8372a',
    controlsSummary: {
      power: 'En montée, ils tirent le télésiège. En descente, ils règlent la vitesse et les sauts',
      cadence: 'Un sprint court, toujours annoncé, avant le grand tremplin',
      resistance: 'Soutenue au télésiège, légère en descente, sans changer de vitesse',
    },
  },
  mount: monterSki,
};
