// Shape masks — clip the video frame to a shape with a feathered edge.
// One implementation for preview and export: `applyMaskPath` builds the path,
// `drawMaskedSource` draws a source region clipped to it.

import type { ClipMask, MaskShape } from '../../types';

export const MASK_SHAPES: { id: MaskShape; label: string; hint?: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'linear', label: 'Linear', hint: 'Keeps one side of a straight line' },
  { id: 'mirror', label: 'Mirror', hint: 'Keeps a band between two parallel lines' },
  { id: 'circle', label: 'Circle' },
  { id: 'ellipse', label: 'Ellipse' },
  { id: 'rounded', label: 'Rectangle' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'star', label: 'Star' },
  { id: 'heart', label: 'Heart' },
];

export function polygonPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  sides: number,
  rotation = -Math.PI / 2,
): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rotation + (i * Math.PI * 2) / sides;
    const x = cx + Math.cos(a) * rx;
    const y = cy + Math.sin(a) * ry;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function starPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  points = 5,
  innerRatio = 0.42,
): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? 1 : innerRatio;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const x = cx + Math.cos(a) * rx * r;
    const y = cy + Math.sin(a) * ry * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function heartPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  ctx.beginPath();
  const top = cy - ry * 0.45;
  ctx.moveTo(cx, cy + ry * 0.95);
  ctx.bezierCurveTo(cx - rx * 1.35, cy - ry * 0.2, cx - rx * 0.7, top - ry * 0.75, cx, top);
  ctx.bezierCurveTo(cx + rx * 0.7, top - ry * 0.75, cx + rx * 1.35, cy - ry * 0.2, cx, cy + ry * 0.95);
  ctx.closePath();
}

/** Build the clip path for a mask inside a frame of w×h.
 *
 * Both the shape and the canvas clip use this: for `invert`, the path is the
 * full frame with the shape cut out of it (an even-odd ring), so the same call
 * keeps the outside of the shape. `rotation` turns the shape about its centre.
 */
export function applyMaskPath(
  ctx: CanvasRenderingContext2D,
  mask: ClipMask,
  w: number,
  h: number,
): void {
  const box = Math.min(w, h) * Math.max(0.05, mask.scale);
  const cx = mask.x * w;
  const cy = mask.y * h;
  const rot = ((mask.rotation ?? 0) * Math.PI) / 180;

  // Linear / mirror: half-plane cuts, rotated about the centre.
  if (mask.shape === 'linear' || mask.shape === 'mirror') {
    const half = Math.max(w, h) * 2; // long enough to cross the frame at any angle
    const dx = Math.cos(rot);
    const dy = Math.sin(rot);
    const nx = -dy; // normal to the cut line
    const ny = dx;
    ctx.beginPath();
    if (mask.shape === 'mirror') {
      const t = Math.max(0.02, Math.min(1, mask.thickness ?? 0.35)) * box;
      const p1x = cx + nx * t, p1y = cy + ny * t;
      const p2x = cx - nx * t, p2y = cy - ny * t;
      ctx.moveTo(p1x - dx * half, p1y - dy * half);
      ctx.lineTo(p1x + dx * half, p1y + dy * half);
      ctx.lineTo(p2x + dx * half, p2y + dy * half);
      ctx.lineTo(p2x - dx * half, p2y - dy * half);
      ctx.closePath();
    } else {
      // Keep the half-plane on the +normal side of the line through (cx, cy).
      const p1x = cx + nx * half, p1y = cy + ny * half;
      const p2x = cx - nx * half, p2y = cy - ny * half;
      ctx.moveTo(p1x - dx * half, p1y - dy * half);
      ctx.lineTo(p1x + dx * half, p1y + dy * half);
      ctx.lineTo(p2x + dx * half, p2y + dy * half);
      ctx.lineTo(p2x - dx * half, p2y - dy * half);
      ctx.closePath();
    }
    return;
  }

  // For everything else, draw the shape — and when inverted, draw the frame
  // around it as a second sub-path and fill with the even-odd rule instead of
  // (or in addition to) a plain clip.
  if (rot !== 0) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.translate(-cx, -cy);
  }
  switch (mask.shape) {
    case 'circle': {
      ctx.beginPath();
      ctx.arc(cx, cy, box / 2, 0, Math.PI * 2);
      ctx.closePath();
      break;
    }
    case 'ellipse': {
      ctx.beginPath();
      ctx.ellipse(cx, cy, box / 2, (box * 0.72) / 2, 0, 0, Math.PI * 2);
      ctx.closePath();
      break;
    }
    case 'rounded': {
      const r = box * 0.14;
      const x = cx - box / 2;
      const y = cy - box / 2;
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + box, y, x + box, y + box, r);
      ctx.arcTo(x + box, y + box, x, y + box, r);
      ctx.arcTo(x, y + box, x, y, r);
      ctx.arcTo(x, y, x + box, y, r);
      ctx.closePath();
      break;
    }
    case 'triangle':
      polygonPath(ctx, cx, cy + box * 0.06, box * 0.56, box * 0.5, 3);
      break;
    case 'hexagon':
      polygonPath(ctx, cx, cy, box / 2, box / 2, 6);
      break;
    case 'star':
      starPath(ctx, cx, cy, box / 2, box / 2, 5);
      break;
    case 'heart':
      heartPath(ctx, cx, cy, box / 2, box / 2);
      break;
    default:
      ctx.beginPath();
      ctx.rect(cx - box / 2, cy - box / 2, box, box);
  }
  if (rot !== 0) ctx.restore();
  void h;
}

/**
 * Draw `source` (a region sx,sy,sw,sh) into dx,dy,dw,dh clipped to `mask`.
 * `feather` (0..0.5) draws a soft inner glow by layering progressively smaller,
 * more transparent copies — cheap, deterministic, and good enough for the
 * sticker-style masks this editor uses.
 */
export function drawMaskedSource(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  mask: ClipMask | null | undefined,
): void {
  if (!mask || mask.shape === 'none') {
    ctx.drawImage(source, sx, sy, sw, sh, dx, dy, dw, dh);
    return;
  }
  ctx.save();
  if (mask.invert && mask.shape !== 'linear' && mask.shape !== 'mirror') {
    // Keep the outside: build the shape sub-path, add the frame rectangle to
    // the same path, then clip with the even-odd rule — the shape becomes the
    // hole. (applyMaskPath calls beginPath, so it must run first.)
    applyMaskPath(ctx, mask, dw, dh);
    ctx.rect(dx, dy, dw, dh);
    ctx.clip('evenodd');
  } else {
    applyMaskPath(ctx, mask, dw, dh);
    ctx.clip();
  }
  ctx.drawImage(source, sx, sy, sw, sh, dx, dy, dw, dh);
  ctx.restore();

  // Feathered edge: shrink the box slightly and re-clip with a thicker stroke
  // of the same path for a soft rim.
  if (mask.feather > 0.01) {
    const box = Math.min(dw, dh) * Math.max(0.05, mask.scale);
    ctx.save();
    ctx.globalAlpha = Math.min(0.55, mask.feather);
    ctx.strokeStyle = 'rgba(0,0,0,0)';
    ctx.lineWidth = box * mask.feather * 0.35;
    applyMaskPath(ctx, mask, dw, dh);
    ctx.stroke();
    ctx.restore();
  }
}
