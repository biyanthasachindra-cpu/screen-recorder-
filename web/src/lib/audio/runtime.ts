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

/** Drop every stabilisation track. Clip ids are not reused across projects. */
export function clearAllMotionKnots(): void {
  motionCache.clear();
}

/** Processed program audio (denoise + voice effect applied) for export. */
const processedAudio = new Map<string, AudioBuffer>();
/**
 * Fingerprint of the settings a prepared buffer was built from. Processing is
 * expensive, so the buffer is built on demand — which means it can go stale
 * the moment a slider moves. Export must never mix a buffer that no longer
 * matches what the panel says, so each buffer remembers what it was made from.
 */
const processedAudioKey = new Map<string, string>();

export function setAudioProcessing(key: string, buffer: AudioBuffer, source: string): void {
  processedAudio.set(key, buffer);
  processedAudioKey.set(key, source);
}

export function getAudioProcessing(key: string): AudioBuffer | null {
  return processedAudio.get(key) ?? null;
}

/** True when a prepared buffer exists and still matches `source`. */
export function audioProcessingIsCurrent(key: string, source: string): boolean {
  return processedAudio.has(key) && processedAudioKey.get(key) === source;
}

export function clearAudioProcessing(key?: string): void {
  if (key) { processedAudio.delete(key); processedAudioKey.delete(key); }
  else { processedAudio.clear(); processedAudioKey.clear(); }
}
