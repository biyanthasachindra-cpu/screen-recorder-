// Blend modes for layers (stickers, GIFs, PiP, video tracks).
//
// Capify ships 16 blend modes on image/video layers. Canvas2D supports the same
// set natively through `globalCompositeOperation`, so a layer "blending" is just
// a composite-operation swap — no pixel maths needed, and the preview and the
// export share this one list so they can never drift apart.

export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';

export interface BlendModeOption {
  id: BlendMode;
  label: string;
}

/** The 16 modes, in the order they are offered in the UI. */
export const BLEND_MODES: BlendModeOption[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'multiply', label: 'Multiply' },
  { id: 'screen', label: 'Screen' },
  { id: 'overlay', label: 'Overlay' },
  { id: 'darken', label: 'Darken' },
  { id: 'lighten', label: 'Lighten' },
  { id: 'color-dodge', label: 'Colour dodge' },
  { id: 'color-burn', label: 'Colour burn' },
  { id: 'hard-light', label: 'Hard light' },
  { id: 'soft-light', label: 'Soft light' },
  { id: 'difference', label: 'Difference' },
  { id: 'exclusion', label: 'Exclusion' },
  { id: 'hue', label: 'Hue' },
  { id: 'saturation', label: 'Saturation' },
  { id: 'color', label: 'Colour' },
  { id: 'luminosity', label: 'Luminosity' },
];

/**
 * Map a stored mode onto a canvas composite operation.
 *
 * `normal` is deliberately `source-over` rather than `normal`: `normal` is only
 * valid in browsers that implement the newer compositing spec, while
 * `source-over` is the same result and works everywhere.
 */
export function blendOperation(mode: BlendMode | null | undefined): GlobalCompositeOperation {
  if (!mode || mode === 'normal') return 'source-over';
  return mode as GlobalCompositeOperation;
}

/** True when the mode changes how the layer composites (used to skip work). */
export function isBlendMode(mode: BlendMode | null | undefined): boolean {
  return Boolean(mode && mode !== 'normal');
}

/**
 * Run `paint` with a blend mode and opacity applied, restoring the context
 * afterwards. Save/restore is used rather than manual field resets so a thrown
 * error can never leak a composite mode or alpha into later drawing.
 */
export function withBlend(
  ctx: CanvasRenderingContext2D,
  mode: BlendMode | null | undefined,
  opacity: number | null | undefined,
  paint: () => void,
): void {
  ctx.save();
  ctx.globalCompositeOperation = blendOperation(mode);
  if (opacity != null) ctx.globalAlpha *= Math.min(1, Math.max(0, opacity));
  try {
    paint();
  } finally {
    ctx.restore();
  }
}
