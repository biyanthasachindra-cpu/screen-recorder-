// Cross-file merge — renders selected timeline segments into ONE new clip.
//
// The client picks contiguous, plain-forward clips (possibly from different
// source files), uploads each clip's source with a plan describing which
// in/out window of it belongs at which position, and this job trims every
// segment with ffmpeg's trim+concat filter, normalises them to one
// resolution/fps, and returns a single MP4. The client then swaps the
// selection for one clip pointing at the result — the same "merge renders to
// a new clip" contract the timeline Join uses, just executed on the server
// where a real re-encode is possible.
//
// Audio: segments whose source carries audio keep it (trimmed to the same
// window); silent sources get generated silence of the exact segment length
// so the concat stays in sync.

import { writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { detectFfmpeg, run, probe, progressParser } from '../ffmpeg.js';

const MAX_SEGMENTS = 16;
const MAX_TOTAL_SECONDS = 600; // 10 minutes of merged program

const even = (n) => Math.max(2, Math.round(n / 2) * 2);

export const handlers = {
  async merge({ job, dir, fields, files, log }) {
    if (!files.length) {
      throw Object.assign(new Error('No source files uploaded for the merge'), { statusCode: 400 });
    }
    let plan;
    try {
      plan = JSON.parse(fields.plan ?? '');
    } catch {
      throw Object.assign(new Error('Missing or invalid merge plan'), { statusCode: 400 });
    }
    const segments = Array.isArray(plan?.segments) ? plan.segments : [];
    if (segments.length < 2) {
      throw Object.assign(new Error('A merge needs at least two segments'), { statusCode: 400 });
    }
    if (segments.length > MAX_SEGMENTS) {
      throw Object.assign(new Error(`Too many segments (max ${MAX_SEGMENTS})`), { statusCode: 400 });
    }
    for (const seg of segments) {
      const idx = Number(seg.file);
      if (!Number.isInteger(idx) || idx < 0 || idx >= files.length) {
        throw Object.assign(new Error(`Segment references missing file ${seg.file}`), { statusCode: 400 });
      }
      if (!(Number(seg.duration) > 0) || !(Number(seg.start) >= 0)) {
        throw Object.assign(new Error('Segment start/duration must be positive seconds'), { statusCode: 400 });
      }
    }
    const totalSeconds = segments.reduce((acc, s) => acc + Number(s.duration), 0);
    if (totalSeconds > MAX_TOTAL_SECONDS) {
      throw Object.assign(new Error(`Merge is longer than ${MAX_TOTAL_SECONDS}s`), { statusCode: 400 });
    }

    const ff = await detectFfmpeg();
    if (!ff.available) {
      job.state = 'error';
      job.message = ff.reason;
      return;
    }

    job.state = 'running';
    job.progress = 0.02;
    job.message = 'Preparing sources';

    // One input per SEGMENT (the same file may appear twice — uploading it
    // twice keeps the filter graph simple: no split nodes, no aliasing).
    const inputs = [];
    for (let i = 0; i < segments.length; i++) {
      const f = files[Number(segments[i].file)];
      const ext = path.extname(f.filename || '') || '.mp4';
      const p = path.join(dir, `seg${i}${ext}`);
      await writeFile(p, f.data);
      inputs.push(p);
    }

    const infos = [];
    for (const p of inputs) {
      const info = await probe(p);
      if (!info.video) {
        job.state = 'error';
        job.message = 'One of the selected clips has no video stream.';
        return;
      }
      infos.push(info);
    }

    // One canvas for every segment: the first clip's frame size (even numbers
    // for yuv420p), others scaled-to-fit and letterboxed if they differ.
    const width = even(infos[0].video.width);
    const height = even(infos[0].video.height);
    const fps = Math.min(60, Math.max(1, Number(plan.fps) || 30));

    const chains = [];
    const concatPads = [];
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const start = Number(seg.start);
      const end = start + Number(seg.duration);
      chains.push(
        `[${i}:v]trim=start=${start}:end=${end},setpts=PTS-STARTPTS,` +
          `scale=${width}:${height}:force_original_aspect_ratio=decrease,` +
          `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${fps}[v${i}]`,
      );
      if (infos[i].audio) {
        chains.push(`[${i}:a]atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo[a${i}]`);
      } else {
        chains.push(
          `anullsrc=channel_layout=stereo:sample_rate=48000,atrim=duration=${Number(seg.duration).toFixed(3)},` +
            `asetpts=PTS-STARTPTS[a${i}]`,
        );
      }
      concatPads.push(`[v${i}][a${i}]`);
    }
    chains.push(`${concatPads.join('')}concat=n=${segments.length}:v=1:a=1[v][a]`);

    const outPath = path.join(dir, 'merged.mp4');
    job.message = `Merging ${segments.length} segments at ${width}×${height}`;
    log(job, `filter_complex: ${chains.join(';')}`);

    const onProgress = progressParser(totalSeconds, (frac) => {
      job.progress = Math.min(0.95, 0.05 + frac * 0.9);
    });
    const args = [
      '-hide_banner',
      '-loglevel', 'error',
      ...inputs.flatMap((p) => ['-i', p]),
      '-filter_complex', chains.join(';'),
      '-map', '[v]',
      '-map', '[a]',
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '19',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-movflags', '+faststart',
      '-progress', 'pipe:1',
      outPath,
      '-y',
    ];
    await run(ff.path, args, { onStdout: onProgress });

    const size = (await stat(outPath)).size;
    if (size < 1024) {
      job.state = 'error';
      job.message = 'ffmpeg produced an empty merge; the sources may be corrupt.';
      return;
    }

    job.output = outPath;
    job.outputName = 'merged.mp4';
    job.mime = 'video/mp4';
    job.progress = 1;
    job.state = 'done';
    job.message = `Merged ${segments.length} segments into one ${width}×${height} clip (${(size / 1e6).toFixed(1)} MB).`;
    log(job, `done: ${job.message}`);
  },
};
