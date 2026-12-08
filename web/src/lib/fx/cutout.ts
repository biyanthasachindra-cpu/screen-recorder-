// VN "Cutout" — AI background replacement for a clip.
//
// Covers the VN cutout behaviour without any third-party assets: the person is
// isolated with the same on-device segmentation engine the recorder already
// ships (MediaPipe selfie segmenter — remote model or the bundled offline
// fallback), then the background behind them is replaced or blurred.
//
// Backdrop styles:
//   solid     — flat colour fill
//   gradient  — two-stop studio gradient
//   blur      — the original background, blurred by `blurBackdrop`
//
// The export draws the cutout in drawFrame right after the clip frame; the
// preview paints a live overlay in EditorView using the same settings.

import type { CutoutSettings, VideoClip } from '../../types';
import { getPersonMask } from '../recorder/segmenter';

export function newCutout(): CutoutSettings {
  return {
    mode: 'backdrop',
    backdropStyle: 'gradient',
    background: '#1b2a4a',
    background2: '#0a0f18',
    blurBackdrop: 0.5,
    feather: 0.2,
    opacity: 1,
  };
}

export const CUTOUT_PRESETS: { label: string; background: string; background2: string; style: CutoutSettings['backdropStyle'] }[] = [
  { label: 'Studio navy', background: '#1b2a4a', background2: '#0a0f18', style: 'gradient' },
  { label: 'Sunset', background: '#ff7a3d', background2: '#7a1f4d', style: 'gradient' },
  { label: 'Mint', background: '#3ddc84', background2: '#0b3d24', style: 'gradient' },
  { label: 'Paper', background: '#f4efe6', background2: '#f4efe6', style: 'solid' },
  { label: 'Black', background: '#000000', background2: '#000000', style: 'solid' },
  { label: 'Keep blur', background: '#000000', background2: '#000000', style: 'blur' },
];

export function hasCutout(clip: VideoClip | null | undefined): boolean {
  return Boolean(clip?.cutout);
}

/**
 * Export pass: paint the backdrop, then the person on top, using the current
 * frame's mask. `frame` is the already cover-fitted source image (a canvas or
 * the video itself) and `drawFrameInto` paints it into a given rect.
 *
 * Returns false when no mask could be produced — the caller then leaves the
 * normal frame in place (never fails an export over a missing mask).
 */
export async function drawCutout(
  ctx: CanvasRenderingContext2D,
  clip: VideoClip,
  source: HTMLVideoElement,
  sourceTimeSec: number,
  width: number,
  height: number,
  scratch: HTMLCanvasElement,
  scratchCtx: CanvasRenderingContext2D,
  paintFrame: (target: CanvasRenderingContext2D) => void,
): Promise<boolean> {
  const cut = clip.cutout;
  if (!cut) return false;
  const mask = await getPersonMask(source, sourceTimeSec * 1000);
  if (!mask) return false;

  // 1) Backdrop
  ctx.save();
  if (cut.backdropStyle === 'blur') {
    ctx.filter = `blur(${(4 + cut.blurBackdrop * 40).toFixed(1)}px)`;
    paintFrame(ctx);
    ctx.filter = 'none';
  } else if (cut.backdropStyle === 'gradient') {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, cut.background);
    grad.addColorStop(1, cut.background2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.fillStyle = cut.background;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();

  // 2) Person pass — the frame drawn through the mask.
  if (scratch.width !== width || scratch.height !== height) {
    scratch.width = width;
    scratch.height = height;
  }
  scratchCtx.clearRect(0, 0, width, height);
  scratchCtx.save();
  paintFrame(scratchCtx);
  scratchCtx.restore();

  // Feather the mask a touch so the edge is not a jagged cut.
  scratchCtx.globalCompositeOperation = 'destination-in';
  scratchCtx.imageSmoothingEnabled = true;
  const mw = mask.width;
  const mh = mask.height;
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = mw;
  maskCanvas.height = mh;
  const mctx = maskCanvas.getContext('2d');
  if (!mctx) return false;
  const img = mctx.createImageData(mw, mh);
  const soft = Math.round(cut.feather * 3);
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      const i = y * mw + x;
      let v = mask.data[i] ? 255 : 0;
      if (soft > 0 && v === 0) {
        // cheap dilation: borrow from a neighbour inside the radius
        let found = 0;
        for (let dy = -soft; dy <= soft && !found; dy += soft) {
          for (let dx = -soft; dx <= soft; dx += soft) {
            const nx = Math.min(mw - 1, Math.max(0, x + dx));
            const ny = Math.min(mh - 1, Math.max(0, y + dy));
            if (mask.data[ny * mw + nx]) {
              found = 96;
              break;
            }
          }
        }
        v = found;
      }
      img.data[i * 4 + 3] = v;
    }
  }
  mctx.putImageData(img, 0, 0);
  scratchCtx.drawImage(maskCanvas, 0, 0, width, height);
  scratchCtx.globalCompositeOperation = 'source-over';

  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, cut.opacity));
  ctx.drawImage(scratch, 0, 0, width, height);
  ctx.restore();
  return true;
}

/** CSS backdrop for the live preview (same colours as the export). */
export function cutoutBackdropCss(cut: CutoutSettings): React.CSSProperties {
  if (cut.backdropStyle === 'blur') return { backdropFilter: `blur(${(6 + cut.blurBackdrop * 34).toFixed(1)}px)` };
  if (cut.backdropStyle === 'gradient') return { background: `linear-gradient(to bottom, ${cut.background}, ${cut.background2})` };
  return { background: cut.background };
}

/**
 * Preview renderer: paint the backdrop and the masked person into a canvas at
 * the given size. Shares the mask source and colours with the export path.
 * Returns false when no mask is available (caller keeps the raw video).
 */
export async function renderCutoutPreview(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  cut: CutoutSettings,
  width: number,
  height: number,
): Promise<boolean> {
  const ctx = canvas.getContext('2d');
  if (!ctx || !video.videoWidth) return false;
  const mask = await getPersonMask(video, video.currentTime * 1000);
  if (!mask) return false;
  if (canvas.width !== Math.max(2, Math.round(width)) || canvas.height !== Math.max(2, Math.round(height))) {
    canvas.width = Math.max(2, Math.round(width));
    canvas.height = Math.max(2, Math.round(height));
  }
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);
  if (cut.backdropStyle === 'blur') {
    ctx.save();
    ctx.filter = `blur(${(5 + cut.blurBackdrop * 30).toFixed(1)}px)`;
    drawCover(ctx, video, w, h);
    ctx.filter = 'none';
    ctx.restore();
  } else if (cut.backdropStyle === 'gradient') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, cut.background);
    grad.addColorStop(1, cut.background2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = cut.background;
    ctx.fillRect(0, 0, w, h);
  }

  // Person layer: frame drawn into a scratch canvas, masked by the segmenter.
  const scratch = document.createElement('canvas');
  scratch.width = w;
  scratch.height = h;
  const sctx = scratch.getContext('2d');
  if (!sctx) return false;
  drawCover(sctx, video, w, h);
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = mask.width;
  maskCanvas.height = mask.height;
  const mctx = maskCanvas.getContext('2d');
  if (!mctx) return false;
  const img = mctx.createImageData(mask.width, mask.height);
  for (let i = 0; i < mask.data.length; i++) img.data[i * 4 + 3] = mask.data[i] ? 255 : 0;
  mctx.putImageData(img, 0, 0);
  sctx.globalCompositeOperation = 'destination-in';
  sctx.imageSmoothingEnabled = true;
  sctx.drawImage(maskCanvas, 0, 0, w, h);
  sctx.globalCompositeOperation = 'source-over';

  ctx.globalAlpha = Math.min(1, Math.max(0, cut.opacity));
  ctx.drawImage(scratch, 0, 0);
  ctx.globalAlpha = 1;
  return true;
}

function drawCover(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, w: number, h: number): void {
  const vw = video.videoWidth || w;
  const vh = video.videoHeight || h;
  const s = Math.max(w / vw, h / vh);
  const dw = vw * s;
  const dh = vh * s;
  ctx.drawImage(video, (w - dw) / 2, (h - dh) / 2, dw, dh);
}
