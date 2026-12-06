// Caption font registry.
//
// Every family here is a Google Font shipped through @fontsource under the SIL
// Open Font License 1.1 (self-hosted, no CDN, no network at render time). The
// registry is the single source of truth for three consumers:
//   1. the live preview / caption style cards (CSS font-family),
//   2. the canvas caption burner in export (ctx.font),
//   3. the font picker in the Captions page and the editor side panel.
//
// The exporter must wait for `document.fonts.ready` before the first frame,
// otherwise the first captions render in a fallback serif.

export type FontCategory = 'Impact & Bold' | 'Sans' | 'Serif' | 'Script' | 'Mono' | 'Sinhala';

export interface CaptionFont {
  id: string; // registry id, also the @fontsource package slug
  name: string; // human label
  family: string; // CSS font-family to use everywhere
  weights: number[]; // weights shipped by @fontsource for this family
  category: FontCategory;
  note: string;
  sinhala: boolean; // renders Sinhala script
}

export const CAPTION_FONTS: CaptionFont[] = [
  {
    id: 'anton',
    name: 'Anton',
    family: 'Anton',
    weights: [400],
    category: 'Impact & Bold',
    note: 'Condensed impact — the classic short-form caption face',
    sinhala: false,
  },
  {
    id: 'bebas-neue',
    name: 'Bebas Neue',
    family: 'Bebas Neue',
    weights: [400],
    category: 'Impact & Bold',
    note: 'Tall condensed caps, very legible at speed',
    sinhala: false,
  },
  {
    id: 'archivo-black',
    name: 'Archivo Black',
    family: 'Archivo Black',
    weights: [400],
    category: 'Impact & Bold',
    note: 'Very heavy grotesque, reads well with thick strokes',
    sinhala: false,
  },
  {
    id: 'oswald',
    name: 'Oswald',
    family: 'Oswald',
    weights: [200, 300, 400, 500, 600, 700],
    category: 'Impact & Bold',
    note: 'Condensed with real weight range — sports/news feel',
    sinhala: false,
  },
  {
    id: 'montserrat',
    name: 'Montserrat',
    family: 'Montserrat',
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    category: 'Sans',
    note: 'Workhorse geometric sans, 9 weights + italics',
    sinhala: false,
  },
  {
    id: 'inter',
    name: 'Inter',
    family: 'Inter',
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    category: 'Sans',
    note: 'Neutral UI sans, excellent at small sizes',
    sinhala: false,
  },
  {
    id: 'poppins',
    name: 'Poppins',
    family: 'Poppins',
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    category: 'Sans',
    note: 'Geometric rounded sans — friendly, modern',
    sinhala: false,
  },
  {
    id: 'playfair-display',
    name: 'Playfair Display',
    family: 'Playfair Display',
    weights: [400, 500, 600, 700, 800, 900],
    category: 'Serif',
    note: 'High-contrast display serif, editorial look',
    sinhala: false,
  },
  {
    id: 'pacifico',
    name: 'Pacifico',
    family: 'Pacifico',
    weights: [400],
    category: 'Script',
    note: 'Casual brush script, single weight',
    sinhala: false,
  },
  {
    id: 'caveat',
    name: 'Caveat',
    family: 'Caveat',
    weights: [400, 500, 600, 700],
    category: 'Script',
    note: 'Handwritten marker — good for notes and asides',
    sinhala: false,
  },
  {
    id: 'noto-sans-sinhala',
    name: 'Noto Sans Sinhala',
    family: 'Noto Sans Sinhala',
    weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    category: 'Sinhala',
    note: 'Sinhala script, 9 weights — pairs with any Latin face',
    sinhala: true,
  },
];

export const FONT_CATEGORIES: FontCategory[] = ['Impact & Bold', 'Sans', 'Serif', 'Script', 'Sinhala'];

export const FONT_MAP: Record<string, CaptionFont> = Object.fromEntries(CAPTION_FONTS.map((f) => [f.id, f]));

/** Stack used when a style does not specify a font. */
export const DEFAULT_FONT_STACK = '"Abhaya Libre","Noto Serif Sinhala",serif';

/**
 * Build a canvas `ctx.font` value. Canvas needs the concrete family plus a
 * fallback chain; weight and style must come from the style definition.
 */
export function canvasFontStack(fontFamily: string | undefined, weight: number, italic = false): string {
  const quote = (f: string) => (/\s/.test(f) ? `"${f}"` : f);
  const isSinhalaText = fontFamily && FONT_MAP[fontFamily]?.sinhala;
  const primary = fontFamily && FONT_MAP[fontFamily] ? quote(FONT_MAP[fontFamily].family) : null;
  const chain = [
    ...(primary ? [primary] : []),
    ...(isSinhalaText ? ['"Noto Sans Sinhala"'] : ['"Noto Sans Sinhala"', '"Abhaya Libre"']),
    'system-ui',
    'sans-serif',
  ];
  return `${italic ? 'italic ' : ''}${weight} 48px ${chain.join(', ')}`;
}

/** CSS font-family value for the preview, including the Sinhala fallback chain. */
export function cssFontStack(fontFamily: string | undefined): string {
  const quote = (f: string) => (/\s/.test(f) ? `"${f}"` : f);
  const primary = fontFamily && FONT_MAP[fontFamily] ? quote(FONT_MAP[fontFamily].family) : null;
  return [primary, '"Noto Sans Sinhala"', '"Abhaya Libre"', 'serif'].filter(Boolean).join(',');
}

/**
 * Resolve the effective font for a caption style. Styles may carry a `fontId`;
 * older styles fall back to their weight (heavy → Anton-style impact face,
 * light → Inter).
 */
export function styleFont(styleFontId: string | undefined, weight: number, bold: boolean): string {
  if (styleFontId && FONT_MAP[styleFontId]) return styleFontId;
  if (bold || weight >= 800) return 'anton';
  if (weight >= 600) return 'montserrat';
  return 'inter';
}
