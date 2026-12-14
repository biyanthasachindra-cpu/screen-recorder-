// Smart brush — paint over background in the preview; the painted region is
// removed at render time, colour-constrained to what you actually painted on.
//
// How it works (real signal processing, no ML):
//  1. Strokes are painted on the preview and mapped into SOURCE space (the
//     same crop/rotate/flip/stabilise layout the exporter uses).
//  2. Each frame, the strokes are rasterised into a soft coverage mask at
//     source resolution.
//  3. The average colour under each stroke is sampled FROM THE CURRENT FRAME,
//     so a panning background still matches.
//  4. Pixels inside a stroke fade out in proportion to how close they are to
//     that stroke's sampled colour (tolerance) and how deep they are in the
//     stroke (feather) — a subject crossing the painted region survives when
//     its colour differs from the background you painted over.
//
// The same function runs in the preview's grade-canvas loop and in the
// exporter's pixel pass, so what you see is what renders.

import type { BrushMask, BrushStroke } from '../../types';

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0 || 1e-6));
  return t * t * (3 - 2 * t);
};

/** Distance from point to segment, in pixels. */
function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = clamp01(t);
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}

/**
 * Rasterise strokes into per-pixel coverage (0..1) plus the owning stroke
 * index (-1 = none). Radius is a fraction of frame HEIGHT; points are
 * normalised 0..1 of the frame.
 */
export function rasterizeBrush(
  strokes: readonly BrushStroke[],
  width: number,
  height: number,
): { coverage: Float32Array; owner: Int16Array } {
  const coverage = new Float32Array(width * height);
  const owner = new Int16Array(width * height).fill(-1);
  strokes.forEach((stroke, si) => {
    if (stroke.points.length === 0 || si > 32766) return;
    const rPx = Math.max(1, stroke.radius * height);
    // Soft edge: full coverage in the inner (1 - feather) core, falloff outside.
    const feather = clamp01(stroke.feather ?? 0.35);
    const inner = rPx * (1 - feather * 0.6);
    const pts = stroke.points.map((p) => ({ x: p.x * width, y: p.y * height }));
    // Bounding box of the stroke ± radius — only touch pixels it can cover.
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of pts) {
      minX = Math.min(minX, p.x - rPx); maxX = Math.max(maxX, p.x + rPx);
      minY = Math.min(minY, p.y - rPx); maxY = Math.max(maxY, p.y + rPx);
    }
    const x0 = Math.max(0, Math.floor(minX));
    const x1 = Math.min(width - 1, Math.ceil(maxX));
    const y0 = Math.max(0, Math.floor(minY));
    const y1 = Math.min(height - 1, Math.ceil(maxY));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        let d = Infinity;
        if (pts.length === 1) {
          d = Math.hypot(x - pts[0].x, y - pts[0].y);
        } else {
          for (let i = 0; i < pts.length - 1; i++) {
            d = Math.min(d, distToSegment(x, y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y));
            if (d <= 0) break;
          }
        }
        if (d > rPx) continue;
        const cov = d <= inner ? 1 : 1 - smoothstep(inner, rPx, d);
        const idx = y * width + x;
        if (cov > coverage[idx]) {
          coverage[idx] = cov;
          owner[idx] = si;
        }
      }
    }
  });
  return { coverage, owner };
}

/**
 * Apply the brush to an ImageData in place: pixels whose colour is close to
 * their stroke's sampled background colour fade out; everything else is kept.
 */
export function applyBrushMask(img: ImageData, brush: BrushMask | null | undefined): void {
  if (!brush || !brush.strokes.length) return;
  const { width, height, data } = img;
  const { coverage, owner } = rasterizeBrush(brush.strokes, width, height);

  // Background colours sampled from THIS frame under each stroke: the
  // coverage-weighted mean (noisy unimodal backgrounds) plus any quantised
  // colour cluster dominating the stroke (≥ 35% — multi-colour backgrounds
  // like two colour bars must all go, while a minority subject colour is
  // never seeded and therefore survives).
  const seeds: number[][] = [];
  for (let si = 0; si < brush.strokes.length; si++) {
    let n = 0;
    let sr = 0;
    let sg = 0;
    let sb = 0;
    const hist = new Map<number, { n: number; r: number; g: number; b: number }>();
    for (let i = 0; i < coverage.length; i++) {
      if (owner[i] !== si || coverage[i] < 0.5) continue;
      const j = i * 4;
      const r = data[j];
      const g = data[j + 1];
      const b = data[j + 2];
      n++;
      sr += r;
      sg += g;
      sb += b;
      const key = ((r >> 5) << 10) | ((g >> 5) << 5) | (b >> 5);
      let e = hist.get(key);
      if (!e) {
        e = { n: 0, r: 0, g: 0, b: 0 };
        hist.set(key, e);
      }
      e.n++;
      e.r += r;
      e.g += g;
      e.b += b;
    }
    if (!n) continue;
    seeds.push([sr / n, sg / n, sb / n]);
    // Frequent quantised colours (≥2% share — enough to reach the 35% bar
    // once neighbours merge; tiny fragments are left to the mean seed).
    const entries = [...hist.values()].filter((e) => e.n >= n * 0.02).sort((a, b) => b.n - a.n);
    const done = entries.map(() => false);
    for (let i = 0; i < entries.length; i++) {
      if (done[i]) continue;
      done[i] = true;
      const e = entries[i];
      const er = e.r / e.n;
      const eg = e.g / e.n;
      const eb = e.b / e.n;
      let cn = e.n;
      let cr = e.r;
      let cg = e.g;
      let cb = e.b;
      for (let k = 0; k < entries.length; k++) {
        if (done[k]) continue;
        const f = entries[k];
        const d = Math.hypot(f.r / f.n - er, f.g / f.n - eg, f.b / f.n - eb);
        if (d <= 48) {
          done[k] = true;
          cn += f.n;
          cr += f.r;
          cg += f.g;
          cb += f.b;
        }
      }
      if (cn / n >= 0.35) seeds.push([cr / cn, cg / cn, cb / cn]);
    }
  }
  if (!seeds.length) return;

  const tolerance = Math.max(0.02, clamp01(brush.tolerance ?? 0.35));
  // Normalised RGB distance ceiling = sqrt(3)·255.
  const tolPx = tolerance * 441.673;
  const feather = clamp01(brush.feather ?? 0.4);
  const band = Math.max(4, tolPx * feather); // soft edge of the colour match

  for (let i = 0; i < coverage.length; i++) {
    const cov = coverage[i];
    if (cov <= 0) continue;
    const j = i * 4;
    // 1 = background match (remove), 0 = subject colour (keep).
    let match = 0;
    for (let s = 0; s < seeds.length; s++) {
      const seed = seeds[s];
      const dr = data[j] - seed[0];
      const dg = data[j + 1] - seed[1];
      const db = data[j + 2] - seed[2];
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      const m = 1 - smoothstep(Math.max(0, tolPx - band), tolPx, dist);
      if (m > match) match = m;
    }
    const removal = cov * match;
    if (removal <= 0) continue;
    data[j + 3] = Math.round(data[j + 3] * (1 - removal));
  }
}

/** True when the clip carries at least one brush stroke. */
export function hasBrush(clip: { brush?: BrushMask | null } | null | undefined): boolean {
  return Boolean(clip?.brush?.strokes.length);
}

// ── Paint mapping: preview frame coords → source-normalised coords ─────────
// The preview lays the video out with the exporter's crop window
// (videoLeft/videoTop/videoW/videoH), then applies stabil, rotation and flip
// as nested transforms. Painting happens on the outer frame, so the inverse
// walks those transforms back out.

export interface PaintLayout {
  frameW: number;
  frameH: number;
  videoLeft: number;
  videoTop: number;
  videoW: number;
  videoH: number;
  rot: number;      // degrees, as the wrapper applies them
  flipH: boolean;
  flipV: boolean;
  stabZoom: number; // 1 when no stabilisation
  stabShiftX: number;
  stabShiftY: number;
}

/**
 * Map a point on the preview frame (px, relative to the frame box) to
 * normalised source coordinates. Returns null when the point lands outside
 * the video (letterbox bars).
 */
export function frameToSource(layout: PaintLayout, fx: number, fy: number): { x: number; y: number } | null {
  const cx = layout.frameW / 2;
  const cy = layout.frameH / 2;
  let x = fx;
  let y = fy;
  // Inverse of `scale(s) translate(t)` about the centre: p = c + (p'-c)/s - t.
  if (layout.stabZoom !== 1 || layout.stabShiftX || layout.stabShiftY) {
    x = cx + (x - cx) / layout.stabZoom - layout.stabShiftX;
    y = cy + (y - cy) / layout.stabZoom - layout.stabShiftY;
  }
  // Inverse rotation about the frame centre.
  if (layout.rot) {
    const a = (-layout.rot * Math.PI) / 180;
    const dx = x - cx;
    const dy = y - cy;
    x = cx + dx * Math.cos(a) - dy * Math.sin(a);
    y = cy + dx * Math.sin(a) + dy * Math.cos(a);
  }
  // Inverse flip about the video element's own centre.
  if (layout.flipH) x = 2 * layout.videoLeft + layout.videoW - x;
  if (layout.flipV) y = 2 * layout.videoTop + layout.videoH - y;
  const sx = (x - layout.videoLeft) / layout.videoW;
  const sy = (y - layout.videoTop) / layout.videoH;
  if (!Number.isFinite(sx) || !Number.isFinite(sy) || sx < 0 || sx > 1 || sy < 0 || sy > 1) return null;
  return { x: sx, y: sy };
}

/**
 * Forward mapping (source-normalised → frame px): the exact chain the preview
 * DOM applies — video layout, then flip about the video centre, rotation about
 * the frame centre, then stabil scale/translate. Used to draw painted strokes
 * back on the preview while in paint mode.
 */
export function sourceToFrame(layout: PaintLayout, sx: number, sy: number): { x: number; y: number } {
  const cx = layout.frameW / 2;
  const cy = layout.frameH / 2;
  let x = layout.videoLeft + sx * layout.videoW;
  let y = layout.videoTop + sy * layout.videoH;
  if (layout.flipH) x = 2 * layout.videoLeft + layout.videoW - x;
  if (layout.flipV) y = 2 * layout.videoTop + layout.videoH - y;
  if (layout.rot) {
    const a = (layout.rot * Math.PI) / 180;
    const dx = x - cx;
    const dy = y - cy;
    x = cx + dx * Math.cos(a) - dy * Math.sin(a);
    y = cy + dx * Math.sin(a) + dy * Math.cos(a);
  }
  if (layout.stabZoom !== 1 || layout.stabShiftX || layout.stabShiftY) {
    x = cx + (x - cx) * layout.stabZoom + layout.stabShiftX * layout.stabZoom;
    y = cy + (y - cy) * layout.stabZoom + layout.stabShiftY * layout.stabZoom;
  }
  return { x, y };
}

/** Append a mapped point to a stroke, skipping duplicates closer than `minDist` (normalised). */
export function appendStrokePoint(points: { x: number; y: number }[], p: { x: number; y: number }, minDist = 0.004): boolean {
  const last = points[points.length - 1];
  if (last && Math.hypot(last.x - p.x, last.y - p.y) < minDist) return false;
  points.push(p);
  return true;
}
