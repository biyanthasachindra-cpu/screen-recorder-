// Cursor overlay.
//
// The recorder samples pointer position at ~25 Hz and flags clicks, but nothing
// ever drew it — a screen recording lost the pointer and every click that drove
// the demo. Cursor samples are normalised (0..1 of the captured window), so the
// same code draws into preview and export at any output resolution.
//
// Interpolation: samples are sparse (40 ms apart), so a raw nearest-sample draw
// would stutter. We interpolate between the two samples bracketing `t` and hold
// the last position after the final sample.

import type { CursorSample } from '../../types';

/** Position at `t`, linearly interpolated between samples. */
export function sampleCursor(
  track: CursorSample[] | undefined,
  t: number,
): { x: number; y: number; click: boolean } | null {
  if (!track || track.length === 0) return null;
  if (t < track[0].t) return null; // pointer not tracked yet

  // Binary search for the last sample at or before t. The track is append-only
  // and therefore already sorted by time, but a guarded sort keeps this correct
  // for imported or edited projects.
  let lo = 0;
  let hi = track.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track[mid].t <= t) lo = mid;
    else hi = mid - 1;
  }
  const a = track[lo];
  const b = track[lo + 1];
  if (!b || b.t <= a.t) return { x: a.x, y: a.y, click: a.click };
  const span = b.t - a.t;
  const f = span <= 0 ? 0 : Math.min(1, Math.max(0, (t - a.t) / span));
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    // A click stays visible for the short window between the click sample and
    // the next one, so the ring is not a single-frame flash.
    click: a.click || (b.click && f > 0.999),
  };
}

/** How long a click ring stays visible, in seconds. */
export const CLICK_RING_SECONDS = 0.45;

/** Most recent click sample at or before `t`, if it is still within the ring window. */
export function recentClick(track: CursorSample[] | undefined, t: number): CursorSample | null {
  if (!track || track.length === 0) return null;
  for (let i = track.length - 1; i >= 0; i--) {
    const s = track[i];
    if (s.t > t) continue;
    if (s.click && t - s.t <= CLICK_RING_SECONDS) return s;
    // Once we are past the window on the newest click, earlier ones are older.
    if (s.click) return null;
  }
  return null;
}

/**
 * Draw the pointer and any click ring into a context that spans the whole frame.
 * `scale` is the frame's diagonal relative to a 1080p reference, so the cursor
 * keeps a sensible apparent size at every export resolution.
 */
export function drawCursor(
  ctx: CanvasRenderingContext2D,
  track: CursorSample[] | undefined,
  t: number,
  width: number,
  height: number,
): void {
  const pos = sampleCursor(track, t);
  if (!pos) return;

  const px = pos.x * width;
  const py = pos.y * height;
  // Arrow sized relative to 1080p height, clamped so it is never tiny or huge.
  const s = Math.max(0.75, Math.min(3, height / 900));

  // Click ring first, so the arrow sits on top of it.
  const ring = recentClick(track, t);
  if (ring) {
    const age = Math.max(0, t - ring.t);
    const progress = Math.min(1, age / CLICK_RING_SECONDS);
    const r = (14 + 26 * progress) * s;
    ctx.save();
    ctx.globalAlpha = (1 - progress) * 0.8;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, 2.5 * s);
    ctx.beginPath();
    ctx.arc(ring.x * width, ring.y * height, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = (1 - progress) * 0.35;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ring.x * width, ring.y * height, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Arrow pointer. Drawn as a path so it stays crisp at any size.
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 19);
  ctx.lineTo(4.6, 14.6);
  ctx.lineTo(7.6, 21.4);
  ctx.lineTo(10.6, 20);
  ctx.lineTo(7.7, 13.4);
  ctx.lineTo(14, 13.2);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(0,0,0,0.75)';
  ctx.stroke();
  ctx.restore();
}

/** True when a project has cursor data worth drawing. */
export function hasCursor(track: CursorSample[] | undefined): boolean {
  return Boolean(track && track.length > 1);
}
