import type { GameModule } from '../../core/types';
import { mountRelicRun } from './engine';

export const relicRunGame: GameModule = {
  meta: {
    id: 'relicrun',
    title: 'Relic Run 3D',
    subtitle: 'Fuis le rocher géant du temple maya',
    classicInspiration: 'Temple Run × Indiana Jones',
    description:
      "Un rocher sculpté dévale le temple derrière toi ! Sprinte pour sauter les gouffres, piques et barricades, relâche les watts pour glisser sous les linteaux. Les montées du temple durcissent ton home trainer : garde ta puissance pour tenir le rocher à distance.",
    previewImage: './previews/relicrun.jpg',
    workoutType: 'Fartlek & sprints (Z3–Z6)',
    accentColor: '#d9a441',
    controlsSummary: {
      power: 'Vitesse de course : tiens le rocher à distance',
      cadence: 'Sprint (pic de watts) = saut · relâcher ≤ 62 % FTP = glissade',
      resistance: 'Escaliers du temple +7 à +8 %, descentes −2 %',
    },
  },
  mount: mountRelicRun,
};
