import type { EffortRequest, GameBridge } from '../../core/types';

/** Seul point de contact avec la résistance du home trainer. */
export class Resistance {
  private bridge: Pick<GameBridge, 'setEffort'>;
  private dernier = '';

  constructor(bridge: Pick<GameBridge, 'setEffort'>) {
    this.bridge = bridge;
  }

  /** `dosage` : réglage « Effort » de l'application. Le socle l'applique à l'ERG ; pour les pentes, c'est ici. */
  demander(d: EffortRequest, dosage = 1): void {
    const r: EffortRequest =
      d.kind === 'slope'
        ? { kind: 'slope', grade: Math.round(Math.max(-4, Math.min(7, d.grade + (dosage - 1) * 10)) * 10) / 10 }
        : d;
    const cle = JSON.stringify(r);
    if (cle === this.dernier) return;
    this.dernier = cle;
    this.bridge.setEffort(r);
  }
}
