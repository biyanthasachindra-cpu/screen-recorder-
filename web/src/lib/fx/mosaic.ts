// Mosaic / privacy patches (VN "Mosaic").
//
// A clip can carry any number of regions. Each one is drawn as a masked copy of
// the frame where the region is blurred or pixelated — so the effect is applied
// to the picture itself, not painted on top. The same region geometry drives the
// preview (CSS overlay with backdrop-filter) and the export (canvas pass), so a
// patch lands in the same place in both.
//
// Styles
//   blur     — gaussian blur of the region (privacy)
//   pixel    — blocky mosaic (classic)
//   hex      — hexagonal facet pattern (stylised)
//   triangle — triangular facets (stylised)

import type { MosaicRegion, VideoClip } from '../../types';

/** Default patch: centred, a third of the frame, classic pixel mosaic. */
export function newMosaicRegion(): MosaicRegion {
  return {
    id: `mos-${Math.random().toString(36).slice(2, 9)}`,
    style: 'pixel',
    x: 0.5,
    y: 0.45,
    width: 0.3,
    height: 0.3,
    rotation: 0,
    strength: 0.5,
    feather: 0.06,
    track: false,
  };
}

export const MOSAIC_STYLES: { id: MosaicRegion['style']; label: string; hint: string }[] = [
  { id: 'blur', label: 'Blur', hint: 'Soft gaussian — best for faces' },
  { id: 'pixel', label: 'Pixel', hint: 'Classic mosaic blocks' },
  { id: 'hex', label: 'Hex', hint: 'Hexagonal facets' },
  { id: 'triangle', label: 'Triangle', hint: 'Triangular facets' },
];

export function activeMosaic(clip: VideoClip | null | undefined): MosaicRegion[] {
  return clip?.mosaic?.length ? clip.mosaic : [];
}

/** CSS for one patch (preview): positioned, rotated, feathered mask. */
export function mosaicCss(r: MosaicRegion): React.CSSProperties {
  const featherPct = Math.min(50, Math.max(0, r.feather * 100));
  const mask =
    featherPct > 0.5
      ? `radial-gradient(ellipse at center, #000 ${(100 - featherPct * 2).toFixed(1)}%, transparent 100%)`
      : undefined;
  return {
    position: 'absolute',
    left: `${(r.x - r.width / 2) * 100}%`,
    top: `${(r.y - r.height / 2) * 100}%`,
    width: `${r.width * 100}%`,
    height: `${r.height * 100}%`,
    transform: r.rotation ? `rotate(${r.rotation}deg)` : undefined,
    borderRadius: r.style === 'blur' || r.style === 'pixel' ? 10 : undefined,
    overflow: 'hidden',
    ...(mask ? { maskImage: mask, WebkitMaskImage: mask } : {}),
  };
}

/**
 * Draw the mosaic pass at export time.
 *
 * `drawSource` must paint the *current frame* (cover-fitted into `width ×
 * height`). We copy it into a scratch canvas, shrink → redraw for pixelation,
 * or blur, then composite only inside each region path.
 */
export function drawMosaicRegions(
  ctx: CanvasRenderingContext2D,
  regions: MosaicRegion[],
  width: number,
  height: number,
): void {
  if (!regions.length) return;

  // Snapshot of the composited frame — the source every patch is derived from.
  const frame = document.createElement('canvas');
  frame.width = width;
  frame.height = height;
  const fctx = frame.getContext('2d');
  if (!fctx) return;
  fctx.drawImage(ctx.canvas, 0, 0, width, height);

  for (const r of regions) {
    const rw = Math.max(4, r.width * width);
    const rh = Math.max(4, r.height * height);
    const box = { x: r.x * width - rw / 2, y: r.y * height - rh / 2, w: rw, h: rh };

    // Build a processed copy of the frame at a lower resolution.
    const patch = document.createElement('canvas');
    const pw = Math.max(8, Math.round(width / 2));
    const ph = Math.max(8, Math.round(height / 2));
    patch.width = pw;
    patch.height = ph;
    const pctx = patch.getContext('2d');
    if (!pctx) continue;

    if (r.style === 'blur') {
      pctx.filter = `blur(${Math.max(1, r.strength * 26).toFixed(1)}px)`;
      pctx.drawImage(frame, 0, 0, pw, ph);
      pctx.filter = 'none';
    } else {
      // Downsample → upscale gives hard mosaic blocks. Cell size is relative to
      // the frame so the look is resolution-independent.
      const cell = Math.max(3, Math.round(6 + (1 - r.strength) * 90));
      const smallW = Math.max(2, Math.round(width / cell));
      const smallH = Math.max(2, Math.round(height / cell));
      const small = document.createElement('canvas');
      small.width = smallW;
      small.height = smallH;
      const sctx = small.getContext('2d');
      if (!sctx) continue;
      sctx.drawImage(frame, 0, 0, smallW, smallH);
      pctx.imageSmoothingEnabled = false;
      pctx.drawImage(small, 0, 0, pw, ph);
      pctx.imageSmoothingEnabled = true;
    }

    // Clip to the patch and paint the processed copy at full size.
    ctx.save();
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    if (r.rotation) {
      ctx.translate(cx, cy);
      ctx.rotate((r.rotation * Math.PI) / 180);
      ctx.translate(-cx, -cy);
    }
    ctx.beginPath();
    if (r.style === 'hex') {
      const rad = Math.max(6, r.strength * 26);
      for (let yy = box.y - rad; yy < box.y + box.h + rad; yy += rad * 1.5) {
        for (let xx = box.x - rad; xx < box.x + box.w + rad; xx += rad * 1.732) {
          const off = Math.round((yy - box.y) / (rad * 1.5)) % 2 ? rad * 0.866 : 0;
          hexPath(ctx, xx + off, yy, rad * 0.95);
        }
      }
    } else if (r.style === 'triangle') {
      const s = Math.max(10, r.strength * 64);
      for (let yy = box.y - s; yy < box.y + box.h + s; yy += s * 0.9) {
        for (let xx = box.x - s; xx < box.x + box.w + s; xx += s * 0.9) {
          ctx.moveTo(xx, yy);
          ctx.lineTo(xx + s, yy);
          ctx.lineTo(xx + s / 2, yy + s * 0.866);
          ctx.closePath();
        }
      }
    } else {
      const rad = Math.min(rw, rh) * 0.16;
      if (typeof ctx.roundRect === 'function') ctx.roundRect(box.x, box.y, box.w, box.h, rad);
      else ctx.rect(box.x, box.y, box.w, box.h);
    }
    ctx.clip();
    ctx.globalAlpha = 1;
    ctx.drawImage(patch, 0, 0, width, height);
    ctx.restore();

    // Feather: a soft halo inside the patch edge.
    if (r.feather > 0.01) {
      ctx.save();
      ctx.beginPath();
      const inner = Math.max(0, r.feather);
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(box.x + rw * inner * 0.5, box.y + rh * inner * 0.5, box.w - rw * inner, box.h - rh * inner, Math.min(rw, rh) * 0.16);
      } else {
        ctx.rect(box.x, box.y, box.w, box.h);
      }
      ctx.clip();
      ctx.globalAlpha = Math.min(0.65, r.feather * 2);
      ctx.filter = `blur(${(2 + r.feather * 18).toFixed(1)}px)`;
      ctx.drawImage(patch, 0, 0, width, height);
      ctx.filter = 'none';
      ctx.restore();
    }
  }
}

function hexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 6;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}
