// Speech-piece chunking — browser port adapted from Bunny's Caption Plugin
// (https://github.com/uday629/Bunnys-Caption-Plugin, MIT License, Copyright (c) Bunnys Framelab).
// Why: Whisper (any build) struggles on long windows with fast or music-backed speech —
// it stops early or loops. Cutting the audio at pauses into short pieces, transcribing each
// piece and offsetting word times fixes both. All maths in 20 ms steps like the original.

export interface LoudnessProfile {
  /** dB loudness per 20 ms hop (mono-mixed). */
  db: Float32Array;
  /** hop duration in seconds (always 0.02). */
  hopSec: number;
}

export interface SpeechWindow {
  /** window index in 20 ms steps */
  from: number;
  to: number;
}

/** dB loudness per 20 ms (mono). */
export function loudnessDb(samples: Float32Array, sampleRate = 16000): LoudnessProfile {
  const hop = Math.max(1, Math.round(sampleRate / 50));
  const n = Math.floor(samples.length / hop);
  const db = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let f = i * hop; f < (i + 1) * hop; f += 2) {
      const v = samples[f];
      sum += v * v;
    }
    db[i] = 10 * Math.log10(sum / (hop / 2) + 1e-10);
  }
  return { db, hopSec: 0.02 };
}

function percentile(sorted: Float32Array, q: number): number {
  if (!sorted.length) return -60;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((q * (sorted.length - 1)))));
  return sorted[idx];
}

/** Adaptive speech threshold: a bit above the room's noise floor, clamped sane. */
export function estimateSpeechThreshold(db: Float32Array): number {
  if (!db.length) return -30;
  const sorted = Float32Array.from(db).sort();
  const floor = percentile(sorted, 0.2);
  return Math.min(-28, Math.max(-45, floor + 8));
}

/**
 * Contiguous speech windows above threshold. Windows separated by <1 s of quiet
 * are merged. Returns null when the clip has effectively no speech (caller falls
 * back to transcribing the whole file, matching the desktop plugin's no-VAD path).
 */
export function speechWindowsRms(db: Float32Array, thresholdDb?: number): SpeechWindow[] | null {
  if (!db.length) return null;
  const th = thresholdDb ?? estimateSpeechThreshold(db);
  const raw: SpeechWindow[] = [];
  let start: number | null = null;
  for (let i = 0; i <= db.length; i += 1) {
    const isSpeech = i < db.length && db[i] > th;
    if (isSpeech && start === null) start = i;
    else if (!isSpeech && start !== null) {
      raw.push({ from: start, to: i });
      start = null;
    }
  }
  const merged: SpeechWindow[] = [];
  for (const w of raw) {
    const last = merged[merged.length - 1];
    if (last && w.from - last.to < 50) last.to = w.to;
    else merged.push({ ...w });
  }
  const speechSteps = merged.reduce((n, w) => n + (w.to - w.from), 0);
  if (speechSteps < 40 || speechSteps < db.length * 0.04) return null; // < 0.8 s or < 4% of clip
  return merged;
}

/**
 * Pieces for independent transcription: nearby speech grouped up to maxLen steps,
 * longer stretches cut at the quietest moment after minLen steps. Isolated blips
 * (<0.8 s, far from other speech) are dropped — Whisper turns those into made-up words.
 * Padding keeps a little air around the voice.
 */
export function speechPieces(
  db: Float32Array,
  speech: SpeechWindow[] | null,
  minLen = 200,   // 4 s of speech before a cut is allowed (non-English profile)
  maxLen = 600,   // 12 s hard cap (non-English profile; English callers pass 500/1400)
): SpeechWindow[] {
  const n = db.length;
  if (n === 0) return [];

  // 400 ms smoothing so cuts land in real pauses
  const sm = new Float32Array(n);
  const W = 10;
  for (let i = 0; i < n; i += 1) {
    let sum = 0;
    let k = 0;
    for (let j = Math.max(0, i - W); j <= Math.min(n - 1, i + W); j += 1) {
      sum += db[j];
      k += 1;
    }
    sm[i] = sum / k;
  }

  const groups: SpeechWindow[] = [];
  const gated = speech?.filter((sp, i) => {
    // a short blip far from any other speech is music or noise
    const gapL = i ? sp.from - speech[i - 1].to : 1e9;
    const gapR = i < speech.length - 1 ? speech[i + 1].from - sp.to : 1e9;
    return sp.to - sp.from >= 40 || Math.min(gapL, gapR) < 100;
  }) ?? null;

  (gated ?? [{ from: 0, to: n }]).forEach((sp) => {
    const g = groups[groups.length - 1];
    if (g && sp.to - g.from <= maxLen && sp.from - g.to < 100) g.to = sp.to;
    else groups.push({ from: sp.from, to: sp.to });
  });

  const pieces: SpeechWindow[] = [];
  groups.forEach((g) => {
    let start = g.from;
    while (g.to - start > maxLen) {
      let cut = start + minLen;
      let low = Infinity;
      for (let c = start + minLen; c < start + maxLen; c += 1) {
        if (sm[c] < low) {
          low = sm[c];
          cut = c;
        }
      }
      pieces.push({ from: start, to: cut });
      start = cut;
    }
    pieces.push({ from: start, to: g.to });
  });

  // a little air around the voice, without running into the next piece
  return pieces.map((p, i) => {
    const lo = i ? pieces[i - 1].to : 0;
    const hi = i < pieces.length - 1 ? pieces[i + 1].from : n;
    return { from: Math.max(lo, p.from - 12), to: Math.min(hi, p.to + 12) };
  });
}
