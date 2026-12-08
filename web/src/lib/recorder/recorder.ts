// Browser screen recorder: getDisplayMedia + mic + webcam bubble,
// composited on a canvas, encoded with MediaRecorder.
// Auto-captures key frames during recording (scene-activity driven).

import { getPersonMask } from './segmenter';
import { normalizePointer, resolveCursorSurface, type SurfaceRect } from './cursorSurface';
import { uid } from '../captions/srt';
import type { CursorSample, FrameCapture } from '../../types';

export interface RecordingResult {
  blob: Blob;
  url: string;
  durationSec: number;
  width: number;
  height: number;
  frames: FrameCapture[];
  cursorTrack: CursorSample[];
}

export interface AnnotationPoint {
  x: number; // 0..1 of composite width
  y: number; // 0..1 of composite height
}

export type AnnotationTool = 'pen' | 'highlighter' | 'arrow' | 'rect';

export interface AnnotationStroke {
  id: string;
  tool: AnnotationTool;
  color: string;
  size: number; // stroke width in composite pixels
  points: AnnotationPoint[];
}

export interface RecorderCallbacks {
  onAutoFrame?: (frame: FrameCapture) => void;
  onLevel?: (level: number) => void; // 0..1 mic/system level for the meter UI
  onWebcamPreview?: (canvas: HTMLCanvasElement) => void;
}

export interface RecorderOptions {
  withMic: boolean;
  withSystemAudio: boolean;
  withWebcam: boolean;
  webcamBlur: boolean; // auto-blur the webcam background while you speak
  maxWidth: number; // composite canvas width (height derived)
}

const DEFAULT_OPTIONS: RecorderOptions = {
  withMic: true,
  withSystemAudio: true,
  withWebcam: true,
  webcamBlur: false,
  maxWidth: 1920,
};

export class ScreenRecorder {
  private screenStream: MediaStream | null = null;
  private micStream: MediaStream | null = null;
  private webcamStream: MediaStream | null = null;
  private screenVideo: HTMLVideoElement | null = null;
  private webcamVideo: HTMLVideoElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private canvasCtx: CanvasRenderingContext2D | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private rafId = 0;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private loopFrames: FrameCapture[] = [];
  private lastAutoCapture = 0;
  private activityScore = 0;
  private prevSample: ImageData | null = null;
  private startedAt = 0;
  private mimeType = 'video/webm';
  private options: RecorderOptions = DEFAULT_OPTIONS;
  private callbacks: RecorderCallbacks = {};
  /**
   * Where the captured surface sits on the virtual desktop, in CSS pixels of
   * the browser window. Pointer events only tell us window coordinates, so
   * without this the cursor overlay would be normalised to the window and land
   * in the wrong place whenever the capture is a monitor or a bigger window.
   * Null when the surface is exactly the window.
   */
  private cursorSurface: SurfaceRect | null = null;
  private webcamBlurMaskTimestamp = 0;

  async start(options: Partial<RecorderOptions>, callbacks: RecorderCallbacks = {}): Promise<void> {
    this.options = { ...DEFAULT_OPTIONS, ...options };
    this.callbacks = callbacks;

    // ── Sources ───────────────────────────────────────────────────────────────
    this.screenStream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        displaySurface: 'monitor',
        frameRate: { ideal: 30, max: 60 },
        width: { ideal: 3840 },
        height: { ideal: 2160 },
      } as MediaTrackConstraints,
      audio: this.options.withSystemAudio,
    });

    if (this.options.withMic) {
      try {
        this.micStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch (e) {
        console.warn('[recorder] microphone unavailable:', e);
      }
    }

    if (this.options.withWebcam) {
      try {
        this.webcamStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        });
      } catch (e) {
        console.warn('[recorder] webcam unavailable:', e);
      }
    }

    const screenTrack = this.screenStream.getVideoTracks()[0];
    const settings = screenTrack.getSettings();
    const srcW = settings.width ?? 1920;
    const srcH = settings.height ?? 1080;
    const scale = Math.min(1, this.options.maxWidth / srcW);
    const width = Math.round(srcW * scale);
    const height = Math.round(srcH * scale);
    this.cursorSurface = resolveCursorSurface(settings.displaySurface, srcW, srcH, {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      outerWidth: window.outerWidth,
      outerHeight: window.outerHeight,
      screenX: window.screenX,
      screenY: window.screenY,
      screenWidth: window.screen?.width,
      screenHeight: window.screen?.height,
    });

    this.screenVideo = document.createElement('video');
    this.screenVideo.srcObject = this.screenStream;
    this.screenVideo.muted = true;
    this.screenVideo.playsInline = true;
    await this.screenVideo.play();

    if (this.webcamStream) {
      this.webcamVideo = document.createElement('video');
      this.webcamVideo.srcObject = this.webcamStream;
      this.webcamVideo.muted = true;
      this.webcamVideo.playsInline = true;
      await this.webcamVideo.play();
    }

    // ── Composite canvas ─────────────────────────────────────────────────────
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.canvasCtx = this.canvas.getContext('2d')!;

    // ── Audio mix (system + mic) ─────────────────────────────────────────────
    this.audioCtx = new AudioContext();
    const dest = this.audioCtx.createMediaStreamDestination();
    const mixGain = this.audioCtx.createGain();
    mixGain.gain.value = 1;
    mixGain.connect(dest);

    const addSource = (stream: MediaStream | null) => {
      if (!stream || stream.getAudioTracks().length === 0) return;
      const src = this.audioCtx!.createMediaStreamSource(stream);
      const g = this.audioCtx!.createGain();
      g.gain.value = 1;
      src.connect(g);
      g.connect(mixGain);
      // Meter tap
      this.analyser = this.audioCtx!.createAnalyser();
      this.analyser.fftSize = 512;
      g.connect(this.analyser);
    };
    addSource(this.screenStream);
    addSource(this.micStream);

    // ── Recorder ─────────────────────────────────────────────────────────────
    const videoStream = this.canvas.captureStream(30);
    const combined = new MediaStream([...videoStream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
    this.mimeType = pickRecorderMime();
    this.recorder = new MediaRecorder(combined, {
      mimeType: this.mimeType,
      videoBitsPerSecond: width >= 3840 ? 45_000_000 : width >= 2560 ? 24_000_000 : width >= 1920 ? 12_000_000 : 6_000_000,
    });
    this.chunks = [];
    this.recorder.ondataavailable = (e) => {
      if (e.data?.size) this.chunks.push(e.data);
    };
    this.recorder.start(250);

    this.startedAt = performance.now();
    this.startCursorTracking();
    this.lastAutoCapture = 0;
    this.activityScore = 0;
    this.prevSample = null;

    // Stop when the user clicks the browser's "Stop sharing" chrome
    screenTrack.addEventListener('ended', () => {
      void this.stop().catch(() => {});
    });

    this.runCompositeLoop();
    this.runLevelMeter();
  }

  private runCompositeLoop() {
    const draw = async () => {
      this.rafId = requestAnimationFrame(draw);
      if (!this.canvas || !this.canvasCtx || !this.screenVideo) return;
      const ctx = this.canvasCtx;
      const { width, height } = this.canvas;
      ctx.drawImage(this.screenVideo, 0, 0, width, height);

      // ── Webcam bubble (with optional background blur) ──────────────────────
      if (this.webcamVideo && this.webcamVideo.readyState >= 2) {
        const bubbleSize = Math.round(Math.min(width, height) * 0.22);
        const margin = Math.round(bubbleSize * 0.12);
        const bx = width - bubbleSize - margin;
        const by = height - bubbleSize - margin;
        ctx.save();
        ctx.beginPath();
        ctx.arc(bx + bubbleSize / 2, by + bubbleSize / 2, bubbleSize / 2, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();

        if (this.options.webcamBlur) {
          // Blurred background inside the bubble
          ctx.save();
          ctx.filter = 'blur(18px) brightness(0.7)';
          ctx.drawImage(this.webcamVideo, bx, by, bubbleSize, bubbleSize);
          ctx.restore();
          // Sharp person on top
          const nowMs = performance.now();
          if (nowMs - this.webcamBlurMaskTimestamp > 90) {
            this.webcamBlurMaskTimestamp = nowMs;
            const mask = await getPersonMask(this.webcamVideo, Math.floor(nowMs));
            if (mask) {
              this.cachedMask = mask;
            }
          }
          if (this.cachedMask) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(bx + bubbleSize / 2, by + bubbleSize / 2, bubbleSize / 2, 0, Math.PI * 2);
            ctx.closePath();
            ctx.clip();
            // draw sharp video, keep only person
            const personCanvas = getScratchCanvas(bubbleSize);
            const pctx = personCanvas.getContext('2d')!;
            pctx.clearRect(0, 0, bubbleSize, bubbleSize);
            pctx.drawImage(this.webcamVideo, 0, 0, bubbleSize, bubbleSize);
            pctx.globalCompositeOperation = 'destination-in';
            pctx.drawImage(maskToCanvas(this.cachedMask, bubbleSize, bubbleSize), 0, 0, bubbleSize, bubbleSize);
            pctx.globalCompositeOperation = 'source-over';
            ctx.drawImage(personCanvas, bx, by);
            ctx.restore();
          } else {
            ctx.drawImage(this.webcamVideo, bx, by, bubbleSize, bubbleSize);
          }
        } else {
          ctx.drawImage(this.webcamVideo, bx, by, bubbleSize, bubbleSize);
        }
        ctx.restore();
        // Bubble ring
        ctx.save();
        ctx.beginPath();
        ctx.arc(bx + bubbleSize / 2, by + bubbleSize / 2, bubbleSize / 2 - 2, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(245,197,24,0.9)';
        ctx.lineWidth = Math.max(3, bubbleSize * 0.018);
        ctx.stroke();
        ctx.restore();
      }

      this.drawAnnotations(ctx, width, height);
      this.trackActivity();
      this.maybeAutoCapture();
    };
    draw();
  }

  /** Annotation strokes drawn during recording — persisted into the composite every frame. */
  public readonly annotations: AnnotationStroke[] = [];

  addAnnotationStroke(stroke: AnnotationStroke) {
    this.annotations.push(stroke);
  }

  clearAnnotations() {
    this.annotations.length = 0;
  }

  /** Delete any stroke whose points pass within `radiusNorm` of (nx, ny). Returns how many were removed. */
  eraseAt(nx: number, ny: number, radiusNorm = 0.035): number {
    const before = this.annotations.length;
    for (let i = this.annotations.length - 1; i >= 0; i--) {
      const hit = this.annotations[i].points.some(
        (pt) => Math.hypot(pt.x - nx, pt.y - ny) <= radiusNorm,
      );
      if (hit) this.annotations.splice(i, 1);
    }
    return before - this.annotations.length;
  }

  private drawAnnotations(ctx: CanvasRenderingContext2D, width: number, height: number) {
    if (!this.annotations.length) return;
    for (const stroke of this.annotations) {
      const pts = stroke.points;
      if (pts.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.size;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      if (stroke.tool === 'highlighter') {
        ctx.globalAlpha = 0.38;
      }
      ctx.beginPath();
      if (stroke.tool === 'arrow') {
        const a = pts[0];
        const b = pts[pts.length - 1];
        const ax = a.x * width, ay = a.y * height, bx = b.x * width, by = b.y * height;
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
        // Arrowhead
        const angle = Math.atan2(by - ay, bx - ax);
        const headLen = Math.max(18, stroke.size * 3.2);
        const spread = Math.PI / 6.5;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx - headLen * Math.cos(angle - spread), by - headLen * Math.sin(angle - spread));
        ctx.moveTo(bx, by);
        ctx.lineTo(bx - headLen * Math.cos(angle + spread), by - headLen * Math.sin(angle + spread));
        ctx.stroke();
      } else if (stroke.tool === 'rect') {
        const xs = pts.map((p) => p.x * width);
        const ys = pts.map((p) => p.y * height);
        const x0 = Math.min(...xs), x1 = Math.max(...xs);
        const y0 = Math.min(...ys), y1 = Math.max(...ys);
        ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
      } else {
        ctx.moveTo(pts[0].x * width, pts[0].y * height);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x * width, pts[i].y * height);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private cachedMask: { data: Uint8Array; width: number; height: number } | null = null;
  private cursorTrack: CursorSample[] = [];
  private lastMoveAt = 0;
  private onPointerMove = (e: PointerEvent) => {
    const now = performance.now();
    if (now - this.lastMoveAt < 40) return; // ~25 Hz is plenty for zoom targeting
    this.lastMoveAt = now;
    this.cursorTrack.push(this.sample(e.clientX, e.clientY, false));
  };
  private onPointerDown = (e: PointerEvent) => {
    this.cursorTrack.push(this.sample(e.clientX, e.clientY, true));
  };
  private sample(clientX: number, clientY: number, click: boolean): CursorSample {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    // Map window coordinates into the captured surface so the pointer lands on
    // the same pixel it did while recording, even when the capture is a
    // monitor or the whole browser window rather than the tab.
    const pos = normalizePointer(clientX, clientY, this.cursorSurface, w, h);
    return {
      x: pos.x,
      y: pos.y,
      t: (performance.now() - this.startedAt) / 1000,
      click,
    };
  }
  private startCursorTracking() {
    this.cursorTrack = [];
    this.lastMoveAt = 0;
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    window.addEventListener('pointerdown', this.onPointerDown, { passive: true });
  }
  private stopCursorTracking(): CursorSample[] {
    this.cursorSurface = null;
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerdown', this.onPointerDown);
    return this.cursorTrack;
  }

  private trackActivity() {
    if (!this.canvas || !this.canvasCtx) return;
    // Coarse 48x27 grayscale sample diff → scene activity score
    const scratch = getScratchCanvas(48, 27);
    const sctx = scratch.getContext('2d', { willReadFrequently: true })!;
    sctx.drawImage(this.canvas, 0, 0, 48, 27);
    const sample = sctx.getImageData(0, 0, 48, 27);
    if (this.prevSample) {
      let diff = 0;
      const a = sample.data, b = this.prevSample.data;
      for (let i = 0; i < a.length; i += 16) diff += Math.abs(a[i] - b[i]);
      this.activityScore = this.activityScore * 0.92 + Math.min(255, diff / (a.length / 16)) * 0.08;
    }
    this.prevSample = sample;
  }

  private maybeAutoCapture() {
    const now = performance.now();
    if (now - this.lastAutoCapture < 1500) return;
    if (this.activityScore < 26) return; // quiet screen — don't spam
    this.lastAutoCapture = now;
    const dataUrl = this.captureFrameDataUrl(640, 0.82);
    if (!dataUrl) return;
    const frame: FrameCapture = {
      id: uid('frame'),
      at: (performance.now() - this.startedAt) / 1000,
      dataUrl,
      auto: true,
      label: `Auto frame @ ${((performance.now() - this.startedAt) / 1000).toFixed(1)}s`,
    };
    this.loopFrames.push(frame);
    if (this.loopFrames.length > 24) this.loopFrames.shift();
    this.callbacks.onAutoFrame?.(frame);
  }

  captureFrameDataUrl(maxWidth = 1280, quality = 0.9): string | null {
    if (!this.canvas) return null;
    const scale = Math.min(1, maxWidth / this.canvas.width);
    const scratch = document.createElement('canvas');
    scratch.width = Math.round(this.canvas.width * scale);
    scratch.height = Math.round(this.canvas.height * scale);
    scratch.getContext('2d')!.drawImage(this.canvas, 0, 0, scratch.width, scratch.height);
    return scratch.toDataURL('image/jpeg', quality);
  }

  captureFrameManual(label?: string): FrameCapture | null {
    const dataUrl = this.captureFrameDataUrl(1280, 0.9);
    if (!dataUrl) return null;
    const frame: FrameCapture = {
      id: uid('frame'),
      at: (performance.now() - this.startedAt) / 1000,
      dataUrl,
      auto: false,
      label: label ?? `Frame @ ${((performance.now() - this.startedAt) / 1000).toFixed(1)}s`,
    };
    this.loopFrames.push(frame);
    return frame;
  }

  private runLevelMeter() {
    const tick = () => {
      if (!this.analyser) return;
      const data = new Uint8Array(this.analyser.fftSize);
      this.analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / data.length);
      this.callbacks.onLevel?.(Math.min(1, rms * 2.6));
      requestAnimationFrame(tick);
    };
    if (this.analyser) tick();
  }

  getCanvas(): HTMLCanvasElement | null {
    return this.canvas;
  }

  async stop(): Promise<RecordingResult | null> {
    cancelAnimationFrame(this.rafId);
    const cursorTrack = this.stopCursorTracking();
    const recorder = this.recorder;
    if (!recorder || recorder.state === 'inactive') return null;

    const stopped = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });
    recorder.stop();
    await stopped;

    this.screenStream?.getTracks().forEach((t) => t.stop());
    this.micStream?.getTracks().forEach((t) => t.stop());
    this.webcamStream?.getTracks().forEach((t) => t.stop());
    this.screenVideo?.pause();
    this.webcamVideo?.pause();
    await this.audioCtx?.close().catch(() => {});

    const blob = new Blob(this.chunks, { type: this.mimeType });
    const url = URL.createObjectURL(blob);
    const durationSec = (performance.now() - this.startedAt) / 1000;

    return {
      blob,
      url,
      durationSec,
      width: this.canvas?.width ?? 1920,
      height: this.canvas?.height ?? 1080,
      frames: this.loopFrames,
      cursorTrack,
    };
  }
}

// ── Scratch canvases & mask helpers ──────────────────────────────────────────
const scratchCache = new Map<string, HTMLCanvasElement>();
function getScratchCanvas(w: number, h = Math.round(w * 9 / 16)): HTMLCanvasElement {
  const key = `${w}x${h}`;
  let c = scratchCache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    scratchCache.set(key, c);
  }
  return c;
}

function maskToCanvas(mask: { data: Uint8Array; width: number; height: number }, w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = mask.width;
  canvas.height = mask.height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(mask.width, mask.height);
  for (let i = 0; i < mask.data.length; i++) {
    img.data[i * 4] = 255;
    img.data[i * 4 + 1] = 255;
    img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = mask.data[i] ? 255 : 0;
  }
  ctx.putImageData(img, 0, 0);
  void w; void h;
  return canvas;
}

function pickRecorderMime(): string {
  const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c)) return c;
  }
  return 'video/webm';
}

export async function importMediaFile(file: File): Promise<{ url: string; durationSec: number; name: string }> {
  const url = URL.createObjectURL(file);
  const durationSec = await new Promise<number>((resolve) => {
    const v = document.createElement('video');
    v.src = url;
    v.addEventListener('loadedmetadata', () => resolve(isFinite(v.duration) ? v.duration : 0), { once: true });
    v.addEventListener('error', () => resolve(0), { once: true });
  });
  return { url, durationSec, name: file.name };
}
