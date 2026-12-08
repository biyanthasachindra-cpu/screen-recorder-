// Non-interactive check that the media backend really works.
//
// Run with the backend up: `npm run media` in one terminal, then
// `npm run media:check`. Exits non-zero if a capability it claims is broken.
//
// This deliberately performs real work (synthesise speech, transcode a clip)
// rather than just hitting /health. A capability that reports available but
// fails when used is worse than one that reports unavailable.

import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.MEDIA_URL ?? 'http://127.0.0.1:5174';
const here = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE_VIDEO = path.resolve(here, '../../website/static/video/webcam.mp4');

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

async function submit(fields, file) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, String(v));
  if (file) {
    const { readFile: rf } = await import('node:fs/promises');
    const buf = await rf(file);
    form.append('input', new Blob([buf], { type: 'video/mp4' }), path.basename(file));
  }
  const res = await fetch(`${BASE}/api/jobs`, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`submit ${res.status}: ${await res.text()}`);
  return res.json();
}

async function wait(id) {
  for (let i = 0; i < 180; i++) {
    const res = await fetch(`${BASE}/api/jobs/${id}`);
    const job = await res.json();
    if (job.state === 'done' || job.state === 'error') return job;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('job did not finish in 90s');
}

try {
  const capsRes = await fetch(`${BASE}/api/capabilities`);
  check('backend reachable', capsRes.ok);
  const caps = await capsRes.json();

  check('ffmpeg detected', caps.ffmpeg.available, caps.ffmpeg.version ?? caps.ffmpeg.reason ?? '');
  check('tts detected', caps.tts.available, caps.tts.engine ?? caps.tts.reason ?? '');
  check('capabilities are internally consistent', caps.upscale.available === caps.ffmpeg.available);

  if (caps.tts.available) {
    const job = await submit({ kind: 'tts', text: 'Backend check.', voice: 'en-us' });
    const done = await wait(job.id);
    check('tts job completes', done.state === 'done', done.message ?? '');
    if (done.state === 'done') {
      const wav = Buffer.from(await (await fetch(`${BASE}${done.downloadUrl}`)).arrayBuffer());
      const isRiff = wav.subarray(0, 4).toString() === 'RIFF';
      const seconds = wav.length > 44 ? (wav.length - 44) / 44100 : 0;
      check('tts output is a real WAV', isRiff && wav.length > 1000, `${wav.length} bytes, ~${seconds.toFixed(2)}s`);
    }
  }

  if (caps.upscale.available) {
    const exists = await stat(SAMPLE_VIDEO).then(() => true).catch(() => false);
    if (!exists) {
      check('sample video available', false, SAMPLE_VIDEO);
    } else {
      const job = await submit({ kind: 'upscale', scale: 2, strength: 0.6 }, SAMPLE_VIDEO);
      const done = await wait(job.id);
      check('upscale job completes', done.state === 'done', done.message ?? '');
      if (done.state === 'done') {
        const out = await fetch(`${BASE}${done.downloadUrl}`);
        const bytes = Buffer.from(await out.arrayBuffer());
        // MP4 boxes start with a 4-byte size then 'ftyp'.
        const isMp4 = bytes.subarray(4, 8).toString() === 'ftyp';
        check('upscale output is a real MP4', isMp4 && bytes.length > 50_000, `${(bytes.length / 1e6).toFixed(1)} MB`);
        check('upscale genuinely enlarged the picture', /1280x720/.test(done.message ?? ''), done.message ?? '');
      }
    }
  }

  // A capability that claims unavailable must refuse the job, not silently pass.
  check('neural upscale honestly unavailable', caps.neuralUpscale.available === false, caps.neuralUpscale.reason ?? '');
} catch (err) {
  console.log(`FAIL  backend check crashed — ${err.message}`);
  failures++;
}

console.log(failures === 0 ? '\nBACKEND OK' : `\n${failures} BACKEND FAILURES`);
process.exit(failures === 0 ? 0 : 1);
