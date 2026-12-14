// Text-to-speech job. The synthesis itself lives in ../tts.js so the
// capability probe and the job share one engine instance.

import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { synthesise, detectTts, VOICES } from '../tts.js';
import { decodeSamplePcm, estimateF0, estimateRate, calibrate, pitchParamFor } from '../voiceMatch.js';

// ── Voice match job ────────────────────────────────────────────────────────
// Analyses a spoken sample (median F0 + syllable rate), calibrates espeak's
// pitch parameter against real measurements, and synthesises the text at the
// sample's pitch and pace. Reports what was measured — the timbre stays the
// engine's own, and the message says so.
const cloneHandlers = {
  async voiceclone({ job, dir, fields, files, log }) {
    const text = fields.text ?? '';
    const input = files.find((f) => f.field === 'input') ?? files[0];
    job.state = 'running';

    if (!input) {
      job.state = 'error';
      job.message = 'No voice sample uploaded — record or pick a short clip of the voice.';
      return;
    }
    if (!text.trim()) {
      job.state = 'error';
      job.message = 'Nothing to speak — write the script first.';
      return;
    }

    const available = await detectTts();
    if (!available.available) {
      job.state = 'error';
      job.message = available.reason ?? 'Speech engine unavailable';
      return;
    }

    job.message = 'Analysing the sample';
    const samplePath = path.join(dir, 'sample' + path.extname(input.filename || '.wav'));
    await writeFile(samplePath, input.data);

    let pcm;
    try {
      pcm = await decodeSamplePcm(samplePath, dir);
    } catch (err) {
      job.state = 'error';
      job.message = `Could not decode the sample: ${err.message}`;
      return;
    }
    if (pcm.length < 16000) {
      job.state = 'error';
      job.message = 'The sample is too short — give at least one second of speech.';
      return;
    }

    const { f0, voicedFrames } = estimateF0(pcm, 16000);
    const rate = estimateRate(pcm, 16000);
    if (!f0 || voicedFrames < 5) {
      job.state = 'error';
      job.message = 'No steady voice pitch found in the sample — try a clearer recording of someone speaking.';
      return;
    }

    job.message = 'Matching pitch and pace';
    // Calibrate the chosen voice's pitch parameter onto Hz, then solve for
    // the sample's F0. Pace comes from the measured syllable rate.
    const voice = VOICES.some((v) => v.id === fields.voice) ? fields.voice : 'en-us';
    let pitch;
    try {
      const cal = await calibrate(synthesise, voice);
      pitch = pitchParamFor(f0, cal).pitch;
    } catch {
      pitch = Math.min(99, Math.max(0, Math.round((f0 - 60) / 2.4)));
    }
    const speed = rate.wpm ?? (Number(fields.speed) || 165);

    const wav = await synthesise(text, { voice, speed, pitch });
    const outPath = path.join(dir, 'speech.wav');
    await writeFile(outPath, wav);
    const duration = wav.length > 44 ? (wav.length - 44) / (2 * 22050) : null;

    job.output = outPath;
    job.outputName = 'voice-match.wav';
    job.mime = 'audio/wav';
    job.progress = 1;
    job.state = 'done';
    job.message =
      `Matched sample: ${f0} Hz pitch (espeak ${pitch}), ${speed} wpm pace` +
      `${rate.wpm ? ` from ${rate.syllables} syllables` : ''} · ` +
      `formant voice — pitch & pace transferred, timbre is the engine's own.`;
    log(job, `sample ${f0} Hz / ${rate.syllables ?? 0} syllables → pitch ${pitch}, speed ${speed}`);
    if (duration) log(job, `${wav.length} bytes, ~${duration.toFixed(2)}s`);
  },
};


export const handlers = {
  async tts({ job, dir, fields, log }) {
    const text = fields.text ?? '';
    job.state = 'running';
    job.message = 'Synthesising speech';

    const available = await detectTts();
    if (!available.available) {
      job.state = 'error';
      job.message = available.reason ?? 'Speech engine unavailable';
      return;
    }

    const wav = await synthesise(text, {
      voice: fields.voice,
      // Missing or non-numeric fields must fall back to the engine default —
      // a NaN pitch/amplitude makes espeak emit silence.
      speed: Number(fields.speed) || undefined,
      pitch: Number.isFinite(Number(fields.pitch)) ? Number(fields.pitch) : undefined,
      amplitude: Number.isFinite(Number(fields.amplitude)) ? Number(fields.amplitude) : undefined,
    });

    const outPath = path.join(dir, 'speech.wav');
    await writeFile(outPath, wav);

    // Report the real duration by reading the WAV header, so the editor can drop
    // the clip onto the timeline at the correct length.
    const duration = wav.length > 44 ? (wav.length - 44) / (2 * 22050) : null;
    log(job, `${wav.length} bytes, ~${duration ? duration.toFixed(2) : '?'}s`);

    job.output = outPath;
    job.outputName = 'speech.wav';
    job.mime = 'audio/wav';
    job.progress = 1;
    job.state = 'done';
    job.message = `Generated ${duration ? duration.toFixed(1) + 's' : 'speech'} with espeak-ng (offline).`;
  },
  ...cloneHandlers,
};
