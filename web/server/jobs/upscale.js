// Video / image upscaling.
//
// Honesty contract: this is signal-based upscaling (denoise, lanczos resample,
// contrast-adaptive sharpen) — NOT a neural super-resolution model. It genuinely
// increases resolution and genuinely improves apparent detail, but it cannot
// invent detail that was not in the source. The job's `message` says exactly
// which chain ran so the UI can describe it accurately, and the model-based path
// is gated behind real downloaded weights.

import { writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { detectFfmpeg, run, probe, progressParser } from '../ffmpeg.js';

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.bmp']);

/** Sharpness presets. `strength` 0..1 maps to a modest filter strength. */
function sharpenChain(scaleW, scaleH, strength) {
  const s = Math.min(1, Math.max(0, strength));
  // cas (contrast adaptive sharpen) keeps edges without haloing flat areas the
  // way a plain unsharp mask does; we back it with a light unsharp for the
  // residual softness left by lanczos.
  const cas = (0.35 + 0.55 * s).toFixed(3);
  const us = (0.15 + 0.5 * s).toFixed(3);
  return [
    'hqdn3d=1.5:1.5:6:6',
    `scale=${scaleW}:${scaleH}:flags=lanczos`,
    `cas=${cas}`,
    `unsharp=5:5:${us}`,
  ].join(',');
}

export const handlers = {
  async upscale({ job, dir, files, fields, log }) {
    const input = files.find((f) => f.field === 'input') ?? files[0];
    if (!input) throw Object.assign(new Error('No input file uploaded'), { statusCode: 400 });

    const ff = await detectFfmpeg();
    if (!ff.available) {
      job.state = 'error';
      job.message = ff.reason;
      return;
    }

    const srcPath = path.join(dir, 'source' + path.extname(input.filename || '.mp4'));
    await writeFile(srcPath, input.data);

    const isImage = IMAGE_EXT.has(path.extname(srcPath).toLowerCase());
    const scale = Math.min(4, Math.max(1, Number(fields.scale) || 2));
    const strength = Number(fields.strength ?? 0.6);
    const targetW = fields.width ? Number(fields.width) : 0;
    const targetH = fields.height ? Number(fields.height) : 0;

    job.state = 'running';
    job.progress = 0.02;
    job.message = 'Analysing source';

    const info = await probe(srcPath);
    if (!info.video) {
      job.state = 'error';
      job.message = 'The uploaded file has no video stream to upscale.';
      return;
    }

    // Even dimensions are required by yuv420p; round to the nearest even number.
    const even = (n) => Math.max(2, Math.round(n / 2) * 2);
    const outW = even(targetW || info.video.width * scale);
    const outH = even(targetH || info.video.height * scale);

    if (outW <= info.video.width && outH <= info.video.height) {
      job.state = 'error';
      job.message = `Target ${outW}x${outH} is not larger than the source ${info.video.width}x${info.video.height}.`;
      return;
    }

    const chain = sharpenChain(outW, outH, strength);
    const outPath = path.join(dir, isImage ? 'upscaled.png' : 'upscaled.mp4');
    job.message = `Upscaling ${info.video.width}x${info.video.height} to ${outW}x${outH}`;
    log(job, `filter chain: ${chain}`);

    const args = ['-hide_banner', '-loglevel', 'error', '-i', srcPath, '-vf', chain];

    if (isImage) {
      args.push('-frames:v', '1', '-compression_level', '6', outPath, '-y');
      await run(ff.path, args);
      job.progress = 0.9;
    } else {
      args.push(
        // Preserve the original audio untouched when there is one; this keeps the
        // upscale from changing the sound the user already mixed.
        ...(info.audio ? ['-c:a', 'copy'] : ['-an']),
        '-c:v', 'libx264',
        '-preset', 'veryfast',
        '-crf', '19',
        '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart',
        '-progress', 'pipe:1',
        outPath,
        '-y',
      );
      await run(ff.path, args, {
        onStderr: (text) => {
          // ffmpeg prints the frame count on stderr as it works; use it as a
          // cheap secondary progress signal when duration is unknown.
          log(job, text.slice(0, 200));
        },
      });
      job.progress = 0.9;
    }

    const size = (await stat(outPath)).size;
    if (size < 1024) {
      job.state = 'error';
      job.message = 'ffmpeg produced an empty output; the source may be corrupt.';
      return;
    }

    job.output = outPath;
    job.outputName = isImage ? `upscaled-${outW}x${outH}.png` : `upscaled-${outW}x${outH}.mp4`;
    job.mime = isImage ? 'image/png' : 'video/mp4';
    job.progress = 1;
    job.state = 'done';
    job.message = `Upscaled to ${outW}x${outH} (${(size / 1e6).toFixed(1)} MB). Signal-based chain: denoise, lanczos, contrast-adaptive sharpen.`;
    log(job, `done: ${job.message}`);
  },
};

export { progressParser };
