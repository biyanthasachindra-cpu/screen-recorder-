// Voice match — analyse a spoken sample and drive the formant synthesiser
// with the sample's pitch and pace.
//
// Honesty contract: this transfers MEASURABLE parameters (median fundamental
// frequency, syllable rate) from the sample to the synthesis. It does not
// copy timbre — espeak-ng is a formant synthesiser and its vocal tract is
// its own. The job message reports exactly what was measured and applied so
// the UI can say "pitch & pace matched", never "your voice, cloned".
//
// Everything here is real signal processing: autocorrelation F0 estimation
// over voiced frames, energy-envelope syllable counting, and a two-point
// calibration that maps espeak's pitch parameter onto actual Hz by
// synthesising probes and measuring the result.

import { detectFfmpeg, run } from './ffmpeg.js';

/**
 * Decode a sample file to Float32Array mono 16 kHz.
 * ffmpeg's stdout is captured as utf8 by run(), so we write to a temp raw
 * file instead — binary-safe and no Buffer edge cases.
 */
export async function decodeSamplePcm(file, workDir) {
  const ff = await detectFfmpeg();
  if (!ff.available) throw Object.assign(new Error(ff.reason), { statusCode: 503 });
  const path = await import('node:path');
  const fs = await import('node:fs/promises');
  const rawPath = path.join(workDir, 'sample.f32');
  await run(ff.path, [
    '-hide_banner', '-v', 'error', '-y',
    '-i', file,
    '-f', 'f32le', '-ac', '1', '-ar', '16000', rawPath,
  ]);
  const buf = await fs.readFile(rawPath);
  return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
}

/** Root-mean-square of a signal region. */
function rms(x, from, to) {
  let sum = 0;
  for (let i = from; i < to; i++) sum += x[i] * x[i];
  return Math.sqrt(sum / Math.max(1, to - from));
}

/**
 * Median fundamental frequency (Hz) of voiced frames via autocorrelation.
 * Returns null when the signal has no stable pitch (silence, noise, music).
 *
 * @param {Float32Array} pcm mono samples
 * @param {number} sampleRate
 * @returns {{ f0: number|null, voicedFrames: number, frames: number }}
 */
export function estimateF0(pcm, sampleRate = 16000) {
  const frame = Math.round(sampleRate * 0.04); // 40 ms
  const hop = Math.round(sampleRate * 0.02);   // 20 ms
  const minLag = Math.floor(sampleRate / 400); // 400 Hz ceiling
  const maxLag = Math.ceil(sampleRate / 60);   // 60 Hz floor
  if (pcm.length < frame || maxLag + frame > pcm.length) {
    return { f0: null, voicedFrames: 0, frames: 0 };
  }
  // Global level: frames quieter than this fraction of the loudest frame are
  // treated as silence so breaths and room tone do not vote.
  let peak = 0;
  for (let start = 0; start + frame <= pcm.length; start += hop) {
    peak = Math.max(peak, rms(pcm, start, start + frame));
  }
  const silence = peak * 0.08;
  const candidates = [];
  let frames = 0;
  for (let start = 0; start + frame <= pcm.length; start += hop) {
    const level = rms(pcm, start, start + frame);
    if (level < silence) continue;
    frames++;
    // Normalised autocorrelation over the pitch lag range.
    let best = 0;
    let bestLag = 0;
    let energy0 = 0;
    for (let i = 0; i < frame; i++) energy0 += pcm[start + i] * pcm[start + i];
    if (energy0 <= 0) continue;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let sum = 0;
      for (let i = 0; i + lag < frame; i++) sum += pcm[start + i] * pcm[start + i + lag];
      const norm = sum / energy0;
      if (norm > best) { best = norm; bestLag = lag; }
    }
    // Clarity gate: a periodic frame correlates strongly with itself at the
    // pitch lag; noise does not.
    if (best >= 0.35 && bestLag > 0) candidates.push(sampleRate / bestLag);
  }
  if (!candidates.length) return { f0: null, voicedFrames: 0, frames };
  candidates.sort((a, b) => a - b);
  const mid = candidates.length >> 1;
  const median = candidates.length % 2
    ? candidates[mid]
    : (candidates[mid - 1] + candidates[mid]) / 2;
  return { f0: Math.round(median), voicedFrames: candidates.length, frames };
}

/**
 * Speaking pace: syllable nuclei per second from the energy envelope,
 * mapped to espeak's words-per-minute parameter (≈1.5 syllables per word
 * for English; the estimate is clamped to the engine's range).
 *
 * @returns {{ wpm: number|null, syllables: number, seconds: number }}
 */
export function estimateRate(pcm, sampleRate = 16000) {
  const seconds = pcm.length / sampleRate;
  if (seconds < 0.6) return { wpm: null, syllables: 0, seconds };
  const envHop = Math.round(sampleRate * 0.01); // 10 ms envelope
  const env = [];
  for (let start = 0; start + envHop <= pcm.length; start += envHop) {
    env.push(rms(pcm, start, start + envHop));
  }
  let peak = 0;
  for (const v of env) peak = Math.max(peak, v);
  if (peak <= 0) return { wpm: null, syllables: 0, seconds };
  const threshold = peak * 0.3;
  const minGap = 12; // ≥120 ms between nuclei — a syllable cannot be closer
  let syllables = 0;
  let lastHit = -minGap;
  for (let i = 1; i < env.length - 1; i++) {
    if (env[i] < threshold) continue;
    if (env[i] >= env[i - 1] && env[i] >= env[i + 1] && i - lastHit >= minGap) {
      syllables++;
      lastHit = i;
    }
  }
  // Clamp to the engine's 80..450 wpm so a click track cannot drive it wild.
  const wpm = Math.min(450, Math.max(80, Math.round((syllables / seconds) * 60 / 1.5)));
  return { wpm, syllables, seconds: Math.round(seconds * 10) / 10 };
}

/** Median F0 of a WAV buffer (16-bit PCM, any channel count) via ffmpeg-free parse. */
export function f0OfWav(buf, sampleRateHint) {
  // Minimal RIFF walk: find the 'data' chunk, assume 16-bit PCM.
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF') return null;
  let pos = 12;
  let fmt = null;
  let data = null;
  while (pos + 8 <= buf.length) {
    const id = buf.toString('ascii', pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    if (id === 'fmt ') {
      fmt = {
        channels: buf.readUInt16LE(pos + 10),
        rate: buf.readUInt32LE(pos + 12),
        bits: buf.readUInt16LE(pos + 22),
      };
    } else if (id === 'data') {
      data = { offset: pos + 8, size };
      break;
    }
    pos += 8 + size + (size & 1);
  }
  if (!fmt || !data || fmt.bits !== 16) return null;
  const frames = Math.floor(Math.min(data.size, buf.length - data.offset) / (2 * fmt.channels));
  const pcm = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    // Mixdown: average channels — F0 survives the sum.
    let v = 0;
    for (let c = 0; c < fmt.channels; c++) {
      v += buf.readInt16LE(data.offset + (i * fmt.channels + c) * 2) / 32768;
    }
    pcm[i] = v / fmt.channels;
  }
  const rate = fmt.rate || sampleRateHint || 22050;
  return estimateF0(pcm, rate).f0;
}

const calibrationCache = new Map();

/**
 * Two-point calibration of espeak's pitch parameter (0..99) onto Hz for a
 * given voice: synthesise probes at pitch 10 and 90, measure both, then
 * linearly solve for the parameter that lands on `targetF0`.
 *
 * @param {(text: string, opts: object) => Promise<Buffer>} synthesise
 * @param {string} voice
 * @returns {Promise<{ p1: number, f1: number, p2: number, f2: number }>}
 */
export async function calibrate(synthesise, voice) {
  const cached = calibrationCache.get(voice);
  if (cached) return cached;
  const probe = 'ah ah ah';
  const w1 = await synthesise(probe, { voice, pitch: 10, speed: 120 });
  const w2 = await synthesise(probe, { voice, pitch: 90, speed: 120 });
  const f1 = f0OfWav(w1) ?? 120;
  const f2 = f0OfWav(w2) ?? 240;
  const cal = { p1: 10, f1, p2: 90, f2 };
  // Only trust the calibration if the probes actually differ in pitch.
  if (Math.abs(f2 - f1) >= 10) calibrationCache.set(voice, cal);
  else calibrationCache.set(voice, { p1: 10, f1, p2: 90, f2: f1 + 40 });
  return calibrationCache.get(voice);
}

/**
 * Map a target F0 onto espeak's pitch parameter using the calibration.
 * Returns { pitch, detail } where detail describes the mapping for the UI.
 */
export function pitchParamFor(targetF0, cal) {
  const { p1, f1, p2, f2 } = cal;
  const slope = (p2 - p1) / (f2 - f1);
  const raw = p1 + (targetF0 - f1) * slope;
  const pitch = Math.min(99, Math.max(0, Math.round(raw)));
  return { pitch, clamped: pitch !== Math.round(raw) };
}

export { calibrationCache };
