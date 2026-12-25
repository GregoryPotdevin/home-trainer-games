/**
 * Pilotage de la résistance. Les jeux demandent un effort, ce module décide ce qui part au home trainer :
 * - résistance minimale tant que le cycliste ne pédale pas, et dès qu'il s'arrête ;
 * - montée progressive au départ, plus courte après une pause ;
 * - relâchement en mode ERG quand la cadence s'effondre (sinon la pédale devient impossible à tourner).
 * Aucun accès au Bluetooth ici : tout se teste avec Node.
 */
export type EffortRequest =
  | { kind: 'erg'; ftpRatio: number }
  | { kind: 'slope'; grade: number }
  | { kind: 'free' };

/** waiting : à l'arrêt · easing : montée progressive · active : effort demandé · relief : cadence trop basse, on relâche */
export type EffortPhase = 'waiting' | 'easing' | 'active' | 'relief';

export type EffortCommand =
  | { op: 'release' }
  | { op: 'erg'; watts: number }
  | { op: 'slope'; grade: number };

export interface EffortInput {
  cadence: number;
  power: number;
  ftp: number;
  /** Réglage personnel des efforts ERG (1 = tel que demandé par le jeu) */
  scale: number;
  /** Pause du jeu : résistance minimale */
  hold: boolean;
}

export const EFFORT = {
  /** Pédalage continu exigé avant de commencer à durcir (s) */
  startSec: 3,
  /** Montée progressive au premier départ, puis après une pause ou un relâchement (s) */
  firstEaseSec: 25,
  againEaseSec: 8,
  /** Au-delà de cet arrêt, on refait la montée longue (s) */
  longStopSec: 90,
  /** Arrêt du pédalage confirmé après (s) */
  stopSec: 1.2,
  /** Relâchement de l'ERG sous cette cadence, reprise au-dessus de l'autre (tr/min) */
  stallRpm: 50,
  recoverRpm: 62,
  /** Vitesse maximale de durcissement : part de FTP par seconde, et % de pente par seconde */
  ergRise: 0.12,
  slopeRise: 1.5,
  startErgRatio: 0.3,
  lowGrade: -4,
} as const;

export class EffortDirector {
  phase: EffortPhase = 'waiting';
  private pedalSec = 0;
  private stopSec = 0;
  private idleSec = Infinity;
  private stallSec = 0;
  private recoverSec = 0;
  private easeSec = 0;
  private easeTotal: number = EFFORT.firstEaseSec;
  private cadenceSeen = false;
  private ratio: number = EFFORT.startErgRatio;
  private grade: number = EFFORT.lowGrade;

  /** Nouvelle séance ou nouvelle connexion : on repart de la résistance minimale. */
  reset(): void {
    this.phase = 'waiting';
    this.pedalSec = this.stopSec = this.stallSec = this.recoverSec = this.easeSec = 0;
    this.idleSec = Infinity;
    this.cadenceSeen = false;
    this.soften();
  }

  update(dt: number, request: EffortRequest, input: EffortInput): EffortCommand {
    if (input.cadence > 0) this.cadenceSeen = true;
    const turning = this.cadenceSeen ? input.cadence >= 20 : input.power >= 15;

    if (turning) {
      this.pedalSec += dt;
      this.stopSec = 0;
    } else {
      this.stopSec += dt;
      this.idleSec += dt;
      this.pedalSec = 0;
    }

    if (this.phase !== 'waiting' && this.stopSec >= EFFORT.stopSec) {
      this.phase = 'waiting';
      this.idleSec = this.stopSec;
    }

    if (this.phase === 'waiting') {
      this.soften();
      if (this.pedalSec < EFFORT.startSec) return { op: 'release' };
      this.ease(this.idleSec > EFFORT.longStopSec ? EFFORT.firstEaseSec : EFFORT.againEaseSec);
    }

    if (input.hold || request.kind === 'free') {
      this.soften();
      this.stallSec = 0;
      if (this.phase === 'relief') this.phase = 'active';
      return { op: 'release' };
    }

    if (this.phase === 'relief') {
      this.soften();
      this.recoverSec = input.cadence >= EFFORT.recoverRpm ? this.recoverSec + dt : 0;
      if (request.kind === 'erg' && this.recoverSec < 1.5) return { op: 'release' };
      this.ease(EFFORT.againEaseSec);
    } else if (request.kind === 'erg' && this.cadenceSeen && input.cadence < EFFORT.stallRpm) {
      this.stallSec += dt;
      if (this.stallSec >= 2) {
        this.phase = 'relief';
        this.recoverSec = 0;
        this.soften();
        return { op: 'release' };
      }
    } else {
      this.stallSec = 0;
    }

    let ceiling = 1;
    if (this.phase === 'easing') {
      this.easeSec += dt;
      ceiling = Math.min(1, this.easeSec / this.easeTotal);
      if (ceiling >= 1) this.phase = 'active';
    }

    if (request.kind === 'erg') {
      const goal = Math.max(0, request.ftpRatio * input.scale);
      const from = Math.min(EFFORT.startErgRatio, goal);
      const eased = from + (goal - from) * ceiling;
      this.ratio = Math.min(eased, this.ratio + EFFORT.ergRise * dt);
      this.grade = 0;
      return { op: 'erg', watts: Math.max(40, Math.round((this.ratio * input.ftp) / 5) * 5) };
    }

    const from = Math.min(EFFORT.lowGrade, request.grade);
    const eased = from + (request.grade - from) * ceiling;
    this.grade = Math.min(eased, this.grade + EFFORT.slopeRise * dt);
    this.ratio = Math.min(1, Math.max(EFFORT.startErgRatio, input.power / Math.max(1, input.ftp)));
    return { op: 'slope', grade: Math.round(this.grade * 2) / 2 };
  }

  private ease(total: number): void {
    this.phase = 'easing';
    this.easeSec = 0;
    this.easeTotal = total;
    this.stallSec = 0;
    this.idleSec = 0;
  }

  private soften(): void {
    this.ratio = EFFORT.startErgRatio;
    this.grade = EFFORT.lowGrade;
  }
}
