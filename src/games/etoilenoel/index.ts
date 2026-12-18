import type { GameModule } from '../../core/types';
import { mountEtoileNoel } from './engine';

export const etoileNoelGame: GameModule = {
  meta: {
    id: 'etoilenoel',
    title: "L'Étoile de Noël 3D",
    subtitle: 'Traîneau féerique sous les aurores boréales',
    classicInspiration: 'Balade Zen de Noël × Journey',
    description:
      "Glisse paisiblement en traîneau doré au-dessus d'une vallée alpine enneigée. Chaque coup de pédale illumine les chalets, les grands sapins givrés et éveille les aurores boréales au son d'une boîte à musique — sans stress ni chrono.",
    previewImage: './previews/etoilenoel.jpg',
    workoutType: 'Détente & Récupération Active (Z1–Z2)',
    accentColor: '#f6c862',
    controlsSummary: {
      power: 'Fait glisser le traîneau et charge la Magie de Noël dès 70 W',
      cadence: 'Une douce poussée en watts (+15 %) déclenche une Bénédiction d’Étoile',
      resistance: 'Ultra-douce (0 % à +1,5 % max) pour une balade sans effort',
    },
  },
  mount: mountEtoileNoel,
};
