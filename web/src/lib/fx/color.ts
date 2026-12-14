// Per-clip color pipeline — CapCut-style filters + basic adjustments.
// Clean-room equivalents built on the CSS/canvas filter grammar
// (brightness/contrast/saturate/sepia/hue-rotate/grayscale). The temperature
// and tint sliders approximate white balance with sepia/hue-rotate pairs —
// honest direction shifts, not a colour-managed pipeline.

import type { VideoClip } from '../../types';

export interface ClipAdjust {
  brightness: number; // 0.5..1.5, 1 = neutral
  contrast: number;   // 0.5..1.5, 1 = neutral
  saturation: number; // 0..2,    1 = neutral
  temperature: number;// -1 (cool) .. +1 (warm), 0 = neutral
  tint: number;       // -1 (green) .. +1 (magenta), 0 = neutral
}

export const ADJUST_DEFAULTS: ClipAdjust = {
  brightness: 1,
  contrast: 1,
  saturation: 1,
  temperature: 0,
  tint: 0,
};

export interface FilterPreset {
  id: string;
  label: string;
  /** CSS filter fragment for intensity i ∈ [0,1] (partial effect at low i). */
  css: (i: number) => string;
}

const pct = (v: number) => Number(v.toFixed(4));

export const FILTER_PRESETS: FilterPreset[] = [
  { id: 'none', label: 'None', css: () => '' },
  { id: 'mono', label: 'Mono', css: (i) => `grayscale(${pct(i)}) contrast(${pct(1 + 0.18 * i)})` },
  { id: 'retro', label: 'Retro', css: (i) => `sepia(${pct(0.55 * i)}) contrast(${pct(1 + 0.12 * i)}) saturate(${pct(1 - 0.25 * i)})` },
  { id: 'vintage', label: 'Vintage', css: (i) => `sepia(${pct(0.3 * i)}) hue-rotate(${pct(-14 * i)}deg) saturate(${pct(1 + 0.18 * i)}) contrast(${pct(1 - 0.06 * i)})` },
  { id: 'fade', label: 'Fade', css: (i) => `contrast(${pct(1 - 0.26 * i)}) brightness(${pct(1 + 0.12 * i)}) saturate(${pct(1 - 0.32 * i)})` },
  { id: 'cinema', label: 'Cinema', css: (i) => `contrast(${pct(1 + 0.22 * i)}) saturate(${pct(1 - 0.18 * i)}) brightness(${pct(1 - 0.05 * i)})` },
  { id: 'vivid', label: 'Vivid', css: (i) => `saturate(${pct(1 + 0.6 * i)}) contrast(${pct(1 + 0.14 * i)})` },
  { id: 'warm', label: 'Warm', css: (i) => `sepia(${pct(0.34 * i)}) saturate(${pct(1 + 0.24 * i)}) brightness(${pct(1 + 0.04 * i)})` },
  { id: 'cool', label: 'Cool', css: (i) => `hue-rotate(${pct(24 * i)}deg) saturate(${pct(1 - 0.14 * i)}) brightness(${pct(1 - 0.02 * i)})` },
  { id: 'foodie', label: 'Foodie', css: (i) => `saturate(${pct(1 + 0.5 * i)}) brightness(${pct(1 + 0.06 * i)}) contrast(${pct(1 + 0.08 * i)}) sepia(${pct(0.17 * i)})` },
  { id: 'night', label: 'Night', css: (i) => `brightness(${pct(1 - 0.17 * i)}) contrast(${pct(1 + 0.3 * i)}) hue-rotate(${pct(18 * i)}deg) saturate(${pct(1 - 0.1 * i)})` },
];

export function getFilterPreset(id: string | undefined): FilterPreset | undefined {
  return FILTER_PRESETS.find((f) => f.id === id);
}

export function adjustCss(adjust: Partial<ClipAdjust> | undefined): string {
  const a = { ...ADJUST_DEFAULTS, ...(adjust ?? {}) };
  const parts: string[] = [];
  if (Math.abs(a.brightness - 1) > 0.005) parts.push(`brightness(${pct(a.brightness)})`);
  if (Math.abs(a.contrast - 1) > 0.005) parts.push(`contrast(${pct(a.contrast)})`);
  if (Math.abs(a.saturation - 1) > 0.005) parts.push(`saturate(${pct(a.saturation)})`);
  if (Math.abs(a.temperature) > 0.005) {
    if (a.temperature > 0) {
      parts.push(`sepia(${pct(0.3 * a.temperature)})`);
    } else {
      const c = -a.temperature;
      parts.push(`hue-rotate(${pct(22 * c)}deg)`);
      parts.push(`saturate(${pct(1 + 0.08 * c)})`);
    }
  }
  if (Math.abs(a.tint) > 0.005) {
    parts.push(`hue-rotate(${pct(a.tint * 30)}deg)`);
    parts.push(`saturate(${pct(1 + Math.abs(a.tint) * 0.06)})`);
  }
  return parts.join(' ');
}

/** Combined preset + adjustment CSS filter for a clip — 'none' when neutral. */
export function composeClipFilter(clip: VideoClip | null | undefined): string {
  if (!clip) return 'none';
  const parts: string[] = [];
  const preset = getFilterPreset(clip.filterId);
  if (preset && preset.id !== 'none') {
    const intensity = Math.min(1, Math.max(0, clip.filterIntensity ?? 0.8));
    if (intensity > 0.001) {
      const frag = preset.css(intensity);
      if (frag) parts.push(frag);
    }
  }
  const adj = adjustCss(clip.adjust);
  if (adj) parts.push(adj);
  return parts.length ? parts.join(' ') : 'none';
}
