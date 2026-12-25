import { SmartTrainerBluetooth, isWebBluetoothSupported, type RawBleTelemetry } from './bluetooth';
import { soundEngine } from './audio';
import { EffortDirector, type EffortCommand, type EffortRequest } from './effort';
import { loadProfile, saveProfile } from './storage';
import type { ConnectionState, RiderProfile, TelemetrySnapshot } from './types';

type Listener = () => void;

interface PowerSample {
  t: number;
  w: number;
}

function computeZone(ftpRatio: number): 1 | 2 | 3 | 4 | 5 | 6 {
  if (ftpRatio < 0.56) return 1;
  if (ftpRatio < 0.76) return 2;
  if (ftpRatio < 0.91) return 3;
  if (ftpRatio < 1.06) return 4;
  if (ftpRatio < 1.21) return 5;
  return 6;
}

class TrainerStore {
  private ble = new SmartTrainerBluetooth();
  private profile: RiderProfile = loadProfile();
  private listeners = new Set<Listener>();

  private connectionState: ConnectionState = 'disconnected';
  private statusMessage = 'Mode simulation actif — branche ton Direto XR-T en Bluetooth quand tu es prêt';
  private errorMessage: string | null = null;

  // Simulated inputs (used when BLE is disconnected)
  private simTargetPower = 185;
  private simCurrentPower = 185;
  private simCadence = 88;
  private simSprintUntil = 0;

  // BLE live values
  private blePower = 0;
  private bleCadence = 0;
  private bleSpeed = 0;
  private bleHeartRate: number | null = null;
  private lastBlePacketAt = 0;

  // Rolling buffer for 0.8s fast power and user-selected smoothing window
  private powerHistory: PowerSample[] = [];
  private appliedGrade = 0;
  private director = new EffortDirector();
  /** Effort demandé par un grand jeu ; null = pente fixe ou relief des mini games */
  private effort: EffortRequest | null = null;
  private legacyGrade = this.profile.fixedGrade;
  private hold = false;
  private ergWatts: number | null = null;
  private lastTickAt = 0;
  private lastCommand = '';
  private lastCommandAt = 0;

  private snapshot: TelemetrySnapshot;
  private simTimer: number | null = null;

  constructor() {
    soundEngine.setEnabled(this.profile.soundEnabled);
    this.snapshot = this.buildSnapshot(performance.now());
    this.startTicker();
  }

  private startTicker(): void {
    if (typeof window === 'undefined' || this.simTimer !== null) return;
    this.simTimer = window.setInterval(() => {
      const now = performance.now();
      if (this.connectionState !== 'connected') {
        // Smooth organic pedal oscillation in simulator mode
        const sprintBoost = now < this.simSprintUntil ? Math.round(this.profile.ftp * 0.55) : 0;
        // En ERG le vrai home trainer impose les watts : le simulateur fait pareil
        const base = this.ergWatts !== null && this.simTargetPower >= 15 ? this.ergWatts : this.simTargetPower;
        const target = Math.max(0, base + sprintBoost);
        const microRipple = target > 20 ? Math.sin(now * 0.006) * 3.5 : 0;
        this.simCurrentPower += (target + microRipple - this.simCurrentPower) * 0.28;
        this.recordPower(now, Math.max(0, this.simCurrentPower));
      } else {
        // Decay BLE power gently to 0 if no packet received for > 3.5s
        if (this.lastBlePacketAt > 0 && now - this.lastBlePacketAt > 3500) {
          this.blePower = 0;
          this.bleCadence = 0;
          this.bleSpeed = 0;
        }
        this.recordPower(now, this.blePower);
      }

      this.driveResistance(now);
      this.snapshot = this.buildSnapshot(now);
      this.emit();
    }, 60);
  }

  private driveResistance(now: number): void {
    const dt = Math.min(0.5, (now - (this.lastTickAt || now)) / 1000);
    this.lastTickAt = now;
    const tel = this.snapshot;
    const command = this.director.update(dt, this.effort ?? { kind: 'slope', grade: this.legacyGrade }, {
      cadence: tel.cadence,
      power: tel.rawPower,
      ftp: this.profile.ftp,
      scale: this.profile.effortScale,
      hold: this.hold,
    });
    this.ergWatts = command.op === 'erg' ? command.watts : null;
    this.appliedGrade = command.op === 'slope' ? command.grade : 0;
    this.send(command, now);
  }

  /** Une écriture toutes les 500 ms au plus ; le relâchement passe tout de suite. Rappel toutes les 8 s. */
  private send(command: EffortCommand, now: number): void {
    if (!this.supportsResistanceControl()) return;
    const key = JSON.stringify(command);
    const age = now - this.lastCommandAt;
    if (key === this.lastCommand ? age < 8000 : command.op !== 'release' && age < 500) return;
    this.lastCommand = key;
    this.lastCommandAt = now;
    if (command.op === 'erg') this.ble.setTargetPower(command.watts);
    else if (command.op === 'slope') this.ble.setSimulationGrade(command.grade, 0);
    else void this.ble.release();
  }

  public setEffort(request: EffortRequest): void {
    this.effort = request;
  }

  /** Pause du jeu : résistance minimale. */
  public setEffortHold(hold: boolean): void {
    this.hold = hold;
  }

  private recordPower(now: number, watts: number): void {
    this.powerHistory.push({ t: now, w: watts });
    const cutoff = now - 4000;
    while (this.powerHistory.length > 1 && this.powerHistory[0].t < cutoff) {
      this.powerHistory.shift();
    }
  }

  private avgPowerWindow(now: number, windowMs: number): number {
    if (this.powerHistory.length === 0) return 0;
    const minT = now - windowMs;
    let sum = 0;
    let count = 0;
    for (let i = this.powerHistory.length - 1; i >= 0; i--) {
      if (this.powerHistory[i].t < minT) break;
      sum += this.powerHistory[i].w;
      count++;
    }
    return count > 0 ? sum / count : this.powerHistory[this.powerHistory.length - 1].w;
  }

  private buildSnapshot(now: number): TelemetrySnapshot {
    const isBle = this.connectionState === 'connected';
    const rawPower = Math.round(isBle ? this.blePower : this.simCurrentPower);
    const fastPower = Math.round(this.avgPowerWindow(now, 700));
    const smoothPower = Math.round(this.avgPowerWindow(now, this.profile.smoothingSec * 1000));
    const cadence = Math.round(
      isBle
        ? this.bleCadence
        : this.simCurrentPower > 15
          ? this.simCadence + (now < this.simSprintUntil ? 16 : 0)
          : 0
    );
    const speedKmh = isBle
      ? this.bleSpeed > 0
        ? Math.round(this.bleSpeed * 10) / 10
        : Math.round(Math.pow(Math.max(0, fastPower) / 0.25, 1 / 3) * 3.6 * 10) / 10
      : Math.round((fastPower > 10 ? 16 + Math.sqrt(fastPower) * 1.45 : 0) * 10) / 10;

    const ftp = Math.max(80, this.profile.ftp);
    const ftpRatio = fastPower / ftp;
    const prevPower = this.avgPowerWindow(now - 1400, 1200);
    const isSurging = ftpRatio >= 1.15 || (fastPower - prevPower >= 65 && ftpRatio >= 0.85);

    return {
      rawPower,
      power: smoothPower,
      fastPower,
      cadence,
      speedKmh,
      heartRate: isBle ? this.bleHeartRate : null,
      ftpRatio,
      zone: computeZone(ftpRatio),
      isSurging,
      appliedGrade: Math.round(this.appliedGrade * 10) / 10,
      effortPhase: this.director.phase,
      ergWatts: this.ergWatts,
      source: isBle ? 'bluetooth' : 'simulator',
      deviceName: isBle ? this.ble.deviceName : null,
      isPedaling: fastPower > 15 || cadence > 15,
      timestamp: now,
    };
  }

  public subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  public getTelemetry(): TelemetrySnapshot {
    return this.snapshot;
  }

  public getProfile(): RiderProfile {
    return this.profile;
  }

  public getConnectionState(): ConnectionState {
    return this.connectionState;
  }

  public getStatusMessage(): string {
    return this.statusMessage;
  }

  public getErrorMessage(): string | null {
    return this.errorMessage;
  }

  public isBluetoothSupported(): boolean {
    return isWebBluetoothSupported();
  }

  public supportsResistanceControl(): boolean {
    return this.connectionState === 'connected' && this.ble.supportsResistanceControl;
  }

  public updateProfile(partial: Partial<RiderProfile>): void {
    const prevMode = this.profile.resistanceMode;
    const prevFixed = this.profile.fixedGrade;
    const prevScale = this.profile.resistanceScale;
    this.profile = { ...this.profile, ...partial };
    soundEngine.setEnabled(this.profile.soundEnabled);
    saveProfile(this.profile);

    if (
      prevMode !== this.profile.resistanceMode ||
      prevFixed !== this.profile.fixedGrade ||
      prevScale !== this.profile.resistanceScale
    ) {
      this.pushGradeImmediate(this.profile.fixedGrade);
    }
    this.emit();
  }

  public setFixedGrade(gradePercent: number): void {
    const clamped = Math.max(-4, Math.min(12, Math.round(gradePercent * 2) / 2));
    this.profile = { ...this.profile, fixedGrade: clamped };
    saveProfile(this.profile);
    this.pushGradeImmediate(clamped);
    this.emit();
  }

  public nudgeFixedGrade(delta: number): void {
    this.setFixedGrade(this.profile.fixedGrade + delta);
  }

  public setResistanceMode(mode: RiderProfile['resistanceMode']): void {
    this.profile = { ...this.profile, resistanceMode: mode };
    saveProfile(this.profile);
    this.pushGradeImmediate(this.profile.fixedGrade);
    this.emit();
  }

  private pushGradeImmediate(gradePercent: number): void {
    this.legacyGrade = Math.max(-4, Math.min(12, gradePercent));
  }

  // --- Simulator Controls ---
  public getSimTargetPower(): number {
    return this.simTargetPower;
  }

  public getSimCadence(): number {
    return this.simCadence;
  }

  public setSimPower(watts: number): void {
    this.simTargetPower = Math.max(0, Math.min(600, Math.round(watts)));
    this.emit();
  }

  public nudgeSimPower(delta: number): void {
    this.setSimPower(this.simTargetPower + delta);
  }

  public setSimCadence(rpm: number): void {
    this.simCadence = Math.max(0, Math.min(135, Math.round(rpm)));
    this.emit();
  }

  public nudgeSimCadence(delta: number): void {
    this.setSimCadence(this.simCadence + delta);
  }

  public triggerSimSprint(durationMs = 1500): void {
    this.simSprintUntil = performance.now() + durationMs;
    this.emit();
  }

  // --- Bluetooth Connection ---
  public async connectBluetooth(): Promise<void> {
    this.errorMessage = null;
    this.connectionState = 'connecting';
    this.statusMessage = 'Sélectionne ton Elite Direto XR-T dans la fenêtre Bluetooth…';
    this.emit();

    try {
      const name = await this.ble.connect({
        onTelemetry: (data: RawBleTelemetry) => {
          this.lastBlePacketAt = performance.now();
          if (typeof data.power === 'number') this.blePower = data.power;
          if (typeof data.cadence === 'number') this.bleCadence = data.cadence;
          if (typeof data.speedKmh === 'number') this.bleSpeed = data.speedKmh;
          if (typeof data.heartRate === 'number') this.bleHeartRate = data.heartRate;
        },
        onDisconnect: () => {
          // Coupure subie : zéro watt, jamais de watts simulés à la place du cycliste
          if (this.connectionState === 'connected') {
            this.simTargetPower = 0;
            this.simCurrentPower = 0;
            this.powerHistory = [];
            this.blePower = 0;
            this.bleCadence = 0;
            this.statusMessage = 'Connexion au home trainer perdue';
            this.connectionState = 'disconnected';
            this.emit();
            return;
          }
          this.connectionState = 'disconnected';
          this.statusMessage = 'Home trainer déconnecté — bascule en mode simulation';
          this.emit();
        },
        onStatus: (msg) => {
          this.statusMessage = msg;
          this.emit();
        },
      });
      this.connectionState = 'connected';
      this.statusMessage = `Connecté à ${name}`;
      // Résistance minimale jusqu'aux premiers tours de pédale
      this.director.reset();
      this.lastCommand = '';
      this.pushGradeImmediate(this.profile.fixedGrade);
      this.emit();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur de connexion Bluetooth';
      // User cancelling the BLE chooser shouldn't feel like a fatal error
      if (msg.toLowerCase().includes('cancelled') || msg.toLowerCase().includes('canceled')) {
        this.connectionState = 'disconnected';
        this.statusMessage = 'Connexion annulée — mode simulation actif';
        this.errorMessage = null;
      } else {
        this.connectionState = 'error';
        this.errorMessage = msg;
        this.statusMessage = 'Impossible de se connecter au home trainer';
      }
      this.emit();
    }
  }

  public disconnectBluetooth(): void {
    this.ble.disconnect();
    this.connectionState = 'disconnected';
    this.errorMessage = null;
    this.statusMessage = 'Déconnecté — mode simulation actif';
    this.emit();
  }

  /**
   * Pente demandée par un mini game :
   * - mode 'fixed' (défaut) : ignorée, profile.fixedGrade s'applique ;
   * - mode 'dynamic' : ajoutée à profile.fixedGrade.
   */
  public setGrade(gradePercent: number, _windMps = 0): void {
    const extra = this.profile.resistanceMode === 'dynamic' ? gradePercent * this.profile.resistanceScale : 0;
    this.pushGradeImmediate(this.profile.fixedGrade + extra);
  }

  /** Sortie d'un jeu : retour à la pente fixe. */
  public resetResistance(): void {
    this.effort = null;
    this.hold = false;
    this.pushGradeImmediate(this.profile.fixedGrade);
  }
}

export const trainerStore = new TrainerStore();
