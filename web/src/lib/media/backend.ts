// Client for the local media backend (web/server).
//
// The backend runs beside the dev server and is reached through Vite's /media
// proxy, so every call here is same-origin and relative. Nothing in this file
// talks to a cloud service.
//
// Important behaviour: when the backend is not running the whole feature must
// degrade cleanly. `probeBackend()` never throws — it resolves to a state the UI
// can render, so a missing server becomes an explanatory panel rather than an
// unhandled rejection.

export interface Capability {
  available: boolean;
  reason?: string | null;
}

export interface Capabilities {
  ffmpeg: { available: boolean; version: string | null; path: string | null; reason: string | null };
  tts: { available: boolean; engine: string | null; voices: { id: string; label: string; lang: string }[]; reason: string | null };
  upscale: { available: boolean; mode: string; note: string };
  neuralUpscale: Capability;
  colorize: Capability;
  avatar: Capability;
  models: {
    id: string;
    label: string;
    task: string;
    bytes: number;
    license: string;
    present: boolean;
    sourceUrl: string;
    note: string;
  }[];
  modelsReady: boolean;
}

export type BackendState =
  | { status: 'checking' }
  | { status: 'offline'; reason: string }
  | { status: 'online'; capabilities: Capabilities };

export interface JobSummary {
  id: string;
  kind: string;
  state: 'queued' | 'running' | 'done' | 'error';
  progress: number;
  message: string | null;
  outputName: string | null;
  mime: string | null;
  downloadUrl: string | null;
  logs: string[];
}

const BASE = '/media';
const PROBE_TIMEOUT_MS = 4000;

async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = PROBE_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Ask the backend what it can do. Never rejects: a stopped server is a state,
 * not an exception.
 */
export async function probeBackend(): Promise<BackendState> {
  return probeBackendAgainst(BASE);
}

/** Same probe against an arbitrary base — used by the smoke tests. */
export async function probeBackendAgainst(base: string): Promise<BackendState> {
  try {
    const res = await fetchWithTimeout(`${base}/api/capabilities`);
    if (!res.ok) {
      return { status: 'offline', reason: `Backend replied ${res.status}` };
    }
    const capabilities = (await res.json()) as Capabilities;
    return { status: 'online', capabilities };
  } catch (err) {
    const aborted = err instanceof DOMException && err.name === 'AbortError';
    return {
      status: 'offline',
      reason: aborted
        ? 'The media backend did not respond in time.'
        : 'The media backend is not running. Start it with `npm run media`.',
    };
  }
}

/** Submit a job as multipart form data. Returns the initial job, which then polls. */
export async function submitJob(kind: string, fields: Record<string, string | number>, file?: File): Promise<JobSummary> {
  const form = new FormData();
  form.append('kind', kind);
  for (const [k, v] of Object.entries(fields)) form.append(k, String(v));
  if (file) form.append('input', file, file.name);

  const res = await fetch(`${BASE}/api/jobs`, { method: 'POST', body: form });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(detail.error ?? `Upload failed (${res.status})`);
  }
  return (await res.json()) as JobSummary;
}

/**
 * Submit a job with several file parts (field names f0..fN). Used by the
 * cross-file merge, which uploads one source per timeline segment.
 */
export async function submitJobMulti(
  kind: string,
  fields: Record<string, string | number>,
  files: File[],
): Promise<JobSummary> {
  const form = new FormData();
  form.append('kind', kind);
  for (const [k, v] of Object.entries(fields)) form.append(k, String(v));
  files.forEach((f, i) => form.append(`f${i}`, f, f.name));

  const res = await fetch(`${BASE}/api/jobs`, { method: 'POST', body: form });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(detail.error ?? `Upload failed (${res.status})`);
  }
  return (await res.json()) as JobSummary;
}

/** Public URL for a finished job's output (same-origin through /media). */
export function jobOutputUrl(id: string): string {
  return `${BASE}/api/jobs/${id}/output`;
}

export async function getJob(id: string): Promise<JobSummary> {
  const res = await fetch(`${BASE}/api/jobs/${id}`);
  if (!res.ok) throw new Error(`Job lookup failed (${res.status})`);
  return (await res.json()) as JobSummary;
}

/**
 * Poll a job until it finishes or the caller aborts.
 * Resolves with the terminal JobSummary (state 'done' or 'error').
 */
export async function waitForJob(
  id: string,
  onProgress?: (job: JobSummary) => void,
  signal?: AbortSignal,
): Promise<JobSummary> {
  const startedAt = Date.now();
  let delay = 300;
  for (;;) {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    const job = await getJob(id);
    onProgress?.(job);
    if (job.state === 'done' || job.state === 'error') return job;
    // A stuck job must not poll forever; 20 minutes is generous for a transcode.
    if (Date.now() - startedAt > 20 * 60 * 1000) {
      throw new Error('The job is taking unusually long and was abandoned. Check the backend log.');
    }
    await new Promise((r) => setTimeout(r, delay));
    delay = Math.min(1500, Math.round(delay * 1.35));
  }
}

/** Fetch a finished job's output as a Blob (works through the proxy). */
export async function fetchJobOutput(job: JobSummary): Promise<Blob> {
  if (!job.downloadUrl) throw new Error('That job has no output file.');
  const res = await fetch(`${BASE}${job.downloadUrl}`);
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  return res.blob();
}

export function formatBytes(n: number): string {
  if (n > 1e9) return `${(n / 1e9).toFixed(1)} GB`;
  if (n > 1e6) return `${(n / 1e6).toFixed(0)} MB`;
  return `${Math.round(n / 1e3)} KB`;
}
