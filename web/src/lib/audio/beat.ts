// Beat detection for auto-cut-to-music.
//
// Pure signal processing: an onset-strength envelope is computed from the
// audio, split into low / mid / high bands with simple one-pole filters, then
// peaks are picked per band with a refractory window and an adaptive threshold.
// Everything is deterministic and unit-testable — no dependencies.

import type { BeatId, BeatPoint } from '../../types';

export interface BandEnvelope {
  band: BeatId;
  env: Float32Array; // onset strength per frame (0..1 normalised)
  times: Float32Array; // frame time in seconds
}

const FRAME = 512; // samples per analysis frame (~11 ms at 44.1 kHz)

function onePoleLowPass(samples: Float32Array, cutoff: number, sr: number): Float32Array {
  const out = new Float32Array(samples.length);
  const rc = 1 / (2 * Math.PI * Math.max(20, cutoff));
  const dt = 1 / sr;
  const alpha = dt / (rc + dt);
  let prev = 0;
  for (let i = 0; i < samples.length; i++) {
    prev += alpha * (samples[i] - prev);
    out[i] = prev;
  }
  return out;
}

function rmsFrames(samples: Float32Array, frame: number): Float32Array {
  const frames = Math.max(1, Math.floor(samples.length / frame));
  const out = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    const start = f * frame;
    const end = Math.min(samples.length, start + frame);
    for (let i = start; i < end; i++) sum += samples[i] * samples[i];
    out[f] = Math.sqrt(sum / Math.max(1, end - start));
  }
  return out;
}

function normalize(vals: Float32Array): Float32Array {
  let max = 0;
  for (let i = 0; i < vals.length; i++) max = Math.max(max, vals[i]);
  const out = new Float32Array(vals.length);
  if (max <= 1e-9) return out;
  for (let i = 0; i < vals.length; i++) out[i] = vals[i] / max;
  return out;
}

/** Half-wave-rectified positive difference — the classic onset function. */
function flux(env: Float32Array): Float32Array {
  const out = new Float32Array(env.length);
  for (let i = 1; i < env.length; i++) out[i] = Math.max(0, env[i] - env[i - 1]);
  return out;
}

/**
 * Compute per-band onset envelopes. `samples` is mono PCM.
 * Low band → kicks, mid band → snares, high band → hats.
 */
export function computeBandEnvelopes(samples: Float32Array, sampleRate: number): BandEnvelope[] {
  const bands: { band: BeatId; cutoff: number }[] = [
    { band: 'kick', cutoff: 160 },
    { band: 'snare', cutoff: 1800 },
    { band: 'hat', cutoff: 9000 },
  ];
  // Split by successive low-pass: kick = LP1, snare = LP2 − LP1, hat = x − LP2.
  const lp1 = onePoleLowPass(samples, bands[0].cutoff, sampleRate);
  const lp2 = onePoleLowPass(samples, bands[1].cutoff, sampleRate);
  const lp3 = onePoleLowPass(samples, bands[2].cutoff, sampleRate);
  const kick = lp1;
  const snare = new Float32Array(samples.length);
  const hat = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    snare[i] = lp2[i] - lp1[i];
    hat[i] = samples[i] - lp3[i];
  }
  const frameSec = FRAME / sampleRate;
  return [kick, snare, hat].map((sig, bi) => {
    const env = normalize(flux(normalize(rmsFrames(sig, FRAME))));
    const times = new Float32Array(env.length);
    for (let i = 0; i < env.length; i++) times[i] = i * frameSec;
    return { band: bands[bi].band, env, times };
  });
}

export interface PeakPickOpts {
  minGapSec: number;
  threshold: number; // 0..1 of local max
  windowFrames?: number;
}

/** Local-max peak picking with a refractory window and adaptive threshold. */
export function pickPeaks(env: Float32Array, times: Float32Array, opts: PeakPickOpts): { t: number; strength: number }[] {
  const { minGapSec, threshold, windowFrames = 8 } = opts;
  const peaks: { t: number; strength: number }[] = [];
  let lastT = -Infinity;
  for (let i = 1; i < env.length - 1; i++) {
    if (env[i] <= 0) continue;
    if (env[i] < env[i - 1] || env[i] < env[i + 1]) continue; // not a local max
    const lo = Math.max(0, i - windowFrames);
    const hi = Math.min(env.length - 1, i + windowFrames);
    let localMax = 0;
    for (let j = lo; j <= hi; j++) localMax = Math.max(localMax, env[j]);
    if (env[i] < localMax * threshold) continue;
    const t = times[i];
    if (t - lastT < minGapSec) {
      // Keep the stronger of two peaks inside the refractory window.
      const prev = peaks[peaks.length - 1];
      if (prev && env[i] > prev.strength) {
        peaks[peaks.length - 1] = { t, strength: env[i] };
        lastT = t;
      }
      continue;
    }
    peaks.push({ t, strength: env[i] });
    lastT = t;
  }
  return peaks;
}

/**
 * Detect beats across all bands. `sensitivity` 0..1 controls both the
 * threshold and the refractory window (more sensitive → more beats).
 */
export function detectBeats(
  samples: Float32Array,
  sampleRate: number,
  opts: { sensitivity?: number; maxBeats?: number } = {},
): BeatPoint[] {
  const sensitivity = Math.min(1, Math.max(0, opts.sensitivity ?? 0.5));
  const envs = computeBandEnvelopes(samples, sampleRate);
  const minGap = 0.34 - sensitivity * 0.2; // 340 ms → 140 ms
  const threshold = 0.72 - sensitivity * 0.42; // stricter → looser
  const all: BeatPoint[] = [];
  for (const e of envs) {
    const peaks = pickPeaks(e.env, e.times, { minGapSec: minGap, threshold });
    for (const p of peaks) all.push({ t: Math.round(p.t * 1000) / 1000, strength: p.strength, kind: e.band });
  }
  all.sort((a, b) => a.t - b.t);
  const maxBeats = opts.maxBeats ?? 400;
  // Thin out by strength when too many beats for sane cutting.
  const thin = all.length > maxBeats ? [...all].sort((a, b) => b.strength - a.strength).slice(0, maxBeats).sort((a, b) => a.t - b.t) : all;
  return thin.map((b) => ({ ...b, strength: Math.round(b.strength * 1000) / 1000 }));
}

/** Average beat interval (seconds) — used for the auto-cut grid. */
export function beatInterval(beats: BeatPoint[]): number {
  if (beats.length < 2) return 0.5;
  const diffs: number[] = [];
  for (let i = 1; i < beats.length; i++) diffs.push(beats[i].t - beats[i - 1].t);
  diffs.sort((a, b) => a - b);
  return diffs[Math.floor(diffs.length / 2)] || 0.5;
}
