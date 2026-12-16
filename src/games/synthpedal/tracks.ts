import type { LaneIndex } from './constants';

export type NoteKind = 'beat' | 'hold' | 'gate';

export interface TrackNote {
  id: number;
  kind: NoteKind;
  lane: LaneIndex;
  /** Beat time when the note reaches the hit line */
  beat: number;
  /** Duration in beats (0 for beat/gate, > 0 for hold rails) */
  durationBeats: number;
  /** Section title for HUD context */
  section: string;
}

export interface TrackSection {
  name: string;
  startBeat: number;
  endBeat: number;
  /** Target smart-trainer grade (%) for this musical section */
  grade: number;
  /** Primary intensity lane of this section */
  focusLane: LaneIndex;
}

export interface SynthTrack {
  id: string;
  index: number;
  title: string;
  subtitle: string;
  bpm: number;
  totalBeats: number;
  /** Root MIDI bass progression (4-bar loop, 1 note per 4 beats) */
  bassProgression: readonly number[];
  /** Pentatonic/synthwave scale offsets from root for sparkling hit arpeggios */
  scaleNotes: readonly number[];
  sections: TrackSection[];
  notes: TrackNote[];
}

class TrackBuilder {
  private notes: TrackNote[] = [];
  private sections: TrackSection[] = [];
  private nextId = 1;
  private currentSection = 'INTRO';

  section(name: string, startBeat: number, endBeat: number, grade: number, focusLane: LaneIndex): this {
    this.currentSection = name;
    this.sections.push({ name, startBeat, endBeat, grade, focusLane });
    return this;
  }

  beat(beat: number, lane: LaneIndex): this {
    this.notes.push({
      id: this.nextId++,
      kind: 'beat',
      lane,
      beat,
      durationBeats: 0,
      section: this.currentSection,
    });
    return this;
  }

  beats(startBeat: number, count: number, step: number, lane: LaneIndex): this {
    for (let i = 0; i < count; i++) {
      this.beat(startBeat + i * step, lane);
    }
    return this;
  }

  hold(beat: number, durationBeats: number, lane: LaneIndex): this {
    this.notes.push({
      id: this.nextId++,
      kind: 'hold',
      lane,
      beat,
      durationBeats,
      section: this.currentSection,
    });
    return this;
  }

  gate(beat: number, lane: LaneIndex): this {
    this.notes.push({
      id: this.nextId++,
      kind: 'gate',
      lane,
      beat,
      durationBeats: 0,
      section: this.currentSection,
    });
    return this;
  }

  build(): { notes: TrackNote[]; sections: TrackSection[] } {
    this.notes.sort((a, b) => a.beat - b.beat || a.id - b.id);
    return { notes: this.notes, sections: this.sections };
  }
}

/**
 * Track 1: Neon Warmup — Tempo Waves (112 BPM, 168 beats ≈ 90s)
 * Smooth endurance-to-tempo waves with an accessible Amber threshold chorus.
 */
function buildNeonWarmup(): SynthTrack {
  const b = new TrackBuilder();

  // Intro: Cyan Z2 groove (beats 4..32)
  b.section('CRUISE INTRO', 0, 32, -0.5, 0);
  b.gate(8, 0);
  b.beats(12, 4, 2, 0);
  b.hold(20, 8, 0);
  b.beat(30, 0);

  // Wave 1: Step up into Green Z3 Tempo (beats 32..64)
  b.section('TEMPO WAVE I', 32, 64, 1.4, 1);
  b.gate(34, 1);
  b.beats(38, 4, 2, 1);
  b.hold(46, 8, 1);
  b.beats(56, 3, 2, 1);

  // Brief Cyan recovery bridge (beats 64..84)
  b.section('NEON DRIFT', 64, 84, -1.0, 0);
  b.gate(66, 0);
  b.hold(70, 8, 0);
  b.beats(80, 2, 2, 0);

  // Chorus: Build Green -> Amber Threshold (beats 84..124)
  b.section('SUNSET CHORUS', 84, 124, 2.8, 2);
  b.gate(86, 1);
  b.beats(90, 3, 2, 1);
  b.gate(98, 2);
  b.hold(102, 8, 2);
  b.beats(112, 4, 2, 2);
  b.gate(120, 2);

  // Wave 2: Tempo cruise back down (beats 124..148)
  b.section('TEMPO WAVE II', 124, 148, 1.2, 1);
  b.hold(126, 8, 1);
  b.beats(136, 4, 2, 1);
  b.gate(144, 1);

  // Cooldown Outro in Cyan Z2 (beats 148..168)
  b.section('HORIZON OUTRO', 148, 168, -1.0, 0);
  b.hold(150, 8, 0);
  b.beats(160, 2, 2, 0);
  b.gate(164, 0);

  const built = b.build();
  return {
    id: 'neon-warmup',
    index: 0,
    title: 'Neon Warmup',
    subtitle: 'Tempo Waves',
    bpm: 112,
    totalBeats: 168,
    // A minor synthwave progression: A1, F1, C2, G1
    bassProgression: [33, 29, 36, 31],
    scaleNotes: [57, 60, 62, 64, 67, 69, 72, 76],
    ...built,
  };
}

/**
 * Track 2: Outrun Intervals — Sweet Spot & Surges (120 BPM, 208 beats ≈ 104s)
 * Structured Z3/Z4 sweet-spot holds punctuated by thrilling Z5 Magenta light-gate surges
 * and crisp Z2 Cyan recovery bridges.
 */
function buildOutrunIntervals(): SynthTrack {
  const b = new TrackBuilder();

  // Launchpad (beats 0..24)
  b.section('IGNITION', 0, 24, 0.5, 1);
  b.gate(8, 0);
  b.beats(12, 2, 2, 0);
  b.gate(18, 1);
  b.beats(20, 2, 2, 1);

  // Sweet Spot Block I: Z3 -> Z4 hold (beats 24..64)
  b.section('SWEET SPOT I', 24, 64, 2.6, 2);
  b.hold(26, 8, 1);
  b.beats(36, 2, 2, 1);
  b.gate(42, 2);
  b.hold(46, 10, 2);
  b.beats(58, 3, 2, 2);

  // Surge I: Magenta Z5 (beats 64..84)
  b.section('TURBO SURGE I', 64, 84, 4.5, 3);
  b.gate(66, 3);
  b.beats(70, 3, 2, 3);
  b.hold(76, 6, 3);
  b.gate(82, 3);

  // Recovery Bridge I: Cyan Z2 (beats 84..108)
  b.section('CYBER RECOVERY', 84, 108, -1.0, 0);
  b.gate(88, 0);
  b.hold(92, 10, 0);
  b.beats(104, 2, 2, 0);

  // Sweet Spot Block II: Z3 -> Z4 rhythmic steps (beats 108..152)
  b.section('SWEET SPOT II', 108, 152, 3.2, 2);
  b.gate(110, 1);
  b.beats(114, 4, 2, 1);
  b.hold(122, 6, 1);
  b.gate(130, 2);
  b.beats(134, 4, 1.5, 2);
  b.hold(142, 8, 2);

  // Surge II: Magenta Z5 Finale (beats 152..180)
  b.section('OUTRUN CLIMAX', 152, 180, 5.0, 3);
  b.gate(154, 3);
  b.hold(158, 8, 3);
  b.beats(168, 4, 2, 3);
  b.gate(176, 3);

  // Cool Glide Outro (beats 180..208)
  b.section('MIDNIGHT GLIDE', 180, 208, -1.0, 0);
  b.gate(184, 1);
  b.hold(188, 6, 1);
  b.gate(196, 0);
  b.hold(200, 6, 0);

  const built = b.build();
  return {
    id: 'outrun-intervals',
    index: 1,
    title: 'Outrun Intervals',
    subtitle: 'Sweet Spot & Surges',
    bpm: 120,
    totalBeats: 208,
    // D minor outrun progression: D2, Bb1, C2, A1
    bassProgression: [38, 34, 36, 33],
    scaleNotes: [62, 65, 67, 69, 72, 74, 77, 81],
    ...built,
  };
}

/**
 * Track 3: Midnight Overdrive — Pyramids (128 BPM, 248 beats ≈ 116s)
 * Classic cycling power pyramids: Z2 -> Z3 -> Z4 -> Z5 -> Z4 -> Z3 -> Z2,
 * demanding disciplined up-shifting AND controlled backing-off!
 */
function buildMidnightOverdrive(): SynthTrack {
  const b = new TrackBuilder();

  // Pyramid 1 Ascent (beats 0..84)
  b.section('PYRAMID ASCENT I', 0, 28, 0.0, 0);
  b.gate(8, 0);
  b.beats(12, 4, 2, 0);
  b.hold(20, 6, 0);

  b.section('TEMPO CLIMB', 28, 52, 1.8, 1);
  b.gate(30, 1);
  b.beats(34, 4, 2, 1);
  b.hold(42, 8, 1);

  b.section('THRESHOLD RIDGE', 52, 78, 3.5, 2);
  b.gate(54, 2);
  b.beats(58, 4, 1.5, 2);
  b.hold(66, 8, 2);
  b.beat(76, 2);

  // Pyramid 1 Apex (beats 78..102)
  b.section('OVERDRIVE APEX I', 78, 102, 5.0, 3);
  b.gate(80, 3);
  b.beats(84, 3, 2, 3);
  b.hold(90, 8, 3);
  b.gate(100, 3);

  // Pyramid 1 Controlled Descent — discipline test! (beats 102..156)
  b.section('CONTROLLED DESCENT', 102, 128, 2.2, 2);
  b.gate(106, 2);
  b.hold(110, 8, 2);
  b.beats(120, 3, 2, 2);

  b.section('TEMPO LOCK', 128, 152, 0.8, 1);
  b.gate(130, 1);
  b.hold(134, 8, 1);
  b.beats(144, 3, 2, 1);

  // Valley Recovery (beats 152..172)
  b.section('NEON VALLEY', 152, 172, -1.0, 0);
  b.gate(156, 0);
  b.hold(160, 8, 0);

  // Pyramid 2 Final Sprint (beats 172..228)
  b.section('FINAL ASCENSION', 172, 200, 3.0, 2);
  b.gate(174, 1);
  b.beats(178, 3, 2, 1);
  b.gate(186, 2);
  b.hold(190, 8, 2);

  b.section('HYPERDRIVE FINALE', 200, 228, 5.0, 3);
  b.gate(202, 3);
  b.beats(206, 4, 1.5, 3);
  b.hold(214, 8, 3);
  b.gate(224, 3);

  // Victory Cooldown (beats 228..248)
  b.section('STARLIGHT FINISH', 228, 248, -1.0, 0);
  b.gate(232, 1);
  b.beats(236, 2, 2, 0);
  b.gate(242, 0);

  const built = b.build();
  return {
    id: 'midnight-overdrive',
    index: 2,
    title: 'Midnight Overdrive',
    subtitle: 'Power Pyramids',
    bpm: 128,
    totalBeats: 248,
    // E minor darkwave progression: E1, C2, G1, B1
    bassProgression: [28, 36, 31, 35],
    scaleNotes: [64, 67, 69, 71, 74, 76, 79, 83],
    ...built,
  };
}

export const SYNTH_TRACKS: readonly SynthTrack[] = [
  buildNeonWarmup(),
  buildOutrunIntervals(),
  buildMidnightOverdrive(),
];

export function getSectionAtBeat(track: SynthTrack, beat: number): TrackSection {
  for (let i = track.sections.length - 1; i >= 0; i--) {
    if (beat >= track.sections[i].startBeat) {
      return track.sections[i];
    }
  }
  return track.sections[0];
}
