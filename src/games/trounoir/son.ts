import type { SoundEngine } from '../../core/types';

/** Sons synthétisés propres au jeu : bourdon grave, déglutitions, grondements. */
export interface Son {
  debloquer: () => void;
  /** À appeler régulièrement : intensité 0..1, échelle 0..7, tension 0..1 (gros morceau), allure 0..2 (vent). */
  ambiance: (intensite: number, echelle: number, tension: number, actif: boolean, allure: number) => void;
  gober: (taille: number) => void;
  morceauDebut: () => void;
  ceder: () => void;
  dezoom: () => void;
  bigbang: () => void;
  rot: () => void;
  upgrade: () => void;
  dispose: () => void;
}

export function creerSon(moteur: SoundEngine): Son {
  let ctx: AudioContext | null = null;
  let maitre: GainNode | null = null;
  let bourdon: { o1: OscillatorNode; o2: OscillatorNode; g: GainNode; f: BiquadFilterNode; vib: OscillatorNode; vibG: GainNode } | null = null;
  let bruitTampon: AudioBuffer | null = null;
  let vent: { s: AudioBufferSourceNode; f: BiquadFilterNode; g: GainNode } | null = null;

  const pret = (): AudioContext | null => {
    if (!moteur.isEnabled()) {
      if (maitre && ctx) maitre.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      return null;
    }
    if (!ctx || ctx.state !== 'running') return null;
    maitre!.gain.setTargetAtTime(0.55, ctx.currentTime, 0.1);
    return ctx;
  };

  const debloquer = () => {
    try {
      if (!ctx) {
        ctx = new AudioContext();
        maitre = ctx.createGain();
        maitre.gain.value = 0;
        const comp = ctx.createDynamicsCompressor();
        maitre.connect(comp);
        comp.connect(ctx.destination);
        bruitTampon = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = bruitTampon.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const vs = ctx.createBufferSource();
        vs.buffer = bruitTampon;
        vs.loop = true;
        const vf = ctx.createBiquadFilter();
        vf.type = 'bandpass';
        vf.Q.value = 0.6;
        vf.frequency.value = 300;
        const vg = ctx.createGain();
        vg.gain.value = 0;
        vs.connect(vf);
        vf.connect(vg);
        vg.connect(maitre);
        vs.start();
        vent = { s: vs, f: vf, g: vg };
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 160;
        const g = ctx.createGain();
        g.gain.value = 0;
        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        o1.type = 'sawtooth';
        o2.type = 'triangle';
        o1.frequency.value = 55;
        o2.frequency.value = 55.6;
        const vib = ctx.createOscillator();
        vib.frequency.value = 5;
        const vibG = ctx.createGain();
        vibG.gain.value = 0;
        vib.connect(vibG);
        vibG.connect(o1.frequency);
        o1.connect(f);
        o2.connect(f);
        f.connect(g);
        g.connect(maitre);
        o1.start();
        o2.start();
        vib.start();
        bourdon = { o1, o2, g, f, vib, vibG };
      }
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    } catch {
      /* pas de son : le jeu continue */
    }
  };

  const note = (type: OscillatorType, f1: number, f2: number, dur: number, vol: number, quand = 0) => {
    const c = pret();
    if (!c || !maitre) return;
    const t = c.currentTime + quand;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f1, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(12, f2), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(maitre);
    o.start(t);
    o.stop(t + dur + 0.05);
  };

  const souffle = (f1: number, f2: number, dur: number, vol: number, q = 1) => {
    const c = pret();
    if (!c || !maitre || !bruitTampon) return;
    const t = c.currentTime;
    const s = c.createBufferSource();
    s.buffer = bruitTampon;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(f1, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(maitre);
    s.start(t);
    s.stop(t + dur + 0.05);
  };

  return {
    debloquer,
    ambiance: (i, echelle, tension, actif, allure) => {
      const c = pret();
      if (!c || !bourdon) return;
      const t = c.currentTime;
      const f = 62 * Math.pow(2, -echelle / 9) * (1 + tension * 0.35);
      bourdon.o1.frequency.setTargetAtTime(f, t, 0.4);
      bourdon.o2.frequency.setTargetAtTime(f * 1.503, t, 0.4);
      bourdon.f.frequency.setTargetAtTime(110 + i * 260 + tension * 380, t, 0.3);
      bourdon.vibG.gain.setTargetAtTime(tension * 5, t, 0.3);
      bourdon.g.gain.setTargetAtTime(actif ? 0.05 + i * 0.07 + tension * 0.06 : 0.0, t, 0.5);
      vent?.f.frequency.setTargetAtTime(220 + allure * 620, t, 0.25);
      vent?.g.gain.setTargetAtTime(actif ? Math.min(0.2, allure * allure * 0.085) : 0, t, 0.3);
    },
    gober: (taille) => {
      const f = 520 / (0.6 + taille * 0.35);
      note('sine', f * (0.9 + Math.random() * 0.2), f * 0.28, 0.24, 0.2);
      note('sine', f * 0.5, f * 1.5, 0.09, 0.1, 0.2);
    },
    morceauDebut: () => {
      note('sawtooth', 58, 92, 1.4, 0.16);
      note('square', 116, 174, 0.25, 0.05, 0.1);
      note('square', 116, 174, 0.25, 0.05, 0.5);
    },
    ceder: () => {
      souffle(2600, 90, 1.1, 0.45, 0.8);
      note('sine', 190, 26, 1.3, 0.55, 0.15);
      note('triangle', 392, 784, 0.35, 0.12, 0.5);
      note('triangle', 494, 988, 0.4, 0.1, 0.62);
    },
    dezoom: () => {
      souffle(300, 4200, 3.6, 0.32, 0.7);
      note('sawtooth', 220, 30, 4.2, 0.2);
      [262, 330, 392, 523, 659].forEach((f, k) => note('triangle', f, f * 1.01, 1.1, 0.09, 2.6 + k * 0.16));
    },
    bigbang: () => {
      souffle(60, 7000, 2.6, 0.6, 0.4);
      note('sine', 42, 24, 4, 0.7);
      [131, 196, 262, 392, 523, 784].forEach((f, k) => note('triangle', f, f, 3, 0.08, 0.6 + k * 0.22));
    },
    rot: () => {
      note('sawtooth', 92, 48, 0.5, 0.2);
      note('square', 70, 40, 0.42, 0.07, 0.06);
    },
    upgrade: () => {
      note('triangle', 523, 659, 0.16, 0.1);
      note('triangle', 784, 1046, 0.26, 0.1, 0.12);
    },
    dispose: () => {
      try {
        bourdon?.o1.stop();
        bourdon?.o2.stop();
        bourdon?.vib.stop();
        vent?.s.stop();
        void ctx?.close();
      } catch {
        /* déjà fermé */
      }
      ctx = null;
    },
  };
}
