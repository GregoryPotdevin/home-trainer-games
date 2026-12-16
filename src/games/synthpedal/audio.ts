import type { LaneIndex } from './constants';
import type { SynthTrack } from './tracks';

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export interface SynthAudioEngine {
  syncState: (enabled: boolean, paused: boolean) => void;
  triggerEighthStep: (stepIndex: number, track: SynthTrack, intensity: number) => void;
  playNoteHit: (lane: LaneIndex, track: SynthTrack, combo: number, harmony: boolean) => void;
  playHoldTick: (lane: LaneIndex, track: SynthTrack, harmony: boolean) => void;
  playGateShatter: (lane: LaneIndex, track: SynthTrack, harmony: boolean) => void;
  playMiss: () => void;
  playTrackComplete: () => void;
  dispose: () => void;
}

export function createSynthAudio(): SynthAudioEngine {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let noiseBuffer: AudioBuffer | null = null;
  let disposed = false;
  let active = false;

  const ensureContext = (): AudioContext | null => {
    if (disposed || !active) return null;
    if (!ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
        masterGain = ctx.createGain();
        masterGain.gain.value = 0.24;
        masterGain.connect(ctx.destination);

        // Short white-noise buffer for soft synthwave snare/hat transients
        const len = Math.floor(ctx.sampleRate * 0.12);
        noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {
        /* wait for user gesture */
      });
    }
    return ctx;
  };

  const syncState = (enabled: boolean, paused: boolean): void => {
    const nextActive = enabled && !paused && !disposed;
    active = nextActive;
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(nextActive ? 0.24 : 0.0001, now, 0.025);
  };

  /** Pulsing 8th-note retro outrun bassline + light drum pulse */
  const triggerEighthStep = (stepIndex: number, track: SynthTrack, intensity: number): void => {
    const audio = ensureContext();
    if (!audio || !masterGain || audio.state !== 'running') return;

    const now = audio.currentTime;
    // 8 eighth-notes per bar (4 beats)
    const barIndex = Math.floor(stepIndex / 8) % track.bassProgression.length;
    const rootMidi = track.bassProgression[barIndex];
    const stepInBar = stepIndex % 8;
    // Subtle octave jump on offbeats for classic synthwave drive
    const noteMidi = stepInBar % 2 === 1 && intensity > 0.45 ? rootMidi + 12 : rootMidi;
    const freq = midiToFreq(noteMidi);

    // Sawtooth bass through resonant low-pass envelope
    const osc = audio.createOscillator();
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);

    const cutoffBase = 260 + intensity * 380;
    const cutoffPeak = 780 + intensity * 920;
    filter.type = 'lowpass';
    filter.Q.value = 3.2;
    filter.frequency.setValueAtTime(cutoffPeak, now);
    filter.frequency.exponentialRampToValueAtTime(cutoffBase, now + 0.16);

    const bassLevel = stepInBar % 2 === 0 ? 0.17 : 0.125;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(bassLevel, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.2);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    osc.start(now);
    osc.stop(now + 0.22);

    // Soft punchy kick on every beat (even eighth steps)
    if (stepInBar % 2 === 0) {
      const kickOsc = audio.createOscillator();
      const kickGain = audio.createGain();
      kickOsc.type = 'sine';
      kickOsc.frequency.setValueAtTime(118, now);
      kickOsc.frequency.exponentialRampToValueAtTime(38, now + 0.11);

      kickGain.gain.setValueAtTime(0.22, now);
      kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      kickOsc.connect(kickGain);
      kickGain.connect(masterGain);
      kickOsc.start(now);
      kickOsc.stop(now + 0.15);
    }

    // Crisp soft gated snare on beats 2 & 4 (steps 2 and 6)
    if ((stepInBar === 2 || stepInBar === 6) && noiseBuffer) {
      const noise = audio.createBufferSource();
      noise.buffer = noiseBuffer;
      const hp = audio.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 1850;
      hp.Q.value = 0.9;
      const ng = audio.createGain();
      ng.gain.setValueAtTime(0.08 + intensity * 0.04, now);
      ng.gain.exponentialRampToValueAtTime(0.0008, now + 0.1);

      noise.connect(hp);
      hp.connect(ng);
      ng.connect(masterGain);
      noise.start(now);
      noise.stop(now + 0.11);
    }
  };

  /** Sparkling synthwave arpeggio chime on Beat Note hit */
  const playNoteHit = (
    lane: LaneIndex,
    track: SynthTrack,
    combo: number,
    harmony: boolean
  ): void => {
    const audio = ensureContext();
    if (!audio || !masterGain || audio.state !== 'running') return;

    const now = audio.currentTime;
    const scale = track.scaleNotes;
    const baseIdx = (lane * 2 + (combo % 3)) % scale.length;
    const midi1 = scale[baseIdx];
    const midi2 = scale[(baseIdx + 2) % scale.length] + (harmony ? 12 : 0);

    const freqs = harmony ? [midiToFreq(midi1), midiToFreq(midi2)] : [midiToFreq(midi1)];

    for (let i = 0; i < freqs.length; i++) {
      const t = now + i * 0.035;
      const osc = audio.createOscillator();
      const filter = audio.createBiquadFilter();
      const g = audio.createGain();

      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freqs[i], t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3400, t);
      filter.frequency.exponentialRampToValueAtTime(900, t + 0.24);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.22 : 0.14, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.28);

      osc.connect(filter);
      filter.connect(g);
      g.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.3);
    }
  };

  /** Shimmering subtle pulse tick while sustaining a Hold Rail */
  const playHoldTick = (lane: LaneIndex, track: SynthTrack, harmony: boolean): void => {
    const audio = ensureContext();
    if (!audio || !masterGain || audio.state !== 'running') return;

    const now = audio.currentTime;
    const midi = track.scaleNotes[(lane * 2 + 1) % track.scaleNotes.length] + (harmony ? 12 : 0);
    const osc = audio.createOscillator();
    const g = audio.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(midiToFreq(midi), now);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);

    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  };

  /** Lush retro poly-chord shimmer when shattering a Neon Light Gate */
  const playGateShatter = (lane: LaneIndex, track: SynthTrack, harmony: boolean): void => {
    const audio = ensureContext();
    if (!audio || !masterGain || audio.state !== 'running') return;

    const now = audio.currentTime;
    const scale = track.scaleNotes;
    const idx = lane % scale.length;
    const chordMidis = [
      scale[idx],
      scale[(idx + 2) % scale.length],
      scale[(idx + 4) % scale.length] + (harmony ? 12 : 0),
    ];

    chordMidis.forEach((midi, i) => {
      const t = now + i * 0.028;
      const osc = audio.createOscillator();
      const filter = audio.createBiquadFilter();
      const g = audio.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(midiToFreq(midi), t);

      filter.type = 'lowpass';
      filter.Q.value = 2.0;
      filter.frequency.setValueAtTime(4200, t);
      filter.frequency.exponentialRampToValueAtTime(800, t + 0.48);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.13, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.5);

      osc.connect(filter);
      filter.connect(g);
      g.connect(masterGain!);
      osc.start(t);
      osc.stop(t + 0.52);
    });
  };

  /** Soft muted thump on miss */
  const playMiss = (): void => {
    const audio = ensureContext();
    if (!audio || !masterGain || audio.state !== 'running') return;

    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const g = audio.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.14);

    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);

    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  };

  /** Uplifting synthwave fanfare on stage clear */
  const playTrackComplete = (): void => {
    const audio = ensureContext();
    if (!audio || !masterGain || audio.state !== 'running') return;

    const now = audio.currentTime;
    const notes = [60, 64, 67, 72, 76];
    notes.forEach((midi, i) => {
      const t = now + i * 0.085;
      const osc = audio.createOscillator();
      const g = audio.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(midi), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.45);
      osc.connect(g);
      g.connect(masterGain!);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  };

  const dispose = (): void => {
    disposed = true;
    active = false;
    if (ctx) {
      const toClose = ctx;
      ctx = null;
      masterGain = null;
      noiseBuffer = null;
      toClose.close().catch(() => {
        /* ignore close errors */
      });
    }
  };

  return {
    syncState,
    triggerEighthStep,
    playNoteHit,
    playHoldTick,
    playGateShatter,
    playMiss,
    playTrackComplete,
    dispose,
  };
}
