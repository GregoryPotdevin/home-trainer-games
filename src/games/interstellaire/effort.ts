/* Résistance : traduit le palier en cours en demande au socle. Seul fichier à toucher si le pilotage change. */
import type { GameBridge } from '../../core/types';
import type { Etape } from './logique';

/** null : carte, pause, arrivée → résistance minimale. */
export function demanderEffort(bridge: GameBridge, e: Etape | null, pente: number): void {
  if (typeof bridge.setEffort !== 'function') {
    // Repli pour un socle sans pilotage d'effort : une pente approchée
    bridge.setGrade(!e ? -4 : e.p.sprint ? pente : (e.cible - 0.5) * 8);
  } else if (!e) bridge.setEffort({ kind: 'free' });
  else if (e.p.sprint) bridge.setEffort({ kind: 'slope', grade: pente });
  else bridge.setEffort({ kind: 'erg', ftpRatio: e.cible });
}
