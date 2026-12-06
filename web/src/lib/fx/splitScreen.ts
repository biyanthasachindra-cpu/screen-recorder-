// Split-screen / collage layouts.
//
// A `SplitScreen` describes a grid of cells. Each cell draws either the main
// program frame or a specific V2..V5 track item (so you can put a reaction
// shot next to gameplay). The same `SPLIT_LAYOUTS` table drives both the
// export renderer and the live preview overlay, so what you see is what you
// get.
//
// Cells are fractions of the output frame. `gap` is expressed in units of
// 1/1080 of the frame height so a 1080p export uses the value the UI shows.

import type { Project, SplitLayout, SplitScreen, SplitSlot, TrackItem } from '../../types';
import { getTrackVideo, trackSourceTime } from '../export/trackRender';

export interface SplitCell {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SplitSpec {
  layout: SplitLayout;
  label: string;
  cells: SplitCell[];
  /** Number of cells (for UI copy). */
  count: number;
}

const g = (cols: number, rows: number): SplitCell[] => {
  const cells: SplitCell[] = [];
  const colW = 1 / cols;
  const rowH = 1 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) cells.push({ x: c * colW, y: r * rowH, w: colW, h: rowH });
  }
  return cells;
};

export const SPLIT_LAYOUTS: Record<SplitLayout, SplitSpec> = {
  none: { layout: 'none', label: 'No split', cells: [], count: 0 },
  'two-h': {
    layout: 'two-h',
    label: 'Two · side by side',
    cells: [
      { x: 0, y: 0, w: 0.5, h: 1 },
      { x: 0.5, y: 0, w: 0.5, h: 1 },
    ],
    count: 2,
  },
  'two-v': {
    layout: 'two-v',
    label: 'Two · stacked',
    cells: [
      { x: 0, y: 0, w: 1, h: 0.5 },
      { x: 0, y: 0.5, w: 1, h: 0.5 },
    ],
    count: 2,
  },
  'three-left': {
    layout: 'three-left',
    label: 'Three · big left',
    cells: [
      { x: 0, y: 0, w: 0.5, h: 1 },
      { x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
    ],
    count: 3,
  },
  'three-top': {
    layout: 'three-top',
    label: 'Three · big top',
    cells: [
      { x: 0, y: 0, w: 1, h: 0.5 },
      { x: 0, y: 0.5, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
    ],
    count: 3,
  },
  'four-grid': { layout: 'four-grid', label: 'Four · grid', cells: g(2, 2), count: 4 },
  'six-grid': { layout: 'six-grid', label: 'Six · grid', cells: g(3, 2), count: 6 },
  'nine-grid': { layout: 'nine-grid', label: 'Nine · grid', cells: g(3, 3), count: 9 },
  'pip-corner': {
    layout: 'pip-corner',
    label: 'Full + corner',
    cells: [
      { x: 0, y: 0, w: 1, h: 1 },
      { x: 0.68, y: 0.68, w: 0.28, h: 0.28 },
    ],
    count: 2,
  },
};

/** Safe default slots for a layout: program everywhere, then tracks, then program. */
export function defaultSlots(layout: SplitLayout): SplitSlot[] {
  const spec = SPLIT_LAYOUTS[layout];
  return spec.cells.map((_, i) => ({ source: i === 0 ? 'program' : 'program' }));
}

/** Fill any missing slots so the UI/renderer always has one per cell. */
export function ensureSplit(split: SplitScreen | null | undefined, layout: SplitLayout): SplitScreen {
  const base: SplitScreen = split ?? { layout, slots: [], gap: 0, radius: 0, background: '#000000' };
  const count = SPLIT_LAYOUTS[layout].cells.length;
  const slots = base.slots.slice(0, count);
  while (slots.length < count) slots.push({ source: 'program' });
  return { ...base, layout, slots };
}

export interface SplitCellRect {
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
}

/**
 * Turn the layout + gap + radius into pixel rects at a given output size.
 * `gap` is in 1/1080-frame units; radius is in real output pixels.
 */
export function splitRects(split: SplitScreen, width: number, height: number): SplitCellRect[] {
  const spec = SPLIT_LAYOUTS[split.layout] ?? SPLIT_LAYOUTS.none;
  if (!spec.cells.length) return [];
  const unit = height / 1080;
  const gap = Math.max(0, split.gap) * unit;
  const half = gap / 2;
  return spec.cells.map((c) => {
    const x = c.x * width + half;
    const y = c.y * height + half;
    const w = Math.max(1, c.w * width - gap);
    const h = Math.max(1, c.h * height - gap);
    return { x, y, w, h, radius: Math.max(0, split.radius) * unit };
  });
}

/** Cover-fit a source of `sw × sh` inside `dw × dh`. */
export function coverFit(sw: number, sh: number, dw: number, dh: number) {
  if (!sw || !sh) return { w: dw, h: dh, x: 0, y: 0 };
  const s = Math.max(dw / sw, dh / sh);
  const w = sw * s;
  const h = sh * s;
  return { w, h, x: (dw - w) / 2, y: (dh - h) / 2 };
}

/**
 * Export-side compositing. Copies the frame drawn so far into `scratch`
 * (that copy is the "program" source), clears the frame, fills the background
 * and paints one cell per slot. Cells sourced from a V2..V5 item draw that
 * video, cover-fitted and optionally zoomed.
 */
export async function compositeSplit(
  ctx: CanvasRenderingContext2D,
  project: Project,
  t: number,
  width: number,
  height: number,
  scratch: HTMLCanvasElement,
  seekVideo: (v: HTMLVideoElement, time: number) => Promise<void>,
  resolveItem: (itemId: string) => TrackItem | null,
): Promise<void> {
  const split = project.split;
  if (!split || split.layout === 'none') return;
  const rects = splitRects(split, width, height);
  if (!rects.length) return;

  if (scratch.width !== width || scratch.height !== height) {
    scratch.width = width;
    scratch.height = height;
  }
  const sctx = scratch.getContext('2d');
  if (!sctx) return;
  sctx.clearRect(0, 0, width, height);
  sctx.drawImage(ctx.canvas, 0, 0, width, height);

  ctx.save();
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = split.background || '#000000';
  ctx.fillRect(0, 0, width, height);

  const slots = ensureSplit(split, split.layout).slots;
  for (let i = 0; i < rects.length; i++) {
    const cell = rects[i];
    const slot = slots[i] ?? { source: 'program' };
    let source: CanvasImageSource | null = null;
    let sw = width;
    let sh = height;
    let videoEl: HTMLVideoElement | null = null;

    if (slot.source.startsWith('track:')) {
      const item = resolveItem(slot.source.slice(6));
      if (item) {
        videoEl = getTrackVideo(item);
        await seekVideo(videoEl, trackSourceTime(item, t));
        source = videoEl;
        sw = videoEl.videoWidth || width;
        sh = videoEl.videoHeight || height;
      }
    }
    if (!source) {
      source = scratch;
      sw = width;
      sh = height;
    }

    const zoom = Math.max(1, Math.min(3, slot.zoom ?? 1));
    const fit = coverFit(sw, sh, cell.w * zoom, cell.h * zoom);
    const dx = cell.x + (cell.w - cell.w * zoom) / 2 + fit.x + (slot.offsetX ?? 0) * cell.w;
    const dy = cell.y + (cell.h - cell.h * zoom) / 2 + fit.y + (slot.offsetY ?? 0) * cell.h;

    ctx.save();
    ctx.beginPath();
    const r = Math.min(cell.radius, cell.w / 2, cell.h / 2);
    if (r > 0 && typeof ctx.roundRect === 'function') ctx.roundRect(cell.x, cell.y, cell.w, cell.h, r);
    else ctx.rect(cell.x, cell.y, cell.w, cell.h);
    ctx.clip();
    ctx.drawImage(source, dx, dy, fit.w, fit.h);
    ctx.restore();
    void videoEl;
  }
  ctx.restore();
}
