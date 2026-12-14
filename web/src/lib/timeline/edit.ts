// Timeline editing vocabulary — cut at the playhead, snap, level metering and
// the export bitrate table. Everything here is pure (no DOM, no audio API) so
// the preview, the exporter and the smoke tests all sample the same numbers.
//
// The shapes follow the app's own model: V1 is the `clips` array, extra lanes
// are `tracks[].items`. Callers that want both go through mainTrack.ts.

import type { TrackItem, ExportSettings } from '../../types';

// ── Snap ────────────────────────────────────────────────────────────────────

export interface SnapEdge {
  /** Absolute timeline seconds of the edge. */
  at: number;
  label: 'playhead' | 'start' | 'end' | 'clip' | 'marker';
}

/** Collect the edges a dragged clip should stick to. */
export function collectSnapEdges(opts: {
  playhead: number;
  duration: number;
  markers?: number[];
  clipEdges: { start: number; end: number }[];
  excludeId?: string;
  items?: { id: string; start: number; end: number }[];
}): SnapEdge[] {
  const out: SnapEdge[] = [
    { at: opts.playhead, label: 'playhead' },
    { at: 0, label: 'start' },
  ];
  if (opts.duration > 0) out.push({ at: opts.duration, label: 'end' });
  for (const m of opts.markers ?? []) if (Number.isFinite(m)) out.push({ at: m, label: 'marker' });
  for (const c of opts.clipEdges) {
    out.push({ at: c.start, label: 'clip' }, { at: c.end, label: 'clip' });
  }
  for (const i of opts.items ?? []) {
    if (i.id === opts.excludeId) continue;
    out.push({ at: i.start, label: 'clip' }, { at: i.end, label: 'clip' });
  }
  return out.filter((e) => Number.isFinite(e.at));
}

/**
 * Pull a dragged clip onto the nearest edge within `threshold` seconds.
 * Both edges of the dragged clip are tested, and the smallest move wins, so a
 * clip can stick by its tail as well as its head. Returns the *adjusted start*
 * and which edge caught it (or null).
 */
export function snapStart(
  start: number,
  length: number,
  edges: SnapEdge[],
  threshold: number,
): { start: number; snapped: SnapEdge | null; by: 'start' | 'end' | null } {
  if (threshold <= 0 || !Number.isFinite(start) || !Number.isFinite(length)) {
    return { start, snapped: null, by: null };
  }
  let best: { delta: number; edge: SnapEdge; by: 'start' | 'end' } | null = null;
  for (const edge of edges) {
    for (const by of ['start', 'end'] as const) {
      const anchor = by === 'start' ? start : start + length;
      const delta = edge.at - anchor;
      if (Math.abs(delta) > threshold) continue;
      if (!best || Math.abs(delta) < Math.abs(best.delta)) best = { delta, edge, by };
    }
  }
  if (!best) return { start, snapped: null, by: null };
  return { start: Math.max(0, start + best.delta), snapped: best.edge, by: best.by };
}

/** Snap a single time value (a trim edge) to the nearest edge. */
export function snapTime(t: number, edges: SnapEdge[], threshold: number): { at: number; snapped: SnapEdge | null } {
  if (threshold <= 0) return { at: t, snapped: null };
  let best: { delta: number; edge: SnapEdge } | null = null;
  for (const edge of edges) {
    const delta = edge.at - t;
    if (Math.abs(delta) > threshold) continue;
    if (!best || Math.abs(delta) < Math.abs(best.delta)) best = { delta, edge };
  }
  return best ? { at: best.edge.at, snapped: best.edge } : { at: t, snapped: null };
}

// ── Level meters ────────────────────────────────────────────────────────────

export interface MeterReading {
  /** Peak amplitude of the loudest channel, 0..1 (linear). */
  peak: number;
  rms: number;
  /** Same two values in dBFS (−Infinity for silence). */
  peakDb: number;
  rmsDb: number;
  left: number;
  right: number;
}

/** −18 dB and −6 dB are the two arms of the meter, in linear amplitude. */
export const METER_YELLOW = Math.pow(10, -18 / 20);
export const METER_RED = Math.pow(10, -6 / 20);

const toDb = (v: number) => (v <= 0 ? -Infinity : 20 * Math.log10(v));

/**
 * Peak / RMS of an interleaved stereo buffer (or a mono buffer when
 * `channels` is 1). Values above 1.0 — a boosted master — are clamped for the
 * meter only; the audio itself is not touched.
 */
export function measureLevels(buf: Float32Array | Float32Array[], channels: 1 | 2 = 2): MeterReading {
  const left = Array.isArray(buf) ? buf[0] : null;
  const right = Array.isArray(buf) ? buf[1] ?? buf[0] : null;
  let peakL = 0, peakR = 0, sumL = 0, sumR = 0, n = 0;
  const scan = (arr: Float32Array, which: 'L' | 'R') => {
    const step = left || right ? 1 : channels; // interleaved when given one array
    const offset = which === 'L' ? 0 : 1;
    for (let i = offset; i < arr.length; i += step) {
      const v = arr[i] ?? 0;
      const a = Math.abs(v);
      if (which === 'L') { if (a > peakL) peakL = a; sumL += v * v; }
      else { if (a > peakR) peakR = a; sumR += v * v; }
    }
  };
  if (left && right && !Array.isArray(buf)) {
    // (unreachable — kept for the type narrowing below)
  }
  if (Array.isArray(buf)) {
    const l = buf[0] ?? new Float32Array(0);
    const r = buf[1] ?? l;
    n = l.length;
    for (let i = 0; i < l.length; i++) {
      const a = Math.abs(l[i]);
      if (a > peakL) peakL = a;
      sumL += l[i] * l[i];
    }
    for (let i = 0; i < r.length; i++) {
      const a = Math.abs(r[i]);
      if (a > peakR) peakR = a;
      sumR += r[i] * r[i];
    }
  } else {
    n = channels === 2 ? buf.length / 2 : buf.length;
    scan(buf, 'L');
    if (channels === 2) scan(buf, 'R');
    else { peakR = peakL; sumR = sumL; }
  }
  const rmsL = n > 0 ? Math.sqrt(sumL / n) : 0;
  const rmsR = n > 0 ? Math.sqrt(sumR / n) : 0;
  const peak = Math.max(peakL, peakR);
  const rms = Math.max(rmsL, rmsR);
  return {
    peak: Math.min(1, peak),
    rms: Math.min(1, rms),
    peakDb: toDb(peak),
    rmsDb: toDb(rms),
    left: Math.min(1, peakL),
    right: Math.min(1, peakR),
  };
}

/** Which colour band a linear amplitude falls in. */
export function meterBand(amplitude: number): 'green' | 'yellow' | 'red' {
  if (amplitude >= METER_RED) return 'red';
  if (amplitude >= METER_YELLOW) return 'yellow';
  return 'green';
}

/** Meter ballistics: rise instantly, fall back smoothly, so a peak that has
 *  passed does not flash off the meter in one frame. */
export function decayMeter(prev: number, next: number, falloff = 0.88): number {
  if (!Number.isFinite(prev) || prev <= next) return next;
  return prev * falloff + next * (1 - falloff);
}

// ── Cut left / right ────────────────────────────────────────────────────────

export interface LaneItem { id: string; start: number; end: number; sourceStart: number; speed: number; }

/**
 * Keep only the part of an item *after* `t` (Delete left / Q), or only the
 * part *before* `t` (Delete right / W). Returns null when the cut would leave
 * nothing, so the caller can decide to delete instead of trimming to zero.
 *
 * The source in-point moves with the cut so the picture does not slip.
 */
export function cutItemAt(
  item: LaneItem,
  t: number,
  side: 'left' | 'right',
): { start: number; end: number; sourceStart: number } | null {
  const rate = item.speed || 1;
  if (t <= item.start + 0.02 || t >= item.end - 0.02) return null;
  if (side === 'left') {
    // drop everything before t; what remains begins at t
    return { start: t, end: item.end, sourceStart: item.sourceStart + (t - item.start) * rate };
  }
  return { start: item.start, end: t, sourceStart: item.sourceStart };
}

/** Magnetic close-up: pull `items` left so the gap left by a cut disappears. */
export function closeGapAfterCut(items: LaneItem[], gapStart: number, gapEnd: number): LaneItem[] {
  const span = Math.max(0, gapEnd - gapStart);
  if (span <= 0) return items;
  return items.map((i) => (i.start >= gapEnd - 1e-6 ? { ...i, start: i.start - span } : i));
}

/** Playhead after Delete left: keep showing the frame that was on screen. */
export function playheadAfterDeleteLeft(playhead: number, newStart: number): number {
  return Math.max(0, Math.min(playhead, newStart));
}

// ── Razor ───────────────────────────────────────────────────────────────────

/** Which item a razor click at `t` on a lane would cut (topmost first). */
export function razorTarget<T extends { start: number; end: number }>(items: T[], t: number): T | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (t > it.start + 0.02 && t < it.end - 0.02) return it;
  }
  return null;
}

/** Result of a razor click on a split point: the two halves, in place. */
export function razorHalves(item: LaneItem, t: number): [LaneItem, LaneItem] | null {
  if (t <= item.start + 0.02 || t >= item.end - 0.02) return null;
  const rate = item.speed || 1;
  const left: LaneItem = { ...item, id: `${item.id}-a`, end: t };
  const right: LaneItem = {
    ...item,
    id: `${item.id}-b`,
    start: t,
    sourceStart: item.sourceStart + (t - item.start) * rate,
  };
  return [left, right];
}

// ── Export bitrate guidance ─────────────────────────────────────────────────

/**
 * The upload-target bitrate ladder, in bits per second.
 * 5 Mbps at 720p, 8 at 1080p, 16 at 1440p, 40 at 4K; half again above 30 fps;
 * a quarter more for 10-bit; HEVC and AV1 need less for the same look.
 */
export function autoBitrate(
  height: number,
  fps: number,
  codec: 'h264' | 'hevc' | 'av1' = 'h264',
  tenBit = false,
): number {
  const ladder: [number, number][] = [
    [720, 5_000_000],
    [1080, 8_000_000],
    [1440, 16_000_000],
    [2160, 40_000_000],
  ];
  let base = ladder[0][1];
  for (const [h, rate] of ladder) if (height >= h) base = rate;
  let out = base;
  if (fps > 30) out *= 1.5;
  if (codec === 'hevc') out *= 0.7;
  else if (codec === 'av1') out *= 0.55;
  if (tenBit) out *= 1.25;
  return Math.round(out / 100_000) * 100_000;
}

/** The bitrate an ExportSettings block will actually be encoded at. */
export function effectiveBitrate(settings: Pick<ExportSettings, 'resolution' | 'fps' | 'bitrate' | 'codec' | 'tenBit'>): number {
  if (settings.bitrate && settings.bitrate > 0) return settings.bitrate;
  const h = settings.resolution === 'original' ? 1080 : Number(settings.resolution) || 1080;
  return autoBitrate(h, settings.fps, settings.codec ?? 'h264', Boolean(settings.tenBit));
}

/** "1920 × 1080 · 30 fps · H.264" style summary line for the export sheet. */
export function exportSummary(settings: Pick<ExportSettings, 'resolution' | 'fps' | 'codec' | 'tenBit'>): string {
  const h = settings.resolution === 'original' ? 1080 : Number(settings.resolution) || 1080;
  const w = Math.round((h * 16) / 9 / 2) * 2;
  const codec = { h264: 'H.264', hevc: 'HEVC', av1: 'AV1' }[settings.codec ?? 'h264'];
  return `${w} × ${h} · ${settings.fps} fps · ${codec}${settings.tenBit ? ' 10-bit' : ''}`;
}

// ── Merge / freeze helpers for multi-clip lanes ─────────────────────────────

/** Do two items overlap in time? */
export function laneOverlaps(a: { start: number; end: number }, b: { start: number; end: number }): boolean {
  return a.start < b.end - 1e-6 && b.start < a.end - 1e-6;
}

/**
 * Order track items so they can be rendered into one merged clip: sorted by
 * start, overlaps resolved by keeping the earlier start and letting the later
 * one be trimmed at the seam. Returns the spans to render plus any gaps that
 * must be filled with black.
 */
export function mergePlan(items: TrackItem[]): { start: number; end: number; item: TrackItem }[] {
  const sorted = [...items].sort((a, b) => a.start - b.start);
  const out: { start: number; end: number; item: TrackItem }[] = [];
  let cursor = sorted.length ? sorted[0].start : 0;
  for (const it of sorted) {
    const start = Math.max(it.start, cursor);
    const end = Math.max(start, it.end);
    if (end - start < 1e-6) continue;
    out.push({ start, end, item: it });
    cursor = end;
  }
  return out;
}

// ── Level envelope for the timeline meter ───────────────────────────────────

export interface LevelBucket extends MeterReading {
  /** Timeline seconds the bucket starts at. */
  at: number;
}

/**
 * Bucket an audio buffer into a level envelope so the timeline meter can be
 * driven from decoded PCM instead of a live Web Audio graph. `bucketSec`
 * defaults to 50 ms — fine enough to follow speech, cheap enough to keep for
 * a whole recording.
 */
export function levelEnvelope(
  pcm: Float32Array | Float32Array[],
  sampleRate: number,
  bucketSec = 0.05,
  channels: 1 | 2 = 2,
): LevelBucket[] {
  const left = Array.isArray(pcm) ? pcm[0] : pcm;
  const right = Array.isArray(pcm) ? pcm[1] ?? pcm[0] : null;
  const stride = right ? 1 : channels; // interleaved when one array was given
  const frames = right ? left.length : Math.floor(left.length / stride);
  const perBucket = Math.max(1, Math.round(sampleRate * bucketSec));
  const out: LevelBucket[] = [];
  for (let start = 0; start < frames; start += perBucket) {
    const end = Math.min(frames, start + perBucket);
    let peakL = 0, peakR = 0, sumL = 0, sumR = 0;
    for (let i = start; i < end; i++) {
      const l = right ? left[i] : left[i * stride];
      const r = right ? right[i] : left[i * stride + 1] ?? l;
      const al = Math.abs(l), ar = Math.abs(r);
      if (al > peakL) peakL = al;
      if (ar > peakR) peakR = ar;
      sumL += l * l;
      sumR += r * r;
    }
    const n = Math.max(1, end - start);
    const rms = Math.sqrt(Math.max(sumL, sumR) / n);
    const peak = Math.max(peakL, peakR);
    out.push({
      at: start / sampleRate,
      peak: Math.min(1, peak),
      rms: Math.min(1, rms),
      peakDb: toDb(peak),
      rmsDb: toDb(rms),
      left: Math.min(1, peakL),
      right: Math.min(1, peakR),
    });
  }
  return out;
}

/** Read the envelope at a timeline time (last bucket at or before `t`). */
export function envelopeAt(env: LevelBucket[], t: number): LevelBucket | null {
  if (!env.length) return null;
  let lo = 0, hi = env.length - 1;
  if (t <= env[0].at) return env[0];
  if (t >= env[hi].at) return env[hi];
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (env[mid].at <= t) lo = mid;
    else hi = mid - 1;
  }
  return env[lo];
}
