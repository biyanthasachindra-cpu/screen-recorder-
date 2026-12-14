// Injects the real build file list into dist/sw.js.
//
// A hand-maintained precache list drifts the moment a font or chunk is added,
// and a drifted list means the app half-works offline — the worst outcome,
// because it looks fine until the network is gone. Instead we read what was
// actually built and write that list into the worker.
//
// Large model files (the MediaPipe wasm/tflite) are deliberately left to
// runtime caching: precaching ~11 MB on install would make the first visit
// slow for everyone, and those assets are only needed once the user asks for
// segmentation. They are cached the first time they are used, which still
// satisfies "works offline after one use".

import { readdir, readFile, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';

const DIST = path.resolve('dist');
const SW = path.join(DIST, 'sw.js');

// Above this, cache on first use instead of at install.
const PRECACHE_LIMIT_BYTES = 3 * 1024 * 1024;

async function walk(dir, base = '') {
  const out = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const rel = path.posix.join(base, entry.name);
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await walk(abs, rel)));
    } else {
      const size = (await stat(abs)).size;
      out.push({ path: `/${rel}`, size });
    }
  }
  return out;
}

const files = await walk(DIST);
const precache = files
  .filter((f) => !f.path.endsWith('/sw.js') && f.size > 0 && f.size <= PRECACHE_LIMIT_BYTES)
  .map((f) => f.path)
  // index.html is stored under its own key by the navigation handler.
  .filter((p) => p !== '/index.html');

// / is the entry the navigation handler relies on.
if (!precache.includes('/')) precache.unshift('/');

let worker;
try {
  worker = await readFile(SW, 'utf8');
} catch {
  console.error('[sw-manifest] dist/sw.js not found — run `vite build` first');
  process.exit(1);
}

// Match the declaration whatever it currently holds (CORE, a previous list, or
// nothing). Matching only `[...]` silently skipped the very first build, where
// the value is the CORE identifier -- and the script then reported a file count
// that was never written. Verify the replacement happened instead of trusting it.
const marker = /^const PRECACHE_LIST = .*;$/m;
const injected = `const PRECACHE_LIST = ${JSON.stringify(precache)};`;
if (!marker.test(worker)) {
  console.error('[sw-manifest] could not find the PRECACHE_LIST declaration in dist/sw.js');
  process.exit(1);
}
worker = worker.replace(marker, injected);
if (!worker.includes(injected)) {
  console.error('[sw-manifest] injection did not take effect');
  process.exit(1);
}
await writeFile(SW, worker);

const bytes = files.filter((f) => precache.includes(f.path)).reduce((n, f) => n + f.size, 0);
console.log(`[sw-manifest] precache ${precache.length} files (${(bytes / 1e6).toFixed(1)} MB)`);
