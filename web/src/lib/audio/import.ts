// Imported audio clips (music / voice recordings / SFX beds) — decoded
// in-browser via the shared AudioContext; PCM kept in a module-level cache
// keyed by clip id (project JSON stores only metadata).

import { getSharedAudioContext } from './sfx';

export interface ImportedAudioMeta {
  id: string;
  name: string;
  at: number;      // timeline seconds
  duration: number;
  gain: number;    // 0..1.5
}

const cache = new Map<string, AudioBuffer>();

export async function decodeAudioFile(file: File): Promise<AudioBuffer> {
  const ctx = getSharedAudioContext();
  const bytes = await file.arrayBuffer();
  // decodeAudioData detaches the buffer; copy for safety across browsers
  return ctx.decodeAudioData(bytes.slice(0));
}

export function cacheAudioClip(id: string, buffer: AudioBuffer): void {
  cache.set(id, buffer);
}

export function getCachedAudioClip(id: string): AudioBuffer | undefined {
  return cache.get(id);
}

export function dropCachedAudioClip(id: string): void {
  cache.delete(id);
}
