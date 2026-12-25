/**
 * Web Bluetooth FTMS (0x1826) + Cycling Power (0x1818) client
 * Tuned for Elite Direto XR / XR-T and standard smart trainers (Wahoo, Tacx, Saris).
 */

const FTMS_SERVICE = 0x1826;
const INDOOR_BIKE_DATA = 0x2ad2;
const FTMS_CONTROL_POINT = 0x2ad9;

const CYCLING_POWER_SERVICE = 0x1818;
const CYCLING_POWER_MEASUREMENT = 0x2a63;

export interface RawBleTelemetry {
  power?: number;
  cadence?: number;
  speedKmh?: number;
  heartRate?: number;
}

export interface BleCallbacks {
  onTelemetry: (data: RawBleTelemetry) => void;
  onDisconnect: () => void;
  onStatus?: (msg: string) => void;
}

// Web Bluetooth minimal typings so TypeScript compiles cleanly without extra @types packages
interface WebBleDevice extends EventTarget {
  name?: string;
  gatt?: WebBleGattServer;
}
interface WebBleGattServer {
  connected: boolean;
  connect: () => Promise<WebBleGattServer>;
  disconnect: () => void;
  getPrimaryService: (uuid: number | string) => Promise<WebBleService>;
}
interface WebBleService {
  getCharacteristic: (uuid: number | string) => Promise<WebBleCharacteristic>;
}
interface WebBleCharacteristic extends EventTarget {
  value?: DataView;
  startNotifications: () => Promise<WebBleCharacteristic>;
  stopNotifications: () => Promise<WebBleCharacteristic>;
  writeValue: (value: BufferSource) => Promise<void>;
  writeValueWithResponse?: (value: BufferSource) => Promise<void>;
}

export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

/**
 * Parse Bluetooth SIG FTMS Indoor Bike Data (0x2AD2) payload according to spec v1.0.
 */
export function parseIndoorBikeData(dv: DataView): RawBleTelemetry {
  if (dv.byteLength < 2) return {};
  const flags = dv.getUint16(0, true);
  let offset = 2;
  const out: RawBleTelemetry = {};

  // Bit 0: More Data (INVERTED! 0 = Instantaneous Speed present, 1 = not present)
  if ((flags & 0x0001) === 0 && offset + 2 <= dv.byteLength) {
    out.speedKmh = dv.getUint16(offset, true) * 0.01;
    offset += 2;
  }
  // Bit 1: Average Speed present
  if ((flags & 0x0002) !== 0) offset += 2;

  // Bit 2: Instantaneous Cadence present (uint16, 0.5 rpm resolution)
  if ((flags & 0x0004) !== 0 && offset + 2 <= dv.byteLength) {
    out.cadence = dv.getUint16(offset, true) * 0.5;
    offset += 2;
  }
  // Bit 3: Average Cadence present
  if ((flags & 0x0008) !== 0) offset += 2;

  // Bit 4: Total Distance present (uint24 = 3 bytes)
  if ((flags & 0x0010) !== 0) offset += 3;

  // Bit 5: Resistance Level present (sint16)
  if ((flags & 0x0020) !== 0) offset += 2;

  // Bit 6: Instantaneous Power present (sint16, 1 W)
  if ((flags & 0x0040) !== 0 && offset + 2 <= dv.byteLength) {
    out.power = Math.max(0, dv.getInt16(offset, true));
    offset += 2;
  }
  // Bit 7: Average Power present
  if ((flags & 0x0080) !== 0) offset += 2;

  // Bit 8: Expended Energy present (uint16 + uint16 + uint8 = 5 bytes)
  if ((flags & 0x0100) !== 0) offset += 5;

  // Bit 9: Heart Rate present (uint8)
  if ((flags & 0x0200) !== 0 && offset + 1 <= dv.byteLength) {
    const hr = dv.getUint8(offset);
    if (hr > 30 && hr < 240) out.heartRate = hr;
  }

  return out;
}

export class SmartTrainerBluetooth {
  private device: WebBleDevice | null = null;
  private controlPoint: WebBleCharacteristic | null = null;
  private writeQueue: Promise<void> = Promise.resolve();
  private hasControl = false;

  // For CPS cadence fallback calculation
  private lastCrankRevs: number | null = null;
  private lastCrankTime: number | null = null;

  public get deviceName(): string | null {
    return this.device?.name ?? null;
  }

  public get supportsResistanceControl(): boolean {
    return Boolean(this.controlPoint && this.hasControl);
  }

  public async connect(callbacks: BleCallbacks): Promise<string> {
    if (!isWebBluetoothSupported()) {
      throw new Error(
        'Web Bluetooth non disponible. Utilisez Google Chrome ou Edge (en HTTPS ou localhost).'
      );
    }

    const ble = (navigator as unknown as {
      bluetooth: {
        requestDevice: (opts: unknown) => Promise<WebBleDevice>;
      };
    }).bluetooth;

    callbacks.onStatus?.('Recherche du home trainer (Direto XR-T / FTMS)…');

    const device = await ble.requestDevice({
      filters: [
        { services: [FTMS_SERVICE] },
        { services: [CYCLING_POWER_SERVICE] },
        { namePrefix: 'DIRETO' },
        { namePrefix: 'ELITE' },
        { namePrefix: 'KICKR' },
        { namePrefix: 'TACX' },
      ],
      optionalServices: [FTMS_SERVICE, CYCLING_POWER_SERVICE],
    });

    this.device = device;
    device.addEventListener('gattserverdisconnected', () => {
      this.controlPoint = null;
      this.hasControl = false;
      callbacks.onDisconnect();
    });

    callbacks.onStatus?.(`Connexion à ${device.name || 'Smart Trainer'}…`);
    const server = await device.gatt!.connect();

    let subscribedAny = false;

    // 1. Primary: FTMS (0x1826) — native protocol of Elite Direto XR-T
    try {
      const ftms = await server.getPrimaryService(FTMS_SERVICE);
      const bikeData = await ftms.getCharacteristic(INDOOR_BIKE_DATA);
      bikeData.addEventListener('characteristicvaluechanged', (ev) => {
        const dv = (ev.target as WebBleCharacteristic).value;
        if (!dv) return;
        const parsed = parseIndoorBikeData(dv);
        callbacks.onTelemetry(parsed);
      });
      await bikeData.startNotifications();
      subscribedAny = true;

      // Control Point (0x2AD9) for road gradient / resistance feedback
      try {
        const cp = await ftms.getCharacteristic(FTMS_CONTROL_POINT);
        cp.addEventListener('characteristicvaluechanged', (ev) => {
          const dv = (ev.target as WebBleCharacteristic).value;
          // Réponse 0x80 avec le code 5 : contrôle perdu, on le redemande
          if (dv && dv.byteLength >= 3 && dv.getUint8(0) === 0x80 && dv.getUint8(2) === 5) {
            void this.enqueueWrite(new Uint8Array([0x00]));
          }
        });
        await cp.startNotifications(); // Required by Elite Direto XR-T before Request Control
        this.controlPoint = cp;
        await this.enqueueWrite(new Uint8Array([0x00])); // 0x00 Request Control
        await this.enqueueWrite(new Uint8Array([0x07])); // 0x07 Start or Resume
        this.hasControl = true;
        // Le home trainer peut garder la charge de la séance précédente : on libère le frein tout de suite
        await this.release();
        callbacks.onStatus?.('FTMS connecté (résistance au minimum)');
      } catch {
        callbacks.onStatus?.('FTMS lecture seule (résistance non contrôlable)');
      }
    } catch {
      // Fall back to Cycling Power Service below
    }

    // 2. Fallback / Supplement: Cycling Power Service (0x1818)
    if (!subscribedAny) {
      const cps = await server.getPrimaryService(CYCLING_POWER_SERVICE);
      const cpm = await cps.getCharacteristic(CYCLING_POWER_MEASUREMENT);
      cpm.addEventListener('characteristicvaluechanged', (ev) => {
        const dv = (ev.target as WebBleCharacteristic).value;
        if (!dv || dv.byteLength < 4) return;
        const parsed = this.parseCyclingPower(dv);
        callbacks.onTelemetry(parsed);
      });
      await cpm.startNotifications();
      subscribedAny = true;
      callbacks.onStatus?.('Capteur de puissance BLE connecté');
    }

    if (!subscribedAny) {
      throw new Error('Aucun service FTMS ou Cycling Power trouvé sur cet appareil.');
    }

    return device.name || 'Smart Trainer';
  }

  private parseCyclingPower(dv: DataView): RawBleTelemetry {
    const flags = dv.getUint16(0, true);
    const power = Math.max(0, dv.getInt16(2, true));
    let offset = 4;
    const out: RawBleTelemetry = { power };

    if (flags & 0x0001) offset += 1; // Pedal power balance
    if (flags & 0x0004) offset += 2; // Accumulated torque
    if (flags & 0x0010) offset += 6; // Wheel revolution data
    if ((flags & 0x0020) && offset + 4 <= dv.byteLength) {
      const crankRevs = dv.getUint16(offset, true);
      const crankTime = dv.getUint16(offset + 2, true); // 1/1024 sec
      if (this.lastCrankRevs !== null && this.lastCrankTime !== null) {
        const dRevs = (crankRevs - this.lastCrankRevs + 65536) & 0xffff;
        const dTime = (crankTime - this.lastCrankTime + 65536) & 0xffff;
        if (dTime > 0 && dRevs > 0 && dRevs < 20) {
          out.cadence = Math.min(160, (dRevs / (dTime / 1024)) * 60);
        }
      }
      this.lastCrankRevs = crankRevs;
      this.lastCrankTime = crankTime;
    }
    return out;
  }

  /**
   * Send FTMS Indoor Bike Simulation Parameters (0x11) to Direto XR-T.
   * Grade is clamped to [-8%, +18%] for smooth physical feedback.
   */
  public setSimulationGrade(gradePercent: number, windMps = 0): void {
    if (!this.controlPoint || !this.hasControl) return;
    const clampedGrade = Math.max(-4, Math.min(12, gradePercent));
    const clampedWind = Math.max(-10, Math.min(15, windMps));

    const buf = new ArrayBuffer(7);
    const view = new DataView(buf);
    view.setUint8(0, 0x11); // OpCode: Set Indoor Bike Simulation Parameters
    view.setInt16(1, Math.round(clampedWind * 1000), true); // 0.001 m/s
    view.setInt16(3, Math.round(clampedGrade * 100), true); // 0.01 %
    view.setUint8(5, 30); // Crr = 0.0030 (smooth indoor roll)
    view.setUint8(6, 35); // Cw = 0.35 kg/m (light aero drag)

    void this.enqueueWrite(new Uint8Array(buf));
  }

  /**
   * Résistance minimale : descente simulée, sans roulement ni air.
   */
  public release(): Promise<void> {
    if (!this.controlPoint || !this.hasControl) return Promise.resolve();
    const view = new DataView(new ArrayBuffer(7));
    view.setUint8(0, 0x11);
    view.setInt16(3, -1000, true); // -10 %
    return this.enqueueWrite(new Uint8Array(view.buffer));
  }

  /**
   * Optional ERG mode target power (0x05).
   */
  public setTargetPower(watts: number): void {
    if (!this.controlPoint || !this.hasControl) return;
    const clamped = Math.max(40, Math.min(1200, Math.round(watts)));
    const buf = new ArrayBuffer(3);
    const view = new DataView(buf);
    view.setUint8(0, 0x05);
    view.setInt16(1, clamped, true);
    void this.enqueueWrite(new Uint8Array(buf));
  }

  private enqueueWrite(payload: Uint8Array): Promise<void> {
    const cp = this.controlPoint;
    const gatt = this.device?.gatt;
    this.writeQueue = this.writeQueue
      .then(async () => {
        if (!cp || !gatt?.connected) return;
        const ab = payload.buffer.slice(
          payload.byteOffset,
          payload.byteOffset + payload.byteLength
        ) as ArrayBuffer;
        if (cp.writeValueWithResponse) {
          await cp.writeValueWithResponse(ab);
        } else {
          await cp.writeValue(ab);
        }
      })
      .catch(() => {
        // Ignore transient GATT busy errors without killing the ride
      });
    return this.writeQueue;
  }

  public disconnect(): void {
    // Libère le frein avant de couper, sinon la charge peut rester pour la prochaine séance
    const gatt = this.device?.gatt;
    const timeout = new Promise<void>((resolve) => setTimeout(resolve, 1500));
    void Promise.race([this.release(), timeout]).then(() => {
      try {
        gatt?.disconnect();
      } catch {
        // ignore
      }
    });
    this.device = null;
    this.controlPoint = null;
    this.hasControl = false;
  }
}
