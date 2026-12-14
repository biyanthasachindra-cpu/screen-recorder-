// Draw a filled text-template onto a canvas frame.
// Uses the caption style registry so a template slot and a burned caption with
// the same style look identical. Shared by preview and export.

import type { TemplateSlot, TextTemplate } from '../../types';
import { CAPTION_STYLE_MAP } from '../captions/styles';
import { slotAt } from './templates';

export interface TemplateRenderOpts {
  width: number;
  height: number;
  time: number;
  /** Called for a slot whose text may differ from the template default. */
  textFor?: (slot: TemplateSlot) => string;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draw one slot at its position with its style. */
export function drawTemplateSlot(
  ctx: CanvasRenderingContext2D,
  slot: TemplateSlot,
  opts: { width: number; height: number },
  text: string,
): void {
  const { width, height } = opts;
  if (!text) return;
  const style = CAPTION_STYLE_MAP[slot.styleId] ?? CAPTION_STYLE_MAP['classic-white'];
  const fontSize = Math.max(10, Math.min(width, height) * slot.scale);
  const shown = slot.uppercase ? text.toUpperCase() : text;
  const family = 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif';

  ctx.save();
  const px = slot.x * width;
  const py = slot.y * height;
  ctx.translate(px, py);
  ctx.textBaseline = 'middle';
  ctx.textAlign = slot.align === 'left' ? 'left' : slot.align === 'right' ? 'right' : 'center';
  ctx.letterSpacing = `${(slot.letterSpacing * fontSize) / 100}px`;

  // Backdrop first (behind the text), sized to the measured string.
  const lineH = fontSize * 1.15;
  const padX = fontSize * 0.42;
  const padY = fontSize * 0.24;
  ctx.font = `800 ${fontSize}px ${family}`;
  const metrics = ctx.measureText(shown);
  const textW = Math.min(width * 0.92, metrics.width);
  const boxX = slot.align === 'left' ? 0 : slot.align === 'right' ? -textW : -textW / 2;

  if (slot.backdrop || style.backdrop === 'box' || style.backdrop === 'pill' || style.backdrop === 'fullbar') {
    const r = style.backdrop === 'pill' ? lineH / 2 : fontSize * 0.18;
    ctx.fillStyle = style.backdropColor ?? 'rgba(8,10,14,0.72)';
    roundRect(ctx, boxX - padX, -lineH / 2 - padY, textW + padX * 2, lineH + padY * 2, r);
    ctx.fill();
    // Accent bar for the fullbar template
    if (style.backdrop === 'fullbar') {
      ctx.fillStyle = slot.color;
      ctx.fillRect(boxX - padX, -lineH / 2 - padY, Math.max(3, fontSize * 0.06), lineH + padY * 2);
    }
  }

  // Paint with the same order as the caption renderer: shadow → stroke → fill.
  if (style.shadowColor) {
    ctx.shadowColor = style.shadowColor;
    ctx.shadowBlur = (style.shadowBlur ?? 4) * (fontSize / 48);
    ctx.shadowOffsetY = (fontSize / 48) * 2;
  }
  if (style.stroke && (style.strokeWidth ?? 0) > 0) {
    ctx.lineWidth = fontSize * (style.strokeWidth ?? 0.08);
    ctx.strokeStyle = style.stroke;
    ctx.lineJoin = 'round';
    ctx.strokeText(shown, 0, 0);
  }
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  if (style.fillGradient) {
    const g = ctx.createLinearGradient(0, -fontSize * 0.6, 0, fontSize * 0.6);
    g.addColorStop(0, style.fillGradient[0]);
    g.addColorStop(1, style.fillGradient[1]);
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = slot.color || style.fill;
  }
  ctx.fillText(shown, 0, 0);
  ctx.restore();
}

/** Draw every slot of a template that is live at `time`. */
export function drawTextTemplate(
  ctx: CanvasRenderingContext2D,
  template: TextTemplate | null | undefined,
  opts: TemplateRenderOpts,
): void {
  if (!template) return;
  for (const slot of slotAt(template, opts.time)) {
    drawTemplateSlot(ctx, slot, { width: opts.width, height: opts.height }, opts.textFor ? opts.textFor(slot) : slot.text);
  }
}
