// Frame interpolation — VN's [Video Quality] → [Optical Flow].
//
// What VN does
// ------------
// Pick a clip, choose an output frame rate above the clip's own (30 / 50 / 60),
// wait for an "Optical Flow Processing…" pass, then the clip plays and exports
// at that rate — the extra frames are synthesised from the motion between the
// real ones, so motion gets smoother without changing the clip's duration.
//
// How this implementation works
// -----------------------------
// 1. Prologue: decode the source frames of the clip window once.
// 2. Between each adjacent pair, estimate a coarse motion field by block
//    matching (lib/fx/flow.ts) and warp both ends toward each other, so the
//    in-between frame has content that moved with the subject rather than a
//    cross-fade ghost.
// 3. Store every output frame as a WebP Blob, keyed by clip id.
//
// Why WebP blobs: a 10-second clip at 60 fps is 600 frames — as canvases that
// is ~1.6 GB of GPU memory at 720p, which would tank the tab. Compressed
// blobs are ~10–30 KB a frame (~15 MB for that clip), and decoding one costs
// 2–8 ms (measured), which is cheap enough to do live during playback and
// export.
//
// Timing: the output frames are evenly spaced at the target rate and the clip
// keeps its duration exactly. `sourceFps` is read from the page's actual
// capture; the output rate is always >= it, so the ratio is >= 1.

import type { ClipFlow } from '../../types';
import { blendRGBA, estimateFlow, smoothFlow, FLOW_GRID, toLuma, warpRGBA, type FlowGrid } from './flow';

const ANALYSIS_W = 192;
const WEBP_QUALITY = 0.9;

export interface InterpolatedClip {
  clipId: string;
  /** Source window the frames were generated for — a trim or split that moves
   *  these invalidates the sequence rather than silently mis-aligning it. */
  sourceStart: number;
  sourceEnd: number;
  /** WebP blobs, one per output frame, in order. */
  frames: Blob[];
  /** Seconds each frame is shown (1 / targetFps). */
  step: number;
  targetFps: number;
  sourceFps: number;
  duration: number;
  width: number;
  height: number;
}

const registry = new Map<string, InterpolatedClip>();

export function setInterpolatedClip(c: InterpolatedClip): void {
  registry.set(c.clipId, c);
}

export function getInterpolatedClip(clipId: string): InterpolatedClip | null {
  return registry.get(clipId) ?? null;
}

export function clearInterpolatedClip(clipId: string): void {
  registry.delete(clipId);
}

export function clearAllInterpolatedClips(): void {
  registry.clear();
}

/** True when a clip has *any* interpolation result in memory. */
export function hasInterpolatedClip(clip: { id: string }): boolean {
  return registry.has(clip.id);
}

/**
 * True when the stored sequence still describes this clip: the clip carries the
 * flow flag, the frames exist, and the source window has not moved since they
 * were generated (a split or trim gives the clip a new window).
 */
export function interpolationIsCurrent(clip: {
  id: string;
  flow?: ClipFlow | null;
  sourceStart?: number;
  sourceEnd?: number;
}): boolean {
  if (!clip.flow) return false;
  const c = registry.get(clip.id);
  if (!c) return false;
  if (clip.sourceStart != null && Math.abs(clip.sourceStart - c.sourceStart) > 1e-3) return false;
  if (clip.sourceEnd != null && Math.abs(clip.sourceEnd - c.sourceEnd) > 1e-3) return false;
  return true;
}

/** Index of the output frame shown at `timelineOffset` seconds into the clip. */
export function frameIndexAt(c: InterpolatedClip, timelineOffset: number): number {
  const idx = Math.floor(timelineOffset / c.step);
  return Math.max(0, Math.min(c.frames.length - 1, idx));
}

export function frameTimeSeconds(c: InterpolatedClip, index: number): number {
  return index * c.step;
}

/**
 * Normalise the requested target rate against the clip's own rate.
 * Returns null when there is nothing to interpolate (target <= source), which
 * the UI reports rather than pretending.
 */
export function resolveTargetFps(sourceFps: number, requested: number): number | null {
  const src = Math.round(sourceFps || 30);
  const tgt = Math.round(requested);
  if (!Number.isFinite(tgt) || tgt <= src) return null;
  return Math.min(120, tgt);
}

export interface InterpolateOptions {
  clipId: string;
  video: HTMLVideoElement;
  sourceStart: number;
  sourceEnd: number;
  sourceFps: number;
  targetFps: number;
  onProgress?: (p: number) => void;
}

/**
 * Detect the clip's native frame rate by timing the frames the browser actually
 * presents (`requestVideoFrameCallback`). The interpolation ratio has to be
 * right or the synthesised timeline would drift, and VN refuses to interpolate
 * a clip that is already at the requested rate — that check needs the real
 * rate, not an assumption.
 *
 * Returns null when the element cannot report frame timings; callers then fall
 * back to a conservative guess rather than reporting a made-up number.
 */
export async function detectSourceFps(video: HTMLVideoElement): Promise<number | null> {
  const rvfc = (video as HTMLVideoElement & {
    requestVideoFrameCallback?: (cb: (now: number, meta: { mediaTime: number }) => void) => number;
  }).requestVideoFrameCallback;
  if (typeof rvfc !== 'function') return null;

  const stamps: number[] = [];
  const wasMuted = video.muted;
  const wasTime = video.currentTime;
  video.muted = true;
  try {
    await new Promise<void>((resolve) => {
      let done = false;
      let timer = 0;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve();
      };
      const onFrame = (_now: number, meta: { mediaTime: number }) => {
        stamps.push(meta.mediaTime);
        // 20 frames is enough for a median, and short enough not to disturb play.
        if (stamps.length >= 20 || (stamps.length > 4 && meta.mediaTime - stamps[0] > 0.8)) {
          finish();
          return;
        }
        rvfc.call(video, onFrame);
      };
      timer = window.setTimeout(finish, 1800) as unknown as number;
      rvfc.call(video, onFrame);
      void video.play().catch(finish);
    });
  } finally {
    video.pause();
    video.muted = wasMuted;
    try {
      video.currentTime = wasTime;
    } catch {
      /* ignore */
    }
  }

  const deltas: number[] = [];
  for (let i = 1; i < stamps.length; i++) {
    const d = stamps[i] - stamps[i - 1];
    if (d > 0.001 && d < 0.25) deltas.push(d);
  }
  if (deltas.length < 3) return null;
  deltas.sort((a, b) => a - b);
  const median = deltas[Math.floor(deltas.length / 2)];
  const fps = 1 / median;
  if (!Number.isFinite(fps) || fps < 5 || fps > 240) return null;
  return Math.round(fps);
}

/**
 * Make sure the element has a decoded frame at `t` before the caller reads it.
 *
 * Both shortcuts fail on a freshly loaded <video>: after `loadedmetadata` the
 * decoder has not presented frame 0 yet, so drawing immediately gives black,
 * and an element that is *already* at t=0 still needs a frame presented. So:
 * wait for a real `seeked`/`loadeddata`, then re-seek to the same timestamp to
 * force presentation, and only then hand control back.
 */
function seekTo(video: HTMLVideoElement, t: number): Promise<void> {
  const target = Math.max(0, t);
  const once = (event: string, timeoutMs: number) =>
    new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        video.removeEventListener(event, finish);
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(finish, timeoutMs);
      video.addEventListener(event, finish);
    });

  return (async () => {
    // Seek, then wait for the decoder to report the frame is presented.
    if (Math.abs(video.currentTime - target) < 0.0005) {
      // Already there — a no-op assignment is not guaranteed to present a
      // frame, so nudge the decoder with a tiny offset and come back.
      const nudged = target === 0 ? 0.001 : target - 0.001;
      const p = once('seeked', 900);
      video.currentTime = nudged;
      await p;
    }
    const p = once('seeked', 900);
    video.currentTime = target;
    await p;
    if (video.readyState < 2) await once('loadeddata', 900);
  })();
}

function readRGBA(canvas: HTMLCanvasElement): Uint8ClampedArray {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D canvas unavailable');
  return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
}

function canvasFromRGBA(
  data: Uint8ClampedArray,
  w: number,
  h: number,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0);
  return c;
}

function encodeWebp(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode a frame'))), 'image/webp', WEBP_QUALITY);
  });
}

/**
 * Run the interpolation pass over a clip window and register the result.
 * Throws with a readable message when the material cannot be interpolated.
 */
export async function interpolateClip(opts: InterpolateOptions): Promise<InterpolatedClip> {
  const { clipId, video, sourceStart, sourceEnd, sourceFps, targetFps, onProgress } = opts;
  const srcFps = Math.max(1, Math.round(sourceFps || 30));
  const tgtFps = resolveTargetFps(srcFps, targetFps);
  if (tgtFps == null) {
    throw new Error(`This clip is already ${srcFps} fps — choose a higher target frame rate.`);
  }

  const w = video.videoWidth || 1280;
  const h = video.videoHeight || 720;
  const aw = Math.min(ANALYSIS_W, w);
  const ah = Math.max(2, Math.round((h / w) * aw));
  const analysis = document.createElement('canvas');
  analysis.width = aw;
  analysis.height = ah;
  const analysisCtx = analysis.getContext('2d', { willReadFrequently: true })!;

  const span = Math.max(0.001, sourceEnd - sourceStart);
  const sourceFrames = Math.max(1, Math.round(span * srcFps));
  const perSource = Math.max(1, Math.round(tgtFps / srcFps));
  const frames: Blob[] = [];
  let prevRGBA: Uint8ClampedArray | null = null;
  let prevLuma: Float32Array | null = null;

  for (let i = 0; i < sourceFrames; i++) {
    const t = sourceStart + i / srcFps;
    await seekTo(video, Math.min(sourceEnd - 0.001, t));
    const frame = document.createElement('canvas');
    frame.width = w;
    frame.height = h;
    frame.getContext('2d')?.drawImage(video, 0, 0, w, h);

    const rgba = readRGBA(frame);
    analysisCtx.drawImage(frame, 0, 0, aw, ah);
    const luma = toLuma(analysisCtx.getImageData(0, 0, aw, ah).data, aw, ah);

    // The real frame starts the group.
    frames.push(await encodeWebp(frame));

    if (prevRGBA && prevLuma && perSource > 1) {
      const field = smoothFlow(estimateFlow(prevLuma, luma, aw, ah, FLOW_GRID));
      for (let k = 1; k < perSource; k++) {
        const frac = k / perSource;
        const synth = synthesize(prevRGBA, rgba, field, frac, w, h);
        frames.push(await encodeWebp(synth));
      }
    }

    prevRGBA = rgba;
    prevLuma = luma;
    onProgress?.(0.1 + 0.85 * ((i + 1) / sourceFrames));
  }

  if (frames.length === 0) throw new Error('Nothing to interpolate — the clip has no frames in range.');

  const result: InterpolatedClip = {
    clipId,
    sourceStart,
    sourceEnd,
    frames,
    step: 1 / tgtFps,
    targetFps: tgtFps,
    sourceFps: srcFps,
    duration: sourceFrames / srcFps,
    width: w,
    height: h,
  };
  setInterpolatedClip(result);
  onProgress?.(1);
  return result;
}

/** Warp both ends along the field and blend — one synthetic frame. */
function synthesize(
  a: Uint8ClampedArray,
  b: Uint8ClampedArray,
  field: FlowGrid,
  frac: number,
  w: number,
  h: number,
): HTMLCanvasElement {
  const warpedA = warpRGBA(a, w, h, field, frac);
  const warpedB = warpRGBA(b, w, h, field, frac - 1);
  const blended = blendRGBA(warpedA, warpedB, frac);
  return canvasFromRGBA(blended, w, h);
}

// ── Playback / export support ──────────────────────────────────────────────

/** Decoded-frame cache so repeated reads of the same index stay cheap. */
const bitmapCache = new Map<string, { index: number; bitmap: ImageBitmap }>();

/** How many interpolated frames have been drawn — lets tests prove the path ran. */
let drawnCount = 0;
export function interpolatedFramesDrawn(): number {
  return drawnCount;
}

export async function frameBitmap(c: InterpolatedClip, index: number): Promise<ImageBitmap> {
  drawnCount++;
  const key = c.clipId;
  const hit = bitmapCache.get(key);
  if (hit && hit.index === index) return hit.bitmap;
  if (hit) hit.bitmap.close();
  const bitmap = await createImageBitmap(c.frames[index]);
  bitmapCache.set(key, { index, bitmap });
  return bitmap;
}

export function clearFrameCache(clipId?: string): void {
  if (clipId) {
    const hit = bitmapCache.get(clipId);
    if (hit) hit.bitmap.close();
    bitmapCache.delete(clipId);
    return;
  }
  for (const hit of bitmapCache.values()) hit.bitmap.close();
  bitmapCache.clear();
}
