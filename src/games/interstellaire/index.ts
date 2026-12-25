import type { GameModule } from '../../core/types';
import { monter } from './jeu';

export const interstellaireGame: GameModule = {
  meta: {
    id: 'interstellaire',
    title: 'Voyage interstellaire',
    subtitle: 'Choisis une planète, chauffe les moteurs, rejoins-la',
    classicInspiration: 'FTL × Outer Wilds',
    description:
      "Trente-six mondes à découvrir, de 20 minutes à 2 heures. La distance est la durée de ta séance : préchauffage au quai, croisière, astéroïdes, saut en hyperespace, corsaires, puis atterrissage. Tes gains agrandissent le vaisseau et ouvrent la galaxie.",
    previewImage: './previews/interstellaire.jpg',
    workoutType: 'Endurance, tempo ou fractionné (20 à 120 min)',
    accentColor: '#ff5b38',
    controlsSummary: {
      power: 'Le jeu règle les watts ; dans les sprints, c’est toi qui les produis',
      cadence: 'Garde l’aiguille dans la bande, suis la cadence dans les astéroïdes',
      resistance: 'Puissance imposée et progressive, pente légère pendant les sprints',
    },
  },
  mount: monter,
};
