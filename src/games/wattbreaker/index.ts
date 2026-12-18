import type { GameModule } from '../../core/types';
import { mountWattBreaker } from './engine';

export const wattbreakerGame: GameModule = {
  meta: {
    id: 'wattbreaker',
    title: 'WattBreaker 3D',
    subtitle: 'Arène Cristalline & Rail de Puissance',
    classicInspiration: 'Arkanoid / Breakout',
    description:
      'Brisez des forteresses de cristal néon dans une arène spatiale 3D. Pilotez votre hover-raquette le long du rail calibré (35% à 125% FTP) par vos watts, et chargez des boules de feu perçantes en poussant vos watts (≥ 105 % FTP ou sprint).',
    previewImage: './previews/wattbreaker.jpg',
    workoutType: 'Précision Watts & Surges Cadence',
    accentColor: '#26e2ff',
    controlsSummary: {
      power: 'Position latérale sur le rail calibré (35% FTP à gauche → 125% FTP à droite)',
      cadence: '≥ 105 % FTP ou sprint : charge SMASH Overdrive (balle de feu perçante)',
      resistance: 'Tension progressive par niveau + pics +4% à +6% sur les vagues blindées',
    },
  },
  mount(container, bridge) {
    return mountWattBreaker(container, bridge);
  },
};
