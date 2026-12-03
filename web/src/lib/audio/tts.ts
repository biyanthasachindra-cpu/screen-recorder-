// AI voiceover via Gemini text-to-speech — the creator's own Google AI Studio
// key, browser → Google directly. Returns raw 16-bit LE PCM at 24 kHz mono,
// decoded in-browser into an AudioBuffer. Buffers live in a module-level
// cache (never serialised into the project JSON); project state keeps only
// the cue metadata (text, voice, position, duration).

import { readGeminiKey } from '../captions/gemini';
import { getSharedAudioContext } from './sfx';

const TTS_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent';

export interface GeminiVoice {
  id: string;
  label: string;
}

export const GEMINI_VOICES: GeminiVoice[] = [
  { id: 'Kore', label: 'Kore — calm, even' },
  { id: 'Aoede', label: 'Aoede — warm, breezy' },
  { id: 'Leda', label: 'Leda — bright, youthful' },
  { id: 'Puck', label: 'Puck — upbeat, energetic' },
  { id: 'Fenrir', label: 'Fenrir — firm, confident' },
  { id: 'Orus', label: 'Orus — clear, neutral' },
  { id: 'Zephyr', label: 'Zephyr — airy, light' },
  { id: 'Charon', label: 'Charon — deep, steady' },
];

export const TTS_SAMPLE_RATE = 24000;

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/\s/g, '');
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Decode little-endian 16-bit PCM into normalised float samples. */
export function pcm16ToFloat32(bytes: Uint8Array): Float32Array {
  const frames = Math.floor(bytes.byteLength / 2);
  const view = new DataView(bytes.buffer, bytes.byteOffset, frames * 2);
  const out = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

const cache = new Map<string, AudioBuffer>();
export function cacheVoiceover(id: string, buffer: AudioBuffer): void {
  cache.set(id, buffer);
}
export function getCachedVoiceover(id: string): AudioBuffer | undefined {
  return cache.get(id);
}
export function dropCachedVoiceover(id: string): void {
  cache.delete(id);
}

export interface SynthesizedVoiceover {
  buffer: AudioBuffer;
  duration: number;
}

/** Speak `text` with the chosen prebuilt Gemini voice. Throws with a readable message on failure. */
export async function synthesizeVoiceover(text: string, voiceId: string): Promise<SynthesizedVoiceover> {
  const key = readGeminiKey();
  if (!key) throw new Error('Add your Gemini API key on the AI Models page first');
  const trimmed = text.trim();
  if (!trimmed) throw new Error('Write something for the voice to say');

  const res = await fetch(TTS_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: trimmed }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceId } },
        },
      },
    }),
  });

  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 300);
    throw new Error(`Gemini TTS failed (HTTP ${res.status})${detail ? `: ${detail}` : ''}`);
  }

  const payload = (await res.json()) as {
    candidates?: { content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] } }[];
  };
  const part = payload.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  const b64 = part?.inlineData?.data;
  if (!b64) throw new Error('Gemini TTS returned no audio — try a different voice or shorter text');

  const floats = pcm16ToFloat32(base64ToBytes(b64));
  if (!floats.length) throw new Error('Gemini TTS returned empty audio');

  const ctx = getSharedAudioContext();
  if (ctx.state === 'suspended') await ctx.resume();
  const buffer = ctx.createBuffer(1, floats.length, TTS_SAMPLE_RATE);
  buffer.getChannelData(0).set(floats);
  return { buffer, duration: buffer.duration };
}
