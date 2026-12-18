import type { GameModule } from '../../core/types';
import { mountWattBastion } from './engine';

export const wattBastionGame: GameModule = {
  meta: {
    id: 'wattbastion',
    title: 'Watt Bastion 3D',
    subtitle: 'Tower defense alimenté par tes watts',
    classicInspiration: 'Kingdom Rush × Steampunk',
    description:
      "Ton pédalage alimente le générateur de cristal d'un bastion steampunk sur une île flottante. Les tours se construisent et s'améliorent toutes seules avec l'énergie produite, ta cadence choisit la famille (Mortier Cryo, Canon Laiton, Tour Tesla) et un sprint déclenche la Frappe Arcanique. Attention : au-delà de 120 % FTP, la bobine surchauffe !",
    previewImage: './previews/wattbastion.jpg',
    workoutType: 'Sweet Spot & Tempo (Z3–Z4)',
    accentColor: '#d9a14a',
    controlsSummary: {
      power: 'Produit l’énergie (rendement max entre 65 et 120 % FTP, surchauffe au-delà)',
      cadence: '< 76 RPM Mortier · 76–87 Canon · 88+ Tesla',
      resistance: 'Pente +2,5 à +4 % pendant les vagues, +4,5 % contre les boss',
    },
  },
  mount: mountWattBastion,
};
