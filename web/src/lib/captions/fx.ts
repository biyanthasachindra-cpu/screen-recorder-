// Caption line effects — the mechanism layer behind the Impact & Motion set.
//
// Everything here is pure geometry/colour maths so the canvas burner and the
// HTML preview can produce the same result from the same numbers:
//   • line wrapping with a forced words-per-line count (stacked looks)
//   • per-line colour / font / slant (multi-colour stacks)
//   • ghost echo offsets, light-sweep phase, tilt, strike, script underline
//
// No third-party style data is involved: these are generic motion-graphics
// techniques implemented from scratch.

import type { CaptionWord } from '../../types';
import type { CaptionFx } from './styles';

export const DEFAULT_MAX_CHARS = 34;

/** Wrap words into lines, honouring a forced words-per-line count. */
export function groupLines(words: CaptionWord[], fx?: CaptionFx): CaptionWord[][] {
  const maxWords = fx?.maxWordsPerLine;
  const maxChars = fx?.maxCharsPerLine ?? DEFAULT_MAX_CHARS;
  const lines: CaptionWord[][] = [];
  let current: CaptionWord[] = [];
  let chars = 0;
  for (const w of words) {
    const nextChars = chars + w.text.length + 1;
    const overWords = maxWords ? current.length >= maxWords : false;
    const overChars = current.length > 0 && nextChars > maxChars;
    if (overWords || overChars) {
      lines.push(current);
      current = [];
      chars = 0;
    }
    current.push(w);
    chars += w.text.length + 1;
  }
  if (current.length) lines.push(current);
  return lines;
}

/** Colour for a given rendered line — cycles through the per-line palette. */
export function lineColor(fx: CaptionFx | undefined, lineIndex: number, fallback: string): string {
  const pal = fx?.lineColors;
  if (!pal || pal.length === 0) return fallback;
  return pal[lineIndex % pal.length];
}

/** Font id for a rendered line — cycles, so stacks can mix serif + script. */
export function lineFont(fx: CaptionFx | undefined, lineIndex: number, fallback: string | undefined): string | undefined {
  const pal = fx?.lineFonts;
  if (!pal || pal.length === 0) return fallback;
  return pal[lineIndex % pal.length];
}

export function lineItalic(fx: CaptionFx | undefined, lineIndex: number, fallback = false): boolean {
  const pal = fx?.lineItalics;
  if (!pal || pal.length === 0) return fallback;
  return pal[lineIndex % pal.length];
}

/** Rotation of a whole line in degrees — alternating by default. */
export function lineTilt(fx: CaptionFx | undefined, lineIndex: number): number {
  if (!fx?.tilt) return 0;
  if (fx.tiltAlternate === false) return fx.tilt;
  return lineIndex % 2 === 0 ? -fx.tilt : fx.tilt;
}

/**
 * Light-sweep phase in 0..1 for a line at time t. Used to slide a bright band
 * across the glyphs; deterministic so export matches preview exactly.
 */
export function sweepPhase(fx: CaptionFx | undefined, t: number, lineIndex: number): number {
  const speed = fx?.sweepSpeed ?? 0;
  if (!speed) return 0;
  const phase = (t * speed + lineIndex * 0.17) % 1;
  // Ease so the band lingers at the edges and moves fast through the middle.
  return phase;
}

/** Ghost echo copies: offset in font-size fractions, fading outward. */
export function ghostCopies(fx: CaptionFx | undefined): { dx: number; dy: number; alpha: number; blur: number }[] {
  const n = Math.max(0, Math.min(6, Math.round(fx?.ghosts ?? 0)));
  if (!n) return [];
  const step = fx?.ghostGap ?? 0.09;
  const dirX = fx?.ghostDirection === 'up' ? 0 : fx?.ghostDirection === 'down' ? 0 : 1;
  const dirY = fx?.ghostDirection === 'up' ? -1 : fx?.ghostDirection === 'down' ? 1 : 0;
  const baseAlpha = fx?.ghostOpacity ?? 0.28;
  const baseBlur = fx?.ghostBlur ?? 0;
  const out: { dx: number; dy: number; alpha: number; blur: number }[] = [];
  for (let i = 1; i <= n; i++) {
    out.push({
      dx: dirX * i * step,
      dy: dirY * i * step + (fx?.ghostDirection === 'stack' ? -i * step : 0),
      alpha: baseAlpha * Math.pow(0.62, i - 1),
      blur: baseBlur + i * (fx?.ghostBlurStep ?? 0),
    });
  }
  return out;
}

/** Total vertical extent a stacked line block occupies (font-size units). */
export function stackHeight(fx: CaptionFx | undefined, lineCount: number): number {
  const gap = fx?.lineGap ?? 1.12;
  return Math.max(1, lineCount) * gap;
}
