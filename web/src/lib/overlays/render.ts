// Shared overlay renderer — used by the exporter per frame and by the live
// preview canvas, so stickers/GIFs/shapes look identical in both.

import type { PipClip, TimedOverlay } from '../../types';
import { drawShape, SHAPE_DEFAULT_COLOR } from './shapes';
import { loadGif, frameIndexAt } from './gif';
import { sampleKeyframes } from '../timeline/keyframes';
import { blendOperation } from '../fx/blend';
import { sampleLayerAnim } from '../fx/layerAnim';

/** Draw a PiP frame sampled through its keyframes. Shared by export and preview.
 *  Caller is responsible for seeking `source` to the pip-local time. */
export function drawPipSampled(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  pip: Pick<PipClip, 'id' | 'x' | 'y' | 'scale' | 'rotation' | 'opacity' | 'keyframes' | 'blendMode'>,
  t: number,
  frameW: number,
  frameH: number,
  opts: { selectedId?: string | null; highlight?: boolean } = {},
): void {
  const w = Math.max(16, pip.scale * frameW);
  const aspect = srcW > 0 && srcH > 0 ? srcW / srcH : 16 / 9;
  const h = w / aspect;
  const x = sampleKeyframes(pip.keyframes, 'x', t, pip.x) * frameW;
  const y = sampleKeyframes(pip.keyframes, 'y', t, pip.y) * frameH;
  const rot = sampleKeyframes(pip.keyframes, 'rotation', t, pip.rotation ?? 0);
  const opacity = Math.min(1, Math.max(0, sampleKeyframes(pip.keyframes, 'opacity', t, pip.opacity ?? 1)));
  const r = Math.min(w, h) * 0.08;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.globalAlpha = opacity;
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = Math.round(frameH * 0.04);
  ctx.shadowOffsetY = Math.round(frameH * 0.012);
  ctx.fillStyle = '#000';
  roundRectPath(ctx, -w / 2, -h / 2, w, h, r);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.save();
  roundRectPath(ctx, -w / 2, -h / 2, w, h, r);
  ctx.clip();
  // Blend the PiP layer against what is already on the canvas.
  if (pip.blendMode && pip.blendMode !== 'normal') {
    ctx.globalCompositeOperation = blendOperation(pip.blendMode);
  }
  ctx.drawImage(source, -w / 2, -h / 2, w, h);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = Math.max(1.5, Math.round(frameH * 0.0022));
  roundRectPath(ctx, -w / 2, -h / 2, w, h, r);
  ctx.stroke();
  if (opts.highlight && opts.selectedId === pip.id) {
    const base = Math.min(frameW, frameH);
    ctx.strokeStyle = 'rgba(245,197,24,0.9)';
    ctx.lineWidth = Math.max(2, base * 0.004);
    ctx.setLineDash([base * 0.02, base * 0.014]);
    ctx.strokeRect(-w / 2 - base * 0.02, -h / 2 - base * 0.02, w + base * 0.04, h + base * 0.04);
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export const OVERLAY_BASE_FRAC = 0.3; // base diameter = 30% of the smaller frame side (× scale)

export async function drawOverlays(
  ctx: CanvasRenderingContext2D,
  overlays: TimedOverlay[],
  t: number,
  frameW: number,
  frameH: number,
  opts: { selectedId?: string | null; highlight?: boolean } = {},
): Promise<void> {
  const base = Math.min(frameW, frameH);
  for (const overlay of overlays) {
    if (t < overlay.start || t > overlay.end) continue;
    // Keyframe-sampled pose (falls back to static placement)
    const ex = sampleKeyframes(overlay.keyframes, 'x', t, overlay.x);
    const ey = sampleKeyframes(overlay.keyframes, 'y', t, overlay.y);
    const escale = sampleKeyframes(overlay.keyframes, 'scale', t, overlay.scale);
    const prot = sampleKeyframes(overlay.keyframes, 'rotation', t, overlay.rotation ?? 0);
    const opacity = Math.min(1, Math.max(0, sampleKeyframes(overlay.keyframes, 'opacity', t, overlay.opacity ?? 1)));
    const cx = ex * frameW;
    const cy = ey * frameH;
    const size = Math.max(8, escale * OVERLAY_BASE_FRAC * base);

    // Body-glow halo: a soft radial bloom behind the sticker (VN Body FX look).
    if (overlay.glow) {
      const g = overlay.glow;
      const halo = size * (1.1 + g.width * 1.6);
      const pulse = 1 + Math.sin((t - overlay.start) * Math.PI * 2 * 0.8) * 0.12 * g.pulse;
      const grad = ctx.createRadialGradient(cx, cy, size * 0.28, cx, cy, (halo / 2) * pulse);
      const rgb = hexToRgb(g.color);
      grad.addColorStop(0, `rgba(${rgb},${0.55 * opacity})`);
      grad.addColorStop(0.55, `rgba(${rgb},${0.22 * opacity})`);
      grad.addColorStop(1, `rgba(${rgb},0)`);
      ctx.save();
      ctx.fillStyle = grad;
      ctx.fillRect(cx - halo, cy - halo, halo * 2, halo * 2);
      ctx.restore();
    }

    // Layer in/out animation (entrance + mirrored exit).
    const anim = overlay.anim && overlay.anim.kind !== 'none'
      ? sampleLayerAnim(overlay.anim, t - overlay.start, Math.max(0.1, overlay.end - overlay.start))
      : null;
    ctx.save();
    ctx.translate(cx + (anim ? anim.dx * frameW : 0), cy + (anim ? anim.dy * frameH : 0));
    if (anim && anim.rotate) ctx.rotate((anim.rotate * Math.PI) / 180);
    ctx.rotate((prot * Math.PI) / 180);
    if (overlay.flipH) ctx.scale(-1, 1);
    if (anim && anim.scale !== 1) ctx.scale(anim.scale, anim.scale);
    ctx.globalAlpha = opacity * (anim ? anim.alpha : 1);
    // Layer blend (Capify ships 16 modes on image/video layers).
    if (overlay.blendMode && overlay.blendMode !== 'normal') {
      ctx.globalCompositeOperation = blendOperation(overlay.blendMode);
    }

    if (anim && (anim.wipe < 1 || anim.blur > 0)) {
      const half = size / 2 + base * 0.02;
      if (anim.wipeFrom === 'centre') {
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(0.01, half * anim.wipe), 0, Math.PI * 2);
        ctx.clip();
      } else {
        // Reveal from the named edge.
        const w = half * 2 * (anim.wipeFrom === 'left' || anim.wipeFrom === 'right' ? anim.wipe : 1);
        const h = half * 2 * (anim.wipeFrom === 'up' || anim.wipeFrom === 'down' ? anim.wipe : 1);
        const x0 = anim.wipeFrom === 'right' ? half - w : -half;
        const y0 = anim.wipeFrom === 'down' ? half - h : -half;
        ctx.beginPath();
        ctx.rect(x0, y0, w, h);
        ctx.clip();
      }
      if (anim.blur > 0) ctx.filter = `blur(${(anim.blur * size).toFixed(1)}px)`;
    }

    if (overlay.kind === 'shape') {
      drawShape(ctx, overlay.shape ?? 'star', size, overlay.color ?? SHAPE_DEFAULT_COLOR);
    } else if (overlay.kind === 'gif' && overlay.url) {
      const gif = await loadGif(overlay.url);
      if (gif) {
        const idx = frameIndexAt(gif.delays, (t - overlay.start) * 1000);
        const frame = gif.frameCanvases[idx];
        const w = size;
        const h = (w * gif.height) / gif.width;
        ctx.drawImage(frame, -w / 2, -h / 2, w, h);
      }
      // Decode failure → overlay skipped; export keeps running (see gif.ts)
    }

    // Gradient layer (Capify: + Layer > Gradient). Two stops, each with its own
    // alpha, linear at any angle or radial from the middle out.
    if (overlay.kind === 'gradient' && overlay.gradient) {
      const g = overlay.gradient;
      const rgb1 = hexToRgb(g.color);
      const rgb2 = hexToRgb(g.color2);
      const w = g.fullFrame ? frameW * 2 : size;
      const h = g.fullFrame ? frameH * 2 : size;
      let grad: CanvasGradient;
      if (g.shape === 'radial') {
        grad = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(w, h) / 2);
      } else {
        const rad = (g.angle * Math.PI) / 180;
        const dx = (Math.cos(rad) * w) / 2;
        const dy = (Math.sin(rad) * h) / 2;
        grad = ctx.createLinearGradient(-dx, -dy, dx, dy);
      }
      grad.addColorStop(0, `rgba(${rgb1},${Math.min(1, Math.max(0, g.opacity))})`);
      grad.addColorStop(1, `rgba(${rgb2},${Math.min(1, Math.max(0, g.opacity2))})`);
      ctx.fillStyle = grad;
      ctx.fillRect(-w / 2, -h / 2, w, h);
    }

    // Selection indicator (preview only)
    if (opts.highlight && opts.selectedId === overlay.id) {
      // A full-frame gradient is the whole frame, so outline the frame — a
      // patch-sized box would misrepresent what the layer covers.
      const fullFrameGrad = overlay.kind === 'gradient' && overlay.gradient?.fullFrame;
      const isGif = overlay.kind === 'gif';
      const w = fullFrameGrad ? frameW * 2 : isGif ? size : size;
      const h = fullFrameGrad ? frameH * 2 : isGif ? size * 0.85 : size;
      ctx.strokeStyle = 'rgba(245,197,24,0.9)';
      ctx.lineWidth = Math.max(2, base * 0.004);
      ctx.setLineDash([base * 0.02, base * 0.014]);
      ctx.strokeRect(-w / 2 - base * 0.02, -h / 2 - base * 0.02, w + base * 0.04, h + base * 0.04);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
}

function hexToRgb(hex: string): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
  const n = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(n)) return '255,255,255';
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}
