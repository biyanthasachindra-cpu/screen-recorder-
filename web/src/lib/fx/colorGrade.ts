// HSL + Curves colour grading — per-pixel, clean-room.
// HSL: six 60-degree hue sectors (red/yellow/green/cyan/blue/magenta) plus a
// master, smooth cosine-squared membership over an overlap band — CapCut-style
// "colour range" grading without a colour-managed pipeline.
// Curves: master + R/G/B channels, monotonic cubic (Fritsch–Carlson)
// interpolation, baked to 256-entry LUTs so the per-pixel cost is two table
// lookups per channel.
// Preview and export share applyColorGrade() — visual parity by construction.

import { applyLutToImageData } from './lut';
import { getLut } from './lutCache';
import type { ClipCurves, ClipHsl, CurvePoint, HslRangeAdjust, VideoClip } from '../../types';

export const HSL_CHANNELS = [
  { key: 'master', label: 'All', hue: 0 },
  { key: 'red', label: 'Red', hue: 0 },
  { key: 'yellow', label: 'Yellow', hue: 60 },
  { key: 'green', label: 'Green', hue: 120 },
  { key: 'cyan', label: 'Cyan', hue: 180 },
  { key: 'blue', label: 'Blue', hue: 240 },
  { key: 'magenta', label: 'Magenta', hue: 300 },
] as const;

export type HslChannelKey = (typeof HSL_CHANNELS)[number]['key'];

export const DEFAULT_RANGE: HslRangeAdjust = { hue: 0, saturation: 0, luminance: 0 };

export function defaultHsl(): ClipHsl {
  return {
    master: { ...DEFAULT_RANGE },
    red: { ...DEFAULT_RANGE },
    yellow: { ...DEFAULT_RANGE },
    green: { ...DEFAULT_RANGE },
    cyan: { ...DEFAULT_RANGE },
    blue: { ...DEFAULT_RANGE },
    magenta: { ...DEFAULT_RANGE },
  };
}

export function identityCurve(): CurvePoint[] {
  return [
    { x: 0, y: 0 },
    { x: 1, y: 1 },
  ];
}

export function defaultCurves(): ClipCurves {
  return { master: identityCurve(), r: identityCurve(), g: identityCurve(), b: identityCurve() };
}

const isRangeNeutral = (r: HslRangeAdjust | undefined): boolean =>
  !r || (Math.abs(r.hue) < 0.5 && Math.abs(r.saturation) < 0.5 && Math.abs(r.luminance) < 0.5);

export function isHslNeutral(hsl: ClipHsl | null | undefined): boolean {
  if (!hsl) return true;
  return (Object.keys(hsl) as HslChannelKey[]).every((k) => isRangeNeutral(hsl[k]));
}

export function isCurveIdentity(points: CurvePoint[] | undefined): boolean {
  if (!points || points.length < 2) return true;
  return points.every((p) => Math.abs(p.x - p.y) < 0.002) && points.length === 2;
}

export const isCurveSetNeutral = (c: ClipCurves | null | undefined): boolean =>
  !c || (isCurveIdentity(c.master) && isCurveIdentity(c.r) && isCurveIdentity(c.g) && isCurveIdentity(c.b));

export function hasColorGrade(clip: VideoClip | null | undefined): boolean {
  if (!clip) return false;
  // A LUT alone must switch the grade canvas on, otherwise the look never runs.
  if (clip.lut && clip.lut.strength > 0 && getLut(clip.lut.id)) return true;
  return !isHslNeutral(clip.hsl) || !isCurveSetNeutral(clip.curves);
}

// ── Curves ──────────────────────────────────────────────────────────────────

/** Fritsch–Carlson monotone cubic. Returns 256-entry input→output LUT. */
export function buildCurveLut(points: CurvePoint[] | undefined): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256);
  const pts = (points ?? identityCurve())
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    .map((p) => ({ x: Math.min(1, Math.max(0, p.x)), y: Math.min(1, Math.max(0, p.y)) }))
    .sort((a, b) => a.x - b.x);
  if (pts.length === 0) {
    for (let i = 0; i < 256; i++) lut[i] = i;
    return lut;
  }
  if (pts.length === 1) {
    const v = Math.round(pts[0].y * 255);
    lut.fill(v);
    return lut;
  }
  const n = pts.length;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const d = Math.max(1e-6, xs[i + 1] - xs[i]);
    dx.push(d);
    m.push((ys[i + 1] - ys[i]) / d);
  }
  // Tangents: interior = weighted harmonic mean (0 across sign changes), ends one-sided.
  const t = new Array<number>(n);
  t[0] = m[0];
  t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) {
    const mPrev = m[i - 1];
    const mNext = m[i];
    if (mPrev * mNext <= 0) {
      t[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = 2 * dx[i - 1] + dx[i];
      t[i] = (w1 + w2) / (w1 / mPrev + w2 / mNext);
    }
  }
  // Fritsch–Carlson clamp: keep tangents ≤ 3× local secants
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(m[i]) < 1e-9) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i] / m[i];
    const b = t[i + 1] / m[i];
    const len = Math.hypot(a, b);
    const limit = 3;
    if (len > limit) {
      const scale = limit / len;
      t[i] = scale * a * m[i];
      t[i + 1] = scale * b * m[i];
    }
  }
  // Sample the Hermite basis at 256 uniform inputs
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    if (x <= xs[0]) {
      lut[i] = Math.round(ys[0] * 255);
      continue;
    }
    if (x >= xs[n - 1]) {
      lut[i] = Math.round(ys[n - 1] * 255);
      continue;
    }
    let j = 0;
    while (j < n - 2 && x > xs[j + 1]) j++;
    const segDx = dx[j];
    const u = (x - xs[j]) / segDx;
    const u2 = u * u;
    const u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1;
    const h10 = u3 - 2 * u2 + u;
    const h01 = -2 * u3 + 3 * u2;
    const h11 = u3 - u2;
    const y = h00 * ys[j] + h10 * segDx * t[j] + h01 * ys[j + 1] + h11 * segDx * t[j + 1];
    lut[i] = Math.round(Math.min(1, Math.max(0, y)) * 255);
  }
  // Fill outside/near ends consistently (x always spans at most [0,1]; clamp handles it)
  return lut;
}

export const CURVE_PRESETS: { id: string; label: string; points: CurvePoint[] }[] = [
  { id: 'linear', label: 'Linear', points: identityCurve() },
  {
    id: 'contrast',
    label: 'Contrast',
    points: [
      { x: 0, y: 0 },
      { x: 0.25, y: 0.17 },
      { x: 0.5, y: 0.5 },
      { x: 0.75, y: 0.83 },
      { x: 1, y: 1 },
    ],
  },
  {
    id: 'brighten',
    label: 'Brighten',
    points: [
      { x: 0, y: 0.08 },
      { x: 0.5, y: 0.58 },
      { x: 1, y: 1 },
    ],
  },
  {
    id: 'darken',
    label: 'Darken',
    points: [
      { x: 0, y: 0 },
      { x: 0.5, y: 0.42 },
      { x: 1, y: 0.9 },
    ],
  },
  {
    id: 'fade',
    label: 'Fade',
    points: [
      { x: 0, y: 0.1 },
      { x: 0.5, y: 0.55 },
      { x: 1, y: 0.92 },
    ],
  },
];

// ── HSL ─────────────────────────────────────────────────────────────────────

const SECTOR_HALF = 30; // 60° sectors
const SECTOR_BAND = 12; // overlap falloff on each side

const smoothstep = (e0: number, e1: number, x: number): number => {
  if (x <= e0) return 0;
  if (x >= e1) return 1;
  const t = (x - e0) / (e1 - e0);
  return t * t * (3 - 2 * t);
};

function angularDist(a: number, b: number): number {
  let d = Math.abs(a - b) % 360;
  if (d > 180) d = 360 - d;
  return d;
}

/** Cosine-squared membership of hue h (deg) in the sector centred at c (deg). */
function sectorWeight(h: number, c: number): number {
  const d = angularDist(h, c);
  return 1 - smoothstep(SECTOR_HALF - SECTOR_BAND, SECTOR_HALF + SECTOR_BAND, d);
}

// Fast RGB↔HSL (h in degrees, s/l in 0..1)
function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d < 1e-6) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1) || 1e-6);
  let h = 0;
  if (max === rn) h = 60 * (((gn - bn) / d) % 6);
  else if (max === gn) h = 60 * ((bn - rn) / d + 2);
  else h = 60 * ((rn - gn) / d + 4);
  if (h < 0) h += 360;
  return [h, Math.min(1, Math.max(0, s)), l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let rn = 0, gn = 0, bn = 0;
  if (h < 60) { rn = c; gn = x; }
  else if (h < 120) { rn = x; gn = c; }
  else if (h < 180) { gn = c; bn = x; }
  else if (h < 240) { gn = x; bn = c; }
  else if (h < 300) { rn = x; bn = c; }
  else { rn = c; bn = x; }
  return [Math.round((rn + m) * 255), Math.round((gn + m) * 255), Math.round((bn + m) * 255)];
}

const SECTORS: { key: Exclude<HslChannelKey, 'master'>; hue: number }[] = [
  { key: 'red', hue: 0 },
  { key: 'yellow', hue: 60 },
  { key: 'green', hue: 120 },
  { key: 'cyan', hue: 180 },
  { key: 'blue', hue: 240 },
  { key: 'magenta', hue: 300 },
];

/** Apply the full colour grade (curves LUT → HSL sectors) in-place. */
export function applyColorGrade(img: ImageData, clip: VideoClip | null | undefined): void {
  if (!clip) return;
  const data = img.data;

  // 1) Curves — LUT pass (master first, then per channel)
  const curves = clip.curves;
  const curvesActive = curves && !isCurveSetNeutral(curves);
  let lutM: Uint8ClampedArray | null = null;
  let lutR: Uint8ClampedArray | null = null;
  let lutG: Uint8ClampedArray | null = null;
  let lutB: Uint8ClampedArray | null = null;
  if (curvesActive) {
    lutM = buildCurveLut(curves!.master);
    lutR = buildCurveLut(curves!.r);
    lutG = buildCurveLut(curves!.g);
    lutB = buildCurveLut(curves!.b);
  }

  // 2) HSL — per-sector weights per pixel
  const hsl = clip.hsl;
  const hslActive = !isHslNeutral(hsl);

  // 3) Imported .cube LUT — resolved from the runtime cache
  const lut = clip.lut ? getLut(clip.lut.id) : null;
  const lutStrength = lut ? Math.min(1, Math.max(0, clip.lut!.strength)) : 0;
  const lutActive = Boolean(lut && lutStrength > 0);

  if (!curvesActive && !hslActive) {
    // A LUT is a whole-frame transform, so it does not need the loop below.
    if (lutActive && lut) applyLutToImageData(img, lut, lutStrength);
    return;
  }

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i], g = data[i + 1], b = data[i + 2];

    if (curvesActive && lutM && lutR && lutG && lutB) {
      r = lutM[lutR[r]];
      g = lutM[lutG[g]];
      b = lutM[lutB[b]];
    }

    if (hslActive && hsl) {
      const [h0, s0, l0] = rgbToHsl(r, g, b);
      const master = hsl.master;
      let hueShift = (master.hue / 100) * 180;
      let satMul = 1 + master.saturation / 100;
      let lumAdd = (master.luminance / 100) * 0.5;
      if (s0 > 0.02) { // achromatic pixels: hue sectors do nothing, saturation mass-independent
        for (const sector of SECTORS) {
          const w = sectorWeight(h0, sector.hue);
          if (w <= 0.001) continue;
          const adj = hsl[sector.key];
          if (!adj) continue;
          hueShift += (adj.hue / 100) * 60 * w;
          satMul += (adj.saturation / 100) * w;
          lumAdd += (adj.luminance / 100) * 0.5 * w;
        }
      } else {
        // Grey/white/black only respond to luminance/saturation masters
        hueShift = (master.hue / 100) * 0;
      }
      const h1 = ((h0 + hueShift) % 360 + 360) % 360;
      const s1 = Math.min(1, Math.max(0, s0 * satMul));
      const l1 = Math.min(1, Math.max(0, l0 + lumAdd));
      const [nr, ng, nb] = hslToRgb(h1, s1, l1);
      r = nr; g = ng; b = nb;
    }

    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }

  // The LUT runs last: curves and HSL correct the image, the look styles it.
  if (lutActive && lut) applyLutToImageData(img, lut, lutStrength);
}
