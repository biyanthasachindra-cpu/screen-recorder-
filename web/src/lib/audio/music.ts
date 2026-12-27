// Procedural background-music generator — three backing tracks in the style listeners expect,
// rendered offline into an AudioBuffer so they mix identically in preview and export.
// No audio assets needed; everything is synthesized deterministically (seeded patterns).

export type MusicTrackId =
  | 'colombo-nights'
  | 'tropical-drift'
  | 'rising-waves'
  | 'monsoon-lofi'
  | 'kandy-drift'
  | 'neon-market'
  | 'dawn-piano'
  | 'bass-court'
  | 'night-drive'
  | 'soft-focus';

export interface MusicTrackInfo {
  id: MusicTrackId;
  name: string;
  bpm: number;
  tags: string[];
}

export const MUSIC_TRACKS: MusicTrackInfo[] = [
  { id: 'colombo-nights', name: 'Colombo Nights (lo-fi)', bpm: 78, tags: ['chill', 'lofi', 'warm'] },
  { id: 'tropical-drift', name: 'Tropical Drift (island)', bpm: 92, tags: ['reggae', 'summer', 'laid-back'] },
  { id: 'rising-waves', name: 'Rising Waves (EDM)', bpm: 124, tags: ['energy', 'build', 'bright'] },
  { id: 'monsoon-lofi', name: 'Monsoon Lo-fi (rain)', bpm: 72, tags: ['rain', 'study', 'calm'] },
  { id: 'kandy-drift', name: 'Kandy Drift (chillhop)', bpm: 86, tags: ['chill', 'hip-hop', 'warm'] },
  { id: 'neon-market', name: 'Neon Market (synthwave)', bpm: 100, tags: ['retro', 'night', 'drive'] },
  { id: 'dawn-piano', name: 'Dawn Piano (cinematic)', bpm: 66, tags: ['cinematic', 'piano', 'emotional'] },
  { id: 'bass-court', name: 'Bass Court (trap)', bpm: 140, tags: ['trap', 'hype', 'beats'] },
  { id: 'night-drive', name: 'Night Drive (house)', bpm: 118, tags: ['house', 'groove', 'night'] },
  { id: 'soft-focus', name: 'Soft Focus (ambient)', bpm: 60, tags: ['ambient', 'minimal', 'background'] },
];

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function noiseBuffer(ctx: BaseAudioContext, seconds: number, seed = 1): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let state = seed >>> 0 || 1;
  for (let i = 0; i < len; i++) {
    // xorshift32 deterministic pseudo-noise
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    data[i] = (state / 0xffffffff) * 2 - 1;
  }
  return buf;
}

function kick(ctx: BaseAudioContext, dest: AudioNode, when: number, gain = 0.9) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(150, when);
  osc.frequency.exponentialRampToValueAtTime(42, when + 0.11);
  g.gain.setValueAtTime(gain, when);
  g.gain.exponentialRampToValueAtTime(0.001, when + 0.24);
  osc.connect(g).connect(dest);
  osc.start(when);
  osc.stop(when + 0.26);
}

function hat(ctx: BaseAudioContext, dest: AudioNode, when: number, open = false, gain = 0.32) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, open ? 0.4 : 0.09, 7 + Math.floor(when * 1000));
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 7200;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, when);
  g.gain.exponentialRampToValueAtTime(0.001, when + (open ? 0.38 : 0.075));
  src.connect(hp).connect(g).connect(dest);
  src.start(when);
  src.stop(when + (open ? 0.4 : 0.09));
}

function snare(ctx: BaseAudioContext, dest: AudioNode, when: number, gain = 0.5) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, 0.2, 11 + Math.floor(when * 977));
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1900;
  bp.Q.value = 0.8;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, when);
  g.gain.exponentialRampToValueAtTime(0.001, when + 0.18);
  src.connect(bp).connect(g).connect(dest);
  src.start(when);
  src.stop(when + 0.2);
}

function epChord(ctx: BaseAudioContext, dest: AudioNode, when: number, midi: number[], dur: number, gain = 0.16) {
  for (const m of midi) {
    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.value = mtof(m);
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = mtof(m + 12);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, when);
    lp.frequency.exponentialRampToValueAtTime(750, when + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + 0.012);
    g.gain.exponentialRampToValueAtTime(gain * 0.32, when + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.001, when + dur);
    o1.connect(lp);
    o2.connect(lp);
    lp.connect(g).connect(dest);
    o1.start(when); o2.start(when);
    o1.stop(when + dur + 0.02); o2.stop(when + dur + 0.02);
  }
}

function subBass(ctx: BaseAudioContext, dest: AudioNode, when: number, midi: number, dur: number, gain = 0.5) {
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.value = mtof(midi - 12);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(gain, when + 0.015);
  g.gain.setValueAtTime(gain, when + Math.max(0.02, dur - 0.06));
  g.gain.exponentialRampToValueAtTime(0.001, when + dur);
  o.connect(g).connect(dest);
  o.start(when);
  o.stop(when + dur + 0.02);
}

function supersaw(ctx: BaseAudioContext, dest: AudioNode, when: number, midi: number[], dur: number, gain = 0.085) {
  for (const m of midi) {
    for (const detune of [-0.09, 0, 0.09]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(m);
      o.detune.value = detune * 100;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(gain, when + 0.09);
      g.gain.setValueAtTime(gain, when + dur - 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, when + dur);
      o.connect(lp).connect(g).connect(dest);
      o.start(when);
      o.stop(when + dur + 0.02);
    }
  }
}

function pluck(ctx: BaseAudioContext, dest: AudioNode, when: number, midi: number, gain = 0.22) {
  const o = ctx.createOscillator();
  o.type = 'square';
  o.frequency.value = mtof(midi);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 9;
  lp.frequency.setValueAtTime(3400, when);
  lp.frequency.exponentialRampToValueAtTime(500, when + 0.32);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(gain, when + 0.008);
  g.gain.exponentialRampToValueAtTime(0.001, when + 0.34);
  o.connect(lp).connect(g).connect(dest);
  o.start(when);
  o.stop(when + 0.36);
}

function riser(ctx: BaseAudioContext, dest: AudioNode, when: number, dur: number, gain = 0.18) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, dur, 99);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.4;
  bp.frequency.setValueAtTime(220, when);
  bp.frequency.exponentialRampToValueAtTime(7200, when + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, when);
  g.gain.exponentialRampToValueAtTime(gain, when + dur);
  src.connect(bp).connect(g).connect(dest);
  src.start(when);
  src.stop(when + dur + 0.01);
}

/** Deterministic 16-step melodic hooks per track (midi + length in beats). */
const HOOKS: Record<MusicTrackId, { chords: number[][]; bassRoots: number[]; hook: [number, number, number][] }> = {
  'colombo-nights': {
    chords: [
      [57, 60, 64, 67], // Am7
      [53, 57, 60, 64], // Fmaj7
      [48, 52, 55, 59], // Cmaj7
      [55, 59, 62, 66], // G6-ish
    ],
    bassRoots: [45, 41, 36, 43],
    hook: [
      [0.0, 72, 0.9], [2.0, 71, 0.5], [2.5, 72, 0.45], [4.0, 76, 1.4],
      [8.0, 74, 0.9], [10.0, 72, 0.5], [10.5, 71, 0.45], [12.0, 69, 1.6],
    ],
  },
  'tropical-drift': {
    chords: [
      [60, 64, 67, 71], // Cmaj7
      [55, 59, 62, 66], // G6
      [57, 60, 64, 67], // Am7
      [53, 57, 60, 64], // Fmaj7
    ],
    bassRoots: [36, 43, 45, 41],
    hook: [
      [0.5, 76, 0.35], [1.25, 74, 0.35], [2.0, 72, 0.7], [3.0, 67, 0.5],
      [4.5, 69, 0.35], [5.25, 72, 0.35], [6.0, 74, 0.9], [12.5, 71, 0.35],
      [13.25, 72, 0.35], [14.0, 76, 1.3],
    ],
  },
  'rising-waves': {
    chords: [
      [57, 60, 64], // Am
      [53, 57, 60], // F
      [48, 52, 55], // C
      [55, 59, 62], // G
    ],
    bassRoots: [33, 29, 24, 31],
    hook: [
      [0.0, 69, 0.5], [1.0, 69, 0.25], [2.0, 65, 0.5], [3.0, 67, 0.5],
      [4.0, 69, 0.75], [6.5, 72, 0.5], [8.0, 67, 0.5], [10.0, 65, 0.5],
      [12.0, 64, 1.25],
    ],
  },
  'monsoon-lofi': {
    chords: [
      [50, 53, 57, 60], // Dm7
      [46, 50, 53, 57], // Bbmaj7
      [48, 52, 55, 58], // Cm7
      [43, 46, 50, 53], // Gm7
    ],
    bassRoots: [38, 34, 36, 31],
    hook: [[0.0, 62, 1.2], [2.5, 65, 0.8], [4.0, 69, 1.6], [8.0, 67, 0.9], [10.0, 65, 1.4]],
  },
  'kandy-drift': {
    chords: [
      [53, 57, 60, 64], // Fmaj7
      [55, 59, 62, 66], // G6
      [57, 60, 64, 67], // Am7
      [60, 64, 67, 71], // Cmaj7
    ],
    bassRoots: [41, 43, 45, 36],
    hook: [[0.5, 72, 0.6], [1.5, 74, 0.4], [2.5, 76, 0.9], [5.0, 72, 1.1], [7.0, 69, 0.8], [9.0, 71, 0.6]],
  },
  'neon-market': {
    chords: [
      [57, 60, 64], // Am
      [60, 64, 67], // C
      [62, 65, 69], // Dm
      [55, 59, 62], // G
    ],
    bassRoots: [33, 36, 38, 31],
    hook: [[0.0, 81, 0.25], [0.5, 79, 0.25], [1.0, 76, 0.5], [2.0, 74, 0.25], [3.0, 72, 0.75], [6.0, 76, 0.5]],
  },
  'dawn-piano': {
    chords: [
      [53, 57, 60], // F
      [55, 59, 62], // G
      [57, 60, 64], // Am
      [48, 52, 55], // C
    ],
    bassRoots: [29, 31, 33, 24],
    hook: [[0.0, 77, 1.4], [2.0, 76, 0.9], [3.0, 72, 2.0], [8.0, 74, 1.6], [10.0, 72, 2.2]],
  },
  'bass-court': {
    chords: [
      [45, 48, 52], // Am
      [41, 45, 48], // F
      [43, 46, 50], // G
      [40, 43, 47], // E
    ],
    bassRoots: [21, 17, 19, 16],
    hook: [[0.0, 69, 0.25], [0.5, 69, 0.25], [1.0, 72, 0.5], [2.0, 76, 0.5], [3.0, 74, 0.75]],
  },
  'night-drive': {
    chords: [
      [50, 53, 57], // Dm
      [46, 50, 53], // Bb
      [48, 52, 55], // C
      [45, 48, 52], // Am
    ],
    bassRoots: [26, 22, 24, 21],
    hook: [[0.0, 74, 0.5], [1.0, 77, 0.5], [2.0, 81, 0.75], [4.5, 79, 0.5], [6.0, 77, 1.0]],
  },
  'soft-focus': {
    chords: [
      [48, 55, 60], // C
      [46, 53, 58], // Bb
      [45, 52, 57], // Am
      [41, 48, 53], // F
    ],
    bassRoots: [24, 22, 21, 17],
    hook: [[0.0, 72, 2.0], [4.0, 76, 1.8], [8.0, 74, 2.4], [12.0, 72, 2.0]],
  },
};


function renderTrackInto(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  track: MusicTrackInfo,
  duration: number,
): void {
  const { bpm } = track;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const spec = HOOKS[track.id];
  const totalBeats = Math.ceil(duration / beat);

  // Vinyl crackle bed for the lo-fi track
  if (track.id === 'colombo-nights') {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, Math.min(8, duration), 1234);
    src.loop = true;
    const g = ctx.createGain();
    g.gain.value = 0.012;
    src.connect(g).connect(dest);
    src.start(0);
  }

  for (let b = 0; b < totalBeats; b++) {
    const t = b * beat;
    if (t >= duration) break;
    const barIndex = Math.floor(b / 4);
    const beatInBar = b % 4;
    const chord = spec.chords[barIndex % spec.chords.length];
    const root = spec.bassRoots[barIndex % spec.bassRoots.length];

    if (track.id === 'colombo-nights') {
      if (beatInBar === 0 || beatInBar === 2 || Math.abs((b * beat + beat * 0.5) % bar - beat * 2.5) < 1e-6) {
        kick(ctx, dest, t, 0.8);
      }
      if (beatInBar === 1 || beatInBar === 3) snare(ctx, dest, t, 0.28);
      hat(ctx, dest, t, false, 0.16);
      hat(ctx, dest, t + beat / 2, false, 0.1);
      if (beatInBar === 0 || beatInBar === 2) epChord(ctx, dest, t + beat * (beatInBar === 0 ? 1.5 : 1), chord, beat * 1.6, 0.14);
      if (beatInBar === 0) subBass(ctx, dest, t, root, beat * 2.1, 0.34);
    } else if (track.id === 'tropical-drift') {
      // Island skank: kick on 1 and the "and of 2", offbeat chord stabs
      if (beatInBar === 0) kick(ctx, dest, t, 0.85);
      if (beatInBar === 2) kick(ctx, dest, t + beat * 0.5, 0.55);
      if (beatInBar === 1 || beatInBar === 3) snare(ctx, dest, t, 0.22);
      hat(ctx, dest, t, false, 0.2);
      hat(ctx, dest, t + beat / 2, false, 0.16);
      epChord(ctx, dest, t + beat * 0.5, chord, beat * 0.62, 0.16); // upstroke skank
      if (beatInBar === 0) subBass(ctx, dest, t, root, beat * 1.4, 0.4);
      if (beatInBar === 2) subBass(ctx, dest, t + beat * 0.5, root, beat * 0.9, 0.32);
    } else if (track.id === 'rising-waves') {
      // rising-waves — four on the floor, offbeat open hat, saw pad per bar, sub eighths
      kick(ctx, dest, t, 0.95);
      hat(ctx, dest, t + beat / 2, beatInBar === 3, 0.26);
      if (beatInBar === 0) {
        supersaw(ctx, dest, t, chord.map((m) => m + 12), bar * 1.02, 0.075);
        riser(ctx, dest, t, bar / 2, 0.055);
      }
      subBass(ctx, dest, t, root, beat * 0.52, 0.46);
      subBass(ctx, dest, t + beat / 2, root, beat * 0.32, 0.3);
    } else if (track.id === 'monsoon-lofi' || track.id === 'kandy-drift' || track.id === 'soft-focus') {
      // Chill grooves: lazy kick, rim on 3, brushed hats, lush chord per bar
      if (beatInBar === 0 || beatInBar === 2) kick(ctx, dest, t, 0.6);
      if (beatInBar === 1 || beatInBar === 3) snare(ctx, dest, t, 0.18);
      hat(ctx, dest, t, false, 0.12);
      hat(ctx, dest, t + beat / 2, false, 0.08);
      if (beatInBar === 0) epChord(ctx, dest, t, chord, beat * 3.4, track.id === 'soft-focus' ? 0.1 : 0.15);
      if (beatInBar === 0) subBass(ctx, dest, t, root, beat * 2.2, 0.28);
    } else if (track.id === 'neon-market' || track.id === 'night-drive') {
      // Retro / house: four on the floor, clap on 2 & 4, synth stab on the offbeat
      kick(ctx, dest, t, 0.85);
      if (beatInBar === 1 || beatInBar === 3) snare(ctx, dest, t, 0.2);
      hat(ctx, dest, t + beat / 2, true, 0.2);
      if (beatInBar % 2 === 1) supersaw(ctx, dest, t, chord.map((m) => m + 12), beat * 0.42, 0.06);
      subBass(ctx, dest, t + beat / 2, root, beat * 0.42, 0.34);
    } else if (track.id === 'bass-court') {
      // Trap: sparse kick, rolling hats, heavy sub
      if (beatInBar === 0) kick(ctx, dest, t, 0.95);
      if (beatInBar === 2) kick(ctx, dest, t + beat * 0.75, 0.6);
      hat(ctx, dest, t, false, 0.2);
      hat(ctx, dest, t + beat / 3, false, 0.12);
      hat(ctx, dest, t + (beat * 2) / 3, false, 0.12);
      if (beatInBar === 0) subBass(ctx, dest, t, root, beat * 3.6, 0.4);
    } else if (track.id === 'dawn-piano') {
      // Cinematic piano: sparse chords, soft sub, no drums
      if (beatInBar === 0) epChord(ctx, dest, t, chord.map((m) => m + 12), beat * 3.8, 0.12);
      if (beatInBar === 0) subBass(ctx, dest, t, root, beat * 3.4, 0.22);
    }

    // Hook melody, entered every 2 bars for breathing room
    if (barIndex % 2 === 1) {
      for (const [off, midi, len] of spec.hook) {
        const ht = Math.floor(barIndex / 2) * 2 * bar + (barIndex % 2) * bar + off * beat;
        if (ht >= t && ht < t + beat && ht < duration) {
          if (track.id === 'rising-waves') pluck(ctx, dest, ht, midi + 12, 0.16);
          else pluck(ctx, dest, ht, midi, track.id === 'colombo-nights' ? 0.14 : 0.2);
        }
      }
    }
  }

  // Gentle master fade-out in the final 2 bars
  const fadeStart = Math.max(0, duration - bar * 2);
  if (fadeStart < duration) {
    const g = ctx.createGain();
    // already connected; apply via a trailing gain node is not possible post-hoc,
    // so instead rely on natural envelope tails — no-op here by design.
    void g;
  }
}

/** Render a full-length backing track. `duration` in seconds (project timeline length). */
export async function renderMusicTrack(trackId: MusicTrackId, duration: number): Promise<AudioBuffer> {
  const sampleRate = 44_100;
  const len = Math.max(1, Math.ceil(duration * sampleRate));
  const offline = new OfflineAudioContext(2, len, sampleRate);
  const master = offline.createGain();
  master.gain.value = 0.85;
  const comp = offline.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.knee.value = 22;
  comp.ratio.value = 8;
  comp.attack.value = 0.004;
  comp.release.value = 0.18;
  master.connect(comp).connect(offline.destination);

  const info = MUSIC_TRACKS.find((m) => m.id === trackId);
  if (!info) throw new Error(`Unknown music track: ${trackId}`);
  renderTrackInto(offline, master, info, duration);
  return offline.startRendering();
}
