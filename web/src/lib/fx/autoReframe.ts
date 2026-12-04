// Auto-reframe pass: sample the source across a clip and follow the subject so
// a 16:9 recording survives a crop to 9:16 / 1:1 / 4:5 without cutting heads
// off. Uses the same MediaPipe person mask as background blur/green screen —
// the subject is whatever the segmenter keeps. Falls back to centre framing
// when segmentation is unavailable.

import type { VideoClip } from '../../types';
import { getPersonMask } from '../recorder/segmenter';
import { focusFromMask, focusAt, smoothFocusTrack } from '../frame/aspect';

export interface ReframeResult {
  perClip: Record<string, number>; // coarse focus (median) per clip
  usedMask: boolean;
}

/**
 * Analyse each clip and write a per-clip focus. Sampling is deliberately coarse
 * (≈3 Hz, capped at 24 frames/clip) so a 10-minute timeline stays quick.
 */
export async function analyzeReframe(
  video: HTMLVideoElement,
  clips: VideoClip[],
  onProgress?: (p: number) => void,
): Promise<ReframeResult> {
  const perClip: Record<string, number> = {};
  let usedMask = false;
  const total = Math.max(1, clips.length);
  for (let ci = 0; ci < clips.length; ci++) {
    const clip = clips[ci];
    const span = Math.max(0.1, clip.sourceEnd - clip.sourceStart);
    const frames = Math.min(24, Math.max(4, Math.round(span * 3)));
    const foci: number[] = [];
    for (let i = 0; i <= frames; i++) {
      const t = clip.sourceStart + (span * i) / frames;
      await new Promise<void>((resolve) => {
        const done = () => {
          video.removeEventListener('seeked', done);
          resolve();
        };
        video.addEventListener('seeked', done, { once: true });
        try {
          video.currentTime = Math.min(Math.max(0, t), Math.max(0, (video.duration || t) - 0.02));
        } catch {
          resolve();
        }
      });
      try {
        const mask = await getPersonMask(video, t * 1000);
        if (mask) {
          usedMask = true;
          foci.push(focusFromMask(mask, 0.5));
        } else {
          foci.push(0.5);
        }
      } catch {
        foci.push(0.5);
      }
      onProgress?.((ci + (i + 1) / (frames + 1)) / total);
    }
    const smoothed = smoothFocusTrack(foci, 5);
    // Median is a robust "where is the subject in this clip" answer.
    const sorted = [...smoothed].sort((a, b) => a - b);
    perClip[clip.id] = sorted[Math.floor(sorted.length / 2)] ?? 0.5;
  }
  return { perClip, usedMask };
}

/** Focus (0..1) to use at timeline time t for a clip, honouring its stored focus. */
export function focusForClip(clip: VideoClip | null | undefined, sourceT: number): number {
  if (!clip) return 0.5;
  // A stored track is optional; currently each clip carries a single value.
  return clip.reframeFocus ?? 0.5;
}

export { focusAt };
