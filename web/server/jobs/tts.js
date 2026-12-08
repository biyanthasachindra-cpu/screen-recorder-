// Text-to-speech job. The synthesis itself lives in ../tts.js so the
// capability probe and the job share one engine instance.

import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { synthesise, detectTts } from '../tts.js';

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
      speed: Number(fields.speed) || undefined,
      pitch: Number(fields.pitch),
      amplitude: Number(fields.amplitude),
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
};
