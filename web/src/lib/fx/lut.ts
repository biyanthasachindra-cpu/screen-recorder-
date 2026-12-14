// Adobe/Resolve `.cube` LUT support.
//
// `TITLE`, `DOMAIN_MIN/MAX`, `LUT_1D_SIZE` and `LUT_3D_SIZE` are the parts of
// the format that actually change pixels; everything else in a real .cube file
// (comments, `LUT_3D_INPUT_RANGE`, vendor metadata) is ignored, which is what
// every other NLE does too.
//
// Sampling is trilinear in the LUT's own grid, matching how Resolve and Adobe
// interpolate a 3D LUT. Inputs outside DOMAIN_MIN..DOMAIN_MAX are clamped
// rather than extrapolated — extrapolating a LUT produces colours the colourist
// never specified.

export interface Lut3D {
  /** Grid edge length (2..256 typical, 33 is the common size). */
  size: number;
  /** RGB triples, `size^3` of them, in r-fastest then g then b order. */
  table: Float32Array;
  domainMin: [number, number, number];
  domainMax: [number, number, number];
  /** Title line from the file, if present (shown in the UI). */
  title?: string;
  /** How the user will recognise it (file name). */
  name: string;
}

export interface LutParseResult {
  lut: Lut3D | null;
  error: string | null;
}

const MAX_SIZE = 256;

/**
 * Parse `.cube` text. Returns a structured error instead of throwing so the UI
 * can tell the user exactly what is wrong with their file.
 */
export function parseCubeLut(text: string, name = 'LUT'): LutParseResult {
  if (typeof text !== 'string' || text.length === 0) {
    return { lut: null, error: 'The file is empty.' };
  }

  let size3d = 0;
  let size1d = 0;
  let title: string | undefined;
  let domainMin: [number, number, number] = [0, 0, 0];
  let domainMax: [number, number, number] = [1, 1, 1];
  const values: number[] = [];

  const lines = text.split(/\r?\n/);
  for (let ln = 0; ln < lines.length; ln++) {
    const raw = lines[ln];
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;

    const upper = line.toUpperCase();
    if (upper.startsWith('TITLE')) {
      // TITLE "Some name" — quotes optional.
      const m = line.match(/TITLE\s+"?([^"]*)"?/i);
      if (m) title = m[1].trim();
      continue;
    }
    if (upper.startsWith('LUT_3D_SIZE')) {
      size3d = Math.round(Number(line.split(/\s+/)[1]));
      continue;
    }
    if (upper.startsWith('LUT_1D_SIZE')) {
      size1d = Math.round(Number(line.split(/\s+/)[1]));
      continue;
    }
    if (upper.startsWith('DOMAIN_MIN')) {
      const p = parseTriple(line);
      if (!p) return { lut: null, error: `Line ${ln + 1}: DOMAIN_MIN needs three numbers.` };
      domainMin = p;
      continue;
    }
    if (upper.startsWith('DOMAIN_MAX')) {
      const p = parseTriple(line);
      if (!p) return { lut: null, error: `Line ${ln + 1}: DOMAIN_MAX needs three numbers.` };
      domainMax = p;
      continue;
    }
    // Any other keyword (LUT_3D_INPUT_RANGE, vendor blocks) is not a data row.
    if (/^[A-Z_]+[\s]/.test(upper) && !/^[-+.\d]/.test(line)) continue;

    const parts = line.split(/\s+/);
    if (parts.length < 3) {
      return { lut: null, error: `Line ${ln + 1}: expected three numbers, found "${line.slice(0, 40)}".` };
    }
    const r = Number(parts[0]);
    const g = Number(parts[1]);
    const b = Number(parts[2]);
    if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
      return { lut: null, error: `Line ${ln + 1}: "${line.slice(0, 40)}" is not a number triple.` };
    }
    values.push(r, g, b);
  }

  if (size1d > 0 && size3d === 0) {
    return {
      lut: null,
      error: 'This is a 1D LUT (LUT_1D_SIZE). FrameCast needs a 3D LUT — most .cube looks are 3D.',
    };
  }
  if (!size3d) {
    return { lut: null, error: 'No LUT_3D_SIZE line — this may not be a .cube file.' };
  }
  if (size3d < 2 || size3d > MAX_SIZE) {
    return { lut: null, error: `LUT_3D_SIZE ${size3d} is out of range (2–${MAX_SIZE}).` };
  }
  for (let c = 0; c < 3; c++) {
    if (!(domainMax[c] > domainMin[c])) {
      return { lut: null, error: 'DOMAIN_MAX must be greater than DOMAIN_MIN on every channel.' };
    }
  }
  const expected = size3d * size3d * size3d;
  if (values.length / 3 !== expected) {
    return {
      lut: null,
      error: `Expected ${expected} rows for LUT_3D_SIZE ${size3d}, found ${values.length / 3}.`,
    };
  }

  return {
    lut: {
      size: size3d,
      table: Float32Array.from(values),
      domainMin,
      domainMax,
      title,
      name,
    },
    error: null,
  };
}

function parseTriple(line: string): [number, number, number] | null {
  const p = line.split(/\s+/).slice(1, 4).map(Number);
  if (p.length < 3 || p.some((n) => !Number.isFinite(n))) return null;
  return [p[0], p[1], p[2]];
}

/**
 * Build a 256-entry-per-channel lookup for the LUT.
 *
 * A 3D LUT cannot be reduced to three independent 1D curves without losing the
 * cross-channel work that makes a look a look, so the sampled values are kept as
 * a full 3D table (`size` can be re-quantised to 32 to keep memory small) and
 * the per-pixel path does trilinear interpolation.
 */
export function trilinear(u: number[], size: number, table: Float32Array): [number, number, number] {
  const s = size - 1;
  const x = Math.min(1, Math.max(0, u[0])) * s;
  const y = Math.min(1, Math.max(0, u[1])) * s;
  const z = Math.min(1, Math.max(0, u[2])) * s;
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  const x1 = Math.min(s, x0 + 1), y1 = Math.min(s, y0 + 1), z1 = Math.min(s, z0 + 1);
  const fx = x - x0, fy = y - y0, fz = z - z0;
  const strideG = size;
  const strideB = size * size;
  const at = (xi: number, yi: number, zi: number, ch: number) =>
    table[(zi * strideB + yi * strideG + xi) * 3 + ch];

  const out: [number, number, number] = [0, 0, 0];
  for (let ch = 0; ch < 3; ch++) {
    const c00 = at(x0, y0, z0, ch) * (1 - fx) + at(x1, y0, z0, ch) * fx;
    const c10 = at(x0, y1, z0, ch) * (1 - fx) + at(x1, y1, z0, ch) * fx;
    const c01 = at(x0, y0, z1, ch) * (1 - fx) + at(x1, y0, z1, ch) * fx;
    const c11 = at(x0, y1, z1, ch) * (1 - fx) + at(x1, y1, z1, ch) * fx;
    const c0 = c00 * (1 - fy) + c10 * fy;
    const c1 = c01 * (1 - fy) + c11 * fy;
    out[ch] = c0 * (1 - fz) + c1 * fz;
  }
  return out;
}

/** Identity LUT, used as a sanity reference and by the smoke tests. */
export function identityLut(size = 2): Lut3D {
  const table = new Float32Array(size * size * size * 3);
  const s = size - 1;
  let i = 0;
  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        table[i++] = r / s;
        table[i++] = g / s;
        table[i++] = b / s;
      }
    }
  }
  return { size, table, domainMin: [0, 0, 0], domainMax: [1, 1, 1], name: 'Identity' };
}

/**
 * Apply a LUT to an ImageData buffer in place, mixed with the original by
 * `strength` (0 = untouched, 1 = full look).
 */
export function applyLutToImageData(img: ImageData, lut: Lut3D, strength = 1): void {
  const k = Math.min(1, Math.max(0, strength));
  if (k <= 0) return;
  const data = img.data;
  const { size, table, domainMin, domainMax } = lut;
  const span: [number, number, number] = [
    domainMax[0] - domainMin[0],
    domainMax[1] - domainMin[1],
    domainMax[2] - domainMin[2],
  ];
  const u: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) {
    u[0] = (data[i] / 255 - domainMin[0]) / span[0];
    u[1] = (data[i + 1] / 255 - domainMin[1]) / span[1];
    u[2] = (data[i + 2] / 255 - domainMin[2]) / span[2];
    const [r, g, b] = trilinear(u, size, table);
    if (k >= 1) {
      data[i] = r * 255;
      data[i + 1] = g * 255;
      data[i + 2] = b * 255;
    } else {
      data[i] = data[i] + (r * 255 - data[i]) * k;
      data[i + 1] = data[i + 1] + (g * 255 - data[i + 1]) * k;
      data[i + 2] = data[i + 2] + (b * 255 - data[i + 2]) * k;
    }
  }
}
