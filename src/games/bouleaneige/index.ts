import type { GameModule } from '../../core/types';
import { mountBouleANeige } from './engine';

export const bouleANeigeGame: GameModule = {
  meta: {
    id: 'bouleaneige',
    title: 'Boule à Neige 3D',
    subtitle: 'Village de Noël miniature en boîte à musique',
    classicInspiration: 'Dorfromantik × Townscaper',
    description:
      'Pédale paisiblement pour remonter la boîte à musique en noyer et laiton et voir éclore, pièce par pièce, un village de Noël féerique sous verre : grand sapin étoilé, chalets fumants, patinoire animée et petit train à vapeur.',
    previewImage: './previews/bouleaneige.jpg',
    workoutType: 'Récupération & Endurance Douce (35–85 % FTP)',
    accentColor: '#e8b95c',
    controlsSummary: {
      power: 'Fait éclore les 30 structures du village · Petite relance = Tourbillon de Neige Dorée',
      cadence: 'Fait tourner la clé en laiton, les rouages, la mélodie et tourbillonner la neige',
      resistance: 'Ultra-douce et apaisante (0 % à +0,8 % max)',
    },
  },
  mount: mountBouleANeige,
};
