// Detail / upscale pass (VN "Upscale").
//
// A cheap unsharp mask: blur a copy of the frame, then blend `original +
// amount × (original − blurred)`. That is the same maths photo editors call
// "sharpen" and it is genuinely useful when a 720p capture is exported at
// 1440p/4K — edges stop looking soft without inventing detail.
//
// Runs on a scratch canvas so it composes with adjustment layers, mosaics and
// motion FX without touching their order.

import type { ExportSettings } from '../../types';

export function hasSharpen(settings: ExportSettings): boolean {
  return (settings.sharpen ?? 0) > 0.001;
}

/**
 * Apply the unsharp mask in place. Returns false when the frame could not be
 * read back (tainted canvas) — export continues unsharpened.
 */
export function applySharpen(
  ctx: CanvasRenderingContext2D,
  amount: number,
  width: number,
  height: number,
): boolean {
  const a = Math.min(1, Math.max(0, amount));
  if (a <= 0.001) return false;

  let src: ImageData;
  try {
    src = ctx.getImageData(0, 0, width, height);
  } catch {
    return false;
  }

  // 3-tap box blur as the low-pass reference (fast, no canvas filter needed).
  const w = width;
  const h = height;
  const d = src.data;
  const out = new Uint8ClampedArray(d);

  const idx = (x: number, y: number) => (y * w + x) * 4;
  const strength = 0.55 + a * 2.4; // visible from ~0.15, punchy at 1

  for (let y = 0; y < h; y++) {
    const y0 = y > 0 ? y - 1 : y;
    const y1 = y < h - 1 ? y + 1 : y;
    for (let x = 0; x < w; x++) {
      const x0 = x > 0 ? x - 1 : x;
      const x1 = x < w - 1 ? x + 1 : x;
      const i = idx(x, y);
      for (let c = 0; c < 3; c++) {
        const blur =
          (d[idx(x0, y0) + c] + d[idx(x, y0) + c] + d[idx(x1, y0) + c] +
            d[idx(x0, y) + c] + d[i + c] + d[idx(x1, y) + c] +
            d[idx(x0, y1) + c] + d[idx(x, y1) + c] + d[idx(x1, y1) + c]) / 9;
        out[i + c] = d[i + c] + (d[i + c] - blur) * strength;
      }
      // alpha is untouched
    }
  }
  // Put the sharpened pixels back (out already carries the original alpha).
  const img = new ImageData(out, w, h);
  ctx.putImageData(img, 0, 0);
  return true;
}
