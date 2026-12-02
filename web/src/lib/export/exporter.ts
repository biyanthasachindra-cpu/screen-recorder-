// Export pipeline: canvas render → MediaRecorder → MP4/WebM up to 4K.
// Timeline-aware: clips are played segment by segment so cuts/trims/deletes
// are honored exactly. Supports caption burn-in (word-by-word, bilingual),
// green-screen background, text-behind-person, auto background blur,
// transitions and SFX mixing.

import type { ExportSettings, Project } from '../../types';
import { buildSrtFromSegments } from '../captions/srt';
import { convertSrtToFmAbhaya } from '../captions/fmAbhaya';
import { sampleZooms } from '../fx/autoZoom';
import { clipAtTime, clipDuration, sourceTimeForTimeline } from '../timeline/project';
import { getPersonMask, upscaleMask } from '../recorder/segmenter';
import { drawCaptionSegment } from './renderCaption';
import { playSfx, getSharedAudioContext, type SfxName } from '../audio/sfx';
import { renderMusicTrack } from '../audio/music';

export interface ExportProgress {
  phase: 'preparing' | 'rendering' | 'finalizing';
  progress: number; // 0..1
  elapsedSec: number;
}

export interface ExportResult {
  blob: Blob;
  url: string;
  extension: 'mp4' | 'webm';
  mimeType: string;
  durationSec: number;
  resolution: { width: number; height: number };
}

const RESOLUTION_MAP: Record<string, { w: number; h: number; bitrate: number }> = {
  '720': { w: 1280, h: 720, bitrate: 8_000_000 },
  '1080': { w: 1920, h: 1080, bitrate: 14_000_000 },
  '1440': { w: 2560, h: 1440, bitrate: 22_000_000 },
  '2160': { w: 3840, h: 2160, bitrate: 45_000_000 },
};

function pickMimeType(container: ExportSettings['container']): { mime: string; ext: 'mp4' | 'webm' } {
  const mp4Candidates = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E01E', 'video/mp4'];
  const webmCandidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const isSupported = (m: string) =>
    typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m);

  if (container === 'mp4' || container === 'auto') {
    for (const m of mp4Candidates) if (isSupported(m)) return { mime: m, ext: 'mp4' };
    if (container === 'mp4') throw new Error('This browser cannot record MP4 — choose WebM instead.');
  }
  for (const m of webmCandidates) if (isSupported(m)) return { mime: m, ext: 'webm' };
  throw new Error('MediaRecorder is not available in this browser.');
}

export function downloadTextFile(filename: string, text: string, mime = 'text/plain') {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function exportFmAbhayaSrt(project: Project, layer: 'primary' | 'secondary' | 'both' = 'primary') {
  const segs = project.captions.filter((s) => (layer === 'both' ? true : s.layer === layer));
  downloadTextFile(
    `${project.name.replace(/\s+/g, '-').toLowerCase() || 'captions'}.fm-abhaya.srt`,
    convertSrtToFmAbhaya(buildSrtFromSegments(segs)),
    'application/x-subrip',
  );
}

export function exportSrt(project: Project, layer: 'primary' | 'secondary' | 'both' = 'primary') {
  const segs = project.captions.filter((s) => (layer === 'both' ? true : s.layer === layer));
  downloadTextFile(
    `${project.name.replace(/\s+/g, '-').toLowerCase() || 'captions'}.srt`,
    buildSrtFromSegments(segs),
    'application/x-subrip',
  );
}

export async function exportVideo(
  project: Project,
  settings: ExportSettings,
  callbacks: {
    onProgress?: (p: ExportProgress) => void;
    signal?: { cancelled: boolean };
    captionTiming?: 'word' | 'line';
  } = {},
): Promise<ExportResult> {
  const { onProgress, signal, captionTiming: captionTimingRef = 'word' } = callbacks;
  if (!project.sourceUrl) throw new Error('No media loaded — record or import a video first.');
  if (!project.clips.length) throw new Error('Timeline is empty.');

  // ── Source element (hidden, dedicated to export) ─────────────────────────
  const sourceVideo = document.createElement('video');
  sourceVideo.src = project.sourceUrl;
  sourceVideo.crossOrigin = 'anonymous';
  sourceVideo.playsInline = true;
  sourceVideo.preload = 'auto';
  await new Promise<void>((resolve, reject) => {
    sourceVideo.addEventListener('loadedmetadata', () => resolve(), { once: true });
    sourceVideo.addEventListener('error', () => reject(new Error('Could not load source media')), { once: true });
  });

  // ── Target canvas ────────────────────────────────────────────────────────
  let width: number, height: number, bitrate: number;
  if (settings.resolution === 'original') {
    width = sourceVideo.videoWidth || 1920;
    height = sourceVideo.videoHeight || 1080;
    const scale = Math.min(1, 3840 / width, 2160 / height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
    bitrate = 20_000_000;
  } else {
    const preset = RESOLUTION_MAP[settings.resolution];
    width = preset.w;
    height = preset.h;
    bitrate = preset.bitrate;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // ── Audio ─────────────────────────────────────────────────────────────────
  const audioCtx = getSharedAudioContext();
  if (audioCtx.state === 'suspended') await audioCtx.resume();
  const mediaDest = audioCtx.createMediaStreamDestination();
  const elementSource = audioCtx.createMediaElementSource(sourceVideo);
  const gain = audioCtx.createGain();
  gain.gain.value = 1;
  elementSource.connect(gain);
  gain.connect(mediaDest);
  gain.connect(audioCtx.destination);

  const { mime, ext } = pickMimeType(settings.container);
  const canvasStream = canvas.captureStream(settings.fps);
  const combined = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...mediaDest.stream.getAudioTracks(),
  ]);
  const recorder = new MediaRecorder(combined, { mimeType: mime, videoBitsPerSecond: bitrate });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size) chunks.push(e.data);
  };
  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
  });

  const totalTimeline = project.duration || project.clips.reduce((e, c) => Math.max(e, c.timelineStart + clipDuration(c)), 0);
  const sfxQueue = settings.includeSfx
    ? [...project.sfx].sort((a, b) => a.at - b.at)
    : [];

  onProgress?.({ phase: 'preparing', progress: 0, elapsedSec: 0 });
  recorder.start(250);
  const startedAt = performance.now();

  const maskCanvas = document.createElement('canvas');
  const maskCtx = maskCanvas.getContext('2d')!;
  const personCanvas = document.createElement('canvas');
  personCanvas.width = width;
  personCanvas.height = height;
  const personCtx = personCanvas.getContext('2d')!;

  const needPersonPass = settings.blurBackground || settings.textBehindPerson || settings.greenScreen;

  // ── Background music (offline-rendered, deterministic) ─────────────────
  let musicSource: AudioBufferSourceNode | null = null;
  if (settings.music && settings.music !== 'none' && (settings.musicGain ?? 0) > 0) {
    try {
      const musicBuffer = await renderMusicTrack(settings.music, totalTimeline);
      musicSource = audioCtx.createBufferSource();
      musicSource.buffer = musicBuffer;
      const musicGain = audioCtx.createGain();
      musicGain.gain.value = settings.musicGain;
      musicSource.connect(musicGain).connect(mediaDest);
      musicSource.start(audioCtx.currentTime + 0.05);
    } catch (e) {
      console.warn('[export] music render failed — continuing without music', e);
      musicSource = null;
    }
  }

  // ── Single continuous render pass over the timeline ─────────────────────
  await renderTimeline({
    project,
    settings,
    sourceVideo,
    ctx,
    width,
    height,
    maskCanvas,
    maskCtx,
    personCanvas,
    personCtx,
    needPersonPass,
    startedAt,
    totalTimeline,
    audioCtx,
    mediaDest,
    sfxQueue,
    captionTiming: captionTimingRef,
    onProgress,
    signal,
  });

  sourceVideo.pause();
  try { musicSource?.stop(); } catch { /* already ended */ }
  elementSource.disconnect();
  onProgress?.({ phase: 'finalizing', progress: 0.995, elapsedSec: (performance.now() - startedAt) / 1000 });
  if (recorder.state !== 'inactive') recorder.stop();
  const blob = await done;
  const url = URL.createObjectURL(blob);
  return {
    blob,
    url,
    extension: ext,
    mimeType: mime,
    durationSec: totalTimeline,
    resolution: { width, height },
  };
}

interface RenderTimelineArgs {
  project: Project;
  settings: ExportSettings;
  sourceVideo: HTMLVideoElement;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  maskCanvas: HTMLCanvasElement;
  maskCtx: CanvasRenderingContext2D;
  personCanvas: HTMLCanvasElement;
  personCtx: CanvasRenderingContext2D;
  needPersonPass: boolean;
  startedAt: number;
  totalTimeline: number;
  audioCtx: AudioContext;
  mediaDest: MediaStreamAudioDestinationNode;
  sfxQueue: { id: string; at: number; sfx: string; gain: number }[];
  captionTiming?: 'word' | 'line';
  onProgress?: (p: ExportProgress) => void;
  signal?: { cancelled: boolean };
}

async function renderTimeline(args: RenderTimelineArgs): Promise<void> {
  const {
    project,
    settings,
    sourceVideo,
    ctx,
    width,
    height,
    maskCanvas,
    maskCtx,
    personCanvas,
    personCtx,
    needPersonPass,
    startedAt,
    totalTimeline,
    audioCtx,
    mediaDest,
    sfxQueue,
    captionTiming = 'word',
    onProgress,
    signal,
  } = args;

  const clips = [...project.clips].sort((a, b) => a.timelineStart - b.timelineStart);
  let timelineT = 0;

  const playedSfx = new Set<string>();

  for (const clip of clips) {
    if (signal?.cancelled) return;

    // Position the source at the in-point of this clip
    await seekVideo(sourceVideo, clip.sourceStart);
    await sourceVideo.play();

    const clipEndSource = clip.sourceEnd;
    const clipStartTimeline = clip.timelineStart;

    await new Promise<void>((resolve, reject) => {
      let raf = 0;
      let failed: unknown = null;
      const tick = async () => {
        if (failed) return;
        if (signal?.cancelled) {
          sourceVideo.pause();
          cancelAnimationFrame(raf);
          resolve();
          return;
        }
        const srcT = sourceVideo.currentTime;
        timelineT = clipStartTimeline + (srcT - clip.sourceStart);

        try {
          await drawFrame(ctx, sourceVideo, project, settings, timelineT, srcT, width, height, maskCanvas, maskCtx, personCanvas, personCtx, needPersonPass, captionTiming);
        } catch (err) {
          failed = err;
          sourceVideo.pause();
          cancelAnimationFrame(raf);
          reject(err);
          return;
        }

        // Frame-accurate SFX triggering against the export audio mix
        for (const evt of sfxQueue) {
          if (evt.at <= timelineT && !playedSfx.has(evt.id)) {
            playedSfx.add(evt.id);
            try {
              playSfx(audioCtx, mediaDest, evt.sfx as SfxName, audioCtx.currentTime + 0.03, evt.gain);
            } catch (e) {
              console.warn('[export] sfx failed', evt.sfx, e);
            }
          }
        }

        const elapsed = (performance.now() - startedAt) / 1000;
        onProgress?.({
          phase: 'rendering',
          progress: Math.min(0.99, timelineT / Math.max(0.001, totalTimeline)),
          elapsedSec: elapsed,
        });

        if (srcT >= clipEndSource - 0.015 || sourceVideo.ended) {
          sourceVideo.pause();
          cancelAnimationFrame(raf);
          resolve();
          return;
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
  }
}

function seekVideo(video: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve) => {
    if (Math.abs(video.currentTime - t) < 0.004) {
      resolve();
      return;
    }
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked);
      resolve();
    };
    video.addEventListener('seeked', onSeeked);
    video.currentTime = Math.max(0, t);
  });
}

async function drawFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  project: Project,
  settings: ExportSettings,
  t: number,
  sourceT: number,
  width: number,
  height: number,
  maskCanvas: HTMLCanvasElement,
  maskCtx: CanvasRenderingContext2D,
  personCanvas: HTMLCanvasElement,
  personCtx: CanvasRenderingContext2D,
  needPersonPass: boolean,
  captionTiming: 'word' | 'line' = 'word',
): Promise<void> {
  const zoom = sampleZooms(project.zooms, t);

  const vw = video.videoWidth || 1920;
  const vh = video.videoHeight || 1080;
  const srcAspect = vw / vh;
  const dstAspect = width / height;
  let cw: number, ch: number;
  if (srcAspect > dstAspect) {
    cw = width;
    ch = Math.round(width / srcAspect);
  } else {
    ch = height;
    cw = Math.round(height * srcAspect);
  }
  const cx = (width - cw) / 2;
  const cy = (height - ch) / 2;

  // ── Backdrop ──────────────────────────────────────────────────────────────
  if (settings.greenScreen) {
    ctx.fillStyle = '#00ff00';
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.save();
    ctx.filter = 'blur(26px) brightness(0.55) saturate(1.1)';
    const coverScale = Math.max(width / vw, height / vh) * 1.12;
    const dw = vw * coverScale;
    const dh = vh * coverScale;
    ctx.drawImage(video, (width - dw) / 2, (height - dh) / 2, dw, dh);
    ctx.restore();
    ctx.fillStyle = 'rgba(8,8,12,0.28)';
    ctx.fillRect(0, 0, width, height);
  }

  // ── Transition-in effect for the active clip ───────────────────────────────
  const activeClip = clipAtTime(project.clips, t).clip;
  const transition = activeClip
    ? project.transitions.find((tr) => tr.atBoundary === activeClip.id)
    : undefined;
  let transitionProgress = 1;
  if (transition && activeClip) {
    const localT = t - activeClip.timelineStart;
    transitionProgress = Math.min(1, Math.max(0, localT / Math.max(0.05, transition.duration)));
  }

  const primary = project.captions.find(
    (s) => s.layer === 'primary' && t >= s.words[0]?.start - 0.1 && t <= (s.words[s.words.length - 1]?.end ?? 0) + 0.15,
  );
  const fontFamily = 'abhaya';

  ctx.save();
  if (zoom.scale !== 1) {
    ctx.translate(width / 2, height / 2);
    ctx.scale(zoom.scale, zoom.scale);
    const fx = (zoom.x - 0.5) * width;
    const fy = (zoom.y - 0.5) * height;
    ctx.translate(-fx * 0.9, -fy * 0.9);
  }
  if (transition) {
    if (transition.kind === 'zoom') {
      const s = 1 + (1 - transitionProgress) * 0.35;
      ctx.translate(width / 2, height / 2);
      ctx.scale(s, s);
      ctx.translate(-width / 2, -height / 2);
    } else if (transition.kind === 'slide') {
      ctx.translate((1 - transitionProgress) * width * 0.09, 0);
    } else if (transition.kind === 'fade') {
      ctx.globalAlpha = 0.25 + transitionProgress * 0.75;
    } else if (transition.kind === 'flash') {
      ctx.globalAlpha = 0.35 + transitionProgress * 0.65;
    } else if (transition.kind === 'blur') {
      ctx.filter = `blur(${Math.round((1 - transitionProgress) * 16)}px)`;
    }
  }
  ctx.drawImage(video, cx, cy, cw, ch);
  ctx.restore();
  ctx.filter = 'none';

  // ── Text-behind-person hook text (between blurred bg and person) ──────────
  if (settings.textBehindPerson && primary) {
    ctx.save();
    ctx.translate(width / 2, height * 0.36);
    ctx.scale(1.5, 1.5);
    ctx.translate(-width / 2, -height * 0.36);
    drawCaptionSegment(ctx, primary, t, {
      width,
      height,
      fontScale: 1.3,
      fontFamily,
      layer: 'primary',
      timing: captionTiming,
    });
    ctx.restore();
  }

  // ── Person isolation pass ─────────────────────────────────────────────────
  if (needPersonPass) {
    const mask = await getPersonMask(video, sourceT * 1000);
    if (mask) {
      const pw = 256;
      const ph = Math.max(1, Math.round(256 / srcAspect));
      maskCanvas.width = pw;
      maskCanvas.height = ph;
      maskCtx.clearRect(0, 0, pw, ph);
      const up = upscaleMask(mask, pw, ph);
      const img = maskCtx.createImageData(pw, ph);
      for (let i = 0; i < up.length; i++) {
        img.data[i * 4] = 255;
        img.data[i * 4 + 1] = 255;
        img.data[i * 4 + 2] = 255;
        img.data[i * 4 + 3] = up[i] ? 255 : 0;
      }
      maskCtx.putImageData(img, 0, 0);

      personCtx.clearRect(0, 0, width, height);
      personCtx.save();
      personCtx.drawImage(video, cx, cy, cw, ch);
      personCtx.globalCompositeOperation = 'destination-in';
      personCtx.imageSmoothingEnabled = true;
      personCtx.imageSmoothingQuality = 'high';
      personCtx.drawImage(maskCanvas, cx, cy, cw, ch);
      personCtx.restore();

      ctx.drawImage(personCanvas, 0, 0);
    } else if (settings.greenScreen) {
      throw new Error(
        'Green-screen export needs the person-segmentation model, which could not load in this browser/network. Turn it off or try Chrome with access to storage.googleapis.com.',
      );
    }
  }

  // ── Transition flash overlay ───────────────────────────────────────────────
  if (transition?.kind === 'flash') {
    ctx.fillStyle = `rgba(255,255,255,${(1 - transitionProgress) * 0.85})`;
    ctx.fillRect(0, 0, width, height);
  }

  // ── Captions ───────────────────────────────────────────────────────────────
  if (settings.burnCaptions) {
    if (settings.secondaryLayer) {
      const secondary = project.captions.find(
        (s) =>
          s.layer === 'secondary' &&
          t >= s.words[0]?.start - 0.1 &&
          t <= (s.words[s.words.length - 1]?.end ?? 0) + 0.15,
      );
      if (secondary) {
        drawCaptionSegment(ctx, secondary, t, { width, height, fontScale: 1.0, fontFamily, layer: 'secondary', timing: captionTiming });
      }
    }
    if (primary && !settings.textBehindPerson) {
      drawCaptionSegment(ctx, primary, t, { width, height, fontScale: 1.0, fontFamily, layer: 'primary', timing: captionTiming });
    }
  }

  // ── Watermark ──────────────────────────────────────────────────────────────
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#ffffff';
  ctx.font = `600 ${Math.max(10, Math.round(height * 0.016))}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillText('FrameCast Studio', width - width * 0.02, height * 0.045);
  ctx.restore();
}
