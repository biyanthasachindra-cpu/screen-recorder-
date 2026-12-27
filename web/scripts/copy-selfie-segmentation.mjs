// Copies the MediaPipe SelfieSegmentation legacy runtime + model into
// public/mediapipe/selfie_segmentation/ so person segmentation works fully offline.
// Assets: Apache-2.0, from the @mediapipe/selfie_segmentation npm package.
// Re-run after upgrading that package.
import { cpSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const srcDir = join(here, '..', 'node_modules', '@mediapipe', 'selfie_segmentation');
const dest = join(here, '..', 'public', 'mediapipe', 'selfie_segmentation');
const files = [
  'selfie_segmentation.binarypb',
  'selfie_segmentation.tflite',
  'selfie_segmentation_solution_simd_wasm_bin.js',
  'selfie_segmentation_solution_simd_wasm_bin.wasm',
  'selfie_segmentation_solution_simd_wasm_bin.data',
  'selfie_segmentation_solution_wasm_bin.js',
  'selfie_segmentation_solution_wasm_bin.wasm',
  'selfie_segmentation_solution_wasm_bin.data',
];

if (!existsSync(srcDir)) {
  console.error(`package not found at ${srcDir} — run npm install first.`);
  process.exit(1);
}
mkdirSync(dest, { recursive: true });
for (const f of files) {
  const src = join(srcDir, f);
  if (existsSync(src)) {
    copyFileSync(src, join(dest, f));
    console.log('copied', f);
  } else {
    console.log('skip (absent)', f);
  }
}
