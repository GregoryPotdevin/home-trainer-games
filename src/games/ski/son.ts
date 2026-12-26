/** Sons entièrement synthétisés : vent, neige, télésiège, cloches, avalanche. */
interface Lit {
  f: BiquadFilterNode;
  g: GainNode;
}
export interface Ambiance {
  /** Vitesse ressentie, 0 à 2. */
  allure: number;
  /** Appui dans le virage, 0 à 1. */
  carre: number;
  telesiege: number;
  avalanche: number;
  nuit: number;
  air: boolean;
  /** Public, 0 à 1. */
  foule: number;
  /** Battement de course, 0 à 1. */
  tension: number;
}

export class Son {
  private ctx: AudioContext | null = null;
  private maitre!: GainNode;
  private echo!: GainNode;
  private lits: Record<string, Lit> = {};
  private tNote = 2;
  private tPouls = 0;
  private temps = 0;
  private tCloche = 0;
  private actif: () => boolean;

  constructor(actif: () => boolean) {
    this.actif = actif;
  }

  demarrer(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    try {
      const c = (this.ctx = new AudioContext());
      this.maitre = c.createGain();
      this.maitre.gain.value = 0;
      const co = c.createDynamicsCompressor();
      this.maitre.connect(co);
      co.connect(c.destination);
      const n = c.sampleRate * 4;
      const b = c.createBuffer(2, n, c.sampleRate);
      for (let k = 0; k < 2; k++) {
        const d = b.getChannelData(k);
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        for (let i = 0; i < 4000; i++) d[i] = d[i] * (i / 4000) + d[n - 4000 + i] * (1 - i / 4000);
      }
      const lit = (type: BiquadFilterType, freq: number, q: number): Lit => {
        const s = c.createBufferSource();
        s.buffer = b;
        s.loop = true;
        const f = c.createBiquadFilter();
        f.type = type;
        f.frequency.value = freq;
        f.Q.value = q;
        const g = c.createGain();
        g.gain.value = 0;
        s.connect(f);
        f.connect(g);
        g.connect(this.maitre);
        s.start(0, Math.random() * 3);
        return { f, g };
      };
      this.lits = {
        vent: lit('bandpass', 420, 0.7), siffle: lit('bandpass', 1500, 5), neige: lit('bandpass', 2600, 0.5),
        cable: lit('lowpass', 120, 3), gronde: lit('lowpass', 90, 0.8), foule: lit('bandpass', 900, 0.9),
      };
      const d = c.createDelay(1.5);
      d.delayTime.value = 0.41;
      const r = c.createGain();
      r.gain.value = 0.42;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1900;
      this.echo = c.createGain();
      this.echo.connect(this.maitre);
      this.echo.connect(d);
      d.connect(lp);
      lp.connect(r);
      r.connect(d);
      lp.connect(this.maitre);
    } catch {
      this.ctx = null;
    }
  }

  animer(a: Ambiance | null, dt: number): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    this.maitre.gain.setTargetAtTime(this.actif() && a ? 0.8 : 0, t, 0.2);
    if (!a) return;
    const v = Math.min(1.8, a.allure);
    const rafale = Math.sin(t * 0.7) * 0.5 + Math.sin(t * 1.9) * 0.3;
    const g = (n: string, x: number, f?: number, k = 0.12) => {
      this.lits[n].g.gain.setTargetAtTime(Math.max(0, x), t, k);
      if (f) this.lits[n].f.frequency.setTargetAtTime(f, t, 0.15);
    };
    g('vent', 0.05 + 0.02 * rafale + 0.3 * v * v * (a.air ? 1.25 : 1), 330 + 640 * v + 70 * rafale);
    g('siffle', 0.09 * Math.max(0, v - 0.45) ** 1.5, 1000 + 1100 * v + 120 * rafale);
    g('neige', a.air ? 0 : (0.03 + 0.16 * a.carre) * Math.min(1, v * 1.4), 1900 + 1700 * a.carre, 0.05);
    g('cable', 0.22 * a.telesiege, 95 + 26 * a.telesiege, 0.4);
    g('gronde', 0.95 * a.avalanche, 70 + 60 * a.avalanche, 0.5);
    g('foule', a.foule * (0.2 + 0.07 * Math.sin(t * 5.3) + 0.05 * Math.sin(t * 8.9)), 800 + 260 * Math.sin(t * 1.3), 0.25);
    this.tCloche -= dt * a.foule;
    if (a.foule > 0.1 && this.tCloche < 0) {
      this.tCloche = 0.1 + Math.random() * 0.25;
      this.note([1046, 1244, 932][Math.floor(Math.random() * 3)], 0.02 * a.foule, 0.35, 0.003);
    }
    // Pouls de course : grosse caisse, basse, et contretemps quand ça va vite
    this.tPouls -= dt;
    if (a.tension > 0.05 && this.tPouls < 0) {
      this.tPouls = 0.42 - 0.1 * a.tension;
      this.temps++;
      if (this.temps % 2) this.note(52, 0.2 * a.tension, 0.28, 0.003);
      else this.note([98, 98, 116.5, 87.3][(this.temps >> 3) % 4], 0.055 * a.tension, 0.34, 0.004);
    }
    this.tNote -= dt * (1 - a.tension);
    if (this.tNote < 0) {
      this.tNote = 2.6 + Math.random() * 4;
      const G = a.nuit > 0.6 ? [196, 233.1, 293.7, 349.2, 392] : [196, 246.9, 293.7, 329.6, 392, 493.9];
      const k = Math.random() < 0.45 ? 2 : 1;
      for (let i = 0; i < k; i++) this.note(G[Math.floor(Math.random() * G.length)], 0.022, 4.5, 0.9);
    }
  }

  private note(f: number, vol: number, duree: number, attaque = 0.006, retard = 0): void {
    const c = this.ctx;
    if (!c || !this.actif()) return;
    const t = c.currentTime + retard;
    for (const [m, a] of [[1, 1], [2.01, 0.3], [2.98, 0.12]]) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.value = f * m;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol * a, t + attaque);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duree / m ** 0.5);
      o.connect(g);
      g.connect(this.echo);
      o.start(t);
      o.stop(t + duree + 0.1);
    }
  }

  carillon(grand = false): void {
    (grand ? [392, 493.9, 587.3, 784, 987.8] : [493.9, 587.3, 784]).forEach((f, i) => this.note(f, 0.075, grand ? 2.6 : 1.7, 0.005, i * 0.13));
  }
  /** Portillon de départ : trois bips courts, un long. */
  depart(): void {
    this.note(1174.7, 0.11, 1.1, 0.003);
    this.note(587.3, 0.08, 0.9, 0.003);
  }
  cloche(): void {
    for (let i = 0; i < 3; i++) this.note(220, 0.09, 4.5, 0.004, i * 1.5);
  }
  pylone(): void {
    this.note(74, 0.07, 0.3, 0.004);
    this.note(74, 0.05, 0.3, 0.004, 0.16);
  }
  compte(fort: boolean): void {
    this.note(fort ? 880 : 587.3, 0.09, fort ? 0.8 : 0.25);
  }
  reception(force: number): void {
    const c = this.ctx;
    if (!c || !this.actif()) return;
    const n = this.lits.neige.g.gain;
    n.cancelScheduledValues(c.currentTime);
    n.setValueAtTime(0.2 + 0.4 * force, c.currentTime);
    this.note(58, 0.16 + 0.14 * force, 0.4);
  }
  fusee(): void {
    this.note(52 + Math.random() * 18, 0.13, 0.9, 0.004, 0.25);
  }

  fermer(): void {
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
