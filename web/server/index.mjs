// Local media backend for FrameCast Studio.
//
// Why this exists: some Capify/VlogNow features cannot run in a browser tab —
// video upscaling needs a real encoder, text-to-speech needs a speech engine,
// and model downloads need somewhere to live. This service provides those, and
// reports honestly on what it can and cannot do on this machine.
//
// Design rules:
//  - Never fake an output. If a capability's engine or weights are missing, the
//    capability reports `available: false` and the job fails with a clear reason
//    rather than returning a plausible-looking file that is not what it claims.
//  - Long work runs as a job. Upload, poll, download. A 20-minute transcode must
//    not hold an HTTP connection open.
//  - Everything stays local: no outbound calls, no telemetry, no cloud keys.

import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const PORT = Number(process.env.MEDIA_PORT ?? 5174);
const DATA_DIR = process.env.MEDIA_DATA_DIR ?? path.join(process.cwd(), '.media-data');
const JOB_DIR = path.join(DATA_DIR, 'jobs');
const MODEL_DIR = path.join(DATA_DIR, 'models');

const MAX_UPLOAD_BYTES = 512 * 1024 * 1024; // 512 MB per input
const JOB_TTL_MS = 1000 * 60 * 60 * 6; // results are cleaned up after 6 h

/** @type {Map<string, Job>} */
const jobs = new Map();

/**
 * @typedef {object} Job
 * @property {string} id
 * @property {string} kind
 * @property {'queued'|'running'|'done'|'error'} state
 * @property {number} progress 0..1
 * @property {string | null} message
 * @property {string | null} output   absolute path of the produced file
 * @property {string | null} outputName suggested download filename
 * @property {string | null} mime
 * @property {number} createdAt
 * @property {string[]} logs
 */

function log(job, line) {
  const trimmed = String(line).trim();
  if (!trimmed) return;
  job.logs.push(trimmed.slice(0, 400));
  if (job.logs.length > 60) job.logs.splice(0, job.logs.length - 60);
}

function newJob(kind) {
  /** @type {Job} */
  const job = {
    id: randomUUID(),
    kind,
    state: 'queued',
    progress: 0,
    message: null,
    output: null,
    outputName: null,
    mime: null,
    createdAt: Date.now(),
    logs: [],
  };
  jobs.set(job.id, job);
  return job;
}

function publicJob(job) {
  return {
    id: job.id,
    kind: job.kind,
    state: job.state,
    progress: job.progress,
    message: job.message,
    outputName: job.outputName,
    mime: job.mime,
    // Only expose the download route, never a filesystem path.
    downloadUrl: job.state === 'done' ? `/api/jobs/${job.id}/output` : null,
    logs: job.logs.slice(-12),
  };
}

// ---------------------------------------------------------------------------
// Capability detection. Everything here is measured, never assumed.
// ---------------------------------------------------------------------------

async function detectCapabilities() {
  const { detectFfmpeg } = await import('./ffmpeg.js');
  const { detectTts } = await import('./tts.js');
  const { MODEL_CATALOG } = await import('./models.js');

  const ffmpeg = await detectFfmpeg();
  const tts = await detectTts();

  const models = [];
  for (const spec of MODEL_CATALOG) {
    const present = await fileExists(path.join(MODEL_DIR, spec.filename));
    models.push({
      id: spec.id,
      label: spec.label,
      task: spec.task,
      bytes: spec.bytes,
      license: spec.license,
      present,
      // Where the weights must come from, and whether we could fetch them.
      sourceUrl: spec.sourceUrl,
      note: spec.note,
    });
  }

  const anyModel = models.some((m) => m.present);

  return {
    ffmpeg: {
      available: ffmpeg.available,
      version: ffmpeg.version,
      path: ffmpeg.available ? 'bundled' : null,
      reason: ffmpeg.reason ?? null,
    },
    tts: {
      available: tts.available,
      engine: tts.engine,
      voices: tts.voices,
      reason: tts.reason ?? null,
    },
    // Neural tasks need BOTH a runtime and downloaded weights. Be precise about
    // which one is missing so the UI can say something useful.
    upscale: {
      available: ffmpeg.available,
      mode: ffmpeg.available ? 'ffmpeg-signal' : 'unavailable',
      note: ffmpeg.available
        ? 'Real encode: denoise + lanczos resample + contrast-adaptive sharpen.'
        : 'ffmpeg not found.',
    },
    neuralUpscale: {
      available: eachModelReady(models, 'superres'),
      reason: eachModelReady(models, 'superres')
        ? null
        : 'Needs super-resolution weights; model hosts are unreachable from this machine.',
    },
    colorize: {
      available: eachModelReady(models, 'colorize'),
      reason: eachModelReady(models, 'colorize') ? null : 'Needs a colorization model and weights.',
    },
    avatar: {
      available: false,
      reason: 'Talking-head synthesis needs a face model and weights.',
    },
    models,
    modelsReady: anyModel,
  };
}

function eachModelReady(models, task) {
  const forTask = models.filter((m) => m.task === task);
  return forTask.length > 0 && forTask.every((m) => m.present);
}

async function fileExists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// HTTP plumbing
// ---------------------------------------------------------------------------

function sendJson(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(text),
    'cache-control': 'no-store',
  });
  res.end(text);
}

async function readBody(req, limit = MAX_UPLOAD_BYTES) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > limit) {
      const err = new Error(`Upload exceeds the ${Math.round(limit / 1e6)} MB limit`);
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** Read a multipart/form-data body into fields + files without dependencies. */
function parseMultipart(buffer, contentType) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType ?? '');
  if (!m) throw Object.assign(new Error('Expected multipart/form-data'), { statusCode: 400 });
  const boundary = Buffer.from(`--${m[1] ?? m[2]}`);
  const fields = {};
  const files = [];

  let index = buffer.indexOf(boundary);
  while (index !== -1) {
    const start = index + boundary.length + 2; // skip CRLF
    const next = buffer.indexOf(boundary, start);
    if (next === -1) break;
    const part = buffer.subarray(start, next - 2); // drop trailing CRLF
    const headerEnd = part.indexOf('\r\n\r\n');
    if (headerEnd !== -1) {
      const rawHeaders = part.subarray(0, headerEnd).toString('utf8');
      const body = part.subarray(headerEnd + 4);
      const nameMatch = /name="([^"]*)"/i.exec(rawHeaders);
      const fileMatch = /filename="([^"]*)"/i.exec(rawHeaders);
      const typeMatch = /content-type:\s*([^\r\n]+)/i.exec(rawHeaders);
      const name = nameMatch?.[1] ?? '';
      if (fileMatch) {
        if (fileMatch[1]) {
          files.push({
            field: name,
            filename: fileMatch[1],
            mime: typeMatch?.[1]?.trim() ?? 'application/octet-stream',
            data: body,
          });
        }
      } else {
        fields[name] = body.toString('utf8');
      }
    }
    index = next;
  }
  return { fields, files };
}

// ---------------------------------------------------------------------------
// Route handlers
// ---------------------------------------------------------------------------

async function handle(req, res, url) {
  const { pathname } = url;

  // Permissive-but-local CORS. The preview origin is served from a different
  // host than the sandbox, so the browser sends cross-origin requests here.
  res.setHeader('access-control-allow-origin', req.headers.origin ?? '*');
  res.setHeader('access-control-allow-methods', 'GET,POST,OPTIONS');
  res.setHeader('access-control-allow-headers', 'content-type');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (pathname === '/api/health') {
    sendJson(res, 200, { ok: true, uptime: process.uptime(), dataDir: DATA_DIR });
    return;
  }

  if (pathname === '/api/capabilities') {
    sendJson(res, 200, await detectCapabilities());
    return;
  }

  // ---- Jobs -------------------------------------------------------------
  if (pathname === '/api/jobs' && req.method === 'POST') {
    const raw = await readBody(req);
    const { fields, files } = parseMultipart(raw, req.headers['content-type']);
    const kind = fields.kind;
    const handler = JOB_HANDLERS[kind];
    if (!handler) {
      sendJson(res, 400, { error: `Unknown job kind "${kind}"` });
      return;
    }
    const job = newJob(kind);
    const dir = path.join(JOB_DIR, job.id);
    await mkdir(dir, { recursive: true });
    const jobPromise = handler({ job, dir, fields, files, log });
    // Fire and forget: the client polls. Attach a catch so a rejection can't
    // become an unhandled rejection that takes the process down.
    jobPromise.catch(() => {});
    sendJson(res, 202, publicJob(job));
    return;
  }

  const jobMatch = /^\/api\/jobs\/([0-9a-f-]{36})(?:\/(output))?$/.exec(pathname);
  if (jobMatch) {
    const job = jobs.get(jobMatch[1]);
    if (!job) {
      sendJson(res, 404, { error: 'Job not found (it may have expired)' });
      return;
    }
    if (jobMatch[2] === 'output') {
      if (job.state !== 'done' || !job.output) {
        sendJson(res, 409, { error: `Job is ${job.state}, no output yet` });
        return;
      }
      const size = (await stat(job.output)).size;
      res.writeHead(200, {
        'content-type': job.mime ?? 'application/octet-stream',
        'content-length': size,
        'content-disposition': `attachment; filename="${(job.outputName ?? 'output').replace(/"/g, '')}"`,
        'cache-control': 'no-store',
      });
      createReadStream(job.output).pipe(res);
      return;
    }
    sendJson(res, 200, publicJob(job));
    return;
  }

  if (pathname === '/api/jobs' && req.method === 'GET') {
    sendJson(res, 200, { jobs: [...jobs.values()].map(publicJob) });
    return;
  }

  sendJson(res, 404, { error: `No route for ${req.method} ${pathname}` });
}

/** @type {Record<string, (ctx: any) => Promise<void>>} */
const JOB_HANDLERS = {
  ...(await import('./jobs/upscale.js')).handlers,
  ...(await import('./jobs/tts.js')).handlers,
  ...(await import('./jobs/merge.js')).handlers,
};

// ---------------------------------------------------------------------------
// Startup
// ---------------------------------------------------------------------------

await mkdir(JOB_DIR, { recursive: true });
await mkdir(MODEL_DIR, { recursive: true });

// Sweep expired job directories so a long session doesn't fill the disk.
async function sweep() {
  for (const [id, job] of jobs) {
    if (Date.now() - job.createdAt > JOB_TTL_MS) {
      jobs.delete(id);
      await rm(path.join(JOB_DIR, id), { recursive: true, force: true });
    }
  }
}
setInterval(sweep, 1000 * 60 * 10).unref();

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  handle(req, res, url).catch((err) => {
    const status = err?.statusCode ?? 500;
    if (status >= 500) console.error('[media]', err);
    if (!res.headersSent) sendJson(res, status, { error: err?.message ?? 'Internal error' });
    else res.end();
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[media] listening on 0.0.0.0:${PORT}`);
  console.log(`[media] data dir: ${DATA_DIR}`);
});

// Acknowledge SIGTERM so the process tool can stop us cleanly.
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    console.log(`[media] ${sig} received, closing`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}

export { tmpdir, writeFile, readFile, rm };
