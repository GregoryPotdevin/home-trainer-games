import type { GameId } from '../core/types';

/** Grands jeux mis en avant sur l'accueil. Un jeu absent du registre s'affiche « En construction ». */
export interface FeaturedGame {
  id: GameId;
  title: string;
  pitch: string;
  effort: string;
  /** Fond affiché sans image d'aperçu */
  backdrop: string;
}

export const FEATURED: FeaturedGame[] = [
  {
    id: 'interstellaire',
    title: 'Voyage interstellaire',
    pitch: 'Choisis une planète, fais chauffer le vaisseau et complète la carte de la galaxie.',
    effort: 'Fractionné',
    backdrop:
      'radial-gradient(circle at 74% 34%, #ffd9a0 0 5%, #d9703f 6% 15%, transparent 16%), radial-gradient(ellipse at 20% 90%, #2c5a86, transparent 60%), #0a1424',
  },
  {
    id: 'desert',
    title: 'Reverdir le désert',
    pitch: "Tes watts pompent l'eau. Le sable devient oasis, prairie, puis forêt.",
    effort: 'Endurance zen',
    backdrop:
      'radial-gradient(ellipse 80% 45% at 25% 108%, #4f8a4c 0 70%, transparent 71%), radial-gradient(ellipse 90% 50% at 85% 112%, #c98b4a 0 75%, transparent 76%), radial-gradient(circle at 68% 42%, #fff1c4 0 7%, transparent 8%), linear-gradient(#e9a66b, #f4d29b)',
  },
  {
    id: 'trounoir',
    title: 'Trou noir',
    pitch: "Avale un caillou, une voiture, une ville, puis l'univers. Et recommence.",
    effort: 'Efforts longs',
    backdrop:
      'radial-gradient(circle at 50% 46%, #000 0 14%, #ffe0a8 15% 16%, #f08a3c 18%, #7a2f1f 27%, transparent 42%), #0b0709',
  },
];

export const FEATURED_IDS: ReadonlySet<GameId> = new Set(FEATURED.map((g) => g.id));
