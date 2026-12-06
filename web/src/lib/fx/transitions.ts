// Clip transitions — one shared spec used by the exporter (canvas) and the
// preview (CSS / clip-path / transform).
//
// Each transition is described declaratively: the canvas draws the incoming
// frame with an alpha, clip shape, offset, scale, rotation or filter derived
// from `progress` (0 = fully outgoing, 1 = fully incoming). The preview picks
// an equivalent CSS value so the two agree closely.

import type { TransitionKind } from '../../types';

export type ClipShape = 'none' | 'rect' | 'circle' | 'stripes' | 'checker';

export interface TransitionSpec {
  alpha?: (p: number) => number;
  clip?: ClipShape;
  clipProgress?: (p: number) => number;
  offsetX?: (p: number) => number; // fraction of frame width
  offsetY?: (p: number) => number;
  scale?: (p: number) => number;
  rotate?: (p: number) => number; // degrees
  blur?: (p: number) => number; // px at 1080p
  brightness?: (p: number) => number; // multiplier
  saturate?: (p: number) => number;
  color?: (p: number) => string | null; // solid colour overlay
  tint?: (p: number) => string | null;
  stripes?: number;
  /** Preview-only CSS hint for the incoming video wrapper. */
  previewCss?: (p: number) => Record<string, string | number | undefined>;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

const easeOut = (p: number) => 1 - Math.pow(1 - clamp01(p), 3);
const easeIn = (p: number) => Math.pow(clamp01(p), 3);

export const TRANSITIONS: Record<string, TransitionSpec> = {
  none: {},
  fade: { alpha: (p) => clamp01(p) },
  crossDissolve: { alpha: (p) => p * p * (3 - 2 * p) },
  slide: { offsetX: (p) => (1 - easeOut(p)) * 0.09 },
  slideUp: { offsetY: (p) => (1 - easeOut(p)) * 0.5 },
  slideDown: { offsetY: (p) => -(1 - easeOut(p)) * 0.5 },
  pushLeft: { offsetX: (p) => (1 - easeOut(p)) * 1 },
  pushRight: { offsetX: (p) => -(1 - easeOut(p)) * 1 },
  zoom: { scale: (p) => 1 + (1 - easeOut(p)) * 0.35 },
  zoomOut: { scale: (p) => 0.55 + easeOut(p) * 0.45, alpha: (p) => clamp01(p * 1.4) },
  spin: { rotate: (p) => (1 - easeOut(p)) * -180, scale: (p) => 0.4 + easeOut(p) * 0.6, alpha: (p) => clamp01(p * 1.3) },
  wipe: { clip: 'rect', clipProgress: (p) => clamp01(p) },
  wipeRight: { clip: 'rect', clipProgress: (p) => 1 - clamp01(p), offsetX: () => 0 },
  wipeUp: { clip: 'rect', clipProgress: (p) => clamp01(p) },
  wipeDown: { clip: 'rect', clipProgress: (p) => 1 - clamp01(p) },
  softWipe: { clip: 'rect', clipProgress: (p) => clamp01(p * p * (3 - 2 * p)), blur: (p) => (1 - p) * 8 },
  iris: { clip: 'circle', clipProgress: (p) => easeOut(p) },
  circleOpen: { clip: 'circle', clipProgress: (p) => easeOut(p) * 1.02 },
  venetian: { clip: 'stripes', stripes: 9, clipProgress: (p) => clamp01(p) },
  blinds: { clip: 'stripes', stripes: 5, clipProgress: (p) => clamp01(p) },
  checker: { clip: 'checker', stripes: 6, clipProgress: (p) => clamp01(p) },
  blur: { blur: (p) => (1 - p) * 16 },
  flash: { alpha: (p) => 0.35 + p * 0.65, color: (p) => `rgba(255,255,255,${(1 - p) * 0.85})` },
  glitch: {
    alpha: (p) => clamp01(p * 1.5),
    offsetX: (p) => Math.sin(p * 47) * 0.02 * (1 - p),
    offsetY: (p) => Math.cos(p * 31) * 0.012 * (1 - p),
    tint: (p) => (p < 0.8 ? `rgba(255,0,90,${0.25 * (1 - p)})` : null),
  },
  whip: { offsetX: (p) => (1 - easeOut(p)) * 0.6, blur: (p) => (1 - p) * 26 },
  shimmer: { alpha: (p) => clamp01(p), brightness: (p) => 1 + Math.sin(p * Math.PI) * 0.5 },
  lightLeak: { alpha: (p) => clamp01(p), color: (p) => `rgba(255,176,64,${Math.sin(p * Math.PI) * 0.45})` },
  filmBurn: { alpha: (p) => clamp01(p * 1.2), color: (p) => `rgba(255,120,20,${Math.sin(p * Math.PI) * 0.35})` },
  neonPulse: { alpha: (p) => clamp01(p), color: (p) => `rgba(80,200,255,${Math.sin(p * Math.PI) * 0.4})` },
  mosaic: { alpha: (p) => clamp01(p), blur: (p) => (1 - p) * 22 },
  pixelate: { alpha: (p) => clamp01(p), blur: (p) => (1 - p) * 30 },
};

export const TRANSITION_GROUPS: { group: string; kinds: { id: TransitionKind; label: string }[] }[] = [
  { group: 'Classic', kinds: [
    { id: 'fade', label: 'Fade' }, { id: 'crossDissolve', label: 'Cross dissolve' },
    { id: 'flash', label: 'Flash' }, { id: 'blur', label: 'Blur' },
  ]},
  { group: 'Slide & push', kinds: [
    { id: 'slide', label: 'Slide' }, { id: 'slideUp', label: 'Slide up' }, { id: 'slideDown', label: 'Slide down' },
    { id: 'pushLeft', label: 'Push left' }, { id: 'pushRight', label: 'Push right' },
  ]},
  { group: 'Wipes', kinds: [
    { id: 'wipe', label: 'Wipe' }, { id: 'wipeRight', label: 'Wipe right' }, { id: 'wipeUp', label: 'Wipe up' },
    { id: 'wipeDown', label: 'Wipe down' }, { id: 'softWipe', label: 'Soft wipe' },
    { id: 'venetian', label: 'Venetian' }, { id: 'blinds', label: 'Blinds' }, { id: 'checker', label: 'Checker' },
    { id: 'iris', label: 'Iris' }, { id: 'circleOpen', label: 'Circle open' },
  ]},
  { group: 'Motion', kinds: [
    { id: 'zoom', label: 'Zoom in' }, { id: 'zoomOut', label: 'Zoom out' }, { id: 'spin', label: 'Spin' },
    { id: 'whip', label: 'Whip pan' },
  ]},
  { group: 'Optical', kinds: [
    { id: 'glitch', label: 'Glitch' }, { id: 'shimmer', label: 'Shimmer' }, { id: 'lightLeak', label: 'Light leak' },
    { id: 'filmBurn', label: 'Film burn' }, { id: 'neonPulse', label: 'Neon pulse' },
    { id: 'mosaic', label: 'Mosaic' }, { id: 'pixelate', label: 'Pixelate' },
  ]},
];

export const ALL_TRANSITIONS = TRANSITION_GROUPS.flatMap((g) => g.kinds);

/** Apply a transition's incoming-frame state to a canvas context. */
export function applyTransition(
  ctx: CanvasRenderingContext2D,
  kind: TransitionKind,
  progress: number,
  width: number,
  height: number,
): void {
  const spec = TRANSITIONS[kind] ?? {};
  const p = clamp01(progress);
  if (spec.alpha) ctx.globalAlpha *= spec.alpha(p);
  if (spec.offsetX) ctx.translate(spec.offsetX(p) * width, 0);
  if (spec.offsetY) ctx.translate(0, spec.offsetY(p) * height);
  if (spec.scale) {
    const s = spec.scale(p);
    ctx.translate(width / 2, height / 2);
    ctx.scale(s, s);
    ctx.translate(-width / 2, -height / 2);
  }
  if (spec.rotate) {
    ctx.translate(width / 2, height / 2);
    ctx.rotate((spec.rotate(p) * Math.PI) / 180);
    ctx.translate(-width / 2, -height / 2);
  }
  if (spec.blur) {
    const b = Math.round(spec.blur(p));
    if (b > 0) ctx.filter = `${ctx.filter && ctx.filter !== 'none' ? ctx.filter + ' ' : ''}blur(${b}px)`;
  }
  if (spec.brightness) ctx.filter = `${ctx.filter && ctx.filter !== 'none' ? ctx.filter + ' ' : ''}brightness(${spec.brightness(p)})`;
  if (spec.saturate) ctx.filter = `${ctx.filter && ctx.filter !== 'none' ? ctx.filter + ' ' : ''}saturate(${spec.saturate(p)})`;

  const shape = spec.clip;
  if (shape && shape !== 'none') {
    const cp = spec.clipProgress ? spec.clipProgress(p) : p;
    ctx.beginPath();
    if (shape === 'rect') {
      // horizontal or vertical reveal depending on which of wipe/up/down
      if (kind === 'wipeUp') ctx.rect(0, height * (1 - cp), width, height * cp);
      else if (kind === 'wipeDown') ctx.rect(0, 0, width, height * cp);
      else ctx.rect(0, 0, width * cp, height);
    } else if (shape === 'circle') {
      const r = (Math.min(width, height) / 2) * cp;
      ctx.arc(width / 2, height / 2, Math.max(0.5, r), 0, Math.PI * 2);
    } else if (shape === 'stripes') {
      const n = spec.stripes ?? 8;
      const bandH = height / n;
      for (let i = 0; i < n; i++) {
        const y = i * bandH;
        const w = width * Math.min(1, cp * (1 + i / n));
        ctx.rect(0, y, w, bandH);
      }
    } else if (shape === 'checker') {
      const n = spec.stripes ?? 6;
      const cellW = width / n;
      const cellH = height / Math.ceil(n / 2);
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < Math.ceil(n / 2); j++) {
          if ((i + j) % 2 === 0) {
            ctx.rect(i * cellW, j * cellH, cellW * Math.min(1, cp * 1.6), cellH);
          }
        }
      }
    }
    ctx.clip();
  }
}

/** Solid colour / tint overlay drawn after the incoming frame. */
export function transitionOverlay(kind: TransitionKind, progress: number): string | null {
  const spec = TRANSITIONS[kind] ?? {};
  const p = clamp01(progress);
  return (spec.color?.(p) ?? spec.tint?.(p)) || null;
}

/** Preview-side CSS for the incoming video wrapper. */
export function transitionPreviewCss(kind: TransitionKind, p: number): Record<string, string | number | undefined> {
  const spec = TRANSITIONS[kind] ?? {};
  const cp = p;
  const css: Record<string, string | number | undefined> = {};
  if (spec.alpha) css.opacity = spec.alpha(cp);
  const tx = spec.offsetX ? spec.offsetX(cp) * 100 : 0;
  const ty = spec.offsetY ? spec.offsetY(cp) * 100 : 0;
  const scale = spec.scale ? spec.scale(cp) : 1;
  const rot = spec.rotate ? spec.rotate(cp) : 0;
  if (tx || ty || scale !== 1 || rot) css.transform = `translate(${tx}%, ${ty}%) scale(${scale}) rotate(${rot}deg)`;
  const filters: string[] = [];
  if (spec.blur) {
    const b = spec.blur(cp);
    if (b > 0) filters.push(`blur(${Math.round(b * 0.6)}px)`);
  }
  if (spec.brightness) filters.push(`brightness(${spec.brightness(cp)})`);
  if (spec.saturate) filters.push(`saturate(${spec.saturate(cp)})`);
  if (filters.length) css.filter = filters.join(' ');
  if (spec.clip === 'rect') {
    const v = spec.clipProgress ? spec.clipProgress(cp) : cp;
    if (kind === 'wipeUp') css.clipPath = `inset(${(1 - v) * 100}% 0 0 0)`;
    else if (kind === 'wipeDown') css.clipPath = `inset(0 0 ${(1 - v) * 100}% 0)`;
    else css.clipPath = `inset(0 ${(1 - v) * 100}% 0 0)`;
  } else if (spec.clip === 'circle') {
    const r = (spec.clipProgress ? spec.clipProgress(cp) : cp) * 75;
    css.clipPath = `circle(${r}% at 50% 50%)`;
  }
  return css;
}
