/* ===== RÉGLAGES DU JEU : tout ce qui est « à valider » se modifie ici ===== */
export const CFG = {
  // Préchauffage et approche, selon la durée du trajet (minutes)
  prechauffage: (D: number) => D <= 25 ? 5 : D <= 45 ? 6 : 8,
  approche: (D: number) => D <= 25 ? 3 : D <= 45 ? 4 : 5,
  // En ERG le home trainer impose les watts : on juge la cadence et sa régularité
  bandeCadence: { calme: [50, 110], route: [70, 102], effort: [74, 106] } as Record<string, [number, number]>,
  tolStable: 4,               // nébuleuse et anomalie : écart à ta propre cadence
  sprintMini: 0.92,           // part des watts visés qui compte comme un sprint tenu
  pente: { depart: 3, min: 0, max: 8 }, // sprints : pente ajustée toute seule, sans changer de vitesse
  tolCadence: 6,              // tours/min de part et d'autre
  // Vitesse : le max suit la cible de la phase. Au-dessus, les watts sont perdus ; en dessous, le trajet s'allonge
  vitesse: { tolerance: 0.1, mini: 0.35, lissageSec: 4, surplus: 0.05, graceSec: 8 },
  graceSec: 5,                // début de palier non jugé
  parfait: 0.75, reussi: 0.40,// part du temps dans la zone
  pauseSec: 2,                // arrêt du pédalage avant la pause automatique
  // Gains
  plasmaParMin: 10,
  multi: (t: number) => 1 + Math.min(t, 5400) / 3600, // t en secondes : ×2 à 1 h, ×2,5 à 1 h 30
  bonusSoute: 0.15,           // par niveau
  horsZone: 0.7,              // part des gains hors de la zone
  trouvailleSec: 75,          // une trouvaille par tranche de croisière dans la zone
  // Exploration : 4 découvertes par planète
  decouvertesBase: 2, longTrajetMin: 55, // +1 découverte dès cette durée
  // Reprise après une vraie coupure : réchauffe insérée
  coupureMin: 10, rechauffeSec: 180,
};

export type ModuleId = 'reacteur' | 'bouclier' | 'scanner' | 'soute' | 'labo';
export interface Module { nom: string; but: string; max: number; niv: string[]; cout: [number, number, number][] }
export const MODULES: Record<ModuleId, Module> = {
  reacteur: { nom: 'Réacteur', but: 'Ouvre des secteurs plus lointains.', max: 4,
    niv: ['Atteint la Rade de Départ', 'Ouvre la Traîne de Kessandre', 'Ouvre les Marches corsaires (avec bouclier 1)', 'Ouvre le Grand Froid (avec bouclier 2)', 'Ouvre la Couronne du Cœur (avec bouclier 3)'],
    cout: [[120, 20, 0], [450, 110, 40], [1100, 260, 120], [2200, 520, 260]] },
  bouclier: { nom: 'Bouclier', but: 'Autorise les zones dangereuses.', max: 3,
    niv: ['Zones calmes seulement', 'Zones dangereuses de niveau 1, dont le Voile de Safran', 'Zones dangereuses de niveau 2', 'Zones dangereuses de niveau 3'],
    cout: [[150, 60, 0], [600, 220, 60], [1400, 480, 160]] },
  scanner: { nom: 'Scanner', but: 'Renseigne sur la route avant le départ.', max: 3,
    niv: ['Durée et intensité générale', 'Révèle le type de séance et les événements', 'Révèle le profil complet et les anomalies du jour', 'Propose trois itinéraires par destination'],
    cout: [[100, 20, 20], [350, 80, 90], [900, 180, 240]] },
  soute: { nom: 'Soute', but: 'Rapporte plus de ressources.', max: 3,
    niv: ['Capacité de base', '+15 % de ressources', '+30 % de ressources', '+45 % de ressources'],
    cout: [[200, 50, 0], [550, 160, 40], [1300, 360, 120]] },
  labo: { nom: 'Labo', but: 'Fait plus de découvertes par escale.', max: 2,
    niv: ['2 découvertes par escale', '3 découvertes par escale', '4 découvertes par escale'],
    cout: [[250, 60, 60], [900, 200, 260]] },
};

// Destinations : [minutes, profil, bouclier requis]
export type ProfilId = 'endurance' | 'tempo' | 'fractionne';
const E: ProfilId = 'endurance', T: ProfilId = 'tempo', F: ProfilId = 'fractionne';
export interface Secteur { nom: string; r: number; b: number; teinte: [string, string, string]; txt: string; dest: [number, ProfilId, number][] }
export const SECTEURS: Secteur[] = [
  { nom: 'Rade de Départ', r: 0, b: 0, teinte: ['#0d3b3f', '#c8553d', '#e9b872'], txt: 'Les premières balises. On y apprend à écouter le moteur.',
    dest: [[20, T, 0], [22, F, 0], [30, E, 0], [40, T, 0], [45, F, 1], [65, E, 0]] },
  { nom: 'Traîne de Kessandre', r: 1, b: 0, teinte: ['#2b2a1c', '#a8763e', '#7fb0a2'], txt: 'Une lune brisée étirée sur des milliers de kilomètres.',
    dest: [[20, E, 0], [25, F, 0], [35, T, 0], [45, E, 0], [60, F, 1], [75, E, 0]] },
  { nom: 'Voile de Safran', r: 1, b: 1, teinte: ['#5a2316', '#f0a03c', '#d8504f'], txt: 'Un nuage si dense que les étoiles y deviennent orange.',
    dest: [[25, T, 1], [30, E, 1], [40, F, 1], [50, T, 1], [60, E, 1], [90, E, 1]] },
  { nom: 'Marches corsaires', r: 2, b: 1, teinte: ['#331019', '#b3263a', '#3f7f86'], txt: 'Personne ne patrouille ici. Sauf ceux qu’on évite.',
    dest: [[20, F, 1], [25, F, 1], [35, T, 1], [40, F, 2], [50, F, 2], [60, T, 1]] },
  { nom: 'Grand Froid', r: 3, b: 2, teinte: ['#0b2f4a', '#6fc3d6', '#e6f1ea'], txt: 'Des mondes sans soleil, éclairés par leurs propres glaces.',
    dest: [[20, T, 2], [30, F, 2], [45, T, 2], [60, E, 2], [75, T, 3], [90, E, 2]] },
  { nom: 'Couronne du Cœur', r: 4, b: 3, teinte: ['#5b3a12', '#ffd98a', '#e8623a'], txt: 'Le dernier port de l’Aurore. La lumière vient de partout.',
    dest: [[20, F, 3], [40, T, 3], [60, F, 3], [75, E, 3], [90, T, 3], [120, E, 3]] },
];
export interface Profil { nom: string; txt: string; evts: string[]; part: number; croisiere: [number, number]; intensite: string }
export const PROFILS: Record<ProfilId, Profil> = {
  endurance: { nom: 'Endurance', txt: 'Longue croisière régulière', evts: ['asteroides', 'nebuleuse', 'fronde'], part: 0.42, croisiere: [0.63, 0.72], intensite: 'Douce' },
  tempo: { nom: 'Tempo', txt: 'Efforts soutenus au seuil', evts: ['asteroides', 'hyperespace', 'fronde', 'hyperespace', 'nebuleuse'], part: 0.62, croisiere: [0.65, 0.73], intensite: 'Soutenue' },
  fractionne: { nom: 'Fractionné', txt: 'Intervalles courts et intenses', evts: ['asteroides', 'pirates', 'hyperespace', 'pirates', 'fronde'], part: 0.66, croisiere: [0.60, 0.68], intensite: 'Forte' },
};
