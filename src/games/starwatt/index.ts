import type { GameModule } from '../../core/types';
import { mountStarWatt } from './engine';

export const starwattGame: GameModule = {
  meta: {
    id: 'starwatt',
    title: 'StarWatt 3D',
    subtitle: 'Rail-shooter spatial tactique dans une tranchée orbitale',
    classicInspiration: 'Star Fox × Panzer Dragoon',
    description:
      "Pilote un chasseur stellaire au cœur d'une tranchée orbitale sous une nébuleuse cosmique. Dose tes watts pour esquiver poutres et lasers, tiens 55–120 % FTP pour verrouiller les drones ennemis et déclenche un Sprint Missile + Barrel Roll face au Dreadnought !",
    previewImage: './previews/starwatt.jpg',
    workoutType: 'Tactique & Intervalles Sprint (35–130 % FTP)',
    accentColor: '#22d3ee',
    controlsSummary: {
      power: 'Pilote ton altitude pour plonger sous les poutres ou franchir les lasers',
      cadence: '≥ 55 % FTP verrouille les cibles (80–120 % FTP = charge missile max) · sprint = Barrel Roll',
      resistance: 'Puits de gravité du Dreadnought (+4 % à +7 %) jusqu’à destruction du cœur',
    },
  },
  mount: mountStarWatt,
};
