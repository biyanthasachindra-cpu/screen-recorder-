// Adjustment layers — one grade applied to everything drawn below, between
// `start` and `end`. Modelled on CapCut's adjustment layer: brightness,
// contrast, saturation, temperature, blur and glow, composited at `opacity`.
//
// Both paths deliberately share the same filter strings (see
// `adjustmentFilterCss` / `adjustmentTint` / `adjustmentGlow`) so the live
// preview and the burnt-in export look the same:
//   preview → CSS filter + overlay gradients on the stage element
//   export  → ctx.filter + overlay fills on a scratch copy of the frame
// Overlays, split cells and captions are drawn afterwards, so they are
// (correctly) unaffected by an adjustment layer.

import type { AdjustmentLayer, Project } from '../../types';

export const DEFAULT_ADJUSTMENT: Omit<AdjustmentLayer, 'id' | 'name' | 'start' | 'end'> = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  blur: 0,
  glow: 0,
  extraFilter: '',
  opacity: 1,
};

export function newAdjustmentLayer(start: number, end: number): AdjustmentLayer {
  return {
    id: `adj-${Math.random().toString(36).slice(2, 9)}`,
    name: 'Adjustment',
    start,
    end,
    ...DEFAULT_ADJUSTMENT,
  };
}

export function activeAdjustments(project: Project, t: number): AdjustmentLayer[] {
  return (project.adjustments ?? []).filter((a) => t >= a.start && t <= a.end && a.opacity > 0.001);
}

/** CSS filter approximating one layer. */
export function adjustmentFilterCss(a: AdjustmentLayer): string {
  const parts: string[] = [];
  if (a.brightness) parts.push(`brightness(${Math.max(0, 1 + a.brightness / 100).toFixed(3)})`);
  if (a.contrast) parts.push(`contrast(${Math.max(0, 1 + a.contrast / 100).toFixed(3)})`);
  if (a.saturation) parts.push(`saturate(${Math.max(0, 1 + a.saturation / 100).toFixed(3)})`);
  if (a.blur > 0) parts.push(`blur(${(a.blur * 12).toFixed(2)}px)`);
  if (a.extraFilter && a.extraFilter.trim()) parts.push(a.extraFilter.trim());
  return parts.length ? parts.join(' ') : 'none';
}

/** Warm/cool wash painted over the frame. */
export function adjustmentTint(a: AdjustmentLayer): string | null {
  if (!a.temperature) return null;
  const alpha = Math.min(0.5, Math.abs(a.temperature) * 0.4) * a.opacity;
  return a.temperature > 0
    ? `rgba(255,154,66,${alpha.toFixed(3)})`
    : `rgba(66,150,255,${alpha.toFixed(3)})`;
}

export function adjustmentGlow(a: AdjustmentLayer): string | null {
  if (!a.glow) return null;
  const alpha = Math.min(0.6, a.glow * 0.55) * a.opacity;
  return `radial-gradient(ellipse at 50% 42%, rgba(255,255,255,${alpha.toFixed(3)}) 0%, rgba(255,255,255,0) 62%)`;
}

/** Merge several active layers into one CSS filter string (preview). */
export function stackedAdjustmentFilter(layers: AdjustmentLayer[]): string {
  if (!layers.length) return 'none';
  const sum = layers.reduce(
    (acc, a) => ({
      brightness: acc.brightness + a.brightness,
      contrast: acc.contrast + a.contrast,
      saturation: acc.saturation + a.saturation,
      temperature: acc.temperature + a.temperature,
      blur: Math.max(acc.blur, a.blur),
      glow: Math.max(acc.glow, a.glow),
      extraFilter: [acc.extraFilter, a.extraFilter].filter(Boolean).join(' '),
    }),
    { brightness: 0, contrast: 0, saturation: 0, temperature: 0, blur: 0, glow: 0, extraFilter: '' },
  );
  return adjustmentFilterCss({ ...sum, id: '', name: '', start: 0, end: 0, opacity: 1 });
}

// One scratch canvas per export keeps the per-frame cost to two drawImages.
let scratch: HTMLCanvasElement | null = null;
function getScratch(w: number, h: number): HTMLCanvasElement {
  if (!scratch) scratch = document.createElement('canvas');
  if (scratch.width !== w || scratch.height !== h) {
    scratch.width = w;
    scratch.height = h;
  }
  return scratch;
}

/**
 * Export-side pass. `ctx` must be untransformed and hold the composited frame.
 * Draws the frame through the merged CSS filter (GPU-accelerated in every
 * browser that can record canvas), then paints tint/glow washes.
 */
export function applyAdjustments(
  ctx: CanvasRenderingContext2D,
  layers: AdjustmentLayer[],
  width: number,
  height: number,
): boolean {
  if (!layers.length) return false;
  const filter = stackedAdjustmentFilter(layers);
  const sctx = getScratch(width, height).getContext('2d');
  if (!sctx) return false;
  sctx.clearRect(0, 0, width, height);
  sctx.drawImage(ctx.canvas, 0, 0, width, height);
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  ctx.filter = filter === 'none' ? 'none' : filter;
  ctx.drawImage(getScratch(width, height), 0, 0);
  ctx.filter = 'none';

  for (const a of layers) {
    const tint = adjustmentTint(a);
    if (tint) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, width, height);
    }
    const glow = adjustmentGlow(a);
    if (glow) {
      const grad = ctx.createRadialGradient(
        width / 2,
        height * 0.42,
        Math.min(width, height) * 0.05,
        width / 2,
        height * 0.42,
        Math.max(width, height) * 0.62,
      );
      const alpha = Math.min(0.6, a.glow * 0.55) * a.opacity;
      grad.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
  }
  ctx.restore();
  return true;
}
