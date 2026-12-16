import type { GameBridge } from '../../core/types';

export interface ChristmasAudio {
  playChaletChime: (stepIndex: number) => void;
  playTreeChime: () => void;
  playStarburstBlessing: () => void;
  playChapterCelebration: () => void;
  dispose: () => void;
}

// Warm winter D-major / pentatonic celesta scale (Hz)
const CELESTA_NOTES = [
  587.33, // D5
  659.25, // E5
  739.99, // F#5
  880.0, // A5
  987.77, // B5
  1174.66, // D6
  1318.51, // E6
  1479.98, // F#6
] as const;

/**
 * Procedural music-box & celesta Christmas chime engine.
 * Soft, sparkling, non-fatiguing, strictly gated by bridge.audio.isEnabled() and !bridge.isPaused().
 */
export function createChristmasAudio(bridge: GameBridge): ChristmasAudio {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let delayNode: DelayNode | null = null;
  let feedbackGain: GainNode | null = null;
  let delayWetGain: GainNode | null = null;
  let disposed = false;
  let lastChimeTime = 0;

  function ensureContext(): AudioContext | null {
    if (disposed || !bridge.audio.isEnabled() || bridge.isPaused()) {
      return null;
    }
    if (!ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
        masterGain = ctx.createGain();
        masterGain.gain.value = 0.24;

        // Warm gentle echo tail like a music box in a snowy valley
        delayNode = ctx.createDelay(0.6);
        delayNode.delayTime.value = 0.28;

        const dampFilter = ctx.createBiquadFilter();
        dampFilter.type = 'lowpass';
        dampFilter.frequency.value = 2600;

        feedbackGain = ctx.createGain();
        feedbackGain.gain.value = 0.3;

        delayWetGain = ctx.createGain();
        delayWetGain.gain.value = 0.34;

        masterGain.connect(ctx.destination);
        masterGain.connect(delayNode);
        delayNode.connect(dampFilter);
        dampFilter.connect(feedbackGain);
        feedbackGain.connect(delayNode);
        dampFilter.connect(delayWetGain);
        delayWetGain.connect(ctx.destination);
      } catch {
        ctx = null;
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function triggerBellNote(
    audioCtx: AudioContext,
    freq: number,
    startOffset: number,
    volume: number,
    duration: number,
  ): void {
    if (!masterGain) return;
    const now = audioCtx.currentTime + startOffset;

    // Fundamental pure celesta sine
    const osc1 = audioCtx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    // Subtle bell overtone (2x + tiny detune shimmer)
    const osc2 = audioCtx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2.002, now);

    // Sparkling music-box tine ping (4x harmonic, fast decay)
    const osc3 = audioCtx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 4.0, now);

    const g1 = audioCtx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(volume, now + 0.012);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const g2 = audioCtx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(volume * 0.22, now + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.55);

    const g3 = audioCtx.createGain();
    g3.gain.setValueAtTime(0.0001, now);
    g3.gain.linearRampToValueAtTime(volume * 0.09, now + 0.004);
    g3.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc1.connect(g1);
    osc2.connect(g2);
    osc3.connect(g3);

    g1.connect(masterGain);
    g2.connect(masterGain);
    g3.connect(masterGain);

    osc1.start(now);
    osc2.start(now);
    osc3.start(now);

    const stopAt = now + duration + 0.05;
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    osc3.stop(stopAt);
  }

  function playChaletChime(stepIndex: number): void {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const nowMs = performance.now();
    // Rate-limit overlapping chalet chimes gently when gliding fast
    if (nowMs - lastChimeTime < 130) return;
    lastChimeTime = nowMs;

    const note = CELESTA_NOTES[Math.abs(stepIndex) % CELESTA_NOTES.length];
    triggerBellNote(audioCtx, note, 0, 0.28, 1.35);
    // Occasional soft fifth shimmer
    if (stepIndex % 3 === 0) {
      triggerBellNote(audioCtx, note * 1.498, 0.07, 0.12, 1.1);
    }
  }

  function playTreeChime(): void {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    // Sparkling winter triad D5 -> F#5 -> A5 -> D6
    const notes = [587.33, 739.99, 880.0, 1174.66];
    notes.forEach((n, idx) => {
      triggerBellNote(audioCtx, n, idx * 0.085, 0.24, 1.6);
    });
  }

  function playStarburstBlessing(): void {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    // Lush celesta harp bloom: Dmaj9 chord arpeggio
    const chord = [293.66, 440.0, 587.33, 659.25, 739.99, 880.0, 1174.66, 1479.98];
    chord.forEach((freq, i) => {
      triggerBellNote(audioCtx, freq, i * 0.065, i < 2 ? 0.16 : 0.22, 2.2);
    });
  }

  function playChapterCelebration(): void {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    // Gentle music-box Christmas lullaby motif
    const melody: readonly [number, number][] = [
      [587.33, 0.0], // D5
      [739.99, 0.14], // F#5
      [880.0, 0.28], // A5
      [1174.66, 0.44], // D6
      [987.77, 0.62], // B5
      [880.0, 0.78], // A5
      [1174.66, 0.96], // D6
      [1479.98, 1.16], // F#6
    ];
    for (const [freq, offset] of melody) {
      triggerBellNote(audioCtx, freq, offset, 0.25, 2.0);
    }
    // Soft warm bass pad note
    triggerBellNote(audioCtx, 293.66, 0.0, 0.18, 2.6);
    triggerBellNote(audioCtx, 440.0, 0.44, 0.16, 2.4);
  }

  function dispose(): void {
    disposed = true;
    if (ctx) {
      try {
        masterGain?.disconnect();
        delayNode?.disconnect();
        feedbackGain?.disconnect();
        delayWetGain?.disconnect();
        void ctx.close();
      } catch {
        // Ignore cleanup errors on already closed context
      }
      ctx = null;
      masterGain = null;
      delayNode = null;
      feedbackGain = null;
      delayWetGain = null;
    }
  }

  return {
    playChaletChime,
    playTreeChime,
    playStarburstBlessing,
    playChapterCelebration,
    dispose,
  };
}
