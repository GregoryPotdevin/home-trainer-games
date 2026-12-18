import type { GameModule } from '../../core/types';
import { mountPedalTris } from './engine';

export const pedalTrisGame: GameModule = {
  meta: {
    id: 'pedaltris',
    title: 'PedalTris 3D',
    subtitle: 'Tetris néon mains libres guidé aux watts',
    classicInspiration: 'Tetris Effect × Synthwave',
    description:
      "Un puits de cristal néon au cœur d’un paysage synthwave. Le jeu calcule 3 emplacements intelligents (A, B, C) : tes watts (% FTP) choisissent le slot, un coup de sprint fait tomber la pièce avec une onde de choc, et tenir la zone endurance (55–88 % FTP) charge ton multiplicateur de Flux jusqu’à ×8 !",
    previewImage: './previews/pedaltris.jpg',
    workoutType: 'Endurance & Flux (Z2–Z3)',
    accentColor: '#00e5ff',
    controlsSummary: {
      power: 'Tenir 55–88 % FTP charge le Flux ×8 (trop fort = décroît) · < 45 % ralentit la chute',
      cadence: 'Slot A (< 68 % FTP), B (68–84 %) ou C (85 %+) · sprint = poser',
      resistance: 'Douce (+1 %), +2,5 % au-dessus du Flux',
    },
  },
  mount: mountPedalTris,
};
