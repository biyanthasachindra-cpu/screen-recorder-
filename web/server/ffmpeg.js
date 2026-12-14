// ffmpeg discovery and execution.
//
// We deliberately do NOT assume a system ffmpeg. The basic-ffmpeg package ships
// static binaries for linux/osx/win, which makes the upscale feature work on a
// machine with nothing installed. If neither is present, detection fails and the
// capability is reported as unavailable — we never silently fall back to a
// no-op "upscale" that just re-encodes at the original size.

import { spawn } from 'node:child_process';
import { access, chmod, constants } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/** @type {{ available: boolean, path: string | null, version: string | null, reason: string | null } | null} */
let cached = null;

function binaryName() {
  if (process.platform === 'win32') return 'ffmpeg-win.exe';
  if (process.platform === 'darwin') return 'ffmpeg-osx';
  return 'ffmpeg-linux';
}

async function candidatePaths() {
  const out = [];
  // 1. Our own bundled copy. We resolve the package directory ourselves rather
  //    than using its index.js: that file builds Windows-style paths with a
  //    literal backslash on every platform, so requiring it on Linux yields
  //    "node_modules\\basic-ffmpeg\\ffmpeg-linux", which does not exist.
  try {
    const entry = require.resolve('basic-ffmpeg');
    out.push(path.join(path.dirname(entry), binaryName()));
  } catch {
    /* package not installed */
  }
  // 2. An explicit override, useful for CI.
  if (process.env.FFMPEG_PATH) out.push(process.env.FFMPEG_PATH);
  // 3. Whatever is on PATH.
  out.push('ffmpeg');
  return out;
}

/**
 * npm does not always preserve the executable bit on package files, and a
 * non-executable binary is indistinguishable from a missing one at spawn time.
 * Add the bit for the user's own copy before giving up on it.
 */
async function ensureExecutable(p) {
  try {
    await access(p, constants.X_OK);
    return true;
  } catch {
    try {
      await chmod(p, 0o755);
      await access(p, constants.X_OK);
      return true;
    } catch {
      return false;
    }
  }
}

export function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { ...opts, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const onData = (stream) => (chunk) => {
      const text = chunk.toString();
      if (stream === 'out') stdout += text;
      else stderr += text;
      // Keep memory bounded on chatty encodes.
      if (stdout.length > 200_000) stdout = stdout.slice(-100_000);
      if (stderr.length > 200_000) stderr = stderr.slice(-100_000);
    };
    child.stdout.on('data', onData('out'));
    child.stderr.on('data', onData('err'));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve({ stdout, stderr });
      else reject(Object.assign(new Error(`${path.basename(cmd)} exited ${code}`), { code, stdout, stderr }));
    });
    if (opts.onStderr) {
      child.stderr.on('data', (c) => opts.onStderr(c.toString()));
    }
    if (opts.onStdout) {
      child.stdout.on('data', (c) => opts.onStdout(c.toString()));
    }
    if (opts.onChild) opts.onChild(child);
  });
}

export async function detectFfmpeg() {
  if (cached) return cached;
  let reason = 'not installed';
  for (const candidate of await candidatePaths()) {
    try {
      if (candidate !== 'ffmpeg') {
        const usable = await ensureExecutable(candidate);
        if (!usable) {
          reason = `${candidate} is not executable`;
          continue;
        }
      }
      const { stdout } = await run(candidate, ['-hide_banner', '-version']);
      const version = /ffmpeg version (\S+)/.exec(stdout)?.[1] ?? 'unknown';
      cached = { available: true, path: candidate, version, reason: null };
      return cached;
    } catch (err) {
      reason = err?.message ?? 'not found';
    }
  }
  cached = {
    available: false,
    path: null,
    version: null,
    reason: `No ffmpeg binary found (${reason}). Install basic-ffmpeg or set FFMPEG_PATH.`,
  };
  return cached;
}

/** Probe a media file for duration and stream info. */
export async function probe(file) {
  const ff = await detectFfmpeg();
  if (!ff.available) throw new Error(ff.reason);
  // ffmpeg alone can report duration; we avoid requiring a separate ffprobe.
  const { stderr } = await run(ff.path, ['-hide_banner', '-i', file]).catch((err) => ({ stderr: err.stderr ?? '' }));
  const duration = Number(/Duration: (\d+):(\d+):(\d+\.\d+)/.exec(stderr)?.slice(1).reduce((acc, v) => acc * 60 + Number(v), 0) ?? NaN);
  const video = /Stream #\d+:\d+.*?: Video: (\w+).*?, (\d+)x(\d+)/.exec(stderr);
  const audio = /Stream #\d+:\d+.*?: Audio: (\w+)/.exec(stderr);
  return {
    duration: Number.isFinite(duration) ? duration : null,
    video: video ? { codec: video[1], width: Number(video[2]), height: Number(video[3]) } : null,
    audio: audio ? { codec: audio[1] } : null,
  };
}

/**
 * Parse `-progress pipe:1` output into a 0..1 fraction.
 * ffmpeg emits `out_time_ms=` lines; we convert against the known duration.
 */
export function progressParser(totalSeconds, onFraction) {
  let buffer = '';
  return (chunk) => {
    buffer += chunk;
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const m = /^out_time_ms=(\d+)/.exec(line.trim());
      if (m && totalSeconds > 0) {
        onFraction(Math.min(0.99, Number(m[1]) / 1e6 / totalSeconds));
      }
    }
  };
}
