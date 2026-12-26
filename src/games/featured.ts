import type { GameId } from '../core/types';

/** Grands jeux mis en avant sur l'accueil. Un jeu absent du registre s'affiche « Bientôt jouable ». */
export interface FeaturedGame {
  id: GameId;
  title: string;
  pitch: string;
}

/** Illustrations : public/worlds/<id>-haut.webp (panneaux verticaux) et <id>-large.webp (bandes). */
export const FEATURED: FeaturedGame[] = [
  {
    id: 'interstellaire',
    title: 'Voyage interstellaire',
    pitch: 'Choisis une planète, chauffe les moteurs, rejoins-la.',
  },
  {
    id: 'desert',
    title: 'Reverdir le désert',
    pitch: "Tes watts pompent l'eau, et la vie revient.",
  },
  {
    id: 'trounoir',
    title: 'Trou noir',
    pitch: "Avale un caillou, une ville, puis l'univers.",
  },
  {
    id: 'ski',
    title: 'La station de ski',
    pitch: 'Monte au télésiège, bâtis ta station, redescends dans la poudreuse.',
  },
];

export const FEATURED_IDS: ReadonlySet<GameId> = new Set(FEATURED.map((g) => g.id));
