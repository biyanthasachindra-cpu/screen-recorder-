// Caption layer stacking helpers.
// Layers are rendered (and exported) from bottom to top; the primary Sinhala layer
// sits at the bottom at full size, each additional translation layer stacks above it
// with a decreasing scale. Max five layers — matching the studio ceiling.

export const CAPTION_LAYER_IDS = ['primary', 'secondary', 'layer3', 'layer4', 'layer5'] as const;
export type CaptionLayerId = (typeof CAPTION_LAYER_IDS)[number];

const LAYER_SCALE = [1, 0.62, 0.55, 0.5, 0.45];
const LAYER_LABEL: Record<string, string> = {
  primary: 'Primary',
  secondary: 'Layer 2 · Translation',
  layer3: 'Layer 3',
  layer4: 'Layer 4',
  layer5: 'Layer 5',
};

export function captionLayerIndex(layer: string): number {
  const i = CAPTION_LAYER_IDS.indexOf(layer as CaptionLayerId);
  return i >= 0 ? i : CAPTION_LAYER_IDS.length; // unknown layers render on top, smallest
}

export function captionLayerScale(layer: string): number {
  return LAYER_SCALE[Math.min(captionLayerIndex(layer), LAYER_SCALE.length - 1)];
}

export function captionLayerLabel(layer: string): string {
  return LAYER_LABEL[layer] ?? layer;
}

/** Next unused layer id, or null when the five-layer ceiling is reached. */
export function nextFreeLayer(presentLayers: string[]): CaptionLayerId | null {
  for (const id of CAPTION_LAYER_IDS) {
    if (id === 'primary') continue;
    if (!presentLayers.includes(id)) return id;
  }
  return null;
}

/** Sort layers for bottom-to-top ordering. */
export function sortLayers(a: string, b: string): number {
  return captionLayerIndex(a) - captionLayerIndex(b);
}
