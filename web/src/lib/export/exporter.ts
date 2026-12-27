// Export pipeline: canvas render → MediaRecorder → MP4/WebM up to 4K.
// Timeline-aware: clips are played segment by segment so cuts/trims/deletes
// are honored exactly. Supports caption burn-in (word-by-word, bilingual),
// green-screen background, text-behind-person, auto background blur,
// transitions and SFX mixing.

import type { ExportSettings, Project, CaptionSegment } from '../../types';
import { buildSrtFromSegments, buildVttFromSegments, buildTxtFromSegments } from '../captions/srt';
import { CAPTION_LAYER_IDS as LAYER_STACK } from '../captions/layers';
import { convertSrtToFmAbhaya } from '../captions/fmAbhaya';
import { sampleZooms } from '../fx/autoZoom';
import { clipAtTime, clipDuration, sourceTimeForClip, hasSpeedRamp } from '../timeline/project';
import { frameBitmap, frameIndexAt, getInterpolatedClip, interpolationIsCurrent } from '../fx/frameInterp';
import { composeClipFilter } from '../fx/color';
import { applyChromaKey } from '../fx/chromaKey';
import { applyColorGrade, hasColorGrade } from '../fx/colorGrade';
import { applyBrushMask, hasBrush } from '../fx/brush';
import { drawOverlays, drawPipSampled } from '../overlays/render';
import { drawCursor, hasCursor } from '../fx/cursor';
import { drawVideoTracks, seek as seekTrackVideo } from './trackRender';
import { applyAdjustments, activeAdjustments } from '../fx/adjust';
import { compositeSplit } from '../fx/splitScreen';
import { ensureTracks } from '../timeline/tracks';
import { activeMosaic, drawMosaicRegions } from '../fx/mosaic';
import { activeMotionFx, sampleMotionFxStack } from '../fx/motionFx';
import { hasCutout, drawCutout } from '../fx/cutout';
import { hasSharpen, applySharpen } from '../fx/sharpen';
import { prefetchOverlayGifs } from '../overlays/gif';
import { sampleKeyframes } from '../timeline/keyframes';
import type { PipClip } from '../../types';
import { getCachedVoiceover } from '../audio/tts';
import { getCachedAudioClip } from '../audio/import';
import { getPersonMask, upscaleMask } from '../recorder/segmenter';
import { drawCaptionSegment } from './renderCaption';
import { playSfx, getSharedAudioContext, type SfxName } from '../audio/sfx';
import { renderMusicTrack } from '../audio/music';
import { startAudioTracks, stopAudioTracks, type StartedTrackAudio } from './trackAudio';
import { aspectRatio, coverRegion } from '../frame/aspect';
import { applyTransition, transitionOverlay } from '../fx/transitions';
import { applyMaskPath } from '../fx/mask';
import { motionAt, stabilizationScale } from '../fx/stabilize';
import { getMotionKnots, getAudioProcessing, audioProcessingIsCurrent } from '../audio/runtime';
import { audioEffectsActive, audioEffectsKey } from '../audio/effects';
import { speechIntervals } from '../timeline/silenceCut';
import { scheduleDuckAutomation } from '../audio/ducking';
import { drawTextTemplate } from '../text/renderTemplate';

let splitScratchCanvasRef: HTMLCanvasElement | null = null;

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

/**
 * Codec-specific MIME candidates. The browser build records through
 * MediaRecorder, so a codec the browser cannot encode reads as unavailable
 * rather than being silently swapped for another one.
 */
export function codecCandidates(codec: ExportSettings['codec'], container: ExportSettings['container']): { mime: string; ext: 'mp4' | 'webm'; codec: string }[] {
  const out: { mime: string; ext: 'mp4' | 'webm'; codec: string }[] = [];
  const mp4 = container !== 'webm';
  const webm = container !== 'mp4';
  if (codec === 'h264' || !codec) {
    if (mp4) {
      out.push({ mime: 'video/mp4;codecs=avc1.640028', ext: 'mp4', codec: 'H.264' });
      out.push({ mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4', codec: 'H.264' });
      out.push({ mime: 'video/mp4', ext: 'mp4', codec: 'H.264' });
    }
    if (webm) out.push({ mime: 'video/webm;codecs=vp9', ext: 'webm', codec: 'VP9' });
    return out;
  }
  if (codec === 'hevc') {
    if (mp4) {
      out.push({ mime: 'video/mp4;codecs=hvc1.1.6.L93.B0', ext: 'mp4', codec: 'HEVC' });
      out.push({ mime: 'video/mp4;codecs=hev1.1.6.L93.B0', ext: 'mp4', codec: 'HEVC' });
    }
    return out;
  }
  // AV1
  if (mp4) out.push({ mime: 'video/mp4;codecs=av01.0.05M.08', ext: 'mp4', codec: 'AV1' });
  if (webm) out.push({ mime: 'video/webm;codecs=av01.0.05M.08', ext: 'webm', codec: 'AV1' });
  return out;
}

/** Whether this browser can record a given codec at all. */
export function codecSupported(codec: ExportSettings['codec']): boolean {
  if (typeof MediaRecorder === 'undefined') return false;
  if (!codec || codec === 'h264') return true; // h264 falls back to VP9 below
  return codecCandidates(codec, 'auto').some((c) => MediaRecorder.isTypeSupported(c.mime));
}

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

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Captions-only see-through PNG — the caption overlay rendered on a fully
 * transparent canvas (no video underneath), for compositing in other
 * editors. Renders every active layer exactly as the burn-in would draw it
 * at timeline time `at`, at the chosen resolution height.
 */
export function exportCaptionPng(
  project: Project,
  at: number,
  opts: {
    height?: number;
    fontFamily: 'abhaya' | 'noto-sinhala' | 'system';
    captionTiming?: 'word' | 'line';
    includeSecondary?: boolean;
  },
): void {
  const height = opts.height ?? 1080;
  const width = Math.round(height * aspectRatio('16:9'));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);

  const timing = opts.captionTiming ?? 'line';
  const captionAnchor = project.captionSettings?.y;

  const drawIfActive = (seg: CaptionSegment) => {
    if (!seg.words.length) return;
    if (at < seg.words[0].start - 0.1 || at > (seg.words[seg.words.length - 1].end ?? 0) + 0.15) return;
    drawCaptionSegment(ctx, seg, at, { width, height, fontScale: 1.0, fontFamily: opts.fontFamily, layer: seg.layer, timing, anchor: captionAnchor });
  };

  // Bottom-up stack: primary lowest, extras above it.
  if (opts.includeSecondary) {
    for (const seg of project.captions) {
      if (seg.layer !== 'primary') drawIfActive(seg);
    }
  }
  const primary = project.captions
    .filter((s) => s.layer === 'primary' && at >= s.words[0]?.start - 0.1 && at <= (s.words[s.words.length - 1]?.end ?? 0) + 0.15)
    .sort((a, b) => a.words[0].start - b.words[0].start);
  for (const seg of primary) drawIfActive(seg);

  canvas.toBlob((blob) => {
    if (blob) {
      downloadBlob(`${project.name.replace(/\s+/g, '-').toLowerCase() || 'captions'}-${Math.round(at * 10) / 10}s.png`, blob);
    }
  }, 'image/png');
}

export function exportFmAbhayaSrt(project: Project, layer: 'primary' | 'secondary' | 'both' = 'primary', speakerLabels = false) {
  const segs = project.captions.filter((s) => (layer === 'both' ? true : s.layer === layer));
  downloadTextFile(
    `${project.name.replace(/\s+/g, '-').toLowerCase() || 'captions'}.fm-abhaya.srt`,
    convertSrtToFmAbhaya(buildSrtFromSegments(segs, speakerLabels)),
    'application/x-subrip',
  );
}

export function exportVtt(project: Project, layer: 'primary' | 'secondary' | 'both' = 'primary', speakerLabels = false) {
  const segs = project.captions.filter((s) => (layer === 'both' ? true : s.layer === layer));
  downloadTextFile(
    `${project.name.replace(/\s+/g, '-').toLowerCase() || 'captions'}.vtt`,
    buildVttFromSegments(segs, speakerLabels),
    'text/vtt',
  );
}

export function exportTxt(project: Project, speakerLabels = false) {
  downloadTextFile(
    `${project.name.replace(/\s+/g, '-').toLowerCase() || 'transcript'}.txt`,
    buildTxtFromSegments(project.captions.filter((s) => s.layer === 'primary'), speakerLabels),
    'text/plain',
  );
}

export function exportSrt(project: Project, layer: 'primary' | 'secondary' | 'both' = 'primary', speakerLabels = false) {
  const segs = project.captions.filter((s) => (layer === 'both' ? true : s.layer === layer));
  downloadTextFile(
    `${project.name.replace(/\s+/g, '-').toLowerCase() || 'captions'}.srt`,
    buildSrtFromSegments(segs, speakerLabels),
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
  // The prepared (denoise + voice effect) program buffer is rendered from ONE
  // recording; on a multi-file timeline it cannot represent every clip's
  // audio. Fail loudly instead of shipping the wrong sound.
  const sourceCount = new Set(project.clips.map((c) => c.sourceUrl || project.sourceUrl)).size;
  if (sourceCount > 1 && audioEffectsActive(project.audioEffects)) {
    throw new Error(
      'Audio effects (denoise / voice) are prepared from a single recording — clear them under Audio to export a timeline that mixes files.',
    );
  }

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

  // Aspect-ratio switch: the raster is reconfigured to the chosen ratio at the
  // same long-side resolution (short side scaled down).
  const outAspect = aspectRatio(settings.aspect);
  if (settings.aspect && settings.aspect !== '16:9') {
    const long = Math.max(width, height);
    if (outAspect >= 1) {
      width = Math.round(long);
      height = Math.max(16, Math.round(long / outAspect));
    } else {
      height = Math.round(long);
      width = Math.max(16, Math.round(long * outAspect));
    }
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
  // Program audio fade-out — the master gain ramps to silence across the last
  // `project.audioFadeOut` seconds. Scheduled once, so it survives the whole take.
  // V1 mute silences the program audio (the eye handles the picture).
  if (project.tracks?.find((tr) => tr.id === 'V1')?.muted) {
    gain.gain.value = 0;
  }
  const audioFade = Math.max(0, Math.min(10, project.audioFadeOut ?? 0));
  if (audioFade > 0) {
    const end = Math.max(0.01, project.duration);
    const start = Math.max(0, end - audioFade);
    const now = audioCtx.currentTime;
    gain.gain.setValueAtTime(1, now + start);
    gain.gain.linearRampToValueAtTime(0.0001, now + end);
  }

  // Program audio: when the user has prepared processed audio (denoise +
  // voice effect), the element is muted and the processed buffer is scheduled
  // instead — it is already rate-matched to the timeline.
  // Only mix the prepared buffer when it still matches the current settings;
  // otherwise the export would ship audio the panel no longer describes.
  const processed = audioEffectsActive(project.audioEffects)
    && audioProcessingIsCurrent('program', audioEffectsKey(project.audioEffects))
    ? getAudioProcessing('program')
    : null;
  let processedSource: AudioBufferSourceNode | null = null;
  if (processed) {
    gain.gain.value = 0;
    processedSource = audioCtx.createBufferSource();
    processedSource.buffer = processed;
    const pGain = audioCtx.createGain();
    pGain.gain.value = 1;
    processedSource.connect(pGain).connect(mediaDest);
  } else {
    elementSource.connect(gain);
    gain.connect(mediaDest);
    gain.connect(audioCtx.destination);
  }

  // ── Imported audio clip — mixed into the export audio ───────────────────
  let audioClipSource: AudioBufferSourceNode | null = null;
  if (project.audioClip) {
    const clipBuffer = getCachedAudioClip(project.audioClip.id);
    if (clipBuffer) {
      audioClipSource = audioCtx.createBufferSource();
      audioClipSource.buffer = clipBuffer;
      const clipGain = audioCtx.createGain();
      clipGain.gain.value = project.audioClip.gain;
      audioClipSource.connect(clipGain).connect(mediaDest);
      audioClipSource.start(audioCtx.currentTime + 0.05 + project.audioClip.at);
    } else {
      console.warn('[export] imported audio has no cached PCM (page was reloaded?) — exporting without it');
    }
  }

  // ── AI voiceover (Gemini TTS) — cue rendered into the audio mix ─────────
  let voiceoverSource: AudioBufferSourceNode | null = null;
  if (project.voiceover) {
    const voBuffer = getCachedVoiceover(project.voiceover.id);
    if (voBuffer) {
      voiceoverSource = audioCtx.createBufferSource();
      voiceoverSource.buffer = voBuffer;
      const voGain = audioCtx.createGain();
      voGain.gain.value = 1;
      voiceoverSource.connect(voGain).connect(mediaDest);
      voiceoverSource.start(audioCtx.currentTime + 0.05 + project.voiceover.at);
    } else {
      console.warn('[export] voiceover cue has no cached PCM (page was reloaded?) — exporting without it');
    }
  }

  // A codec the browser cannot encode must fail loudly rather than be swapped
  // for another one — the sheet already says which ones are unavailable.
  const codecPick = codecCandidates(settings.codec, settings.container).find((c) => MediaRecorder.isTypeSupported(c.mime));
  if (settings.codec && settings.codec !== 'h264' && !codecPick) {
    throw new Error(`${settings.codec.toUpperCase()} encoding is not available in this browser — choose H.264 or export WebM.`);
  }
  const { mime, ext } = codecPick && settings.codec && settings.codec !== 'h264'
    ? { mime: codecPick.mime, ext: codecPick.ext }
    : pickMimeType(settings.container);
  // A bitrate the user typed wins; otherwise the resolution/fps guidance.
  const chosenBitrate = settings.bitrate && settings.bitrate > 0 ? settings.bitrate : bitrate;
  const canvasStream = canvas.captureStream(settings.fps);
  const combined = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...mediaDest.stream.getAudioTracks(),
  ]);
  const recorder = new MediaRecorder(combined, { mimeType: mime, videoBitsPerSecond: chosenBitrate });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size) chunks.push(e.data);
  };
  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
  });

  const totalTimeline = project.duration || project.clips.reduce((e, c) => Math.max(e, c.timelineStart + clipDuration(c)), 0);
  sourceVideo.playbackRate = 1;
  const sfxQueue = settings.includeSfx
    ? [...project.sfx].sort((a, b) => a.at - b.at)
    : [];

  onProgress?.({ phase: 'preparing', progress: 0, elapsedSec: 0 });
  // Caption burn-in needs the real webfonts, otherwise the first frames render
  // in a fallback serif and the video is inconsistent with the preview.
  if (settings.burnCaptions && typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      /* font loading failed — export continues with fallbacks */
    }
  }
  // Pre-decode GIF overlays so frame selection during render is cache-only
  try {
    await prefetchOverlayGifs(project.overlays ?? []);
  } catch {
    console.warn('[export] GIF overlay prefetch failed — overlays will be skipped if decoding fails');
  }
  recorder.start(250);
  if (processedSource) {
    try {
      processedSource.start(audioCtx.currentTime + 0.05);
    } catch {
      /* already started */
    }
  }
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
    // Music ducking: dip under speech, driven by primary caption word timings.
    if (settings.musicDucking) {
      const words = project.captions.filter((s) => s.layer === 'primary').flatMap((s) => s.words);
      const speech = speechIntervals(words, 0.08);
      scheduleDuckAutomation(
        musicGain,
        speech,
        audioCtx.currentTime + 0.05,
        settings.musicGain,
        settings.musicDuckLevel,
      );
    }
    } catch (e) {
      console.warn('[export] music render failed — continuing without music', e);
      musicSource = null;
    }
  }

  // ── A1..A5 audio lanes — decoded and scheduled into the mix ────────────
  let trackAudio: StartedTrackAudio[] = [];
  if (project.tracks && project.tracks.some((tr) => tr.id.startsWith('A') && tr.items.length)) {
    try {
      trackAudio = await startAudioTracks(audioCtx, project, mediaDest);
    } catch (e) {
      console.warn('[export] audio-lane mixing failed — continuing without it', e);
      trackAudio = [];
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
    programGain: gain,
    programIsProcessed: Boolean(processed),
  });

  sourceVideo.pause();
  try { musicSource?.stop(); } catch { /* already ended */ }
  stopAudioTracks(trackAudio);
  try { voiceoverSource?.stop(); } catch { /* already ended */ }
  try { audioClipSource?.stop(); } catch { /* already ended */ }
  try { processedSource?.stop(); } catch { /* already ended */ }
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
  /** Master gain node the program audio runs through (clip mute/volume). */
  programGain?: GainNode;
  /** True when the prepared processed buffer replaced the element's sound. */
  programIsProcessed?: boolean;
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
    programGain,
    programIsProcessed,
  } = args;

  // Clips may come from different source files (imported clips, earlier
  // merges). Swap the element's source at file boundaries and wait for the
  // new metadata before any seek lands on it.
  let currentSource = project.sourceUrl ?? '';
  const ensureClipSource = async (clip: { sourceUrl?: string }): Promise<void> => {
    const want = clip.sourceUrl || project.sourceUrl || '';
    if (want === currentSource) return;
    sourceVideo.pause();
    sourceVideo.src = want;
    await new Promise<void>((resolve, reject) => {
      const onMeta = () => {
        cleanup();
        resolve();
      };
      const onErr = () => {
        cleanup();
        reject(new Error('Could not load a clip source file'));
      };
      const cleanup = () => {
        sourceVideo.removeEventListener('loadedmetadata', onMeta);
        sourceVideo.removeEventListener('error', onErr);
      };
      sourceVideo.addEventListener('loadedmetadata', onMeta);
      sourceVideo.addEventListener('error', onErr);
    });
    currentSource = want;
  };

  /**
   * Render a gap span.
   *
   * The recorder captures the canvas in real time, so a gap cannot simply be
   * skipped — that would produce a shorter file and shift every later clip
   * earlier. Instead we paint the backdrop (plus overlays, lanes and captions,
   * which legitimately continue across a gap) frame by frame for the gap's
   * duration, leaving the program picture empty.
   */
  const paintGap = async (spanSec: number) => {
    if (spanSec <= 0.001) return;
    const gapStart = renderedThrough;
    const wallStart = performance.now();
    // The program picture is absent through a gap; drawFrame resolves no active
    // clip at these times, so it paints the backdrop and everything above it.
    sourceVideo.pause();
    await new Promise<void>((resolve) => {
      let raf = 0;
      const tick = () => {
        if (signal?.cancelled) {
          cancelAnimationFrame(raf);
          resolve();
          return;
        }
        const elapsed = (performance.now() - wallStart) / 1000;
        if (elapsed >= spanSec) {
          resolve();
          return;
        }
        const tlT = gapStart + elapsed;
        void drawFrame(ctx, sourceVideo, project, settings, tlT, 0, width, height, maskCanvas, maskCtx, personCanvas, personCtx, needPersonPass, captionTiming);
        onProgress?.({
          phase: 'rendering',
          progress: Math.min(0.99, tlT / Math.max(0.001, totalTimeline)),
          elapsedSec: (performance.now() - startedAt) / 1000,
        });
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
  };

  const clips = [...project.clips].sort((a, b) => a.timelineStart - b.timelineStart);
  let timelineT = 0;
  // Main-track gaps are real timeline spans in Pro mode. The export must spend
  // wall time on them (painting the backdrop) or a project with a gap would
  // silently come out shorter and its later clips would drift earlier.
  let renderedThrough = 0;

  const playedSfx = new Set<string>();

  for (const clip of clips) {
    if (signal?.cancelled) return;
    await ensureClipSource(clip);

    if (clip.timelineStart > renderedThrough + 0.001) {
      await paintGap(clip.timelineStart - renderedThrough);
      renderedThrough = clip.timelineStart;
    }

    // Freeze frames render a still; reverse clips cannot be played by the
    // media element, so step backwards deterministically by wall clock.
    const stepped = clip.freezeAt != null || clip.reverse || hasSpeedRamp(clip);
    if (stepped) {
      await seekVideo(sourceVideo, clip.freezeAt ?? (clip.reverse ? clip.sourceEnd - 0.001 : sourceTimeForClip(clip, clip.timelineStart)));
      sourceVideo.pause();
      const clipDurLocal = clipDuration(clip);
      const wallStart = performance.now();
      const clipStartTimelineLocal = clip.timelineStart;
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
          const wallElapsed = (performance.now() - wallStart) / 1000;
          if (wallElapsed >= clipDurLocal) {
            sourceVideo.pause();
            resolve();
            return;
          }
          const tlT = clipStartTimelineLocal + wallElapsed;
          timelineT = tlT;
          const srcT = sourceTimeForClip(clip, tlT);
          if (clip.freezeAt == null) {
            try {
              await seekVideo(sourceVideo, srcT);
            } catch {
              /* keep the last decoded frame */
            }
          }
          let interpFrame: CanvasImageSource | null = null;
          const interp = interpolationIsCurrent(clip) ? getInterpolatedClip(clip.id) : null;
          if (interp) {
            try {
              interpFrame = await frameBitmap(interp, frameIndexAt(interp, tlT - clipStartTimelineLocal));
            } catch {
              interpFrame = null;
            }
          }
          try {
            await drawFrame(ctx, sourceVideo, project, settings, tlT, srcT, width, height, maskCanvas, maskCtx, personCanvas, personCtx, needPersonPass, captionTiming, interpFrame);
          } catch (err) {
            failed = err;
            sourceVideo.pause();
            cancelAnimationFrame(raf);
            reject(err);
            return;
          }
          for (const evt of sfxQueue) {
            if (evt.at <= tlT && !playedSfx.has(evt.id)) {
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
            progress: Math.min(0.99, tlT / Math.max(0.001, totalTimeline)),
            elapsedSec: elapsed,
          });
          raf = requestAnimationFrame(() => void tick());
        };
        raf = requestAnimationFrame(() => void tick());
      });
      continue;
    }

    // Position the source at the in-point of this clip, honoring speed
    await seekVideo(sourceVideo, clip.sourceStart);
    // Clip-level sound: a muted clip (Detach audio, or M) is silent; a clip
    // with volume set mixes at that level. The fade-out ramp already scheduled
    // on `gain` is kept by scaling on top of it.
    const clipVolume = clip.muted ? 0 : Math.max(0, Math.min(2, clip.volume ?? 1));
    const baseGain = project.tracks?.find((tr) => tr.id === 'V1')?.muted ? 0 : 1;
    if (programGain && !programIsProcessed) {
      programGain.gain.cancelScheduledValues(audioCtx.currentTime);
      programGain.gain.setValueAtTime(baseGain * clipVolume, audioCtx.currentTime);
    }
    sourceVideo.playbackRate = clip.speed ?? 1;
    try {
      (sourceVideo as HTMLVideoElement & { preservesPitch: boolean }).preservesPitch = true;
      (sourceVideo as HTMLVideoElement & { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true;
    } catch {
      /* preservesPitch unsupported — export keeps browser default */
    }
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
        timelineT = clipStartTimeline + (srcT - clip.sourceStart) / (clip.speed ?? 1);

        // Interpolated clip: the <video> keeps playing (it drives pacing and the
        // program audio), but the picture drawn is the synthesised frame for
        // this instant, which is what makes the motion smoother.
        let interpFrame: CanvasImageSource | null = null;
        const interp = interpolationIsCurrent(clip) ? getInterpolatedClip(clip.id) : null;
        if (interp) {
          try {
            interpFrame = await frameBitmap(interp, frameIndexAt(interp, timelineT - clipStartTimeline));
          } catch {
            interpFrame = null; // fall back to the live frame rather than fail the export
          }
        }

        try {
          await drawFrame(ctx, sourceVideo, project, settings, timelineT, srcT, width, height, maskCanvas, maskCtx, personCanvas, personCtx, needPersonPass, captionTiming, interpFrame);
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
    // Live (non-stepped) clips reach the next iteration without an explicit
    // `continue`, so advance the gap cursor here too. Missing this made a gap
    // following a normal clip render a second time from a stale cursor.
    renderedThrough = clip.timelineStart + clipDuration(clip);
  }
}

// Scratch canvas for chroma-keyed frames (module-level: one export at a time)
let keyScratch: HTMLCanvasElement | null = null;
function getKeyScratch(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  if (!keyScratch) {
    keyScratch = document.createElement('canvas');
  }
  return { canvas: keyScratch, ctx: keyScratch.getContext('2d')! };
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  video: CanvasImageSource | null,
  vw: number,
  vh: number,
  width: number,
  height: number,
  kind: 'blur' | 'sunset' | 'ocean' | 'studio' | 'light' | 'black' | 'custom',
  customColor?: string,
): void {
  // With no program frame (a main-track gap) a "blur" backdrop has nothing to
  // blur. Blurring the previously decoded frame would leave the last picture
  // smeared across the gap, which is not what an empty span means. Fall back to
  // a solid dark fill instead.
  if (!video) {
    ctx.fillStyle = kind === 'custom' && customColor ? customColor : '#0b0b10';
    ctx.fillRect(0, 0, width, height);
    return;
  }
  if (kind === 'black') {
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, width, height);
    return;
  }
  if (kind === 'custom') {
    ctx.fillStyle = customColor && /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(customColor) ? customColor : '#1e293b';
    ctx.fillRect(0, 0, width, height);
    return;
  }
  if (kind === 'sunset') {
    const g = ctx.createLinearGradient(0, 0, width, height);
    g.addColorStop(0, '#ff9966');
    g.addColorStop(0.45, '#ff5e62');
    g.addColorStop(1, '#8e2de2');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    return;
  }
  if (kind === 'ocean') {
    const g = ctx.createLinearGradient(0, 0, width, height);
    g.addColorStop(0, '#43c6ac');
    g.addColorStop(1, '#191654');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    return;
  }
  if (kind === 'studio') {
    const g = ctx.createRadialGradient(width / 2, height * 0.42, height * 0.1, width / 2, height / 2, Math.max(width, height) * 0.78);
    g.addColorStop(0, '#2b2b33');
    g.addColorStop(1, '#0b0b10');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    return;
  }
  if (kind === 'light') {
    const g = ctx.createLinearGradient(0, 0, 0, height);
    g.addColorStop(0, '#f5f3ee');
    g.addColorStop(1, '#d9d5cb');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    return;
  }
  // default: blurred, darkened cover of the source itself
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

// Scratch for compositing the export backdrop under preview pixels (brush holes)
let backdropScratch: HTMLCanvasElement | null = null;
/**
 * Fill the transparent pixels of `ctx` with the export's scene backdrop — the
 * same drawBackdrop the exporter lays down before the clip. The preview's brush
 * (and any other hole) therefore shows exactly what the export will show.
 */
export function compositeBackdropUnder(
  ctx: CanvasRenderingContext2D,
  video: CanvasImageSource | null,
  vw: number,
  vh: number,
  width: number,
  height: number,
  kind: ExportSettings['background'],
  customColor?: string,
): void {
  if (width < 1 || height < 1) return;
  if (!backdropScratch) backdropScratch = document.createElement('canvas');
  if (backdropScratch.width !== width || backdropScratch.height !== height) {
    backdropScratch.width = width;
    backdropScratch.height = height;
  }
  const sctx = backdropScratch.getContext('2d');
  if (!sctx) return;
  sctx.clearRect(0, 0, width, height);
  drawBackdrop(sctx, video, vw, vh, width, height, kind, customColor);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-over';
  ctx.drawImage(backdropScratch, 0, 0);
  ctx.restore();
}

// ── Picture-in-picture (second video source) ────────────────────────────────
const pipVideoCache = new Map<string, HTMLVideoElement>();

const pipImageCache = new Map<string, HTMLImageElement>();

/** Decode a still-image layer (PNG/JPG/WebP) once and cache the element. */
async function getPipImage(pip: PipClip): Promise<HTMLImageElement | null> {
  const cached = pipImageCache.get(pip.id);
  if (cached) return cached;
  const img = new Image();
  img.decoding = 'async';
  img.src = pip.url;
  try {
    await img.decode();
    pipImageCache.set(pip.id, img);
    return img;
  } catch {
    return null;
  }
}

async function getPipVideo(pip: PipClip): Promise<HTMLVideoElement | null> {
  const cached = pipVideoCache.get(pip.id);
  if (cached) return cached;
  const video = document.createElement('video');
  video.src = pip.url;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  try {
    await new Promise<void>((resolve, reject) => {
      video.addEventListener('loadedmetadata', () => resolve(), { once: true });
      video.addEventListener('error', () => reject(new Error('pip video failed to load')), { once: true });
    });
    pipVideoCache.set(pip.id, video);
    return video;
  } catch {
    return null;
  }
}

async function drawPipClips(
  ctx: CanvasRenderingContext2D,
  pips: PipClip[],
  t: number,
  frameW: number,
  frameH: number,
): Promise<void> {
  for (const pip of pips) {
    if (t < pip.start || t > pip.end) continue;
    // Still-image layers hold one frame for their whole span.
    if (pip.media === 'image') {
      const img = await getPipImage(pip);
      if (img) drawPipSampled(ctx, img, img.naturalWidth || 1, img.naturalHeight || 1, pip, t, frameW, frameH);
      continue;
    }
    const video = await getPipVideo(pip);
    if (!video) continue;
    const srcT = Math.min(Math.max(0, t - pip.start), Math.max(0, (video.duration || 1) - 0.05));
    try {
      await seekVideo(video, srcT);
    } catch {
      /* keep the last decoded pip frame */
    }
    drawPipSampled(ctx, video, video.videoWidth || 1280, video.videoHeight || 720, pip, t, frameW, frameH);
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
  interpFrame: CanvasImageSource | null = null,
): Promise<void> {
  const zoom = sampleZooms(project.zooms, t);

  const vw = video.videoWidth || 1920;
  const vh = video.videoHeight || 1080;
  // A synthesised frame stands in for the <video> when this clip was
  // interpolated: same pixel space, so every downstream pass (crop, grade,
  // person mask, cutout) keeps working unchanged.
  const pictureSource: CanvasImageSource = interpFrame ?? video;

  // Active clip's render region: crop window (fractions of the source),
  // quarter-turn rotation and mirror flips. Cover-fit keeps the region free
  // of distortion; the rounded-corner clip handles overflow.
  const regionClip = clipAtTime(project.clips, t).clip;
  const regionCrop = regionClip?.crop ?? null;
  const regionRot = regionClip?.rotation ?? 0;
  const regionFlipH = Boolean(regionClip?.flipH);
  const regionFlipV = Boolean(regionClip?.flipV);
  const rsx = regionCrop ? regionCrop.x * vw : 0;
  const rsy = regionCrop ? regionCrop.y * vh : 0;
  const rsw = regionCrop ? Math.max(2, regionCrop.width * vw) : vw;
  const rsh = regionCrop ? Math.max(2, regionCrop.height * vh) : vh;

  // Chroma key + smart brush + HSL/Curves grade — single scratch pass per draw;
  // backdrop and person pass reuse it. Pixel passes happen before the CSS-filter
  // draw. Brush strokes live in source coords, so they key out right here.
  const gradeNeeded = hasColorGrade(regionClip);
  const brushNeeded = hasBrush(regionClip);
  let frameSource: CanvasImageSource = pictureSource;
  if (regionClip && (regionClip.chromaKey || gradeNeeded || brushNeeded)) {
    const { canvas, ctx: kctx } = getKeyScratch();
    if (canvas.width !== vw || canvas.height !== vh) {
      canvas.width = vw;
      canvas.height = vh;
    }
    kctx.clearRect(0, 0, vw, vh);
    kctx.drawImage(pictureSource, 0, 0, vw, vh);
    try {
      const img = kctx.getImageData(0, 0, vw, vh);
      if (regionClip.chromaKey) applyChromaKey(img, regionClip.chromaKey);
      if (brushNeeded) applyBrushMask(img, regionClip.brush);
      if (gradeNeeded) applyColorGrade(img, regionClip);
      kctx.putImageData(img, 0, 0);
      frameSource = canvas;
    } catch {
      frameSource = pictureSource; // cross-origin taint — skip pixel passes, keep export alive
    }
  }

  const drawRegion = (
    target: CanvasRenderingContext2D,
    img: CanvasImageSource,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    radius: number,
  ) => {
    const cxF = dx + dw / 2;
    const cyF = dy + dh / 2;
    const sideways = regionRot % 180 !== 0;
    const boxW = sideways ? dh : dw;
    const boxH = sideways ? dw : dh;
    const regionAspect = sw / sh;
    let destW = boxW;
    let destH = destW / regionAspect;
    if (destH < boxH) {
      destH = boxH;
      destW = destH * regionAspect;
    }
    target.save();
    if (radius > 0) {
      roundRectPath(target, dx, dy, dw, dh, radius);
      target.clip();
    }
    // Shape mask clips the frame itself (inside the rounded composition box).
    const clipMask = regionClip?.mask ?? null;
    if (clipMask && clipMask.shape !== 'none') {
      applyMaskPath(target, clipMask, dw, dh);
      target.clip();
    }
    // Stabilisation: counter-translate/rotate by the smoothed camera path.
    const knots = regionClip?.stabilize ? getMotionKnots(regionClip.id) : null;
    let stabDx = 0;
    let stabDy = 0;
    let stabScale = 1;
    let stabRot = 0;
    if (knots && knots.length) {
      const k = motionAt(knots, sourceT);
      stabDx = k.dx;
      stabDy = k.dy;
      stabRot = k.rot;
      stabScale = stabilizationScale(k, vw, vh, dw, dh);
    }
    target.translate(cxF, cyF);
    if (regionRot) target.rotate((regionRot * Math.PI) / 180);
    target.scale(regionFlipH ? -1 : 1, regionFlipV ? -1 : 1);
    if (stabScale !== 1 || stabDx !== 0 || stabDy !== 0 || stabRot !== 0) {
      // Knots are in *source* pixels; the draw space is destW × destH.
      target.translate((stabDx / Math.max(1, vw)) * destW, (stabDy / Math.max(1, vh)) * destH);
      target.rotate(stabRot);
      target.scale(stabScale, stabScale);
    }
    target.drawImage(img, sx, sy, sw, sh, -destW / 2, -destH / 2, destW, destH);
    // ── Motion blur: sample the frame a fraction of a shutter further along
    // and composite with low alpha, smearing only fast movement.
    const blur = Math.min(1, Math.max(0, settings.motionBlur ?? 0));
    if (blur > 0.01 && img instanceof HTMLVideoElement) {
      const shutter = 0.012 * blur * Math.max(1, (img.playbackRate || 1));
      // Offset in *draw space* proportional to clip speed — a still frame has
      // zero offset because its playbackRate is 0 in the stepped path.
      const vel = (img.playbackRate || 0) * shutter * destW * 0.9;
      if (Math.abs(vel) > 0.5) {
        target.globalAlpha = 0.35 * blur;
        for (let k = 1; k <= 3; k++) {
          target.drawImage(img, sx, sy, sw, sh, -destW / 2 + (vel * k) / 3, -destH / 2, destW, destH);
        }
        target.globalAlpha = 1;
      }
    }
    target.restore();
  };

  const activeClipForCrop = clipAtTime(project.clips, t).clip;
  const dstAspect = width / height;
  // Auto reframe: when the output is narrower than the source (16:9 → 9:16),
  // the visible window is a crop that follows the subject; otherwise the
  // classic cover-fit applies.
  const focus = activeClipForCrop?.reframeFocus ?? 0.5;
  const cover = coverRegion(rsw, rsh, dstAspect, focus);
  const frameCrop = {
    sx: rsx + cover.x * rsw,
    sy: rsy + cover.y * rsh,
    sw: Math.max(4, cover.width * rsw),
    sh: Math.max(4, cover.height * rsh),
  };
  // The composed frame fills the whole canvas (minus the padding applied below).
  const cw = width;
  const ch = height;
  const cx = 0;
  const cy = 0;
  const srcAspect = frameCrop.sw / frameCrop.sh;

  // The clip covering this instant, if any. Null inside a main-track gap.
  const activeClip = clipAtTime(project.clips, t).clip;

  // ── Backdrop ──────────────────────────────────────────────────────────────
  if (settings.greenScreen) {
    ctx.fillStyle = '#00ff00';
    ctx.fillRect(0, 0, width, height);
  } else {
    drawBackdrop(
      ctx,
      activeClip ? frameSource : null,
      vw,
      vh,
      width,
      height,
      settings.background ?? 'blur',
      settings.backgroundColor,
    );
  }

  // Composition: shrink the screen-recording frame into the scene with padding,
  // rounded corners and a drop shadow (studio-grade look).
  const padFrac = Math.min(0.18, Math.max(0, settings.videoPadding ?? 0));
  const radiusFrac = Math.min(0.09, Math.max(0, settings.cornerRadius ?? 0));
  const shadowStrength = Math.min(1, Math.max(0, settings.shadow ?? 0));
  const composing = !settings.greenScreen;
  const padX = composing ? Math.round(cw * padFrac) : 0;
  const padY = composing ? Math.round(ch * padFrac) : 0;
  const frameW = Math.max(16, cw - padX * 2);
  const frameH = Math.max(16, ch - padY * 2);
  const frameX = cx + padX;
  const frameY = cy + padY;
  const cornerR = composing ? Math.round(Math.min(frameW, frameH) * radiusFrac) : 0;

  // ── Transition-in effect for the active clip ───────────────────────────────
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
  if (transition && transition.kind !== 'none') {
    applyTransition(ctx, transition.kind, transitionProgress, width, height);
  }
  // Per-clip colour filter (CapCut Filters/Adjust) — composes with any
  // transition blur set above. Backdrop stays unfiltered by design.
  const clipFilter = composeClipFilter(activeClip);
  if (clipFilter !== 'none') {
    ctx.filter = !ctx.filter || ctx.filter === 'none' ? clipFilter : `${ctx.filter} ${clipFilter}`;
  }

  // ── Motion FX: a timed transform around the composed frame ────────────────
  const motionFx = activeMotionFx(activeClip, t);
  const motion = motionFx.length ? sampleMotionFxStack(motionFx, t) : null;

  // Eye on the Video track hides the program picture; lanes above it, overlays
  // and captions still export (so titles over a background keep working).
  const v1Hidden = Boolean(project.tracks?.find((tr) => tr.id === 'V1')?.hidden);
  const paintFrame = (target: CanvasRenderingContext2D) => {
    if (v1Hidden) return;
    // A gap has no clip: there is no frame to draw, so the backdrop alone shows
    // through. Without this guard the last decoded frame stayed on screen.
    if (!activeClip) return;
    drawRegion(target, frameSource, frameCrop.sx, frameCrop.sy, frameCrop.sw, frameCrop.sh, frameX, frameY, frameW, frameH, cornerR);
  };

  // Composed frame: rounded clip + drop shadow over the backdrop
  ctx.save();
  if (motion && (motion.scale !== 1 || motion.dx || motion.dy || motion.rotate)) {
    const mcx = frameX + frameW / 2;
    const mcy = frameY + frameH / 2;
    ctx.translate(mcx + motion.dx * width, mcy + motion.dy * height);
    if (motion.rotate) ctx.rotate((motion.rotate * Math.PI) / 180);
    if (motion.scale !== 1) ctx.scale(motion.scale, motion.scale);
    ctx.translate(-mcx, -mcy);
  }
  if (hasCutout(activeClip) && activeClip) {
    // VN Cutout: replace / blur the background behind the person.
    const cutScratch = document.createElement('canvas');
    const cutCtx = cutScratch.getContext('2d');
    const ok = cutCtx
      ? await drawCutout(ctx, activeClip, pictureSource as HTMLVideoElement, sourceT, frameW, frameH, cutScratch, cutCtx, (target) => paintFrame(target))
      : false;
    if (!ok) {
      // No mask (offline / unsupported) — draw the normal frame so the export
      // is never lost over a missing segmentation model.
      if (cornerR > 0 || shadowStrength > 0 || padFrac > 0) {
        ctx.save();
        if (shadowStrength > 0) {
          ctx.shadowColor = `rgba(0,0,0,${0.55 * shadowStrength})`;
          ctx.shadowBlur = Math.round(60 * shadowStrength);
          ctx.shadowOffsetY = Math.round(22 * shadowStrength);
          ctx.fillStyle = 'rgba(0,0,0,1)';
          roundRectPath(ctx, frameX, frameY, frameW, frameH, cornerR);
          ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;
        }
        paintFrame(ctx);
        ctx.restore();
      } else {
        paintFrame(ctx);
      }
    }
  } else if (cornerR > 0 || shadowStrength > 0 || padFrac > 0) {
    if (shadowStrength > 0) {
      ctx.shadowColor = `rgba(0,0,0,${0.55 * shadowStrength})`;
      ctx.shadowBlur = Math.round(60 * shadowStrength);
      ctx.shadowOffsetY = Math.round(22 * shadowStrength);
      ctx.fillStyle = 'rgba(0,0,0,1)';
      roundRectPath(ctx, frameX, frameY, frameW, frameH, cornerR);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
    }
    paintFrame(ctx);
    if (cornerR > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.10)';
      ctx.lineWidth = Math.max(1, Math.round(height * 0.0012));
      roundRectPath(ctx, frameX + 0.5, frameY + 0.5, frameW - 1, frameH - 1, cornerR);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    paintFrame(ctx);
  }
  ctx.restore();
  ctx.filter = 'none';

  // ── Pointer + click ring ──────────────────────────────────────────────────
  // Samples are normalised to the captured window, so they map straight onto
  // the composed frame box. Skipped during a gap, where there is no picture to
  // point at.
  if (activeClip && hasCursor(project.cursorTrack)) {
    ctx.save();
    ctx.beginPath();
    roundRectPath(ctx, frameX, frameY, frameW, frameH, cornerR);
    ctx.clip();
    ctx.translate(frameX, frameY);
    drawCursor(ctx, project.cursorTrack, t, frameW, frameH);
    ctx.restore();
  }

  // ── Mosaic / privacy patches (VN-style) ───────────────────────────────────
  const mosaicRegions = activeMosaic(activeClip);
  if (mosaicRegions.length) {
    // Regions are authored in frame space; map them onto the output canvas.
    const mapped = mosaicRegions.map((r) => ({
      ...r,
      x: (frameX + r.x * frameW) / width,
      y: (frameY + r.y * frameH) / height,
      width: (r.width * frameW) / width,
      height: (r.height * frameH) / height,
    }));
    drawMosaicRegions(ctx, mapped, width, height);
  }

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
    const mask = await getPersonMask(pictureSource as HTMLVideoElement, sourceT * 1000);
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
      if (clipFilter !== 'none') personCtx.filter = clipFilter;
      drawRegion(personCtx, frameSource, frameCrop.sx, frameCrop.sy, frameCrop.sw, frameCrop.sh, frameX, frameY, frameW, frameH, cornerR);
      personCtx.filter = 'none';
      personCtx.globalCompositeOperation = 'destination-in';
      personCtx.imageSmoothingEnabled = true;
      personCtx.imageSmoothingQuality = 'high';
      if (regionCrop || regionRot || regionFlipH || regionFlipV) {
        // Map the crop window into mask space so person and frame stay aligned
        const ms = maskCanvas.width / vw;
        const mh = maskCanvas.height / vh;
        drawRegion(personCtx, maskCanvas, frameCrop.sx * ms, frameCrop.sy * mh, frameCrop.sw * ms, frameCrop.sh * mh, frameX, frameY, frameW, frameH, 0);
      } else {
        personCtx.drawImage(maskCanvas, frameX, frameY, frameW, frameH);
      }
      personCtx.restore();

      ctx.drawImage(personCanvas, 0, 0);
    } else if (settings.greenScreen) {
      throw new Error(
        'Green-screen export could not isolate the person in this browser — neither the remote model nor the bundled offline engine produced a mask. Try Chrome/Edge, or disable green screen.',
      );
    }
  }

  // ── Split-screen / collage ───────────────────────────────────────────
  // Everything drawn so far (V1 + person pass) becomes one cell source; V2..V5
  // cells come straight from their videos. Runs before overlays/captions so
  // text wraps the collage instead of being sliced by it.
  if (project.split && project.split.layout !== 'none') {
    // One reusable scratch buffer — allocating a canvas per frame would
    // pressure the GPU path on long exports.
    const splitScratch = splitScratchCanvasRef ?? (splitScratchCanvasRef = document.createElement('canvas'));
    await compositeSplit(
      ctx,
      project,
      t,
      width,
      height,
      splitScratch,
      seekTrackVideo,
      (itemId) => {
        for (const lane of ensureTracks(project)) {
          if (lane.kind !== 'video' || lane.id === 'V1') continue;
          const found = lane.items.find((it) => it.id === itemId);
          if (found) return found;
        }
        return null;
      },
    );
  }

  // ── Adjustment layers — grade everything drawn below, before overlays ──
  const adjustments = activeAdjustments(project, t);
  if (adjustments.length) applyAdjustments(ctx, adjustments, width, height);

  // ── Detail pass (Unsharp mask) — crisp edges when exporting above capture
  if (hasSharpen(settings)) applySharpen(ctx, settings.sharpen ?? 0, width, height);

  // ── Extra video tracks V2..V5 (above V1 + person, below PiP) ──
  const splitActive = Boolean(project.split && project.split.layout !== 'none');
  // `hidden` is the eye (visibility); `muted` only concerns audio. Gating video
  // on `muted` meant a hidden lane still exported and a muted lane vanished.
  if (!splitActive && project.tracks?.some((tr) => tr.kind === 'video' && tr.id !== 'V1' && tr.items.length && !tr.hidden)) {
    await drawVideoTracks(ctx, project, t, width, height);
  }

  // ── Picture-in-picture (above video+person, below stickers & captions) ──
  if (project.pip?.length) {
    await drawPipClips(ctx, project.pip, t, width, height);
  }

  // ── Overlays (stickers / GIFs / shapes) — above pip, below captions ──
  if (project.overlays?.length) {
    await drawOverlays(ctx, project.overlays, t, width, height);
  }

  // ── Transition colour / tint overlay ───────────────────────────────────────
  if (transition && transition.kind !== 'none') {
    const tint = transitionOverlay(transition.kind, transitionProgress);
    if (tint) {
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }

  // ── Captions ───────────────────────────────────────────────────────────────
  // Capify "Captions > Over them": by default captions sit above the video but
  // below PiP/overlays (as they always have). When enabled they are painted last.
  const captionsOverLayers = Boolean(project.captionSettings?.overLayers);
  const captionAnchor = project.captionSettings?.y;
  const paintCaptions = () => {
    if (!settings.burnCaptions) return;
      if (settings.secondaryLayer) {
        const secondary = project.captions.find(
          (s) =>
            s.layer === 'secondary' &&
            t >= s.words[0]?.start - 0.1 &&
            t <= (s.words[s.words.length - 1]?.end ?? 0) + 0.15,
        );
        if (secondary) {
          drawCaptionSegment(ctx, secondary, t, { width, height, fontScale: 1.0, fontFamily, layer: 'secondary', timing: captionTiming, anchor: captionAnchor });
        }
        // Stack any extra translation layers above (layer3..layer5)
        for (const layerId of LAYER_STACK) {
          if (layerId === 'primary' || layerId === 'secondary') continue;
          const extra = project.captions.find(
            (s) =>
              s.layer === layerId &&
              t >= s.words[0]?.start - 0.1 &&
              t <= (s.words[s.words.length - 1]?.end ?? 0) + 0.15,
          );
          if (extra) {
            drawCaptionSegment(ctx, extra, t, { width, height, fontScale: 1.0, fontFamily, layer: layerId, timing: captionTiming, anchor: captionAnchor });
          }
        }
      }
      if (primary && !settings.textBehindPerson) {
        drawCaptionSegment(ctx, primary, t, { width, height, fontScale: 1.0, fontFamily, layer: 'primary', timing: captionTiming, anchor: captionAnchor });
      }
  };
  if (!captionsOverLayers) paintCaptions();

  // ── Captions painted above the layers ─────────────────────────────────────
  if (captionsOverLayers) paintCaptions();

  // ── Text templates (designed cards) ────────────────────────────────────────
  if (project.textTemplate) {
    drawTextTemplate(ctx, project.textTemplate, { width, height, time: t });
  }

  // ── Fade to black (Capify: video fade at the end) ──────────────────────────
  // Applied last so it also darkens captions and overlays, and exported.
  const fade = Math.max(0, Math.min(5, project.fadeToBlack ?? 0));
  if (fade > 0) {
    const total = Math.max(0.001, project.duration ?? t);
    const remaining = total - t;
    if (remaining < fade) {
      const k = Math.max(0, Math.min(1, 1 - remaining / fade));
      ctx.save();
      ctx.globalAlpha = k;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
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
