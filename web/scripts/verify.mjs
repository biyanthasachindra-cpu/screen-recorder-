// FrameCast Studio Web — preview verification harness (no browser required).
// Starts `vite preview` on a scratch port, then asserts the built app, all
// self-contained assets and the offline segmentation model are served correctly.
// Exits non-zero on any failure. Safe to run in CI.
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const PORT = 4178;
const BASE = `http://127.0.0.1:${PORT}`;
const checks = [
  { path: '/', expectStatus: 200, expectIncludes: '<title>' },
  { path: '/icon.svg', expectStatus: 200, expectIncludes: '<svg' },
  { path: '/mediapipe/selfie_segmentation/selfie_segmentation.tflite', expectStatus: 200, minBytes: 200_000 },
  { path: '/mediapipe/selfie_segmentation/selfie_segmentation_solution_simd_wasm_bin.wasm', expectStatus: 200, minBytes: 5_000_000 },
  { path: '/mediapipe/selfie_segmentation/selfie_segmentation_solution_wasm_bin.wasm', expectStatus: 200, minBytes: 5_000_000 },
  { path: '/mediapipe/selfie_segmentation/selfie_segmentation.binarypb', expectStatus: 200 },
];

const child = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
  cwd: process.cwd(),
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
child.stdout.on('data', (d) => (log += d));
child.stderr.on('data', (d) => (log += d));

const fail = (msg) => {
  console.error(`VERIFY FAIL: ${msg}\n--- vite preview log ---\n${log.slice(-2000)}`);
  child.kill('SIGTERM');
  process.exit(1);
};

try {
  // Wait for the server to accept connections (up to 45s)
  let up = false;
  for (let i = 0; i < 90 && !up; i++) {
    await delay(500);
    try {
      const res = await fetch(`${BASE}/`, { method: 'HEAD' });
      if (res.ok) up = true;
    } catch {
      /* not yet */
    }
  }
  if (!up) fail('preview server did not start within 45s');

  const results = [];
  for (const check of checks) {
    const res = await fetch(`${BASE}${check.path}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const body = buf.toString('utf8');
    let ok = res.status === check.expectStatus;
    if (check.expectIncludes && !body.includes(check.expectIncludes)) ok = false;
    if (check.minBytes && buf.length < check.minBytes) ok = false;
    results.push({ path: check.path, ok, status: res.status, bytes: buf.length });
  }

  // Discover + probe the built JS bundle
  const html = await (await fetch(`${BASE}/`)).text();
  const src = [...html.matchAll(/src="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]);
  for (const asset of src) {
    const res = await fetch(`${BASE}${asset}`);
    results.push({ path: asset, ok: res.status === 200, status: res.status, bytes: Number(res.headers.get('content-length') ?? 0) });
  }

  let failed = 0;
  for (const r of results) {
    console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.status} ${String(r.bytes).padStart(9)}B  ${r.path}`);
    if (!r.ok) failed++;
  }
  child.kill('SIGTERM');
  if (failed) fail(`${failed} check(s) failed`);
  console.log(`\nVERIFY OK — built app and bundled segmentation model served correctly (${results.length} checks)`);
  process.exit(0);
} catch (e) {
  fail(e?.stack ?? String(e));
}
