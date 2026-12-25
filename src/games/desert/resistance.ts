import type { EffortRequest, GameBridge } from '../../core/types';

/**
 * Seul point de contact entre le jeu et la résistance du home trainer.
 * Si le socle n'offre pas `setEffort`, on retombe sur une pente équivalente.
 */
export class Resistance {
  private bridge: Pick<GameBridge, 'setGrade'> & Partial<Pick<GameBridge, 'setEffort'>>;
  private dernier = '';

  constructor(bridge: GameBridge) {
    this.bridge = bridge;
  }

  /**
   * Pente en %. `dosage` est le réglage « Effort » de l'application (1 = 100 %) : il décale toute la pente,
   * ce qui remplace un changement de vitesse.
   */
  pente(grade: number, dosage = 1): void {
    const g = Math.max(-4, Math.min(7, grade + (dosage - 1) * 10));
    this.envoyer({ kind: 'slope', grade: Math.round(g * 10) / 10 });
  }

  /** Résistance minimale : menus, bilan, fin du retour au calme. */
  libre(): void {
    this.envoyer({ kind: 'free' });
  }

  private envoyer(r: EffortRequest): void {
    const cle = r.kind === 'slope' ? `p${r.grade}` : r.kind;
    if (cle === this.dernier) return;
    this.dernier = cle;
    if (this.bridge.setEffort) this.bridge.setEffort(r);
    else this.bridge.setGrade(r.kind === 'slope' ? r.grade : -4);
  }
}
