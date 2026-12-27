// Person segmentation for auto background blur / text-behind-person / green-screen export.
// Primary path: MediaPipe Tasks-Vision SelfieSegmenter (remote float16 model, or a
// user-supplied URL via localStorage['framecast.segmenterModelUrl']).
// Offline fallback: the bundled legacy SelfieSegmentation engine in ./legacySegmenter.ts
// (runtime wasm + model committed at /mediapipe/selfie_segmentation/) — no network needed.
// Force a backend with localStorage['framecast.segmenterBackend'] = 'tasks' | 'legacy'.

export interface PersonMask {
  data: Uint8Array; // 1 = person, 0 = background, length = width*height
  width: number;
  height: number;
}

const DEFAULT_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite';

// MediaPipe Tasks-Vision wasm files are served from the pinned npm package on
// jsDelivr by default (keeps this repository free of 30 MB of vendored binaries).
// For fully-offline use, run `npm run copy:mediapipe` once — it copies the wasm
// files from node_modules into public/mediapipe/wasm and the app prefers them.
const TASKS_VISION_VERSION = '0.10.35';
const CDN_WASM_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TASKS_VISION_VERSION}/wasm`;

let segmenterInstance: any | null = null;
let initError: string | null = null;

export function segmenterFailureReason(): string | null {
  return initError;
}

export async function ensureSegmenter(): Promise<any | null> {
  if (segmenterInstance) return segmenterInstance;
  try {
    const { FilesetResolver, ImageSegmenter } = await import('@mediapipe/tasks-vision');
    const customWasm =
      typeof localStorage !== 'undefined' ? localStorage.getItem('framecast.segmenterWasmBase') : null;
    let wasmBase = customWasm || CDN_WASM_BASE;
    if (typeof window !== 'undefined') {
      // Prefer the local vendored copy when it exists (npm run copy:mediapipe)
      try {
        const probe = await fetch('/mediapipe/wasm/vision_wasm_internal.wasm', { method: 'HEAD' });
        if (probe.ok) wasmBase = '/mediapipe/wasm';
      } catch {
        /* offline or missing — CDN fallback */
      }
    }
    const vision = await FilesetResolver.forVisionTasks(wasmBase);
    // NOTE: the CDN model ships ModelMetadata (incl. NormalizationOptions); the
    // copy vendored for the legacy engine does not, and Tasks-Vision refuses a
    // metadata-less float32 model, so this must stay a full model, not that one.
    const modelAssetPath =
      (typeof localStorage !== 'undefined' && localStorage.getItem('framecast.segmenterModelUrl')) ||
      DEFAULT_MODEL_URL;
    // GPU is fastest, but headless / software-rendered browsers often have no
    // WebGL context at all. Fall back to the CPU delegate instead of giving up.
    const build = (delegate: 'GPU' | 'CPU') =>
      ImageSegmenter.createFromOptions(vision, {
        baseOptions: { modelAssetPath, delegate },
        outputCategoryMask: true,
        outputConfidenceMasks: false,
        runningMode: 'VIDEO',
      });
    let gpuError: unknown = null;
    try {
      segmenterInstance = await build('GPU');
    } catch (e) {
      gpuError = e;
      segmenterInstance = null;
    }
    if (!segmenterInstance) {
      console.warn('[segmenter] GPU delegate failed, retrying on CPU:', gpuError);
      segmenterInstance = await build('CPU');
    }
    initError = null;
    return segmenterInstance;
  } catch (e: any) {
    initError = e?.message ?? String(e);
    console.warn('[segmenter] unavailable:', initError);
    return null;
  }
}

// Test seam: lets an automated browser check drive the cutout compositing with a
// deterministic mask when no GPU is available (headless CI has no WebGL, so the
// real segmenter cannot initialise). Never set in normal use.
export function __setPersonMaskOverrideForTests(
  fn: ((source: HTMLVideoElement | HTMLCanvasElement, timestampMs: number) => Promise<PersonMask | null>) | null,
): void {
  maskOverride = fn;
}

let maskOverride:
  | ((source: HTMLVideoElement | HTMLCanvasElement, timestampMs: number) => Promise<PersonMask | null>)
  | null = null;

export async function getPersonMask(
  source: HTMLVideoElement | HTMLCanvasElement,
  timestampMs: number,
): Promise<PersonMask | null> {
  if (maskOverride) return maskOverride(source, timestampMs);
  const forced =
    typeof localStorage !== 'undefined' ? localStorage.getItem('framecast.segmenterBackend') : null;
  if (forced === 'legacy') {
    const { getLegacyPersonMask } = await import('./legacySegmenter');
    return getLegacyPersonMask(source);
  }
  const segmenter = await ensureSegmenter();
  if (!segmenter) {
    // Bundled offline engine — no network needed.
    const { getLegacyPersonMask, legacySegmenterFailureReason } = await import('./legacySegmenter');
    const mask = await getLegacyPersonMask(source);
    if (!mask) initError = `Tasks-Vision unavailable (${initError}); bundled engine also failed (${legacySegmenterFailureReason() ?? 'unknown'})`;
    return mask;
  }
  try {
    const result = segmenter.segmentForVideo(source, Math.max(0, Math.floor(timestampMs)));
    const mask = result?.categoryMask;
    if (!mask) return null;
    const width: number = mask.width;
    const height: number = mask.height;
    const raw: Uint8Array = mask.getAsUint8Array();
    // Selfie segmenter: 0 background, 1 person. Be generous with future class layouts.
    let max = 0;
    for (let i = 0; i < raw.length; i += 7) if (raw[i] > max) max = raw[i];
    const threshold = max <= 1 ? 1 : max / 2;
    const data = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) data[i] = raw[i] >= threshold ? 1 : 0;
    mask.close?.();
    result.close?.();
    return { data, width, height };
  } catch (e) {
    console.warn('[segmenter] frame failed:', e);
    return null;
  }
}

// Bilinear-ish upscale of a low-res mask to target size (nearest neighbour is fine at 256px).
export function upscaleMask(mask: PersonMask, width: number, height: number): Uint8Array {
  const out = new Uint8Array(width * height);
  const sx = mask.width / width;
  const sy = mask.height / height;
  for (let y = 0; y < height; y++) {
    const srcY = Math.floor(y * sy);
    const srcRow = srcY * mask.width;
    const dstRow = y * width;
    for (let x = 0; x < width; x++) {
      out[dstRow + x] = mask.data[srcRow + Math.floor(x * sx)];
    }
  }
  return out;
}
