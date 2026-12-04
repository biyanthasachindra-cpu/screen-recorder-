// GIF decoding for deterministic frame rendering in export.
// Browsers animate <img> GIFs natively in preview; the offscreen export pipeline
// steps frame-by-frame, so it picks the GIF frame from the overlay-local time
// against the GIF's own delay table. omggif does the decoding (MIT).

import { GifReader } from 'omggif';

export interface DecodedGifRaw {
  width: number;
  height: number;
  /** Full-canvas RGBA composite per frame, disposal applied. */
  frames: Uint8ClampedArray[];
  /** per-frame delay in ms (≤10 ms normalised to 100 ms, browser convention) */
  delays: number[];
  totalDuration: number; // ms
}

export interface DecodedGif extends DecodedGifRaw {
  /** canvases, one per frame — drawImage-ready */
  frameCanvases: HTMLCanvasElement[];
}

/** Decode a GIF ArrayBuffer into composited RGBA frames. Pure — safe in Node. */
export function decodeGifRaw(buffer: ArrayBuffer): DecodedGifRaw | null {
  try {
    const reader = new GifReader(new Uint8Array(buffer));
    const width = reader.width;
    const height = reader.height;
    const numFrames = reader.numFrames();
    if (numFrames < 1) return null;

    const composite = new Uint8ClampedArray(width * height * 4);
    let snapshot: Uint8ClampedArray | null = null;
    let prevDisposal = 0;
    let prevRect = { x: 0, y: 0, w: width, h: height };

    const frames: Uint8ClampedArray[] = [];
    const delays: number[] = [];
    let total = 0;

    for (let i = 0; i < numFrames; i++) {
      const info = reader.frameInfo(i);
      // Apply previous frame's disposal before compositing this one
      if (i > 0) {
        if (prevDisposal === 2) {
          // Restore to background (transparent)
          for (let row = prevRect.y; row < prevRect.y + prevRect.h; row++) {
            if (row < 0 || row >= height) continue;
            const rowStart = (row * width + Math.max(0, prevRect.x)) * 4;
            const rowEnd = (row * width + Math.min(width, prevRect.x + prevRect.w)) * 4;
            composite.fill(0, rowStart, rowEnd);
          }
        } else if (prevDisposal === 3 && snapshot) {
          composite.set(snapshot);
        }
      }
      if (info.disposal === 3) snapshot = new Uint8ClampedArray(composite);

      reader.decodeAndBlitFrameRGBA(i, composite);
      frames.push(new Uint8ClampedArray(composite));
      let delay = Math.max(0, info.delay) * 10; // omggif: 1/100 s
      if (delay <= 10) delay = 100;
      delays.push(delay);
      total += delay;

      prevDisposal = info.disposal;
      prevRect = { x: info.x, y: info.y, w: info.width, h: info.height };
    }

    return { width, height, frames, delays, totalDuration: Math.max(1, total) };
  } catch {
    return null;
  }
}

/** Pick the frame index visible at `elapsedMs` (looping). */
export function frameIndexAt(delays: number[], elapsedMs: number): number {
  let total = 0;
  for (const d of delays) total += d;
  if (total <= 0) return 0;
  let pos = ((elapsedMs % total) + total) % total;
  for (let i = 0; i < delays.length; i++) {
    if (pos < delays[i]) return i;
    pos -= delays[i];
  }
  return delays.length - 1;
}

// ── Browser-side cache ──────────────────────────────────────────────────────

const cache = new Map<string, Promise<DecodedGif | null>>();

export function loadGif(url: string): Promise<DecodedGif | null> {
  const hit = cache.get(url);
  if (hit) return hit;
  const promise = (async (): Promise<DecodedGif | null> => {
    try {
      const resp = await fetch(url);
      if (!resp.ok) return null;
      const raw = decodeGifRaw(await resp.arrayBuffer());
      if (!raw) return null;
      const frameCanvases = raw.frames.map((pixels) => {
        const canvas = document.createElement('canvas');
        canvas.width = raw.width;
        canvas.height = raw.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const img = new ImageData(new Uint8ClampedArray(pixels), raw.width, raw.height);
          ctx.putImageData(img, 0, 0);
        }
        return canvas;
      });
      return { ...raw, frameCanvases };
    } catch {
      return null; // CORS or network failure — export skips this overlay, stays alive
    }
  })();
  cache.set(url, promise);
  return promise;
}

/** Best-effort synchronous lookup — returns null until loadGif() resolves. */
export async function ensureGif(url: string): Promise<DecodedGif | null> {
  return loadGif(url);
}

export function dropGifCache(): void {
  cache.clear();
}

/** Pre-fetch all gif overlays referenced by a project (used before export). */
export async function prefetchOverlayGifs(overlays: { kind: string; url?: string }[]): Promise<void> {
  const urls = overlays.filter((o) => o.kind === 'gif' && o.url).map((o) => o.url!) as string[];
  await Promise.all([...new Set(urls)].map((u) => loadGif(u)));
}
