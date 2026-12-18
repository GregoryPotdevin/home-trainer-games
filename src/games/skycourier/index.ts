import type { GameModule } from '../../core/types';
import { mountSkyCourier } from './engine';

export const skyCourierGame: GameModule = {
  meta: {
    id: 'skycourier',
    title: 'SkyCourier 3D',
    subtitle: 'Livreur à vélo volant entre les îles célestes',
    classicInspiration: 'Style Ghibli × Pilotwings',
    description:
      "Enfourche un vélo volant steampunk à travers un archipel d’îles flottantes baignées d’heure dorée. Dose tes watts avec précision pour traverser les anneaux lumineux et larguer les colis en parachute sur les cottages. Aux bifurcations, tes watts choisissent la voie panoramique (< 85 % FTP) ou l’express en altitude (85 %+ FTP) !",
    previewImage: './previews/skycourier.jpg',
    workoutType: 'Contrôle d’allure & Tempo (Z2–Z4)',
    accentColor: '#ffae34',
    controlsSummary: {
      power: 'Contrôle l’altitude : vise la bande lumineuse de chaque anneau (pas de bourrinage)',
      cadence: 'Bifurcations aux watts (< 85 % FTP Panoramique · 85 %+ FTP Express) · sprint = boost',
      resistance: 'Pente +1 à +6 % selon l’altitude de l’île suivante',
    },
  },
  mount: mountSkyCourier,
};
