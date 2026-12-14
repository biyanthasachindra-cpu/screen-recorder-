// Motion FX (VN-style timed motion effects).
//
// A MotionFx is a *window* inside a clip that transforms the picture while it
// plays: zoom punch, handheld shake, spin, pulse, swing, wobble, bounce and
// slide. Effects are sampled as a pure function of local time, so the live
// preview and the export render the same numbers frame-for-frame.
//
// Composition: every active effect contributes a transform (translate / scale /
// rotate) that is multiplied into the clip transform. `fade` ramps an effect in
// and out over its first/last 20%.

import type { MotionFx, MotionFxKind, VideoClip } from '../../types';

export interface MotionFrame {
  scale: number;
  dx: number; // fraction of frame width
  dy: number; // fraction of frame height
  rotate: number; // degrees
}

export const MOTION_FX: { id: MotionFxKind; label: string; hint: string }[] = [
  { id: 'zoom', label: 'Zoom', hint: 'Punch in and out' },
  { id: 'shake', label: 'Shake', hint: 'Handheld camera shake' },
  { id: 'spin', label: 'Spin', hint: 'Rotate the frame' },
  { id: 'pulse', label: 'Pulse', hint: 'Rhythmic zoom pump' },
  { id: 'swing', label: 'Swing', hint: 'Pendulum tilt' },
  { id: 'wobble', label: 'Wobble', hint: 'Organic sway' },
  { id: 'bounce', label: 'Bounce', hint: 'Vertical hop' },
  { id: 'slide', label: 'Slide', hint: 'Push in from the side' },
];

export function newMotionFx(start: number, end: number, kind: MotionFxKind = 'zoom'): MotionFx {
  return {
    id: `mfx-${Math.random().toString(36).slice(2, 9)}`,
    kind,
    start,
    end: Math.max(start + 0.2, end),
    amount: 0.5,
    frequency: 2,
    fade: 0.35,
  };
}

export function activeMotionFx(clip: VideoClip | null | undefined, t: number): MotionFx[] {
  if (!clip?.motionFx?.length) return [];
  return clip.motionFx.filter((fx) => t >= fx.start && t <= fx.end);
}

const IDENTITY: MotionFrame = { scale: 1, dx: 0, dy: 0, rotate: 0 };

/** Envelope: 0 → 1 → 0 across the window, controlled by `fade`. */
export function motionEnvelope(fx: MotionFx, t: number): number {
  const span = Math.max(0.001, fx.end - fx.start);
  const local = Math.min(1, Math.max(0, (t - fx.start) / span));
  const f = Math.min(0.45, Math.max(0, fx.fade));
  if (f <= 0.001) return 1;
  const edge = Math.min(f, 0.5);
  const inRamp = Math.min(1, local / edge);
  const outRamp = Math.min(1, (1 - local) / edge);
  return Math.max(0, Math.min(inRamp, outRamp));
}

/**
 * Sample one effect at local timeline time `t`.
 * `amount` scales the result: 0 = no change, 1 = the full effect.
 */
export function sampleMotionFx(fx: MotionFx, t: number): MotionFrame {
  const span = Math.max(0.001, fx.end - fx.start);
  const u = Math.min(1, Math.max(0, (t - fx.start) / span)); // 0..1 through the window
  const env = motionEnvelope(fx, t);
  const amt = Math.min(1, Math.max(0, fx.amount)) * env;
  if (amt <= 0.0001) return IDENTITY;
  const w = Math.max(0.05, fx.frequency) * 2 * Math.PI;
  const seconds = u * span;

  switch (fx.kind) {
    case 'zoom': {
      // Smooth in-out punch: peaks in the middle of the window.
      const punch = Math.sin(Math.PI * u);
      return { ...IDENTITY, scale: 1 + 0.35 * amt * punch };
    }
    case 'shake': {
      // Two incommensurate sines per axis → repeatable but non-obvious motion.
      const dx = 0.012 * amt * Math.sin(seconds * w * 1.7 + 0.6);
      const dy = 0.012 * amt * Math.cos(seconds * w * 2.3 + 1.1);
      return { ...IDENTITY, dx, dy, rotate: 0.4 * amt * Math.sin(seconds * w * 1.3) };
    }
    case 'spin': {
      // One full turn over the window (or two if amount > 0.75).
      const turns = amt > 0.75 ? 2 : 1;
      return { ...IDENTITY, rotate: 360 * turns * amt * u, scale: 1 + 0.08 * amt };
    }
    case 'pulse': {
      const s = 1 + 0.16 * amt * (0.5 + 0.5 * Math.sin(seconds * w));
      return { ...IDENTITY, scale: s };
    }
    case 'swing': {
      return { ...IDENTITY, rotate: 9 * amt * Math.sin(seconds * w), scale: 1 + 0.04 * amt };
    }
    case 'wobble': {
      return {
        ...IDENTITY,
        dx: 0.02 * amt * Math.sin(seconds * w * 0.8),
        dy: 0.008 * amt * Math.sin(seconds * w * 1.4 + 1.2),
        rotate: 3 * amt * Math.sin(seconds * w * 1.1 + 0.4),
        scale: 1 + 0.05 * amt,
      };
    }
    case 'bounce': {
      // |sin| gives a hop per cycle; always springs back down.
      const hop = Math.abs(Math.sin(seconds * w * 0.5));
      return { ...IDENTITY, dy: -0.06 * amt * hop, scale: 1 + 0.03 * amt * hop };
    }
    case 'slide': {
      // In from the left, hold, out to the right across the window.
      const dx = -0.18 * amt * (1 - u) + 0.18 * amt * Math.max(0, u - 0.85) / 0.15;
      return { ...IDENTITY, dx, scale: 1 + 0.02 * amt };
    }
    default:
      return IDENTITY;
  }
}

/** Fold all active effects into one transform (applied in effect order). */
export function sampleMotionFxStack(fx: MotionFx[], t: number): MotionFrame {
  let out: MotionFrame = { ...IDENTITY };
  for (const f of fx) {
    const s = sampleMotionFx(f, t);
    out = {
      scale: out.scale * s.scale,
      dx: out.dx + s.dx * out.scale,
      dy: out.dy + s.dy * out.scale,
      rotate: out.rotate + s.rotate,
    };
  }
  return out;
}

/** CSS transform string for the preview player. */
export function motionFxCss(frame: MotionFrame): string {
  const parts: string[] = [];
  if (frame.dx || frame.dy) parts.push(`translate(${(frame.dx * 100).toFixed(3)}%, ${(frame.dy * 100).toFixed(3)}%)`);
  if (frame.rotate) parts.push(`rotate(${frame.rotate.toFixed(3)}deg)`);
  if (frame.scale !== 1) parts.push(`scale(${frame.scale.toFixed(4)})`);
  return parts.join(' ') || 'none';
}
