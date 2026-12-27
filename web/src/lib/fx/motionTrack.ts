// Browser-side motion analysis for stabilisation: sample the source video at a
// low resolution, estimate frame-to-frame translation (+ crude rotation/zoom
// proxy) by block matching, and hand the knots to the pure smoother.

import type { MotionKnot, MotionSample } from './stabilize';
import { encodeKnots, smoothMotion } from './stabilize';

const ANALYSIS_W = 96;

function gray(buf: Uint8ClampedArray, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  for (let i = 0, p = 0; i < buf.length; i += 4, p++) {
    out[p] = (buf[i] * 0.299 + buf[i + 1] * 0.587 + buf[i + 2] * 0.114) / 255;
  }
  return out;
}

/** Search ±range px around the previous frame for the best match. */
function matchBlock(a: Float32Array, b: Float32Array, w: number, h: number, range = 8): { dx: number; dy: number } {
  const band = Math.floor(h * 0.18);
  const y0 = band;
  const y1 = h - band;
  const x0 = Math.floor(w * 0.12);
  const x1 = w - x0;
  let best = { dx: 0, dy: 0, score: Infinity };
  for (let dy = -range; dy <= range; dy += 2) {
    for (let dx = -range; dx <= range; dx += 2) {
      let sum = 0;
      let n = 0;
      for (let y = y0; y < y1; y += 3) {
        const sy = y + dy;
        if (sy < 0 || sy >= h) continue;
        for (let x = x0; x < x1; x += 3) {
          const sx = x + dx;
          if (sx < 0 || sx >= w) continue;
          const d = a[y * w + x] - b[sy * w + sx];
          sum += d * d;
          n++;
        }
      }
      if (n === 0) continue;
      const score = sum / n;
      if (score < best.score) best = { dx, dy, score };
    }
  }
  return best;
}

/**
 * Analyse a video element across [from, to] and return compact motion knots in
 * *source pixel* units (rescaled from the analysis resolution).
 */
export async function analyzeMotion(
  video: HTMLVideoElement,
  from: number,
  to: number,
  onProgress?: (p: number) => void,
): Promise<MotionKnot[]> {
  const vw = video.videoWidth || 1280;
  const vh = video.videoHeight || 720;
  const w = ANALYSIS_W;
  const h = Math.max(16, Math.round((ANALYSIS_W * vh) / vw));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];
  const scaleX = vw / w;
  const scaleY = vh / h;
  const span = Math.max(0.2, to - from);
  const frames = Math.min(180, Math.max(6, Math.round(span * 6)));
  const samples: MotionSample[] = [];
  let prev: Float32Array | null = null;
  for (let i = 0; i <= frames; i++) {
    const t = from + (span * i) / frames;
    await new Promise<void>((resolve) => {
      const done = () => {
        video.removeEventListener('seeked', done);
        resolve();
      };
      video.addEventListener('seeked', done, { once: true });
      try {
        video.currentTime = Math.min(Math.max(0, t), Math.max(0, (video.duration || to) - 0.02));
      } catch {
        resolve();
      }
    });
    try {
      ctx.drawImage(video, 0, 0, w, h);
    } catch {
      break;
    }
    const img = ctx.getImageData(0, 0, w, h);
    const g = gray(img.data, w, h);
    if (prev) {
      const m = matchBlock(prev, g, w, h);
      samples.push({ t, dx: m.dx * scaleX, dy: m.dy * scaleY, rot: 0, zoom: 1 });
    }
    prev = g;
    onProgress?.((i + 1) / (frames + 1));
  }
  if (samples.length < 2) return [];
  // Accumulate absolute camera path, then smooth it (correcting jitter, not
  // deliberate pans).
  let accX = 0;
  let accY = 0;
  const path: MotionSample[] = samples.map((s) => {
    accX += s.dx;
    accY += s.dy;
    return { ...s, dx: accX, dy: accY };
  });
  return encodeKnots(smoothMotion(path, 0.85, 9));
}
