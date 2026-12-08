// Output composition geometry — aspect-ratio switching + auto reframe.
//
// Everything that renders a frame (preview, export) asks this module where the
// recording sits inside the output canvas. `autoReframe` decides *where* in the
// source to point the camera by following the subject (person mask) across the
// whole clip, so 16:9 → 9:16 crops follow the speaker instead of a static centre.

export type AspectId = '16:9' | '9:16' | '1:1' | '4:5' | '4:3' | '21:9';

export const ASPECTS: { id: AspectId; label: string; w: number; h: number; note: string }[] = [
  { id: '16:9', label: '16:9', w: 16, h: 9, note: 'YouTube / screen' },
  { id: '9:16', label: '9:16', w: 9, h: 16, note: 'Shorts / Reels / TikTok' },
  { id: '1:1', label: '1:1', w: 1, h: 1, note: 'Square feed' },
  { id: '4:5', label: '4:5', w: 4, h: 5, note: 'Instagram portrait' },
  { id: '4:3', label: '4:3', w: 4, h: 3, note: 'Classic / slide' },
  { id: '21:9', label: '21:9', w: 21, h: 9, note: 'Cinematic' },
];

export function aspectRatio(id: AspectId | undefined): number {
  const a = ASPECTS.find((x) => x.id === id) ?? ASPECTS[0];
  return a.w / a.h;
}

/** A focused region of the source, in 0..1 fractions of source width/height. */
export interface ReframeRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The region of a source frame that fills an output of `outAspect` with
 * "cover" semantics, horizontally centred on `focusX` (0..1). Used when the
 * output is *narrower* than the source (the common 16:9 → 9:16 case).
 */
export function coverRegion(srcW: number, srcH: number, outAspect: number, focusX = 0.5): ReframeRegion {
  const srcAspect = srcW / Math.max(1, srcH);
  if (outAspect <= srcAspect) {
    // Narrower output: crop the sides, keep full height.
    const w = srcH * outAspect;
    const x = Math.min(1, Math.max(0, focusX)) * srcW - w / 2;
    return { x: Math.max(0, Math.min(srcW - w, x)) / srcW, y: 0, width: w / srcW, height: 1 };
  }
  // Wider output: crop top/bottom, keep full width.
  const h = srcW / outAspect;
  return { x: 0, y: Math.max(0, (srcH - h) / 2) / srcH, width: 1, height: h / srcH };
}

/**
 * Pick the horizontal focus (0..1) for a frame from a person-mask centroid.
 * Falls back to `fallback` when the mask has no confident subject.
 */
export function focusFromMask(
  mask: { data: Uint8Array; width: number; height: number } | null | undefined,
  fallback = 0.5,
): number {
  if (!mask || !mask.data?.length) return fallback;
  let sum = 0;
  let weight = 0;
  // Sample every 4th pixel — cheap and plenty accurate for a centroid.
  for (let y = 0; y < mask.height; y += 2) {
    for (let x = 0; x < mask.width; x += 2) {
      if (mask.data[y * mask.width + x]) {
        sum += x;
        weight++;
      }
    }
  }
  if (weight < 4) return fallback;
  return Math.min(1, Math.max(0, sum / weight / Math.max(1, mask.width - 1)));
}

/** Smooth a focus track so the auto-reframe camera doesn't jitter. */
export function smoothFocusTrack(values: number[], window = 5): number[] {
  if (values.length === 0 || window <= 1) return [...values];
  const half = Math.floor(window / 2);
  return values.map((_, i) => {
    let sum = 0;
    let n = 0;
    for (let j = i - half; j <= i + half; j++) {
      if (j < 0 || j >= values.length) continue;
      sum += values[j];
      n++;
    }
    return n ? sum / n : values[i];
  });
}

/** Look up a focus value on a uniformly sampled track. */
export function focusAt(track: number[], t: number, duration: number, fallback = 0.5): number {
  if (!track.length) return fallback;
  if (track.length === 1 || duration <= 0) return track[0];
  const u = Math.min(1, Math.max(0, t / duration));
  const idx = u * (track.length - 1);
  const a = Math.floor(idx);
  const b = Math.min(track.length - 1, a + 1);
  return track[a] + (track[b] - track[a]) * (idx - a);
}
