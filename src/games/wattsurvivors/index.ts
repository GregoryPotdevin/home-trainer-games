import type { GameModule } from '../../core/types';
import { mountWattSurvivors } from './engine';

export const wattSurvivorsGame: GameModule = {
  meta: {
    id: 'wattsurvivors',
    title: 'Watt Survivors 3D',
    subtitle: 'Arène arcanique isométrique & hordes nocturnes',
    classicInspiration: 'Vampire Survivors × Hades',
    description:
      "Survivez aux hordes de diablotins, spectres, golems blindés et boss abyssaux dans des ruines lunaires 3D. Vos watts déchaînent vos orbes électriques et lames spirituelles, la cadence ≥ 90 RPM esquive les zones rouges et aimante l'XP, et vos sprints déclenchent la Lightning Nova.",
    previewImage: './previews/wattsurvivors.jpg',
    workoutType: 'Endurance Active, Cadence & Surges Nova',
    accentColor: '#7c6cff',
    controlsSummary: {
      power: 'Puissance arcanique (orbes, chaînes, lames) + choix d’amélioration (< 80% / ≥ 80% FTP) + Sprint Nova',
      cadence: 'Rayon de kiting & agilité : ≥ 90 RPM esquive les zones rouges et balaye les gemmes XP',
      resistance: 'Champ de gravité des Boss Abyssaux toutes les 90 s (+5 % à +7 % sur le Direto XR-T)',
    },
  },
  mount: mountWattSurvivors,
};
