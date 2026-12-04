// General keyframe sampling — linear or smoothstep easing between adjacent
// keyframes for any numeric property (overlay x/y/scale/rotation/opacity, pip
// x/y/scale/opacity). Deterministic, pure, shared by preview and export.

import type { PropertyKeyframe } from '../../types';

export type { PropertyKeyframe, KeyframeEase } from '../../types';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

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
      let u = clamp01((t - a.at) / span);
      if (a.ease === 'ease') u = u * u * (3 - 2 * u);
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
