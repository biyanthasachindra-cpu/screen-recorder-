// Vector shapes for the Elements library — drawn natively on canvas, so they
// render identically in the preview and the exporter, cost nothing, and need
// no network or API key. Drawn centred on (0, 0) with the given diameter.

import type { ShapeId } from '../../types';

export const SHAPES: { id: ShapeId; label: string }[] = [
  { id: 'arrow-right', label: 'Arrow' },
  { id: 'arrow-up-right', label: 'Arrow ↗' },
  { id: 'circle', label: 'Dot' },
  { id: 'ring', label: 'Ring' },
  { id: 'star', label: 'Star' },
  { id: 'heart', label: 'Heart' },
  { id: 'check', label: 'Check' },
  { id: 'cross', label: 'Cross' },
  { id: 'lightning', label: 'Bolt' },
  { id: 'bubble', label: 'Speech bubble' },
  { id: 'burst', label: 'Burst' },
  { id: 'line', label: 'Line' },
];

export const SHAPE_DEFAULT_COLOR = '#f5c518';

function polygonPath(ctx: CanvasRenderingContext2D, pts: [number, number][]): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
}

function starPoints(spikes: number, outer: number, inner: number): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const angle = (Math.PI / spikes) * i - Math.PI / 2;
    pts.push([Math.cos(angle) * r, Math.sin(angle) * r]);
  }
  return pts;
}

/** Draw a shape centred at (0,0). `size` is the full diameter in px. */
export function drawShape(
  ctx: CanvasRenderingContext2D,
  shape: ShapeId,
  size: number,
  color: string,
): void {
  const s = size / 2;
  const lw = Math.max(2, size * 0.16);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  switch (shape) {
    case 'arrow-right':
    case 'arrow-up-right': {
      if (shape === 'arrow-up-right') ctx.rotate(-Math.PI / 4);
      ctx.fillStyle = color;
      // Bold arrow: shaft + chevron head
      polygonPath(ctx, [
        [-s, -s * 0.3],
        [s * 0.25, -s * 0.3],
        [s * 0.25, -s * 0.62],
        [s, 0],
        [s * 0.25, s * 0.62],
        [s * 0.25, s * 0.3],
        [-s, s * 0.3],
      ]);
      ctx.fill();
      break;
    }
    case 'circle':
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, s, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'ring':
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(0, 0, s - lw / 2, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'star':
      ctx.fillStyle = color;
      polygonPath(ctx, starPoints(5, s, s * 0.45));
      ctx.fill();
      break;
    case 'burst':
      ctx.fillStyle = color;
      polygonPath(ctx, starPoints(12, s, s * 0.62));
      ctx.fill();
      break;
    case 'heart': {
      ctx.fillStyle = color;
      const k = size / 100; // design in a 100×100 box
      ctx.beginPath();
      ctx.moveTo(0, 38 * k);
      ctx.bezierCurveTo(-52 * k, -2 * k, -34 * k, -38 * k, 0, -16 * k);
      ctx.bezierCurveTo(34 * k, -38 * k, 52 * k, -2 * k, 0, 38 * k);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'check':
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(-s * 0.7, s * 0.05);
      ctx.lineTo(-s * 0.15, s * 0.6);
      ctx.lineTo(s * 0.8, -s * 0.55);
      ctx.stroke();
      break;
    case 'cross':
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(-s * 0.62, -s * 0.62);
      ctx.lineTo(s * 0.62, s * 0.62);
      ctx.moveTo(s * 0.62, -s * 0.62);
      ctx.lineTo(-s * 0.62, s * 0.62);
      ctx.stroke();
      break;
    case 'lightning':
      ctx.fillStyle = color;
      polygonPath(ctx, [
        [s * 0.15, -s],
        [-s * 0.45, s * 0.15],
        [s * 0.02, s * 0.15],
        [-s * 0.15, s],
        [s * 0.5, -s * 0.12],
        [s * 0.03, -s * 0.12],
      ]);
      ctx.fill();
      break;
    case 'bubble': {
      ctx.fillStyle = color;
      const w = size * 0.92;
      const h = size * 0.62;
      const r = h * 0.34;
      const left = -w / 2;
      const top = -h / 2 - s * 0.06;
      ctx.beginPath();
      ctx.roundRect(left, top, w, h, r);
      ctx.fill();
      // Tail
      ctx.beginPath();
      ctx.moveTo(-w * 0.18, top + h - 1);
      ctx.lineTo(-w * 0.3, top + h + s * 0.34);
      ctx.lineTo(w * 0.12, top + h - 1);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'line':
      ctx.strokeStyle = color;
      ctx.lineWidth = lw * 0.72;
      ctx.beginPath();
      ctx.moveTo(-s, 0);
      ctx.lineTo(s, 0);
      ctx.stroke();
      break;
  }
  ctx.restore();
}

/** Small canvas thumbnail (for the picker buttons) — same draw routine. */
export function shapeThumbnail(shape: ShapeId, color: string, size = 44): string | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.translate(size / 2, size / 2);
    drawShape(ctx, shape, size * 0.78, color);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}
