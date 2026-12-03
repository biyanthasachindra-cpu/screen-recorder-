// Copies MediaPipe Tasks-Vision wasm/js into public/mediapipe/wasm so the
// person-segmentation features work fully offline. Re-run after upgrading @mediapipe/tasks-vision.
import { cpSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..', 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const dest = join(here, '..', 'public', 'mediapipe', 'wasm');

if (!existsSync(src)) {
  console.error(`tasks-vision wasm not found at ${src} — run npm install first.`);
  process.exit(1);
}
mkdirSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true });
console.log(`copied ${src} → ${dest}`);
