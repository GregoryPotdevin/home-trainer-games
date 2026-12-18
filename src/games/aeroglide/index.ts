import type { GameModule } from '../../core/types';
import { mountAeroGlide } from './engine';

export const aeroglideGame: GameModule = {
  meta: {
    id: 'aeroglide',
    title: 'AeroGlide 3D',
    subtitle: 'Planeur doré dans un canyon infini',
    classicInspiration: "Alto's Odyssey × Pilotwings",
    description:
      "Survole un canyon de grès au soleil couchant aux commandes d'un planeur en bois et laiton. Dose tes watts pour traverser les anneaux d'or, frôle les arches naturelles et enchaîne les combos sans lâcher le guidon.",
    previewImage: './previews/aeroglide.jpg',
    workoutType: 'Intervalles & Endurance (45–125 % FTP)',
    accentColor: '#f59e0b',
    controlsSummary: {
      power: 'Contrôle directement l’altitude du planeur (35 % à 125 % FTP)',
      cadence: 'Vitesse & boost doré (+20 %) uniquement aux watts (≥ 90 % FTP ou sprint)',
      resistance: 'Vent de face dans les nuages (+5 %) · Portance en anneau (-2 %)',
    },
  },
  mount: mountAeroGlide,
};
