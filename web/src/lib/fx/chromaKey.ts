// Chroma key — per-pixel key colour removal for green/blue screen footage.
// Clean-room distance-based keyer: normalised RGB distance from the key,
// soft band controlled by feather, dark-floor spill shadow retention, and
// dominant-channel despill near the key. Export-time only (mutates ImageData).

import type { ChromaKeySettings } from '../../types';
export type { ChromaKeySettings };

export const CHROMA_DEFAULTS: ChromaKeySettings = {
  color: '#00b140',
  strength: 0.4,
  feather: 0.35,
  shadow: 0.3,
  spill: 0.6,
};

export const CHROMA_PRESETS: { id: string; label: string; color: string }[] = [
  { id: 'green', label: 'Green', color: '#00b140' },
  { id: 'blue', label: 'Blue', color: '#004de6' },
  { id: 'magenta', label: 'Magenta', color: '#ff00ff' },
];

export function parseHexColor(hex: string): { r: number; g: number; b: number } | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (h.length === 8) h = h.slice(0, 6);
  const n = parseInt(h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

const MAX_DIST = Math.sqrt(3 * 255 * 255);

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / Math.max(1e-6, e1 - e0));
  return t * t * (3 - 2 * t);
};

/** Apply the key in-place on an ImageData buffer. */
export function applyChromaKey(img: ImageData, key: ChromaKeySettings): void {
  const k = parseHexColor(key.color);
  if (!k) return;
  const strength = clamp01(key.strength);
  const feather = clamp01(key.feather);
  const shadow = clamp01(key.shadow);
  // Spill suppression: a light despill always runs (0.15) and this scales it.
  const spill = key.spill == null ? 0.6 : clamp01(key.spill);
  const spillKill = 0.15 + spill * 0.78;

  const cut = 0.08 + 0.52 * strength;        // distance under which pixels key out
  const band = 0.015 + 0.26 * feather;       // soft edge width above the cut
  const keyDom = k.g >= k.r && k.g >= k.b ? 'g' : k.b >= k.r && k.b >= k.g ? 'b' : 'r';
  const keyDomMax = keyDom === 'g' ? k.g : keyDom === 'b' ? k.b : k.r;

  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const d = Math.sqrt((r - k.r) ** 2 + (g - k.g) ** 2 + (b - k.b) ** 2) / MAX_DIST;

    let alpha: number;
    if (d <= cut - band) alpha = 0;
    else if (d >= cut) alpha = 255;
    else alpha = Math.round(smoothstep(cut - band, cut, d) * 255);

    // Retain dark, desaturated-ish floor shadows when Shadow > 0
    if (shadow > 0 && alpha < 255 && d < cut + band + 0.2) {
      const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      const proximity = clamp01(1 - d / (cut + band + 0.2));
      const keep = shadow * clamp01(1 - luma / 0.45) * proximity;
      alpha = Math.max(alpha, Math.round(keep * 255));
    }

    // Despill: pull the key's dominant channel down toward the other two on
    // kept pixels near the edge. Spill 0 leaves a light despill in place; 1
    // clamps almost completely.
    if (alpha < 255 && d < cut + band + 0.12 && keyDomMax > 40) {
      const domIdx = keyDom === 'g' ? i + 1 : keyDom === 'b' ? i + 2 : i;
      const o1 = keyDom === 'r' ? data[i + 1] : data[i];   // one of the non-dominant channels
      const o2 = keyDom === 'b' ? data[i + 1] : data[i + 2]; // the other non-dominant channel
      const limit = (o1 + o2) / 2 + 12;
      const v = data[domIdx];
      if (v > limit) data[domIdx] = Math.round(limit + (v - limit) * (1 - spillKill));
    }

    data[i + 3] = alpha;
  }
}
