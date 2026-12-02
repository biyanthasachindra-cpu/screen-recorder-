// Automatic zoom-to-important-content generation.
// Driven by speech timing: zooms land on the words speech makes important.

import type { CaptionWord, ZoomKeyframe } from '../../types';
import { uid } from '../captions/srt';

export type ZoomIntensity = 'subtle' | 'dynamic' | 'bold';

const SCALE: Record<ZoomIntensity, number> = { subtle: 1.18, dynamic: 1.32, bold: 1.5 };

interface Sentence {
  words: CaptionWord[];
  start: number;
  end: number;
}

function toSentences(words: CaptionWord[]): Sentence[] {
  const sentences: Sentence[] = [];
  let current: CaptionWord[] = [];
  const flush = () => {
    if (!current.length) return;
    sentences.push({ words: current, start: current[0].start, end: current[current.length - 1].end });
    current = [];
  };
  for (const w of words) {
    if (current.length) {
      const gap = w.start - current[current.length - 1].end;
      if (gap > 0.85) flush();
    }
    current.push(w);
    if (/[.!?।]$/.test(w.text.trim())) flush();
  }
  flush();
  return sentences;
}

function keywordOf(words: CaptionWord[]): CaptionWord {
  // Strong candidates: numbers, ALLCAPS, very long words; else the longest word.
  const score = (w: CaptionWord) => {
    const t = w.text.trim();
    let s = t.length;
    if (/\d/.test(t)) s += 12;
    if (/^[A-Z0-9]{3,}$/.test(t)) s += 8;
    if (/^[A-Z][a-z]+[A-Z]/.test(t)) s += 4; // camelCase brand
    if ((w.confidence ?? 1) > 0.95) s += 1;
    return s;
  };
  return words.reduce((best, w) => (score(w) > score(best) ? w : best), words[0]);
}

export function generateAutoZooms(
  words: CaptionWord[],
  duration: number,
  intensity: ZoomIntensity = 'dynamic',
): ZoomKeyframe[] {
  if (!words.length || duration <= 0) return [];
  const maxScale = SCALE[intensity];
  const sentences = toSentences(words);
  const zooms: ZoomKeyframe[] = [];

  sentences.forEach((sentence, idx) => {
    const keyword = keywordOf(sentence.words);
    const tFocus = Math.max(0, keyword.start - 0.12);
    const tHoldEnd = Math.min(duration, Math.max(keyword.end, sentence.start + 0.9) + 0.55);
    const tOut = Math.min(duration, tHoldEnd + 0.45);

    // Deterministic pseudo-focus point: keeps cuts musical and camera-like.
    const fx = clamp(0.5 + Math.sin(idx * 2.35 + 0.8) * 0.17, 0.3, 0.7);
    const fy = clamp(0.44 + Math.cos(idx * 1.65 + 1.9) * 0.13, 0.3, 0.62);

    zooms.push({ id: uid('zoom'), time: Math.max(0, tFocus - 0.14), scale: 1, x: fx, y: fy, easing: 'smooth' });
    zooms.push({ id: uid('zoom'), time: tFocus + 0.1, scale: maxScale, x: fx, y: fy, easing: 'smooth' });
    zooms.push({ id: uid('zoom'), time: tHoldEnd, scale: maxScale, x: fx, y: fy, easing: 'smooth' });
    zooms.push({ id: uid('zoom'), time: tOut, scale: 1, x: fx, y: fy, easing: 'smooth' });
  });

  zooms.sort((a, b) => a.time - b.time);
  // De-jitter: collapse zoom blocks that start within 0.25s of each other.
  const merged: ZoomKeyframe[] = [];
  for (const z of zooms) {
    const last = merged[merged.length - 1];
    if (last && Math.abs(last.time - z.time) < 0.12 && Math.abs(last.scale - z.scale) < 0.02) continue;
    merged.push(z);
  }
  return merged;
}

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

export interface ZoomSample {
  scale: number;
  x: number;
  y: number;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

export function sampleZooms(zooms: ZoomKeyframe[], time: number): ZoomSample {
  if (!zooms.length) return { scale: 1, x: 0.5, y: 0.5 };
  const sorted = [...zooms].sort((a, b) => a.time - b.time);

  // Find surrounding keyframes
  let prev: ZoomKeyframe | null = null;
  let next: ZoomKeyframe | null = null;
  for (const z of sorted) {
    if (z.time <= time) prev = z;
    else { next = z; break; }
  }
  if (!prev) prev = sorted[0];
  if (!next) next = sorted[sorted.length - 1];

  if (prev === next) return { scale: prev.scale, x: prev.x, y: prev.y };
  const span = next.time - prev.time;
  const raw = span <= 0 ? 1 : (time - prev.time) / span;
  const eased = prev.easing === 'snap' ? (raw < 0.5 ? 0 : 1) : smoothstep(Math.min(1, Math.max(0, raw)));
  return {
    scale: prev.scale + (next.scale - prev.scale) * eased,
    x: prev.x + (next.x - prev.x) * eased,
    y: prev.y + (next.y - prev.y) * eased,
  };
}
