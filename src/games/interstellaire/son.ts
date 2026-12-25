/* Ambiance du vaisseau, synthétisée. Suit le réglage de son du socle. */
export const Son = {
  ctx: null as AudioContext | null, m: null as unknown as GainNode, f: null as unknown as BiquadFilterNode, g: null as unknown as GainNode, o: [] as [OscillatorNode, number][], actif: true,
  init() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try {
      const c = this.ctx = new AudioContext(), m = this.m = c.createGain(); m.gain.value = this.actif ? .5 : 0; m.connect(c.destination);
      const f = this.f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 120; const g = this.g = c.createGain(); g.gain.value = 0; f.connect(g).connect(m);
      this.o = [46, 46.6, 92.3].map((h, i) => { const o = c.createOscillator(); o.type = i < 2 ? 'sawtooth' : 'triangle'; o.frequency.value = h; o.connect(f); o.start(); return [o, h] as [OscillatorNode, number]; });
    } catch { this.ctx = null; }
  },
  muet(b: boolean) { if (this.actif === !b) return; this.actif = !b; if (this.ctx) this.m.gain.setTargetAtTime(b ? 0 : .5, this.ctx.currentTime, .05); },
  moteur(rel: number, marche: boolean) { if (!this.ctx) return; const t = this.ctx.currentTime; this.g.gain.setTargetAtTime(marche ? .05 + .09 * Math.min(1.2, rel) : 0, t, .4); this.f.frequency.setTargetAtTime(90 + 340 * rel, t, .4); this.o.forEach(([o, h]) => o.frequency.setTargetAtTime(h * (1 + .35 * rel), t, .5)); },
  note(h: number, d = .18, t0 = 0, v = .22, type: OscillatorType = 'sine') { if (!this.ctx) return; const c = this.ctx, t = c.currentTime + t0, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = h; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .015); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(this.m); o.start(t); o.stop(t + d + .05); },
  bip() { this.note(660, .1, 0, .14); },
  monte() { [440, 587, 880].forEach((h, i) => this.note(h, .25, i * .1)); },
  descend() { [660, 494, 392].forEach((h, i) => this.note(h, .3, i * .12, .16)); },
  gain() { this.note(988, .12, 0, .1); this.note(1319, .2, .08, .1); },
  alerte() { [0, .22, .44].forEach(t => this.note(330, .16, t, .2, 'square')); },
  arrivee() { [392, 523, 659, 784, 1047].forEach((h, i) => this.note(h, .7, i * .16, .18, 'triangle')); },
  fermer() { void this.ctx?.close(); this.ctx = null; },
};
