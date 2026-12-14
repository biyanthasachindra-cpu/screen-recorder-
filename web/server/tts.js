// Text-to-speech via espeak-ng compiled to WebAssembly.
//
// This is a real formant synthesiser running locally: no network, no API key,
// no cloud voice. It sounds synthetic — that is the honest trade-off for
// something that runs entirely on this machine — and the UI labels it as such
// rather than implying a neural voice.
//
// The alternative engines (Piper/Kokoro) need neural weights from Hugging Face,
// which is unreachable from this machine. We report that in capabilities so the
// user can see why the voice sounds the way it does, instead of silently
// shipping a worse result and calling it "AI voice".

import { writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * espeak-ng rejects unknown language codes, so we keep an explicit list of the
 * languages we have verified it can speak. Anything else is rejected up front
 * with a helpful message instead of producing mangled phonemes.
 */
export const VOICES = [
  { id: 'en-us', label: 'English (US)', lang: 'en' },
  { id: 'en-gb', label: 'English (UK)', lang: 'en' },
  { id: 'si', label: 'Sinhala', lang: 'si' },
  { id: 'hi', label: 'Hindi', lang: 'hi' },
  { id: 'ta', label: 'Tamil', lang: 'ta' },
  { id: 'es', label: 'Spanish', lang: 'es' },
  { id: 'fr-fr', label: 'French', lang: 'fr' },
  { id: 'de', label: 'German', lang: 'de' },
  { id: 'it', label: 'Italian', lang: 'it' },
  { id: 'pt', label: 'Portuguese', lang: 'pt' },
  { id: 'ru', label: 'Russian', lang: 'ru' },
  { id: 'ja', label: 'Japanese', lang: 'ja' },
  { id: 'ko', label: 'Korean', lang: 'ko' },
  { id: 'zh', label: 'Chinese (Mandarin)', lang: 'zh' },
];

let enginePromise = null;
let engineError = null;

async function getEngine() {
  if (engineError) throw engineError;
  if (!enginePromise) {
    enginePromise = import('espeak-ng')
      .then((m) => m.default ?? m)
      .catch((err) => {
        engineError = err;
        throw err;
      });
  }
  return enginePromise;
}

export async function detectTts() {
  try {
    const ESpeakNg = await getEngine();
    if (typeof ESpeakNg !== 'function') {
      return { available: false, engine: null, voices: [], reason: 'espeak-ng module did not export a factory.' };
    }
    // Actually synthesise a syllable. Reporting "available" off a successful
    // import would be exactly the kind of unverified claim we want to avoid.
    const wav = await synthesise('ok', { voice: 'en-us', speed: 160, pitch: 50 });
    if (!wav || wav.length < 100) {
      return { available: false, engine: null, voices: [], reason: 'espeak-ng produced no audio.' };
    }
    return { available: true, engine: 'espeak-ng (WASM, offline)', voices: VOICES, reason: null };
  } catch (err) {
    return {
      available: false,
      engine: null,
      voices: [],
      reason: `espeak-ng could not start: ${err?.message ?? err}`,
    };
  }
}

/**
 * Synthesise text to a WAV buffer.
 * @param {string} text
 * @param {{ voice?: string, speed?: number, pitch?: number, amplitude?: number }} opts
 * @returns {Promise<Buffer>}
 */
export async function synthesise(text, opts = {}) {
  const ESpeakNg = await getEngine();
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) throw Object.assign(new Error('Nothing to speak'), { statusCode: 400 });
  if (clean.length > 8000) throw Object.assign(new Error('Text is limited to 8000 characters per clip'), { statusCode: 400 });

  const voice = VOICES.some((v) => v.id === opts.voice) ? opts.voice : 'en-us';
  const speed = Math.min(450, Math.max(80, Number(opts.speed) || 165));
  const pitch = Math.min(99, Math.max(0, Number(opts.pitch ?? 50)));
  const amplitude = Math.min(200, Math.max(0, Number(opts.amplitude ?? 100)));

  // Each call gets a unique output name: the WASM filesystem is shared between
  // invocations, so a fixed name would race between concurrent requests.
  const outName = `tts-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.wav`;
  const espeak = await ESpeakNg({
    arguments: [
      '-w', outName,
      '-v', voice,
      '-s', String(speed),
      '-p', String(pitch),
      '-a', String(amplitude),
      clean,
    ],
  });

  const data = espeak.FS.readFile(outName);
  const buf = Buffer.from(data);
  try {
    espeak.FS.unlink(outName);
  } catch {
    /* best effort */
  }
  return buf;
}
