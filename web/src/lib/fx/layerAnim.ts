// Layer in/out animations (Capify 1.1.0: 22 ways for a layer to come in and go out).
//
// Unlike clip-to-clip transitions, these animate a *single layer* against the
// frame while it plays: it slides in, fades in, spins in, and mirrors that on the
// way out. The result is expressed as a small transform + alpha applied around
// the layer's own centre, so the preview (CSS/canvas) and the exporter (canvas)
// can share one function and cannot drift.

export type LayerAnimKind =
  | 'none'
  | 'fade'
  | 'slideLeft'
  | 'slideRight'
  | 'slideUp'
  | 'slideDown'
  | 'zoomIn'
  | 'zoomOut'
  | 'spin'
  | 'spinOut'
  | 'wipe'
  | 'blur'
  | 'bounce'
  | 'flip'
  | 'flipY'
  | 'swing'
  | 'drop'
  | 'rise'
  | 'pulse'
  | 'wipeUp'
  | 'wipeDown'
  | 'iris';

export interface LayerAnim {
  kind: LayerAnimKind;
  /** Seconds the entrance / exit each take. */
  duration: number;
}

export interface LayerAnimOption {
  id: LayerAnimKind;
  label: string;
}

export const LAYER_ANIMATIONS: LayerAnimOption[] = [
  { id: 'none', label: 'None' },
  { id: 'fade', label: 'Fade' },
  { id: 'slideLeft', label: 'Slide left' },
  { id: 'slideRight', label: 'Slide right' },
  { id: 'slideUp', label: 'Slide up' },
  { id: 'slideDown', label: 'Slide down' },
  { id: 'zoomIn', label: 'Zoom in' },
  { id: 'zoomOut', label: 'Zoom out' },
  { id: 'spin', label: 'Spin in' },
  { id: 'spinOut', label: 'Spin out' },
  { id: 'wipe', label: 'Wipe' },
  { id: 'blur', label: 'Blur in' },
  { id: 'bounce', label: 'Bounce' },
  { id: 'flip', label: 'Flip' },
  { id: 'flipY', label: 'Flip up' },
  { id: 'swing', label: 'Swing' },
  { id: 'drop', label: 'Drop' },
  { id: 'rise', label: 'Rise' },
  { id: 'pulse', label: 'Pulse' },
  { id: 'wipeUp', label: 'Wipe up' },
  { id: 'wipeDown', label: 'Wipe down' },
  { id: 'iris', label: 'Iris' },
];

/** What the renderer should do to the layer at this instant. */
export interface LayerAnimState {
  /** 0..1 multiplier on the layer's opacity. */
  alpha: number;
  /** Extra scale around the layer centre (1 = unchanged). */
  scale: number;
  /** Extra rotation in degrees. */
  rotate: number;
  /** Offset in fractions of the frame size. */
  dx: number;
  dy: number;
  /** 0..1 fraction of the layer revealed from an edge (1 = fully visible). */
  wipe: number;
  /** Which edge the wipe opens from. */
  wipeFrom: 'left' | 'right' | 'up' | 'down' | 'centre';
  /** Blur radius as a fraction of the layer's size (0 = sharp). */
  blur: number;
}

export const NEUTRAL_ANIM: LayerAnimState = {
  alpha: 1,
  scale: 1,
  rotate: 0,
  dx: 0,
  dy: 0,
  wipe: 1,
  wipeFrom: 'centre',
  blur: 0,
};

/** Smooth ease-in-out over 0..1 (same curve feel as the keyframe 'ease'). */
function ease(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

/**
 * Sample a layer animation.
 *
 * @param anim   the animation (or null/undefined for none)
 * @param local  seconds since the layer started
 * @param length the layer's on-screen length in seconds
 */
export function sampleLayerAnim(
  anim: LayerAnim | null | undefined,
  local: number,
  length: number,
): LayerAnimState {
  if (!anim || anim.kind === 'none') return NEUTRAL_ANIM;
  const dur = Math.max(0.05, Math.min(anim.duration, Math.max(0.05, length / 2)));
  // p = 0 at the first frame, 1 at the last. Ramp in for the first `dur`,
  // out for the last `dur`, full otherwise.
  const inP = local < dur ? ease(local / dur) : 1;
  const outP = local > length - dur ? ease(Math.max(0, (length - local) / dur)) : 1;
  // `e` is 0 while entering, 1 while fully present, back to 0 while leaving.
  const e = Math.min(inP, outP);
  // `e` runs 0 -> 1 while entering and 1 -> 0 while leaving, so expressing every
  // offset as `base * (1 - e)` makes the exit retrace the entrance exactly. Do
  // not flip the sign on the way out: that would send the layer out the far side
  // instead of the side it came from.

  switch (anim.kind) {
    case 'fade':
      return { ...NEUTRAL_ANIM, alpha: e };
    case 'slideLeft':
      return { ...NEUTRAL_ANIM, alpha: e, dx: -0.6 * (1 - e) };
    case 'slideRight':
      return { ...NEUTRAL_ANIM, alpha: e, dx: 0.6 * (1 - e) };
    case 'slideUp':
      return { ...NEUTRAL_ANIM, alpha: e, dy: -0.6 * (1 - e) };
    case 'slideDown':
      return { ...NEUTRAL_ANIM, alpha: e, dy: 0.6 * (1 - e) };
    case 'zoomIn':
      return { ...NEUTRAL_ANIM, alpha: e, scale: 0.2 + 0.8 * e };
    case 'zoomOut':
      return { ...NEUTRAL_ANIM, alpha: e, scale: 1.8 - 0.8 * e };
    case 'spin':
      return { ...NEUTRAL_ANIM, alpha: e, rotate: -180 * (1 - e), scale: 0.5 + 0.5 * e };
    case 'spinOut':
      return { ...NEUTRAL_ANIM, alpha: e, rotate: 180 * (1 - e), scale: 0.5 + 0.5 * e };
    case 'wipe':
      return { ...NEUTRAL_ANIM, wipe: e, wipeFrom: 'left' };
    case 'wipeUp':
      return { ...NEUTRAL_ANIM, wipe: e, wipeFrom: 'up' };
    case 'wipeDown':
      return { ...NEUTRAL_ANIM, wipe: e, wipeFrom: 'down' };
    case 'iris':
      return { ...NEUTRAL_ANIM, wipe: e, wipeFrom: 'centre' };
    case 'blur':
      return { ...NEUTRAL_ANIM, alpha: e, blur: (1 - e) * 0.06 };
    case 'bounce': {
      // Approaching from above with a damped settle.
      const k = 1 - e;
      const bounce = Math.abs(Math.sin((1 - e) * Math.PI * 2.5)) * k;
      return { ...NEUTRAL_ANIM, alpha: e > 0.02 ? 1 : 0, dy: -0.35 * bounce };
    }
    case 'drop':
      return { ...NEUTRAL_ANIM, alpha: e, dy: -0.5 * (1 - e) };
    case 'rise':
      return { ...NEUTRAL_ANIM, alpha: e, dy: 0.5 * (1 - e) };
    case 'flip':
      // Squash horizontally through the entrance to fake a Y-flip.
      return { ...NEUTRAL_ANIM, alpha: e, scale: Math.max(0.02, Math.abs(Math.cos((1 - e) * Math.PI))) };
    case 'flipY':
      return { ...NEUTRAL_ANIM, alpha: e, scale: Math.max(0.02, Math.abs(Math.cos((1 - e) * Math.PI))) };
    case 'swing':
      return { ...NEUTRAL_ANIM, alpha: e, rotate: Math.sin((1 - e) * Math.PI * 2) * 18 * (1 - e) };
    case 'pulse':
      return { ...NEUTRAL_ANIM, alpha: e, scale: 1 + Math.sin((1 - e) * Math.PI * 3) * 0.12 * (1 - e) };
    default:
      return NEUTRAL_ANIM;
  }
}

/** CSS for the preview overlay transform (canvas layers skip the wipe). */
export function layerAnimCss(s: LayerAnimState): string {
  const parts: string[] = [];
  if (s.dx || s.dy) parts.push(`translate(${(s.dx * 100).toFixed(2)}%, ${(s.dy * 100).toFixed(2)}%)`);
  if (s.rotate) parts.push(`rotate(${s.rotate.toFixed(2)}deg)`);
  if (s.scale !== 1) parts.push(`scale(${s.scale.toFixed(3)})`);
  return parts.join(' ');
}
