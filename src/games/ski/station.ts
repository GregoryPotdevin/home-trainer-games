/** Tout ce que la station peut s'offrir, dans l'ordre conseillé. */
export type Genre = 'piste' | 'remontee' | 'batiment' | 'sommet' | 'fete';

export interface Projet {
  id: string;
  nom: string;
  /** Phrase affichée quand le projet ouvre. */
  mot: string;
  genre: Genre;
  cout: number;
  /** Part de revenus en plus. */
  gain: number;
}

export const PROJETS: readonly Projet[] = [
  { id: 'chalets', nom: 'Trois chalets', mot: 'Les premiers supporters s’installent.', genre: 'batiment', cout: 110, gain: 0.08 },
  { id: 'tribunes', nom: 'Tribunes d’arrivée', mot: 'Il y a du monde pour te voir finir.', genre: 'fete', cout: 150, gain: 0.07 },
  { id: 'lampadaires', nom: 'Lampadaires', mot: 'Le village brillera ce soir.', genre: 'fete', cout: 200, gain: 0.05 },
  { id: 'refuge', nom: 'Refuge du mi-pente', mot: 'La meilleure place pour voir passer la course.', genre: 'batiment', cout: 250, gain: 0.1 },
  { id: 'piste1', nom: 'Piste des Mélèzes', mot: 'Une rouge qui serpente en forêt.', genre: 'piste', cout: 320, gain: 0.14 },
  { id: 'skis', nom: 'Skis et combinaison de course', mot: 'Tes sauts gagnent 10 %.', genre: 'piste', cout: 420, gain: 0.08 },
  { id: 'sapin', nom: 'Grand sapin', mot: 'Il a fallu une échelle.', genre: 'fete', cout: 480, gain: 0.06 },
  { id: 'sommet2', nom: 'Col des Choucas', mot: 'Le départ monte de 700 m.', genre: 'sommet', cout: 650, gain: 0.16 },
  { id: 'hameau', nom: 'Hameau des Clarines', mot: 'Six chalets de plus, tous complets.', genre: 'batiment', cout: 800, gain: 0.12 },
  { id: 'dameuses', nom: 'Dameuses', mot: 'Piste lisse, chronos en danger.', genre: 'piste', cout: 950, gain: 0.08 },
  { id: 'cabine', nom: 'Télécabine rouge', mot: 'Assis, au chaud, avec la vue.', genre: 'remontee', cout: 1250, gain: 0.18 },
  { id: 'marche', nom: 'Marché de montagne', mot: 'Vin chaud et tomme de brebis.', genre: 'batiment', cout: 1500, gain: 0.1 },
  { id: 'eglise', nom: 'Clocher', mot: 'Il sonne à la tombée du jour.', genre: 'batiment', cout: 1750, gain: 0.08 },
  { id: 'piste2', nom: 'Piste du Choucas', mot: 'Une noire, au bord du vide.', genre: 'piste', cout: 2100, gain: 0.18 },
  { id: 'hotel', nom: 'Grand Hôtel', mot: 'Cinq étages de fenêtres allumées.', genre: 'batiment', cout: 2600, gain: 0.16 },
  { id: 'snowpark', nom: 'Grand tremplin', mot: 'Tes sauts vont plus loin.', genre: 'piste', cout: 3000, gain: 0.1 },
  { id: 'ecran', nom: 'Écran géant', mot: 'On te voit de tout le village.', genre: 'fete', cout: 3500, gain: 0.1 },
  { id: 'nocturne', nom: 'Projecteurs', mot: 'Les courses continuent la nuit.', genre: 'piste', cout: 4200, gain: 0.14 },
  { id: 'sommet3', nom: 'Sommet de la Cime', mot: 'Le départ le plus haut du circuit.', genre: 'sommet', cout: 5200, gain: 0.25 },
  { id: 'panorama', nom: 'Restaurant panoramique', mot: 'La carte est courte, la vue non.', genre: 'batiment', cout: 6200, gain: 0.16 },
  { id: 'ballons', nom: 'Montgolfières', mot: 'Elles s’allument au crépuscule.', genre: 'fete', cout: 7200, gain: 0.12 },
  { id: 'observatoire', nom: 'Observatoire', mot: 'Le ciel est propre, là-haut.', genre: 'batiment', cout: 8600, gain: 0.16 },
  { id: 'palace', nom: 'Quartier de la Combe', mot: 'La station a maintenant un centre-ville.', genre: 'batiment', cout: 10500, gain: 0.2 },
];

export const projet = (id: string) => PROJETS.find((p) => p.id === id);

/** Distance du départ des descentes, en mètres le long de la montagne. */
export const SOMMETS = [2000, 2700, 3400] as const;
export const NOMS_SOMMETS = ['Plateau des Marmottes', 'Col des Choucas', 'Cime'] as const;
export const NOMS_PISTES = ['Marmottes', 'Mélèzes', 'Choucas'] as const;
