import type { GameBridge } from '../../core/types';

/**
 * Adaptateur de résistance : le jeu exprime un effort voulu, le socle s'occupe du reste
 * (résistance minimale à l'arrêt, montée progressive, relâchement si la cadence s'effondre).
 *
 * Tant que le socle ne fournit pas `bridge.setEffort`, on se replie sur `bridge.setGrade`.
 */
export type Effort =
  | { kind: 'erg'; ftpRatio: number }
  | { kind: 'slope'; grade: number }
  | { kind: 'free' };

type PontAvecEffort = { setEffort?: (effort: Effort) => void };

export interface PiloteEffort {
  demander: (effort: Effort) => void;
  relacher: () => void;
  /** Vrai si le socle sait imposer une puissance (mode ERG). */
  ergDisponible: boolean;
}

/** Pente approximative équivalente, uniquement pour le repli. */
export function penteDeRepli(effort: Effort): number {
  if (effort.kind === 'free') return 0;
  if (effort.kind === 'slope') return Math.max(0, Math.min(8, effort.grade));
  return Math.max(0, Math.min(6, (effort.ftpRatio - 0.45) * 8));
}

export function creerPiloteEffort(bridge: GameBridge): PiloteEffort {
  const pont = bridge as unknown as PontAvecEffort;
  let dernier = '';
  let dernierEnvoi = -Infinity;

  const demander = (effort: Effort) => {
    if (typeof pont.setEffort !== 'function') {
      // setGrade filtre déjà lui-même les envois trop rapprochés.
      bridge.setGrade(penteDeRepli(effort), 0);
      return;
    }
    const cle =
      effort.kind === 'erg'
        ? `erg${effort.ftpRatio.toFixed(2)}`
        : effort.kind === 'slope'
          ? `pente${effort.grade.toFixed(1)}`
          : 'libre';
    const maintenant = performance.now();
    // Un changement part au plus deux fois par seconde ; un effort stable est rappelé de temps en temps.
    const delai = maintenant - dernierEnvoi;
    if (cle === dernier ? delai < 4000 : delai < 500) return;
    dernier = cle;
    dernierEnvoi = maintenant;
    pont.setEffort(effort);
  };

  return {
    demander,
    relacher: () => {
      dernier = '';
      dernierEnvoi = -Infinity;
      if (typeof pont.setEffort === 'function') pont.setEffort({ kind: 'free' });
      else bridge.setGrade(0, 0);
    },
    ergDisponible: typeof pont.setEffort === 'function',
  };
}
