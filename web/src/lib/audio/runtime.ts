// Runtime caches shared between the editor and the exporter.
//
// Motion knots (stabilisation) and processed-audio buffers cannot live in the
// project JSON: knots are large and PCM is huge. They follow the same pattern
// as the imported-audio / voiceover PCM caches — a module-level Map keyed by
// clip id, populated when the user analyses/prepares in the editor and read by
// the exporter. Page reload → re-run the analysis (the UI says so).

import type { MotionKnot } from '../fx/stabilize';

const motionCache = new Map<string, MotionKnot[]>();

export function setMotionKnots(clipId: string, knots: MotionKnot[]): void {
  motionCache.set(clipId, knots);
}

export function getMotionKnots(clipId: string): MotionKnot[] | null {
  return motionCache.get(clipId) ?? null;
}

export function clearMotionKnots(clipId: string): void {
  motionCache.delete(clipId);
}

/** Processed program audio (denoise + voice effect applied) for export. */
const processedAudio = new Map<string, AudioBuffer>();

export function setAudioProcessing(key: string, buffer: AudioBuffer): void {
  processedAudio.set(key, buffer);
}

export function getAudioProcessing(key: string): AudioBuffer | null {
  return processedAudio.get(key) ?? null;
}

export function clearAudioProcessing(key?: string): void {
  if (key) processedAudio.delete(key);
  else processedAudio.clear();
}
