// Offline speaker diarisation — heuristic clustering of per-segment vocal
// features (F0 via autocorrelation, RMS energy, zero-crossing rate). No model,
// no network. Two clusters; falls back to a single speaker when the input is
// too short or voices are indistinguishable. Labels are assigned deterministically
// (lower mean pitch → Speaker 1). Diarization is approximate by nature.

import type { CaptionSegment } from '../../types';

export interface SpeakerFeatures {
  logRms: number;
  logF0: number; // 0 when unvoiced
  zcr: number;
}

const FRAME = 1024;
const HOP = 512;

function rms(frame: Float32Array): number {
  let e = 0;
  for (let i = 0; i < frame.length; i++) e += frame[i] * frame[i];
  return Math.sqrt(e / frame.length);
}

function zeroCrossRate(frame: Float32Array): number {
  let crossings = 0;
  for (let i = 1; i < frame.length; i++) {
    if ((frame[i - 1] < 0) !== (frame[i] < 0)) crossings++;
  }
  return crossings / frame.length;
}

/** Autocorrelation F0 estimate in Hz, 0 when unvoiced/unconfident. */
export function estimateF0(frame: Float32Array, sampleRate: number): number {
  let energy = 0;
  for (let i = 0; i < frame.length; i++) energy += frame[i] * frame[i];
  if (energy < 1e-7) return 0;
  const minLag = Math.floor(sampleRate / 400);
  const maxLag = Math.min(Math.floor(sampleRate / 50), frame.length - 1);
  let bestLag = 0;
  let bestCorr = 0;
  // Normalised autocorrelation per lag (cheaper than full YIN, good enough for clustering)
  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    let e2 = 0;
    for (let i = 0; i + lag < frame.length; i++) {
      corr += frame[i] * frame[i + lag];
      e2 += frame[i + lag] * frame[i + lag];
    }
    const norm = e2 > 1e-9 ? corr / Math.sqrt(energy * e2) : 0;
    if (norm > bestCorr) {
      bestCorr = norm;
      bestLag = lag;
    }
  }
  return bestCorr > 0.45 && bestLag > 0 ? sampleRate / bestLag : 0;
}

/** Extract median features for a time slice of a mono 16 kHz signal. */
export function segmentFeatures(mono: Float32Array, sampleRate: number, startSec: number, endSec: number): SpeakerFeatures {
  const from = Math.max(0, Math.floor(startSec * sampleRate));
  const to = Math.min(mono.length, Math.max(from + FRAME, Math.floor(endSec * sampleRate)));
  const f0s: number[] = [];
  const rmss: number[] = [];
  const zcrs: number[] = [];
  const frame = new Float32Array(FRAME);
  for (let at = from; at + FRAME <= to; at += HOP) {
    frame.set(mono.subarray(at, at + FRAME));
    const f0 = estimateF0(frame, sampleRate);
    if (f0 > 0) f0s.push(f0);
    rmss.push(rms(frame));
    zcrs.push(zeroCrossRate(frame));
  }
  if (rmss.length === 0) {
    return { logRms: 0, logF0: 0, zcr: 0 };
  }
  const median = (a: number[]) => {
    const b = [...a].sort((x, y) => x - y);
    const mid = Math.floor(b.length / 2);
    return b.length % 2 ? b[mid] : (b[mid - 1] + b[mid]) / 2;
  };
  const medRms = Math.max(1e-5, median(rmss));
  const medF0 = f0s.length ? median(f0s) : 0;
  return {
    logRms: Math.log10(medRms),
    logF0: medF0 > 0 ? Math.log2(medF0 / 100) : 0,
    zcr: median(zcrs),
  };
}

interface Clustered {
  index: number;
  label: string;
}

/** Deterministic 2-means on standardized vectors. Returns per-row cluster label. */
export function clusterTwoSpeakers(
  feats: SpeakerFeatures[],
): { labels: string[]; separated: boolean } {
  const n = feats.length;
  const single = { labels: new Array(n).fill('Speaker 1'), separated: false };
  if (n < 2) return single;

  const means = [0, 0, 0].map((_, j) => feats.reduce((s, f) => s + [f.logRms, f.logF0, f.zcr][j], 0) / n);
  const stds = [0, 1, 2].map((j) => {
    const v = feats.reduce((s, f) => s + Math.pow([f.logRms, f.logF0, f.zcr][j] - means[j], 2), 0) / n;
    return Math.sqrt(v) || 1;
  });
  const X = feats.map((f) => [(f.logRms - means[0]) / stds[0], (f.logF0 - means[1]) / stds[1], (f.zcr - means[2]) / stds[2]]);

  // Init centroids: two farthest-apart points
  let i0 = 0, i1 = 1, best = -1;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const d = Math.hypot(X[i][0] - X[j][0], X[i][1] - X[j][1], X[i][2] - X[j][2]);
      if (d > best) { best = d; i0 = i; i1 = j; }
    }
  }
  let c0 = [...X[i0]], c1 = [...X[i1]];
  let assign = new Array(n).fill(0);
  for (let iter = 0; iter < 24; iter++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      const d0 = Math.hypot(X[i][0] - c0[0], X[i][1] - c0[1], X[i][2] - c0[2]);
      const d1 = Math.hypot(X[i][0] - c1[0], X[i][1] - c1[1], X[i][2] - c1[2]);
      const next = d0 <= d1 ? 0 : 1;
      if (assign[i] !== next) { assign[i] = next; changed = true; }
    }
    if (!changed) break;
    c0 = [0, 0, 0]; c1 = [0, 0, 0];
    const n0 = [0, 0];
    for (let i = 0; i < n; i++) {
      const target = assign[i] === 0 ? c0 : c1;
      target[0] += X[i][0]; target[1] += X[i][1]; target[2] += X[i][2];
      n0[assign[i]]++;
    }
    for (const c of [c0, c1]) {
      const k = c === c0 ? Math.max(1, n0[0]) : Math.max(1, n0[1]);
      c[0] /= k; c[1] /= k; c[2] /= k;
    }
  }

  const clusterOf = (idx: number) => assign[idx];
  const f0Of = (idx: number) => feats[idx].logF0;
  const mean0 = X.reduce((s, _, i) => clusterOf(i) === 0 ? s + f0Of(i) : s, 0) / Math.max(1, assign.filter((a) => a === 0).length);
  const mean1 = X.reduce((s, _, i) => clusterOf(i) === 1 ? s + f0Of(i) : s, 0) / Math.max(1, assign.filter((a) => a === 1).length);
  const low = mean0 >= mean1 ? 1 : 0; // cluster with lower mean pitch becomes Speaker 1
  const sizeLow = assign.filter((a) => a === low).length;

  // If one cluster is tiny or inseparable, call it single-speaker
  const separated = Math.min(sizeLow, n - sizeLow) >= Math.max(2, Math.floor(n * 0.15));
  if (!separated) return single;
  return { labels: assign.map((a) => (a === low ? 'Speaker 1' : 'Speaker 2')), separated: true };
}

/**
 * Label segments with speakers in-place. Requires at least a few segments and
 * a decently long voiced span; otherwise every segment is labelled Speaker 1.
 */
export function assignSpeakers(segments: CaptionSegment[], mono: Float32Array, sampleRate: number): CaptionSegment[] {
  if (segments.length < 6) {
    for (const s of segments) s.speaker = 'Speaker 1';
    return segments;
  }
  const totalVoiced = segments.reduce((n, s) => n + Math.max(0, (s.words[s.words.length - 1]?.end ?? 0) - (s.words[0]?.start ?? 0)), 0);
  if (totalVoiced < 20) {
    for (const s of segments) s.speaker = 'Speaker 1';
    return segments;
  }
  const feats = segments.map((s) => segmentFeatures(mono, sampleRate, s.words[0]?.start ?? 0, s.words[s.words.length - 1]?.end ?? 0));
  const { labels } = clusterTwoSpeakers(feats);
  segments.forEach((s, i) => { s.speaker = labels[i]; });
  return segments;
}
