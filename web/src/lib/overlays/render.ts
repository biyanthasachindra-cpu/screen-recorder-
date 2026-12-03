// Shared overlay renderer — used by the exporter per frame and by the live
// preview canvas, so stickers/GIFs/shapes look identical in both.

import type { TimedOverlay } from '../../types';
import { drawShape, SHAPE_DEFAULT_COLOR } from './shapes';
import { loadGif, frameIndexAt } from './gif';

export const OVERLAY_BASE_FRAC = 0.3; // base diameter = 30% of the smaller frame side (× scale)

export async function drawOverlays(
  ctx: CanvasRenderingContext2D,
  overlays: TimedOverlay[],
  t: number,
  frameW: number,
  frameH: number,
  opts: { selectedId?: string | null; highlight?: boolean } = {},
): Promise<void> {
  const base = Math.min(frameW, frameH);
  for (const overlay of overlays) {
    if (t < overlay.start || t > overlay.end) continue;
    const cx = overlay.x * frameW;
    const cy = overlay.y * frameH;
    const size = Math.max(8, overlay.scale * OVERLAY_BASE_FRAC * base);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(((overlay.rotation ?? 0) * Math.PI) / 180);
    if (overlay.flipH) ctx.scale(-1, 1);

    if (overlay.kind === 'shape') {
      drawShape(ctx, overlay.shape ?? 'star', size, overlay.color ?? SHAPE_DEFAULT_COLOR);
    } else if (overlay.kind === 'gif' && overlay.url) {
      const gif = await loadGif(overlay.url);
      if (gif) {
        const idx = frameIndexAt(gif.delays, (t - overlay.start) * 1000);
        const frame = gif.frameCanvases[idx];
        const w = size;
        const h = (w * gif.height) / gif.width;
        ctx.drawImage(frame, -w / 2, -h / 2, w, h);
      }
      // Decode failure → overlay skipped; export keeps running (see gif.ts)
    }

    // Selection indicator (preview only)
    if (opts.highlight && opts.selectedId === overlay.id) {
      const isGif = overlay.kind === 'gif';
      const w = isGif ? size : size;
      const h = isGif ? size * 0.85 : size;
      ctx.strokeStyle = 'rgba(245,197,24,0.9)';
      ctx.lineWidth = Math.max(2, base * 0.004);
      ctx.setLineDash([base * 0.02, base * 0.014]);
      ctx.strokeRect(-w / 2 - base * 0.02, -h / 2 - base * 0.02, w + base * 0.04, h + base * 0.04);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
}
