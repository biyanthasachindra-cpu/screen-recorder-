// Canvas caption renderer — draws styled bilingual word-by-word captions.
// Used by the export pipeline; mirrors the CSS look of the live preview.

import { CAPTION_STYLE_MAP, type CaptionStyle } from '../captions/styles';
import { captionLayerIndex, captionLayerScale } from '../captions/layers';
import { canvasFontStack } from '../captions/fonts';
import { groupLines, lineColor, lineFont, lineItalic, lineTilt, sweepPhase, ghostCopies } from '../captions/fx';
import type { CaptionSegment, CaptionWord } from '../../types';

export interface CaptionDrawOptions {
  width: number;
  height: number;
  fontScale: number;
  fontFamily: string;
  layer: string;
  timing?: 'word' | 'line';
  /** Vertical anchor 0..1 (0 = top edge, 1 = bottom edge). Default = bottom stack. */
  anchor?: number;
}

const MAX_LINE_CHARS = 34;

function linesOf(words: CaptionWord[]): CaptionWord[][] {
  const lines: CaptionWord[][] = [];
  let current: CaptionWord[] = [];
  let chars = 0;
  for (const w of words) {
    const next = chars + w.text.length + 1;
    if (current.length > 0 && next > MAX_LINE_CHARS) {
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

function activeColor(style: CaptionStyle, wordT: number): string {
  return style.fill;
}

/** Size (px) of a layer's font for a given base height — exported for tests. */
export function layerFontSize(baseSize: number, layer: string): number {
  if (layer === 'secondary') return Math.round(baseSize * 0.62);
  return Math.max(10, Math.round(baseSize * captionLayerScale(layer)));
}

/** How many layer-steps above the bottom anchor a layer renders — exported for tests. */
export function layerStackOffset(layer: string): number {
  return captionLayerIndex(layer);
}

export function drawCaptionSegment(
  ctx: CanvasRenderingContext2D,
  seg: CaptionSegment,
  t: number,
  opts: CaptionDrawOptions,
): void {
  const style = CAPTION_STYLE_MAP[seg.styleId] ?? CAPTION_STYLE_MAP['classic-white'];
  const { width, height, fontScale, fontFamily, layer } = opts;
  const baseSize = Math.round(height * 0.056 * fontScale);
  const fontSize = layerFontSize(baseSize, layer);

  const segStart = seg.words[0]?.start ?? 0;
  const fontName =
    fontFamily === 'abhaya'
      ? '"Abhaya Libre","Noto Serif Sinhala",serif'
      : fontFamily === 'noto-sinhala'
        ? '"Noto Serif Sinhala",serif'
        : 'Inter,system-ui,sans-serif';
  const weight = style.fontWeight;
  // Style-level font (Typography set) wins over the global font setting.
  const styleFamily = style.fontId ? canvasFontStack(style.fontId, weight, Boolean(style.italic || style.fontItalic)) : null;
  const fontString = styleFamily
    ? styleFamily.replace('48px', `${fontSize}px`)
    : `${style.italic ? 'italic ' : ''}${weight} ${fontSize}px ${fontName}`;

  ctx.save();
  ctx.font = fontString;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  if (style.tracking) (ctx as any).letterSpacing = `${style.tracking * fontSize}px`;
  else if (style.letterSpacing) (ctx as any).letterSpacing = `${style.letterSpacing}px`;

  // Typing animation budget
  const totalChars = seg.words.reduce((n, w) => n + w.text.length + 1, 0);
  const cps = Math.max(18, totalChars / Math.max(0.8, (seg.words[seg.words.length - 1]?.end ?? segStart + 1) - segStart));
  const typedChars =
    style.animation === 'typing' ? Math.floor((t - segStart) * cps) : Number.POSITIVE_INFINITY;

  const lines = groupLines(seg.words, style.fx);
  const lineHeight = fontSize * 1.18;
  const blockHeight = lines.length * lineHeight;
  // Primary caption near bottom; secondary above it.
  const stack = captionLayerIndex(layer);
  const baseOffset = height * 0.085;
  const perLayer = height * 0.078; // primary sits lowest; each extra layer nudges up
  // An explicit anchor moves the whole caption block; layers still stack from it.
  const anchorY =
    opts.anchor != null
      ? Math.min(
          height - blockHeight / 2 - 2,
          Math.max(blockHeight / 2 + 2, opts.anchor * height - Math.min(stack, 4) * perLayer),
        )
      : height - baseOffset - blockHeight / 2 - Math.min(stack, 4) * perLayer;

  let charBudget = typedChars;

  lines.forEach((lineWords, li) => {
    const fx = style.fx;
    const colorPalette = fx?.lineColors;
    const tiltDeg = lineTilt(fx, li);
    const thisLineColor = lineColor(fx, li, style.fill || '#ffffff');
    const thisLineFontId = lineFont(fx, li, style.fontId);
    const thisLineItalic = lineItalic(fx, li, Boolean(style.italic || style.fontItalic));
    const lineHeightPx = fontSize * (fx?.lineGap ?? 1.18);
    const lineText = lineWords.map((w) => w.text).join(' ');
    let displayText = '';
    for (const w of lineWords) {
      const wChars = w.text.length;
      if (charBudget >= wChars + 1) {
        displayText += (displayText ? ' ' : '') + w.text;
        charBudget -= wChars + 1;
      } else if (charBudget > 0) {
        displayText += (displayText ? ' ' : '') + w.text.slice(0, charBudget);
        charBudget = 0;
      } else break;
    }
    const measured = ctx.measureText(lineText);
    const lineWidth = measured.width;
    const lineY = anchorY + li * lineHeightPx;
    const lineX = width / 2 - lineWidth / 2;

    // ── Per-line font / slant (multi-colour stacks mix faces per line)
    if (thisLineFontId) {
      ctx.font = canvasFontStack(thisLineFontId, weight, thisLineItalic).replace('48px', `${fontSize}px`);
    } else if (thisLineItalic !== Boolean(style.italic)) {
      ctx.font = canvasFontStack(undefined, weight, thisLineItalic).replace('48px', `${fontSize}px`);
    }
    if (tiltDeg) {
      ctx.save();
      ctx.translate(width / 2, lineY);
      ctx.rotate((tiltDeg * Math.PI) / 180);
      ctx.translate(-width / 2, -lineY);
    }

    // ── Backdrop ────────────────────────────────────────────────────────────
    if (style.backdrop && style.backdrop !== 'none') {
      ctx.save();
      const padX = fontSize * 0.55;
      const padY = fontSize * 0.3;
      const bx = width / 2 - lineWidth / 2 - padX;
      const by = lineY - lineHeight / 2 - padY / 2 + fontSize * 0.06;
      const bw = lineWidth + padX * 2;
      const bh = lineHeight + padY;
      const backdrop = style.backdropColor ?? 'rgba(0,0,0,0.75)';
      ctx.fillStyle = backdrop.startsWith('linear-gradient')
        ? 'rgba(10,10,14,0.82)'
        : backdrop;
      if (style.backdrop === 'pill') {
        const r = bh / 2;
        roundRect(ctx, bx, by, bw, bh, r);
        ctx.fill();
      } else if (style.backdrop === 'bar' || style.backdrop === 'fullbar') {
        ctx.fillRect(0, by, width, bh);
      } else {
        const r = fontSize * 0.16;
        roundRect(ctx, bx, by, bw, bh, r);
        ctx.fill();
      }
      ctx.restore();
    }

    // ── Words ───────────────────────────────────────────────────────────────
    let cursorX = lineX;
    const spaceWidth = ctx.measureText(' ').width;

    for (const w of lineWords) {
      const wText = w.text;
      const wWidth = ctx.measureText(wText).width;
      const wordStart = w.start;
      const wordEnd = w.end;
      const timingMode = opts.timing ?? 'word';
      const wordActive =
        timingMode === 'line' ? true : t >= wordStart - 0.04 && t <= wordEnd + 0.12;
      const wordVisible = timingMode === 'line' ? true : t >= wordStart - 0.08;

      // Typing budget per word
      if (style.animation === 'typing') {
        if (charBudget <= -1e9) { cursorX += wWidth + spaceWidth; continue; }
      }
      if (!wordVisible && style.animation !== 'typing') {
        cursorX += wWidth + spaceWidth;
        continue;
      }

      ctx.save();
      let dx = 0;
      let dy = 0;
      let scale = 1;
      let alpha = 1;

      if (style.animation === 'word-pop' || style.animation === 'pop' || style.animation === 'bounce') {
        if (wordActive) {
          const local = Math.min(1, Math.max(0, (t - wordStart) / 0.32));
          const pop = Math.sin(Math.min(1, local) * Math.PI);
          scale = 1 + 0.34 * pop;
        }
      } else if (style.animation === 'slam') {
        const local = Math.min(1, Math.max(0, (t - wordStart) / 0.3));
        const eased = 1 - Math.pow(1 - local, 3);
        scale = 2.25 - 1.25 * eased;
      } else if (style.animation === 'fade') {
        const local = Math.min(1, Math.max(0, (t - wordStart + 0.08) / 0.3));
        alpha = local;
      } else if (style.animation === 'slide-up') {
        const local = Math.min(1, Math.max(0, (t - wordStart + 0.08) / 0.3));
        dy = (1 - local) * fontSize * 0.55;
        alpha = local;
      } else if (style.animation === 'flicker') {
        // Neon flicker — deterministic pseudo-random dips so export is reproducible
        const h = Math.sin(Math.floor(t * 14) * 12.9898 + wordStart * 78.233 + wText.length * 37.719) * 43758.5453;
        const r = h - Math.floor(h);
        alpha = r > 0.22 ? 1 : 0.3;
      }

      if (style.animation === 'word-pop' || style.animation === 'pop' || style.animation === 'bounce' || style.animation === 'slam') {
        const cx = cursorX + wWidth / 2;
        const cy = lineY;
        ctx.translate(cx, cy);
        ctx.scale(scale, scale);
        ctx.translate(-cx, -cy);
      }
      ctx.translate(dx, dy);
      ctx.globalAlpha = alpha;

      // Shadow / glow
      if (style.shadowBlur) {
        ctx.shadowColor = style.shadowColor ?? '#000';
        ctx.shadowBlur = style.shadowBlur;
      } else {
        ctx.shadowColor = 'rgba(0,0,0,0.6)';
        ctx.shadowBlur = 4;
      }

      const paint = () => {
        if (style.fillGradient) {
          const g = ctx.createLinearGradient(0, lineY - fontSize / 2, 0, lineY + fontSize / 2);
          g.addColorStop(0, style.fillGradient[0]);
          g.addColorStop(1, style.fillGradient[1]);
          return g as unknown as string;
        }
        return style.fill;
      };

      // Per-word colour resolution — supports Bunny's hlMode primitives
      const isKeyword = /\d/.test(wText) || wText.length >= 6 || /^[A-Z0-9]{3,}$/.test(wText);
      const hlColor = style.hl ?? '#ffe234';
      let fillValue: string | CanvasGradient = paint() as unknown as string;
      if (style.hlMode === 'keywords' && isKeyword) {
        fillValue = hlColor;
      } else if (style.hlMode === 'active' || style.hlMode === 'fill') {
        if (wordActive) {
          fillValue = hlColor;
        } else if (style.unspokenDim !== undefined) {
          ctx.globalAlpha = alpha * style.unspokenDim;
        }
      } else if (style.unspokenDim !== undefined && !wordActive) {
        ctx.globalAlpha = alpha * style.unspokenDim;
      }

      // ── Ghost echoes: faded copies trailing the word (Akira-style stacking)
      const ghosts = ghostCopies(fx);
      if (ghosts.length && !(fx?.ghostActiveOnly && !wordActive)) {
        for (const g of ghosts) {
          ctx.save();
          ctx.globalAlpha = alpha * g.alpha;
          if (g.blur > 0) {
            ctx.shadowColor = fillValue as string;
            ctx.shadowBlur = g.blur;
          }
          ctx.fillStyle = thisLineColor;
          ctx.fillText(wText, cursorX + g.dx * fontSize, lineY + g.dy * fontSize);
          ctx.restore();
        }
      }

      // ── Base glyph paint
      const finalFill = colorPalette && colorPalette.length ? thisLineColor : fillValue;
      if (style.stroke && style.strokeWidth) {
        ctx.strokeStyle = style.stroke;
        ctx.lineWidth = Math.max(1.5, fontSize * style.strokeWidth);
        ctx.strokeText(wText, cursorX, lineY);
      }
      ctx.fillStyle = finalFill as any;
      ctx.fillText(wText, cursorX, lineY);

      // ── Light sweep: a bright band clipped to the glyphs, sliding across
      if (fx?.sweepSpeed) {
        const ph = sweepPhase(fx, t, li);
        const bandW = (fx.sweepWidth ?? 0.45) * fontSize;
        const bandX = cursorX + ph * (wWidth + bandW * 2) - bandW;
        ctx.save();
        ctx.beginPath();
        ctx.rect(bandX, lineY - fontSize, bandW, fontSize * 2);
        ctx.clip();
        ctx.globalAlpha = alpha * 0.85;
        ctx.fillStyle = fx.sweepColor ?? 'rgba(255,255,255,0.75)';
        ctx.fillText(wText, cursorX, lineY);
        ctx.restore();
      }

      // ── Strike-through on the active word
      if (fx?.strike) {
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = fx.strikeColor ?? (finalFill as string);
        ctx.lineWidth = Math.max(2, fontSize * 0.06);
        ctx.beginPath();
        ctx.moveTo(cursorX, lineY + fontSize * 0.02);
        ctx.lineTo(cursorX + wWidth, lineY + fontSize * 0.02);
        ctx.stroke();
        ctx.restore();
      }

      // ── Script underline: a curved flowing stroke under the word
      if (fx?.underlineScript) {
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = alpha * 0.9;
        ctx.strokeStyle = fx.underlineColor ?? (finalFill as string);
        ctx.lineWidth = Math.max(1.5, fontSize * 0.055);
        ctx.lineCap = 'round';
        ctx.beginPath();
        const y0 = lineY + fontSize * 0.42;
        ctx.moveTo(cursorX - fontSize * 0.05, y0);
        ctx.bezierCurveTo(
          cursorX + wWidth * 0.3, y0 + fontSize * 0.16,
          cursorX + wWidth * 0.7, y0 - fontSize * 0.13,
          cursorX + wWidth + fontSize * 0.05, y0 + fontSize * 0.03,
        );
        ctx.stroke();
        ctx.restore();
      }

      // Karaoke underline sweep
      if (style.id === 'underline-sweep' && wordActive) {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#f5c518';
        ctx.lineWidth = Math.max(2, fontSize * 0.07);
        ctx.beginPath();
        ctx.moveTo(cursorX, lineY + fontSize * 0.52);
        ctx.lineTo(cursorX + wWidth, lineY + fontSize * 0.52);
        ctx.stroke();
      }

      ctx.restore();
      cursorX += wWidth + spaceWidth;
    }
    void displayText;
    void activeColor;
    if (tiltDeg) ctx.restore();
  });

  ctx.restore();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
