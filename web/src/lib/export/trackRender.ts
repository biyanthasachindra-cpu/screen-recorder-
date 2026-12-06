// Multi-track compositing for video lanes V2..V5.
//
// V1 (project.clips) is drawn by drawFrame as before; this module draws the
// higher lanes on top, bottom→top in lane order, honouring per-item opacity and
// position offsets. Audio lanes are mixed separately (see trackAudio).
//
// A single cached <video> per track item keeps seeking cheap during export.

import type { Project, TrackItem } from '../../types';
import { videoTracksTopDown } from '../timeline/tracks';

const videoCache = new Map<string, HTMLVideoElement>();

export function getTrackVideo(item: TrackItem): HTMLVideoElement {
  let v = videoCache.get(item.id);
  if (!v) {
    v = document.createElement('video');
    v.src = item.sourceUrl;
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.crossOrigin = 'anonymous';
    videoCache.set(item.id, v);
    return v;
  }
  if (v.src !== item.sourceUrl) {
    v.src = item.sourceUrl;
  }
  return v;
}

export function dropTrackVideo(itemId: string): void {
  videoCache.delete(itemId);
}

/** Local source time for a track item at timeline time t. */
export function trackSourceTime(item: TrackItem, t: number): number {
  return Math.max(0, item.sourceStart + (t - item.start) * (item.speed ?? 1));
}

export function seek(video: HTMLVideoElement, time: number): Promise<void> {
  if (Math.abs(video.currentTime - time) < 0.02) return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      video.removeEventListener('seeked', finish);
      resolve();
    };
    video.addEventListener('seeked', finish);
    try {
      video.currentTime = time;
    } catch {
      finish();
    }
    setTimeout(finish, 400);
  });
}

export interface TrackDrawOpts {
  /** Called before each item draw so the caller can update progress. */
  onBeforeDraw?: (item: TrackItem) => void;
}

/**
 * Draw all visible V2..V5 items on top of the current frame.
 * Call AFTER the V1 frame (+ person pass) and BEFORE overlays/captions.
 */
export async function drawVideoTracks(
  ctx: CanvasRenderingContext2D,
  project: Project,
  t: number,
  width: number,
  height: number,
  opts: TrackDrawOpts = {},
): Promise<void> {
  const lanes = videoTracksTopDown(project).filter((lane) => lane.id !== 'V1');
  if (!lanes.length) return;
  // Bottom → top: draw the lowest lane first so V5 ends up on top.
  for (const lane of [...lanes].reverse()) {
    if (lane.muted) continue;
    for (const item of lane.items) {
      if (t < item.start || t > item.end) continue;
      opts.onBeforeDraw?.(item);
      const video = getTrackVideo(item);
      if (video.readyState < 2) {
        await seek(video, trackSourceTime(item, t));
      }
      await seek(video, trackSourceTime(item, t));
      const vw = video.videoWidth || width;
      const vh = video.videoHeight || height;
      const scale = Math.max(width / vw, height / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      const dx = (width - dw) / 2 + item.offsetX * width;
      const dy = (height - dh) / 2 + item.offsetY * height;
      ctx.save();
      ctx.globalAlpha = item.opacity ?? 1;
      ctx.drawImage(video, dx, dy, dw, dh);
      ctx.restore();
    }
  }
}
