// Offline person segmentation — MediaPipe legacy SelfieSegmentation solution.
// The runtime wasm + model ship inside this repository at
// /mediapipe/selfie_segmentation/ (Apache-2.0, from the @mediapipe/selfie_segmentation
// npm package), so person isolation — background blur, text-behind-person and
// green-screen export — works with zero network access.
// Used automatically when the Tasks-Vision TasksVision path is unavailable;
// force with localStorage['framecast.segmenterBackend'] = 'legacy' | 'tasks'.

import { SelfieSegmentation } from '@mediapipe/selfie_segmentation';
import type { PersonMask } from './segmenter';

const MASK_WIDTH = 256;

let instance: SelfieSegmentation | null = null;
let initPromise: Promise<boolean> | null = null;
let initFailure: string | null = null;
let latestMask: PersonMask | null = null;
let resolver: (() => void) | null = null;

export function legacySegmenterFailureReason(): string | null {
  return initFailure;
}

function readMaskFromCanvas(source: CanvasImageSource, sw: number, sh: number): PersonMask | null {
  const width = MASK_WIDTH;
  const height = Math.max(1, Math.round((width * sh) / Math.max(1, sw)));
  const scratch = document.createElement('canvas');
  scratch.width = width;
  scratch.height = height;
  const ctx = scratch.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source as CanvasImageSource, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  const out = new Uint8Array(width * height);
  for (let i = 0; i < out.length; i++) {
    // The segmentation mask canvas carries the confidence in alpha.
    out[i] = data[i * 4 + 3] > 128 ? 1 : 0;
  }
  return { data: out, width, height };
}

async function ensure(): Promise<boolean> {
  if (instance) return true;
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      const seg = new SelfieSegmentation({
        locateFile: (file: string) => `/mediapipe/selfie_segmentation/${file}`,
      });
      seg.setOptions({ modelSelection: 1, selfieMode: false }); // landscape model: full upper body
      seg.onResults((results: any) => {
        try {
          const mask = results?.segmentationMask as HTMLCanvasElement | undefined;
          if (mask && mask.width > 0 && mask.height > 0) {
            const parsed = readMaskFromCanvas(mask, mask.width, mask.height);
            if (parsed) latestMask = parsed;
          }
        } finally {
          const resolve = resolver;
          resolver = null;
          resolve?.();
        }
      });
      // initialize() triggers wasm + model download (same-origin, bundled).
      if (typeof (seg as any).initialize === 'function') {
        await (seg as any).initialize();
      }
      instance = seg;
      initFailure = null;
      return true;
    } catch (e: any) {
      initFailure = e?.message ?? String(e);
      console.warn('[legacySegmenter] unavailable:', initFailure);
      instance = null;
      return false;
    }
  })();
  return initPromise;
}

export async function getLegacyPersonMask(
  source: HTMLVideoElement | HTMLCanvasElement,
): Promise<PersonMask | null> {
  if (!(await ensure()) || !instance) return null;
  try {
    const width = (source as HTMLVideoElement).videoWidth ?? (source as HTMLCanvasElement).width ?? 256;
    const height = (source as HTMLVideoElement).videoHeight ?? (source as HTMLCanvasElement).height ?? 256;
    if (!width || !height) return null;

    const done = new Promise<void>((resolve) => {
      resolver = resolve;
    });
    await instance.send({ image: source as any });
    await Promise.race([done, new Promise<void>((resolve) => setTimeout(resolve, 3000))]);
    return latestMask;
  } catch (e: any) {
    console.warn('[legacySegmenter] frame failed:', e?.message ?? e);
    return null;
  }
}

/** Release the legacy engine (used in tests / HMR). */
export async function closeLegacySegmenter(): Promise<void> {
  try {
    await (instance as any)?.close?.();
  } catch {
    /* already closed */
  }
  instance = null;
  initPromise = null;
}
