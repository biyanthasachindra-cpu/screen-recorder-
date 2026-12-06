// General keyframe sampling — linear or smoothstep easing between adjacent
// keyframes for any numeric property (overlay x/y/scale/rotation/opacity, pip
// x/y/scale/opacity). Deterministic, pure, shared by preview and export.

import type { KeyframeCurve, KeyframeEase, PropertyKeyframe } from '../../types';

export type { PropertyKeyframe, KeyframeEase } from '../../types';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Cubic-bezier solver (Newton-Raphson + bisection fallback), same maths as CSS. */
export function cubicBezierY(x: number, c: KeyframeCurve): number {
  const { x1, y1, x2, y2 } = c;
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const sampleDX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  // Solve sampleX(t) = x for t.
  let t = x;
  for (let i = 0; i < 8; i++) {
    const xEst = sampleX(t) - x;
    if (Math.abs(xEst) < 1e-6) return sampleY(t);
    const d = sampleDX(t);
    if (Math.abs(d) < 1e-6) break;
    t -= xEst / d;
  }
  let lo = 0;
  let hi = 1;
  t = x;
  for (let i = 0; i < 20; i++) {
    const xEst = sampleX(t);
    if (Math.abs(xEst - x) < 1e-6) break;
    if (xEst < x) lo = t;
    else hi = t;
    t = (lo + hi) / 2;
  }
  return sampleY(t);
}

const NAMED_EASES: Record<Exclude<KeyframeEase, 'linear' | 'hold'>, KeyframeCurve> = {
  ease: { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 },
  easeIn: { x1: 0.42, y1: 0, x2: 1, y2: 1 },
  easeOut: { x1: 0, y1: 0, x2: 0.58, y2: 1 },
  easeInOut: { x1: 0.42, y1: 0, x2: 0.58, y2: 1 },
};

/** Eased 0..1 progress for a segment leaving keyframe `a`. */
export function easeProgress(u: number, a: Pick<PropertyKeyframe, 'ease' | 'curve'>): number {
  const x = clamp01(u);
  if (a.curve) return cubicBezierY(x, a.curve);
  switch (a.ease) {
    case 'ease':
    case 'easeIn':
    case 'easeOut':
    case 'easeInOut':
      return cubicBezierY(x, NAMED_EASES[a.ease]);
    case 'hold':
      return 0; // step — holds the previous value until the next keyframe
    default:
      // Legacy smoothstep used by the original 'ease' behaviour is preserved
      // for unmigrated projects by treating it as the named ease above.
      return x;
  }
}

/** Sample `property` at time `t`; falls back to `fallback` when un-keyed. */
export function sampleKeyframes(
  keyframes: PropertyKeyframe[] | undefined,
  property: string,
  t: number,
  fallback: number,
): number {
  if (!keyframes || keyframes.length === 0) return fallback;
  const kfs = keyframes
    .filter((k) => k.property === property && Number.isFinite(k.at) && Number.isFinite(k.value))
    .sort((a, b) => a.at - b.at);
  if (kfs.length === 0) return fallback;
  if (t <= kfs[0].at) return kfs[0].value;
  if (t >= kfs[kfs.length - 1].at) return kfs[kfs.length - 1].value;
  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i];
    const b = kfs[i + 1];
    if (t >= a.at && t <= b.at) {
      const span = Math.max(1e-6, b.at - a.at);
      const u = easeProgress((t - a.at) / span, a);
      return a.value + (b.value - a.value) * u;
    }
  }
  return fallback;
}

export const hasPropertyKeyframes = (keyframes: PropertyKeyframe[] | undefined, property: string): boolean =>
  Boolean(keyframes?.some((k) => k.property === property));

/** Sorted insert/replace — replaces a keyframe of the same property within
 *  `withinSec` (default 50 ms) so scrubbing + clicking the diamond twice
 *  updates rather than duplicates. Returns a new array. */
export function upsertKeyframe(
  keyframes: PropertyKeyframe[] | undefined,
  kf: PropertyKeyframe,
  withinSec = 0.05,
): PropertyKeyframe[] {
  const list = [...(keyframes ?? [])];
  const idx = list.findIndex((k) => k.property === kf.property && Math.abs(k.at - kf.at) <= withinSec);
  if (idx >= 0) list[idx] = { ...list[idx], value: kf.value, ease: kf.ease ?? list[idx].ease };
  else list.push(kf);
  list.sort((a, b) => (a.property === b.property ? a.at - b.at : a.property < b.property ? -1 : 1));
  return list;
}

export function removeKeyframe(
  keyframes: PropertyKeyframe[] | undefined,
  kfId: string,
): PropertyKeyframe[] {
  return (keyframes ?? []).filter((k) => k.id !== kfId);
}

export function removePropertyKeyframes(
  keyframes: PropertyKeyframe[] | undefined,
  property: string,
): PropertyKeyframe[] {
  return (keyframes ?? []).filter((k) => k.property !== property);
}
