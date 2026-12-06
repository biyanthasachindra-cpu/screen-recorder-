// Audio-lane mixing for A1..A5.
//
// Each audio-track item points at a media URL (blob: for imports, http(s): for
// user-supplied music). At export time we decode it once with the export
// AudioContext, cache the PCM by URL, and schedule it on the media-stream
// destination alongside the program audio, music bed and voiceover.
//
// Scheduling maths
//   when   = now + lead + max(0, item.start - at)
//   skip   = max(0, at - item.start) + sourceStart
//   length = item.end - max(item.start, at)
// so an item that starts before the export window is entered mid-way, and an
// item's `speed` is approximated by scaling the buffer playback rate.

import type { Project } from '../../types';
import { audioTracks } from '../timeline/tracks';

const bufferCache = new Map<string, AudioBuffer>();

export function dropTrackAudio(url: string): void {
  bufferCache.delete(url);
}

/** Decode (and memoise) the PCM for one audio-track item. */
export async function getTrackAudioBuffer(
  ctx: BaseAudioContext,
  url: string,
): Promise<AudioBuffer | null> {
  if (!url) return null;
  const hit = bufferCache.get(url);
  if (hit) return hit;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const bytes = await res.arrayBuffer();
    const buf = await ctx.decodeAudioData(bytes);
    bufferCache.set(url, buf);
    return buf;
  } catch (e) {
    console.warn('[export] could not decode audio-lane item — skipping it', url, e);
    return null;
  }
}

export interface StartedTrackAudio {
  id: string;
  node: AudioBufferSourceNode;
  gain: GainNode;
}

/**
 * Schedule every audible A1..A5 item into `destination`.
 * `at` is the timeline second the export begins at (normally 0).
 * Returns the started nodes so the caller can stop them on cancel.
 */
export async function startAudioTracks(
  audioCtx: AudioContext,
  project: Project,
  destination: AudioNode,
  at = 0,
): Promise<StartedTrackAudio[]> {
  const tracks = audioTracks(project);
  if (!tracks.length) return [];
  const started: StartedTrackAudio[] = [];
  const lead = 0.05;

  for (const track of tracks) {
    if (track.muted) continue;
    for (const item of track.items) {
      if (item.muted) continue;
      if (item.end <= at) continue;
      const buffer = await getTrackAudioBuffer(audioCtx, item.sourceUrl);
      if (!buffer) continue;

      const speed = Math.min(16, Math.max(0.1, item.speed ?? 1));
      const skip = Math.max(0, at - item.start) + Math.max(0, item.sourceStart ?? 0);
      const length = Math.max(0, item.end - Math.max(item.start, at));
      if (length <= 0.01) continue;
      if (skip >= buffer.duration) continue;

      const node = audioCtx.createBufferSource();
      node.buffer = buffer;
      node.playbackRate.value = speed;
      const gain = audioCtx.createGain();
      const level = Math.min(2, Math.max(0, (item.volume ?? 1) * (item.gain ?? 1)));
      gain.gain.value = level;
      node.connect(gain).connect(destination);

      const when = audioCtx.currentTime + lead + Math.max(0, item.start - at);
      const maxLen = Math.max(0.05, buffer.duration - skip);
      try {
        node.start(when, skip, Math.min(maxLen, length * speed));
      } catch (e) {
        console.warn('[export] audio-lane item could not start — skipping', item.id, e);
        continue;
      }
      started.push({ id: item.id, node, gain });
    }
  }
  return started;
}

export function stopAudioTracks(started: StartedTrackAudio[]): void {
  for (const s of started) {
    try {
      s.node.stop();
    } catch {
      /* already ended */
    }
    try {
      s.gain.disconnect();
    } catch {
      /* already disconnected */
    }
  }
}
