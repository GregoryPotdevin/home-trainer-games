/* ===== SON : tout est synthétisé, aucun fichier ===== */
interface Lit {
  t: BiquadFilterNode;
  g: GainNode;
}
type NomLit = 'vent' | 'eau' | 'eau2' | 'pluie' | 'feuilles';
export interface Ambiance {
  vie: number;
  vent: number;
  pluie: number;
  eau: number;
  nuit: number;
}

export class Son {
  muet = false;
  vol = 0.7;
  mus = true;
  private ok = false;
  private tm = 0;
  private ctx!: AudioContext;
  private M!: GainNode;
  private echo!: GainNode;
  private n = {} as Record<NomLit, Lit>;
  demarrer() {
    if (this.ok) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const A = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!A) return;
    try {
      const c = (this.ctx = new A());
      const M = (this.M = c.createGain());
      M.gain.value = 0;
      const co = c.createDynamicsCompressor();
      M.connect(co);
      co.connect(c.destination);
      const L = c.sampleRate * 4,
        b = c.createBuffer(2, L, c.sampleRate);
      for (let k = 0; k < 2; k++) {
        const d = b.getChannelData(k);
        let p = 0;
        for (let i = 0; i < L; i++) {
          const w = Math.random() * 2 - 1;
          p = p * 0.97 + w * 0.03;
          d[i] = p * 3 + w * 0.12;
        }
        for (let i = 0; i < 4000; i++) d[i] = d[i] * (i / 4000) + d[L - 4000 + i] * (1 - i / 4000);
      }
      const lit = (type: BiquadFilterType, f: number, q: number): Lit => {
        const s = c.createBufferSource();
        s.buffer = b;
        s.loop = true;
        s.playbackRate.value = 0.8 + Math.random() * 0.4;
        const t = c.createBiquadFilter();
        t.type = type;
        t.frequency.value = f;
        t.Q.value = q;
        const g = c.createGain();
        g.gain.value = 0;
        s.connect(t);
        t.connect(g);
        g.connect(M);
        s.start(0, Math.random() * 3);
        return { t, g };
      };
      this.n.vent = lit('bandpass', 380, 0.6);
      this.n.eau = lit('bandpass', 1500, 0.8);
      this.n.eau2 = lit('lowpass', 520, 0.4);
      this.n.pluie = lit('highpass', 2600, 0.3);
      this.n.feuilles = lit('bandpass', 3300, 0.5);
      /* écho long et doux pour la musique */
      const d = c.createDelay(2),
        f = c.createGain(),
        lp = c.createBiquadFilter();
      d.delayTime.value = 0.62;
      f.gain.value = 0.52;
      lp.type = 'lowpass';
      lp.frequency.value = 1500;
      this.echo = c.createGain();
      this.echo.connect(d);
      d.connect(lp);
      lp.connect(f);
      f.connect(d);
      lp.connect(M);
      this.echo.connect(M);
      this.ok = true;
      this.reglage();
    } catch {
      this.ok = false;
    }
  }
  reglage() {
    if (this.ok) this.M.gain.setTargetAtTime(this.muet ? 0 : this.vol * 0.9, this.ctx.currentTime, 0.25);
  }
  /* e : {vie, vent, pluie, eau, nuit, jour} chaque valeur entre 0 et 1 */
  ambiance(e: Ambiance, dt: number) {
    if (!this.ok || this.muet) return;
    const t = this.ctx.currentTime,
      s = (n: NomLit, g: number) => this.n[n].g.gain.setTargetAtTime(g, t, 0.8);
    s('vent', 0.1 + 0.1 * e.vent + 0.05 * Math.sin(t * 0.21) + 0.03 * Math.sin(t * 0.53));
    this.n.vent.t.frequency.setTargetAtTime(300 + 190 * Math.sin(t * 0.13) + 260 * e.vent, t, 1);
    s('eau', 0.012 + 0.05 * e.eau);
    s('eau2', 0.05 * e.eau);
    this.n.eau.t.frequency.setTargetAtTime(1350 + 350 * Math.sin(t * 0.7), t, 0.4);
    s('pluie', 0.13 * e.pluie);
    s('feuilles', 0.035 * e.vie * (0.5 + 0.5 * e.vent));
    const ch = (p: number) => Math.random() < p * dt;
    if (ch(0.3 * e.vie * (1 - e.nuit) * (1 - e.pluie * 0.8))) this.oiseau();
    if (ch(1.1 * e.nuit * e.vie)) this.grillon();
    if (ch(0.8 * e.eau)) this.goutte();
    if (e.nuit > 0.5 && ch(0.15 * e.vie)) this.rainette();
    if (this.mus) {
      this.tm -= dt;
      if (this.tm < 0) {
        this.tm = 3.5 + Math.random() * 5;
        this.nappe(e);
      }
    }
  }
  private voix(f: number, d: number, type: OscillatorType = 'sine', dest?: AudioNode) {
    const c = this.ctx,
      o = c.createOscillator(),
      a = c.createGain(),
      t = c.currentTime;
    o.type = type;
    o.frequency.value = f;
    a.gain.setValueAtTime(0, t);
    o.connect(a);
    a.connect(dest || this.M);
    o.start(t);
    o.stop(t + d + 0.1);
    return { o, a, t };
  }
  private goutte() {
    const f = 600 + Math.random() * 900,
      v = this.voix(f, 0.14);
    v.o.frequency.exponentialRampToValueAtTime(f * 1.7, v.t + 0.09);
    v.a.gain.linearRampToValueAtTime(0.018 + Math.random() * 0.02, v.t + 0.008);
    v.a.gain.exponentialRampToValueAtTime(0.0001, v.t + 0.13);
  }
  private oiseau() {
    const c = this.ctx,
      p = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    if ('pan' in p) p.pan.value = Math.random() * 1.6 - 0.8;
    p.connect(this.echo);
    const b = 2100 + Math.random() * 1900,
      n = (2 + Math.random() * 5) | 0,
      k = Math.random(),
      am = 0.007 + Math.random() * 0.016;
    let t = c.currentTime + 0.02;
    for (let i = 0; i < n; i++) {
      const o = c.createOscillator(),
        g = c.createGain(),
        d = 0.05 + Math.random() * 0.1;
      const f = b * (1 + (k < 0.5 ? i * 0.05 : -i * 0.04) + Math.random() * 0.03);
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * (k < 0.33 ? 1.28 : k < 0.66 ? 0.8 : 1.1), t + d);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(am, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g);
      g.connect(p);
      o.start(t);
      o.stop(t + d + 0.02);
      t += d + 0.03 + Math.random() * 0.09;
    }
  }
  private grillon() {
    const c = this.ctx,
      f = 4100 + Math.random() * 500;
    let t = c.currentTime;
    for (let i = 0; i < 4; i++) {
      const o = c.createOscillator(),
        g = c.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.006, t + 0.01);
      g.gain.linearRampToValueAtTime(0, t + 0.04);
      o.connect(g);
      g.connect(this.M);
      o.start(t);
      o.stop(t + 0.05);
      t += 0.055;
    }
  }
  private rainette() {
    const v = this.voix(620 + Math.random() * 80, 0.22, 'triangle', this.echo);
    v.a.gain.linearRampToValueAtTime(0.014, v.t + 0.03);
    v.a.gain.exponentialRampToValueAtTime(0.0001, v.t + 0.2);
  }
  private note(f: number, g: number, d: number, a = 0.02) {
    const v = this.voix(f, d, 'sine', this.echo),
      w = this.voix(f * 2.005, d * 0.6, 'sine', this.echo);
    v.a.gain.linearRampToValueAtTime(g, v.t + a);
    v.a.gain.exponentialRampToValueAtTime(0.0001, v.t + d);
    w.a.gain.linearRampToValueAtTime(g * 0.18, w.t + a);
    w.a.gain.exponentialRampToValueAtTime(0.0001, w.t + d * 0.6);
  }
  private nappe(e: Ambiance) {
    const G =
      e.nuit > 0.5 ? [146.8, 174.6, 220, 261.6, 293.7, 349.2] : [146.8, 196, 220, 246.9, 293.7, 329.6, 440];
    const k = Math.random() < 0.4 ? 2 : 1;
    for (let i = 0; i < k; i++)
      this.note(
        G[(Math.random() * G.length) | 0] * (Math.random() < 0.25 ? 2 : 1),
        0.03,
        5 + Math.random() * 3,
        1.2 + Math.random(),
      );
  }
  carillon(grand = false) {
    if (!this.ok || this.muet) return;
    const N = grand ? [293.7, 440, 587.3, 740, 880] : [440, 587.3, 659.3];
    N.forEach((f, i) =>
      setTimeout(
        () => this.ok && this.note(f, grand ? 0.055 : 0.032, grand ? 4 : 2.6),
        i * (grand ? 170 : 120),
      ),
    );
  }

  fermer() {
    if (this.ok) this.ctx.close().catch(() => {});
    this.ok = false;
  }
}
