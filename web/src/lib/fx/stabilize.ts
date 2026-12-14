// Video stabilisation — motion estimation + smoothing.
//
// Pure math lives here (unit-testable); the DOM sampling lives in
// lib/fx/motionTrack.ts. The estimated transform is a per-frame
// { dx, dy, rot, zoom } in source pixels at a small analysis resolution,
// smoothed with a moving average and applied in the render pipelines.

export interface MotionSample {
  t: number; // source seconds
  dx: number; // pixels at analysis scale (positive = frame moved right)
  dy: number;
  rot: number; // radians, small
  zoom: number; // 1 = none
}

export interface MotionKnot {
  t: number;
  dx: number;
  dy: number;
  rot: number;
  zoom: number;
}

const round = (v: number, p = 4) => Math.round(v * 10 ** p) / 10 ** p;

/** Moving-average smoothing. `strength` 0..1 blends raw → fully smoothed. */
export function smoothMotion(samples: MotionSample[], strength: number, window = 9): MotionSample[] {
  if (samples.length < 2) return [...samples];
  const s = Math.min(1, Math.max(0, strength));
  const half = Math.max(1, Math.floor(window / 2));
  return samples.map((_, i) => {
    let sumX = 0;
    let sumY = 0;
    let sumR = 0;
    let sumZ = 0;
    let n = 0;
    for (let j = i - half; j <= i + half; j++) {
      if (j < 0 || j >= samples.length) continue;
      sumX += samples[j].dx;
      sumY += samples[j].dy;
      sumR += samples[j].rot;
      sumZ += samples[j].zoom;
      n++;
    }
    const target = { dx: sumX / n, dy: sumY / n, rot: sumR / n, zoom: sumZ / n };
    const raw = samples[i];
    return {
      t: raw.t,
      dx: round(raw.dx + (target.dx - raw.dx) * s),
      dy: round(raw.dy + (target.dy - raw.dy) * s),
      rot: round(raw.rot + (target.rot - raw.rot) * s),
      zoom: round(1 + (target.zoom - 1) * s),
    };
  });
}

/**
 * The correction to apply at time t: the inverse of the estimated camera
 * motion, so the frame appears locked. Values are in analysis pixels; the
 * renderer scales them by (output / analysisWidth).
 */
export function motionAt(knots: MotionKnot[], t: number): MotionKnot {
  if (!knots.length) return { t, dx: 0, dy: 0, rot: 0, zoom: 1 };
  if (knots.length === 1) return { ...knots[0], t };
  let a = knots[0];
  let b = knots[knots.length - 1];
  for (let i = 0; i < knots.length - 1; i++) {
    if (t >= knots[i].t && t <= knots[i + 1].t) {
      a = knots[i];
      b = knots[i + 1];
      break;
    }
    if (t > knots[knots.length - 1].t) {
      a = b = knots[knots.length - 1];
    }
  }
  const span = b.t - a.t;
  const u = span <= 0.0001 ? 0 : Math.min(1, Math.max(0, (t - a.t) / span));
  return {
    t,
    dx: round(-(a.dx + (b.dx - a.dx) * u)), // inverse
    dy: round(-(a.dy + (b.dy - a.dy) * u)),
    rot: round(-(a.rot + (b.rot - a.rot) * u)),
    zoom: round(a.zoom + (b.zoom - a.zoom) * u),
  };
}

/**
 * Scale the crop so a stabilised frame never shows empty borders: the pan
 * correction plus a small safety margin folded into a zoom factor.
 */
export function stabilizationScale(k: MotionKnot, analysisW: number, analysisH: number, outW: number, outH: number): number {
  const px = outW / Math.max(1, analysisW);
  const py = outH / Math.max(1, analysisH);
  const need = (Math.abs(k.dx) * px * 2) / Math.max(1, outW) + (Math.abs(k.dy) * py * 2) / Math.max(1, outH);
  return Math.min(1.35, Math.max(1, 1 + need * 0.55));
}

/** Serialise knots for storage in a project file (kept compact). */
export function encodeKnots(knots: MotionKnot[]): MotionKnot[] {
  return knots.map((k) => ({ t: round(k.t, 3), dx: round(k.dx, 2), dy: round(k.dy, 2), rot: round(k.rot, 4), zoom: round(k.zoom, 4) }));
}
