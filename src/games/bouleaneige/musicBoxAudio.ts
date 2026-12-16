/**
 * Gentle procedural Web Audio Christmas Music-Box & Celesta synthesizer.
 * Plays soft plucked brass-comb music-box chimes stepping peacefully forward
 * in sync with pedaling cadence, plus sparkling celesta unlock arpeggios.
 */
export interface MusicBoxAudio {
  update: (dt: number, cadenceRpm: number, isPedaling: boolean, audioEnabled: boolean, paused: boolean) => void;
  playStructureUnlock: (levelUp: boolean, audioEnabled: boolean, paused: boolean) => void;
  playSwirlBurst: (audioEnabled: boolean, paused: boolean) => void;
  reset: () => void;
  dispose: () => void;
}

// Peaceful winter music-box waltz in F major (MIDI notes, gentle upper celesta register)
// 32-step looping melody + soft companion bass/harmony notes (null = gentle rest)
const MELODY_STEPS: readonly { note: number; harmony?: number }[] = [
  { note: 72, harmony: 60 }, // C5 + C4
  { note: 77 }, // F5
  { note: 81 }, // A5
  { note: 79, harmony: 64 }, // G5 + E4
  { note: 77 }, // F5
  { note: 76 }, // E5
  { note: 74, harmony: 62 }, // D5 + D4
  { note: 77 }, // F5
  { note: 81 }, // A5
  { note: 84, harmony: 65 }, // C6 + F4
  { note: 81 }, // A5
  { note: 79 }, // G5
  { note: 77, harmony: 65 }, // F5 + F4
  { note: 74 }, // D5
  { note: 72 }, // C5
  { note: 76, harmony: 60 }, // E5 + C4
  { note: 77, harmony: 65 }, // F5 + F4
  { note: 81 }, // A5
  { note: 86, harmony: 62 }, // D6 + D4
  { note: 84 }, // C6
  { note: 82 }, // Bb5
  { note: 81, harmony: 65 }, // A5 + F4
  { note: 79 }, // G5
  { note: 77 }, // F5
  { note: 79, harmony: 60 }, // G5 + C4
  { note: 81 }, // A5
  { note: 79 }, // G5
  { note: 76, harmony: 64 }, // E5 + E4
  { note: 74 }, // D5
  { note: 76 }, // E5
  { note: 77, harmony: 65 }, // F5 + F4
  { note: 81, harmony: 69 }, // A5 + A4
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function createMusicBoxAudio(): MusicBoxAudio {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let stepIndex = 0;
  let noteAccum = 0;
  let disposed = false;

  const ensureContext = (): AudioContext | null => {
    if (disposed) return null;
    if (!ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      ctx = new AudioCtor();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.24;
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Browser autoplay policy; will resume cleanly after next user interaction
      });
    }
    return ctx;
  };

  const pluckTine = (
    audioCtx: AudioContext,
    freq: number,
    startTime: number,
    volume: number,
    duration = 1.65,
  ) => {
    if (!masterGain) return;

    const noteGain = audioCtx.createGain();
    noteGain.gain.setValueAtTime(0.0001, startTime);
    noteGain.gain.linearRampToValueAtTime(volume, startTime + 0.009);
    noteGain.gain.exponentialRampToValueAtTime(volume * 0.28, startTime + 0.24);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    noteGain.connect(masterGain);

    // Pure celesta/music-box fundamental sine
    const osc1 = audioCtx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc1.connect(noteGain);

    // Delicate metallic tine overtone (2x harmonic, decaying faster)
    const overtoneGain = audioCtx.createGain();
    overtoneGain.gain.setValueAtTime(0.0001, startTime);
    overtoneGain.gain.linearRampToValueAtTime(volume * 0.22, startTime + 0.006);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.35);
    overtoneGain.connect(masterGain);

    const osc2 = audioCtx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2.0, startTime);
    osc2.connect(overtoneGain);

    // Whisper-soft crystalline ping (4x harmonic on initial pluck)
    const pingGain = audioCtx.createGain();
    pingGain.gain.setValueAtTime(0.0001, startTime);
    pingGain.gain.linearRampToValueAtTime(volume * 0.08, startTime + 0.004);
    pingGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.14);
    pingGain.connect(masterGain);

    const osc3 = audioCtx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 4.006, startTime);
    osc3.connect(pingGain);

    osc1.start(startTime);
    osc2.start(startTime);
    osc3.start(startTime);

    const stopAt = startTime + duration + 0.05;
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    osc3.stop(stopAt);
  };

  return {
    update(dt, cadenceRpm, isPedaling, audioEnabled, paused) {
      if (disposed || paused || !audioEnabled || !isPedaling || cadenceRpm < 10) {
        return;
      }

      // Smooth musical tempo mapped from cadence: 50 RPM -> ~1.6 notes/sec, 95 RPM -> ~2.8 notes/sec
      const clampedRpm = Math.max(20, Math.min(115, cadenceRpm));
      const notesPerSecond = 1.05 + ((clampedRpm - 20) / 95) * 1.85;
      noteAccum += dt * notesPerSecond;

      if (noteAccum >= 1) {
        noteAccum = Math.min(noteAccum - 1, 0.35);
        const audioCtx = ensureContext();
        if (!audioCtx || audioCtx.state !== 'running') return;

        const step = MELODY_STEPS[stepIndex % MELODY_STEPS.length];
        stepIndex = (stepIndex + 1) % MELODY_STEPS.length;

        const now = audioCtx.currentTime;
        pluckTine(audioCtx, midiToFreq(step.note), now, 0.22, 1.8);
        if (step.harmony !== undefined) {
          pluckTine(audioCtx, midiToFreq(step.harmony), now + 0.012, 0.11, 2.2);
        }
      }
    },

    playStructureUnlock(levelUp, audioEnabled, paused) {
      if (disposed || paused || !audioEnabled) return;
      const audioCtx = ensureContext();
      if (!audioCtx || audioCtx.state !== 'running') return;

      const now = audioCtx.currentTime;
      // Sparkling warm F-major9 celesta arpeggio
      const chord = levelUp
        ? [72, 77, 81, 84, 86, 89]
        : [77, 81, 84, 89];
      for (let i = 0; i < chord.length; i++) {
        pluckTine(audioCtx, midiToFreq(chord[i]), now + i * 0.075, levelUp ? 0.24 : 0.19, 1.9);
      }
    },

    playSwirlBurst(audioEnabled, paused) {
      if (disposed || paused || !audioEnabled) return;
      const audioCtx = ensureContext();
      if (!audioCtx || audioCtx.state !== 'running') return;

      const now = audioCtx.currentTime;
      const gliss = [77, 79, 81, 84, 86, 89, 93];
      for (let i = 0; i < gliss.length; i++) {
        pluckTine(audioCtx, midiToFreq(gliss[i]), now + i * 0.045, 0.15, 1.5);
      }
    },

    reset() {
      stepIndex = 0;
      noteAccum = 0;
    },

    dispose() {
      disposed = true;
      if (ctx) {
        void ctx.close().catch(() => {
          // Ignore close error if context already closed
        });
        ctx = null;
        masterGain = null;
      }
    },
  };
}
