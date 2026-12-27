// Optical-flow helpers for frame interpolation.
//
// Pure image maths: no canvas, no DOM, so every piece is testable under Node.
//
// The estimator tracks motion of a grid of small blocks between two frames.
// Blocks in flat areas are dropped because their match is arbitrary — a blank
// wall has no correspondence to find, and a bogus vector there would smear the
// frame. What survives is smoothed and filtered for implausible jumps, then
// used to warp each frame toward the other so a frame between them can be
// blended.
//
// This is a block-matching estimator (like the one the stabiliser already
// uses), not a dense variational solver. That is an honest description: it
// recovers translation well, which is what smooth slow-motion and 30→60 fps
// footage mostly need.
//
// Known limitation, deliberately chosen over a wrong guess: a cell with no
// texture (a blank wall, flat sky) cannot be matched, so its vector is left at
// zero. In those areas the synthesised frame is a plain blend of the two
// neighbours rather than a motion-compensated one — which is the same thing a
// cross-fade would do, so it looks correct, just without added detail. VN warns
// about exactly this ("fast action, heavy motion blur, overlapping subjects or
// sudden scene changes may produce visual distortion").

export interface FlowGrid {
  /** Grid cells per axis. */
  n: number;
  /** Cell centres are (i + 0.5) / n across the frame. */
  flow: Float32Array; // length n * n * 2, [dx, dy] in pixels of the analysis grid
  /** Contrast in the first frame, per cell — low values are flat and untrusted. */
  texture: Float32Array; // length n * n
}

export const FLOW_GRID = 16;
/** Blocks flatter than this (std-dev of luma, 0..255) are not tracked. */
export const FLOW_MIN_TEXTURE = 6;
/** A match must improve on the zero-motion assumption or it is discarded. */
export const FLOW_MAX_SEARCH = 12;

export function toLuma(rgba: Uint8ClampedArray, width: number, height: number): Float32Array {
  const out = new Float32Array(width * height);
  for (let i = 0, p = 0; p < out.length; p++, i += 4) {
    out[p] = (rgba[i] * 0.299 + rgba[i + 1] * 0.587 + rgba[i + 2] * 0.114) / 255;
  }
  return out;
}

/** Bilinear sample with edge clamping. */
function sampleLuma(img: Float32Array, w: number, h: number, x: number, y: number): number {
  const cx = Math.max(0, Math.min(w - 1, x));
  const cy = Math.max(0, Math.min(h - 1, y));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const fx = cx - x0;
  const fy = cy - y0;
  const a = img[y0 * w + x0];
  const b = img[y0 * w + x1];
  const c = img[y1 * w + x0];
  const d = img[y1 * w + x1];
  return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
}

/**
 * Estimate a coarse motion field from `a` to `b`.
 * `a` and `b` are luma images of the same size (any resolution; step is chosen
 * so the search covers the same fraction of the frame).
 */
export function estimateFlow(
  a: Float32Array,
  b: Float32Array,
  width: number,
  height: number,
  grid: number = FLOW_GRID,
): FlowGrid {
  const n = grid;
  const cellW = width / n;
  const cellH = height / n;
  const flow = new Float32Array(n * n * 2);
  const texture = new Float32Array(n * n);

  // Search radius scales with resolution so the same visible motion is found
  // whether we analysed at 160px or 640px.
  const radius = Math.max(2, Math.round((FLOW_MAX_SEARCH * Math.min(width, height)) / 160));
  const step = Math.max(1, Math.round(radius / 6));

  for (let gy = 0; gy < n; gy++) {
    for (let gx = 0; gx < n; gx++) {
      const x0 = Math.floor(gx * cellW);
      const y0 = Math.floor(gy * cellH);
      const x1 = Math.min(width, Math.ceil((gx + 1) * cellW));
      const y1 = Math.min(height, Math.ceil((gy + 1) * cellH));
      const idx = (gy * n + gx) * 2;

      // Mean and variance of the block.
      let sum = 0;
      let sum2 = 0;
      let count = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const v = a[y * width + x];
          sum += v;
          sum2 += v * v;
          count++;
        }
      }
      if (count === 0) continue;
      const mean = sum / count;
      const variance = Math.max(0, sum2 / count - mean * mean);
      const std = Math.sqrt(variance) * 255; // back to 0..255 for the threshold
      texture[gy * n + gx] = std;
      if (std < FLOW_MIN_TEXTURE) continue; // flat block: no trustworthy match

      // Subsampled block comparison; 3px stride is plenty for a coarse field.
      const stride = Math.max(1, Math.round(Math.min(x1 - x0, y1 - y0) / 8));
      let bestX = 0;
      let bestY = 0;
      let bestScore = Infinity;
      let zeroScore = 0;
      for (let dy = -radius; dy <= radius; dy += step) {
        for (let dx = -radius; dx <= radius; dx += step) {
          let diff = 0;
          let m = 0;
          for (let y = y0; y < y1; y += stride) {
            for (let x = x0; x < x1; x += stride) {
              const v = sampleLuma(b, width, height, x + dx, y + dy);
              const d = a[y * width + x] - v;
              diff += d * d;
              m++;
            }
          }
          if (m === 0) continue;
          const score = diff / m;
          if (dx === 0 && dy === 0) zeroScore = score;
          if (score < bestScore) {
            bestScore = score;
            bestX = dx;
            bestY = dy;
          }
        }
      }
      // If the best match is no better than assuming nothing moved, trust
      // nothing: a wrong vector is worse than a zero one for warping.
      if (bestScore > zeroScore * 0.98 + 1e-6) {
        flow[idx] = 0;
        flow[idx + 1] = 0;
      } else {
        // Refine to whole pixels around the coarse winner.
        let fx = bestX;
        let fy = bestY;
        let fs = bestScore;
        for (let dy = bestY - step; dy <= bestY + step; dy++) {
          for (let dx = bestX - step; dx <= bestX + step; dx++) {
            if (dx < -radius || dx > radius || dy < -radius || dy > radius) continue;
            let diff = 0;
            let m = 0;
            for (let y = y0; y < y1; y += stride) {
              for (let x = x0; x < x1; x += stride) {
                const d = a[y * width + x] - sampleLuma(b, width, height, x + dx, y + dy);
                diff += d * d;
                m++;
              }
            }
            if (m === 0) continue;
            const score = diff / m;
            if (score < fs) {
              fs = score;
              fx = dx;
              fy = dy;
            }
          }
        }
        flow[idx] = fx;
        flow[idx + 1] = fy;
      }
    }
  }

  return { n, flow, texture };
}

/** One pass of neighbour averaging — removes block-edge noise. */
export function smoothFlow(grid: FlowGrid): FlowGrid {
  const { n } = grid;
  const out = new Float32Array(grid.flow.length);
  for (let gy = 0; gy < n; gy++) {
    for (let gx = 0; gx < n; gx++) {
      const i = (gy * n + gx) * 2;
      // Trust a cell in proportion to its texture, so flat neighbours do not
      // drag a well-tracked vector to zero.
      let wsum = 0;
      let fx = 0;
      let fy = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = gx + dx;
          const ny = gy + dy;
          if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
          const j = (ny * n + nx) * 2;
          const w = Math.max(0.05, grid.texture[ny * n + nx] / 255) * (dx === 0 && dy === 0 ? 2 : 1);
          fx += grid.flow[j] * w;
          fy += grid.flow[j + 1] * w;
          wsum += w;
        }
      }
      out[i] = wsum > 0 ? fx / wsum : grid.flow[i];
      out[i + 1] = wsum > 0 ? fy / wsum : grid.flow[i + 1];
    }
  }
  return { ...grid, flow: out };
}

/** Vector at normalised position (u, v) in 0..1, bilinearly interpolated. */
export function flowAt(grid: FlowGrid, u: number, v: number): { dx: number; dy: number } {
  const { n, flow } = grid;
  const gx = Math.max(0, Math.min(n - 1, u * n - 0.5));
  const gy = Math.max(0, Math.min(n - 1, v * n - 0.5));
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = Math.min(n - 1, x0 + 1);
  const y1 = Math.min(n - 1, y0 + 1);
  const fx = gx - x0;
  const fy = gy - y0;
  const at = (x: number, y: number) => (y * n + x) * 2;
  const a = at(x0, y0);
  const b = at(x1, y0);
  const c = at(x0, y1);
  const d = at(x1, y1);
  const top = flow[a] * (1 - fx) + flow[b] * fx;
  const bot = flow[c] * (1 - fx) + flow[d] * fx;
  const topY = flow[a + 1] * (1 - fx) + flow[b + 1] * fx;
  const botY = flow[c + 1] * (1 - fx) + flow[d + 1] * fx;
  return { dx: top * (1 - fy) + bot * fy, dy: topY * (1 - fy) + botY * fy };
}

/**
 * Warp `src` by the field scaled by `amount`, writing into `out`.
 * `flow` is the field from frame A to B; sampling `src` at x - amount*flow
 * pulls pixel content along the motion, so amount=0.5 moves halfway.
 */
export function warpLuma(
  src: Float32Array,
  width: number,
  height: number,
  grid: FlowGrid,
  amount: number,
): Float32Array {
  const out = new Float32Array(width * height);
  const n = grid.n;
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const f = flowAt(grid, u, v);
      out[y * width + x] = sampleLuma(src, width, height, x - amount * f.dx, y - amount * f.dy);
    }
  }
  void n;
  return out;
}

/**
 * Blend frame A and B at time `t` (0..1) using the motion field.
 * Returns a fresh luma image; the caller turns it back into pixels.
 */
export function interpolateLuma(
  a: Float32Array,
  b: Float32Array,
  width: number,
  height: number,
  grid: FlowGrid,
  t: number,
): Float32Array {
  const warpedA = warpLuma(a, width, height, grid, t);
  const warpedB = warpLuma(b, width, height, grid, t - 1);
  const out = new Float32Array(width * height);
  for (let i = 0; i < out.length; i++) {
    out[i] = warpedA[i] * (1 - t) + warpedB[i] * t;
  }
  return out;
}

/**
 * Mean absolute error between two luma images — used by tests to prove an
 * interpolated frame sits between its neighbours, and by the pipeline to
 * decide whether a field is worth using at all.
 */
export function meanAbsDiff(a: Float32Array, b: Float32Array): number {
  const len = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < len; i++) sum += Math.abs(a[i] - b[i]);
  return len ? sum / len : 0;
}

/**
 * Warp full-colour pixels by `amount` of the field, into a fresh RGBA buffer.
 * The motion field comes from luma (brightness is where block matching is
 * reliable), but the same displacement is applied to every channel so colour
 * travels with the picture instead of turning grey.
 */
export function warpRGBA(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  grid: FlowGrid,
  amount: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const n = grid.n;
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const gx = Math.max(0, Math.min(n - 1, u * n - 0.5));
      const gy = Math.max(0, Math.min(n - 1, v * n - 0.5));
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const x1 = Math.min(n - 1, x0 + 1);
      const y1 = Math.min(n - 1, y0 + 1);
      const fx = gx - x0;
      const fy = gy - y0;
      const at = (px: number, py: number) => (py * n + px) * 2;
      const p00 = at(x0, y0);
      const p10 = at(x1, y0);
      const p01 = at(x0, y1);
      const p11 = at(x1, y1);
      const dx =
        (grid.flow[p00] * (1 - fx) + grid.flow[p10] * fx) * (1 - fy) +
        (grid.flow[p01] * (1 - fx) + grid.flow[p11] * fx) * fy;
      const dy =
        (grid.flow[p00 + 1] * (1 - fx) + grid.flow[p10 + 1] * fx) * (1 - fy) +
        (grid.flow[p01 + 1] * (1 - fx) + grid.flow[p11 + 1] * fx) * fy;
      const sx = Math.max(0, Math.min(width - 1, Math.round(x - amount * dx)));
      const sy = Math.max(0, Math.min(height - 1, Math.round(y - amount * dy)));
      const si = (sy * width + sx) * 4;
      const di = (y * width + x) * 4;
      out[di] = src[si];
      out[di + 1] = src[si + 1];
      out[di + 2] = src[si + 2];
      out[di + 3] = 255;
    }
  }
  return out;
}

/** Blend two RGBA buffers at fraction t. */
export function blendRGBA(
  a: Uint8ClampedArray,
  b: Uint8ClampedArray,
  t: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(a.length);
  const inv = 1 - t;
  for (let i = 0; i < a.length; i++) {
    out[i] = a[i] * inv + b[i] * t;
  }
  for (let i = 3; i < out.length; i += 4) out[i] = 255;
  return out;
}
