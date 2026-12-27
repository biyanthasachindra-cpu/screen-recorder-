// Phrase-aware automatic caption segmentation — browser port of Capptivo's auto-caption
// engine (https://github.com/SECHAK-AG/capptivo, MIT License, Copyright (c) 2026 idboussadel).
// Adapted to FrameCast's CaptionWord/CaptionSegment model (seconds on the model boundary,
// milliseconds internally) and to browser audio (RMS silence detection replaces ffmpeg).
// Ported algorithms: endsSentence (incl. Sinhala danda + abbreviations), hallucination drop,
// phrase building on sentence ends / pauses / acoustic silences / duration cap, short-caption
// merging, neighbour-capped edge padding.

import type { CaptionSegment, CaptionWord } from '../../types';
import { uid } from './srt';

export interface SilenceIntervalMs {
  startMs: number;
  endMs: number; // Infinity for a trailing silence
}

// ── Browser silence detection (RMS) — equivalent of `silencedetect=noise=-30dB:d=0.5` ──
export function detectSilencesRms(
  samples: Float32Array,
  sampleRate = 16000,
  noiseFloorDb = -30,
  minSilenceMs = 500,
): SilenceIntervalMs[] {
  const threshold = Math.pow(10, noiseFloorDb / 20);
  const windowMs = 50;
  const win = Math.max(1, Math.floor((sampleRate * windowMs) / 1000));
  const intervals: SilenceIntervalMs[] = [];
  let silenceStart: number | null = null;

  for (let i = 0; i < samples.length; i += win) {
    let sum = 0;
    const end = Math.min(samples.length, i + win);
    for (let j = i; j < end; j++) sum += samples[j] * samples[j];
    const rms = Math.sqrt(sum / Math.max(1, end - i));
    const tMs = (i / sampleRate) * 1000;
    if (rms < threshold) {
      if (silenceStart === null) silenceStart = tMs;
    } else if (silenceStart !== null) {
      if (tMs - silenceStart >= minSilenceMs) {
        intervals.push({ startMs: Math.round(silenceStart), endMs: Math.round(tMs) });
      }
      silenceStart = null;
    }
  }
  if (silenceStart !== null) {
    const tMs = (samples.length / sampleRate) * 1000;
    if (tMs - silenceStart >= minSilenceMs) {
      intervals.push({ startMs: Math.round(silenceStart), endMs: Math.round(tMs) });
    }
  }
  return intervals.sort((a, b) => a.startMs - b.startMs);
}

// ── Sentence boundary detection (ported, extended with Sinhala danda) ─────────
const SENTENCE_END = /[.?!…。！？।॥]$/;
const TRAILING_CLOSERS = /[)\]}"'”’»」』）】］｝>]+$/u;
const ABBREVIATIONS = new Set([
  'mr', 'mrs', 'ms', 'dr', 'prof', 'sr', 'jr', 'st', 'vs', 'etc',
]);

function isAbbreviation(text: string): boolean {
  const trimmed = text.trim().replace(TRAILING_CLOSERS, '').trim();
  if (!trimmed.endsWith('.')) return false;
  const core = trimmed.slice(0, -1).toLowerCase();
  if (core.length === 0) return false;
  if (/^[a-z]$/.test(core) || /^[a-z](\.[a-z])+$/.test(core)) return true;
  return ABBREVIATIONS.has(core);
}

export function endsSentence(text: string): boolean {
  const trimmed = text.trim().replace(TRAILING_CLOSERS, '').trim();
  if (!SENTENCE_END.test(trimmed)) return false;
  return !isAbbreviation(text);
}

// ── Word-gap / silence helpers (ported) ───────────────────────────────────────
export interface PhraseOptions {
  pauseMs?: number;        // word gap that splits a phrase (default 700 ms)
  splitSilenceMs?: number; // acoustic silence that also splits (default 1500 ms)
  edgePadMs?: number;      // padding kept around each phrase (default 80 ms)
  maxPhraseMs?: number;    // runaway phrase cap (default 12000 ms)
  minCaptionMs?: number;   // short-caption merge threshold (default 800 ms)
  mergeGapMs?: number;     // max gap for merging short captions (default 400 ms)
  maxMergedMs?: number;    // merged duration cap (default 2500 ms)
  maxMergedChars?: number; // merged character cap (default 80)
}

interface MsWord { text: string; startMs: number; endMs: number; confidence: number }
interface MsPhrase { startMs: number; endMs: number; words: MsWord[] }

const DEFAULTS: Required<PhraseOptions> = {
  pauseMs: 700,
  splitSilenceMs: 1500,
  edgePadMs: 80,
  maxPhraseMs: 12000,
  minCaptionMs: 800,
  mergeGapMs: 400,
  maxMergedMs: 2500,
  maxMergedChars: 80,
};

function dropHallucinations(words: MsWord[], silences: SilenceIntervalMs[], splitSilenceMs: number): MsWord[] {
  const long = silences.filter((s) => s.endMs - s.startMs >= splitSilenceMs);
  if (!long.length) return words;
  return words.filter(
    (w) => !long.some((s) => s.startMs <= w.startMs && w.endMs <= s.endMs),
  );
}

function silenceInGap(gapStartMs: number, gapEndMs: number, silences: SilenceIntervalMs[], splitSilenceMs: number): boolean {
  return silences.some(
    (s) => s.endMs - s.startMs >= splitSilenceMs && s.startMs < gapEndMs && s.endMs > gapStartMs,
  );
}

function phraseText(words: MsWord[]): string {
  return words.map((w) => w.text).join(' ');
}

function mergeTwo(left: MsPhrase, right: MsPhrase): MsPhrase {
  return { startMs: left.startMs, endMs: right.endMs, words: [...left.words, ...right.words] };
}

function mergeShortAdjacent(phrases: MsPhrase[], o: Required<PhraseOptions>): MsPhrase[] {
  if (phrases.length <= 1) return phrases;
  const merged: MsPhrase[] = [];
  let group = phrases[0];
  for (let i = 1; i < phrases.length; i += 1) {
    const next = phrases[i];
    const groupMs = group.endMs - group.startMs;
    const nextMs = next.endMs - next.startMs;
    const gapMs = next.startMs - group.endMs;
    const combinedMs = next.endMs - group.startMs;
    const combinedChars = phraseText(group.words).length + phraseText(next.words).length + 1;
    const canMerge =
      groupMs < o.minCaptionMs &&
      nextMs < o.minCaptionMs &&
      gapMs <= o.mergeGapMs &&
      combinedMs <= o.maxMergedMs &&
      combinedChars <= o.maxMergedChars;
    if (canMerge) group = mergeTwo(group, next);
    else {
      merged.push(group);
      group = next;
    }
  }
  merged.push(group);
  return merged;
}

/** Pad spans toward neighbours by at most half the silent gap, so cues never overlap. */
export function padSpansMs<T extends { startMs: number; endMs: number }>(spans: T[], edgePadMs: number): void {
  for (let i = 0; i < spans.length; i += 1) {
    const prevEnd = i > 0 ? spans[i - 1].endMs : null;
    const nextStart = i < spans.length - 1 ? spans[i + 1].startMs : null;
    const rawStart = spans[i].startMs;
    const rawEnd = spans[i].endMs;
    const leftPad = prevEnd === null
      ? Math.min(edgePadMs, rawStart)
      : Math.min(edgePadMs, Math.floor(Math.max(0, rawStart - prevEnd) / 2));
    const rightPad = nextStart === null
      ? edgePadMs
      : Math.min(edgePadMs, Math.floor(Math.max(0, nextStart - rawEnd) / 2));
    spans[i].startMs = Math.max(0, Math.round(rawStart - leftPad));
    spans[i].endMs = Math.max(spans[i].startMs + 1, Math.round(rawEnd + rightPad));
  }
}

/**
 * Split a flat, time-ordered word stream into phrase-sized caption segments.
 * Sentence punctuation, pauses (≥ pauseMs), long acoustic silences and a runaway
 * duration cap all break phrases; tiny phrases get merged; spans get padded.
 */
export function segmentWordsIntoPhrases(
  words: CaptionWord[],
  silences: SilenceIntervalMs[],
  options: PhraseOptions = {},
  layer: 'primary' | string = 'primary',
  styleId = 'classic-white',
): CaptionSegment[] {
  const o = { ...DEFAULTS, ...options };
  if (!words.length) return [];

  const sorted: MsWord[] = [...words]
    .map((w) => ({
      text: w.text.trim(),
      startMs: Math.round(w.start * 1000),
      endMs: Math.round((w.end ?? w.start + 0.3) * 1000),
      confidence: w.confidence ?? 0.9,
    }))
    .filter((w) => w.text.length > 0 && w.endMs > w.startMs)
    .sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);

  const stream = dropHallucinations(sorted, silences, o.splitSilenceMs);
  if (!stream.length) return [];

  const phrases: MsPhrase[] = [];
  let current: MsWord[] = [];
  for (let i = 0; i < stream.length; i += 1) {
    const word = stream[i];
    current.push(word);
    const next = stream[i + 1];
    if (!next) break;
    const gapMs = next.startMs - word.endMs;
    const phraseDurationMs = word.endMs - current[0].startMs;
    const shouldBreak =
      endsSentence(word.text) ||
      gapMs >= o.pauseMs ||
      (gapMs > 0 && silenceInGap(word.endMs, next.startMs, silences, o.splitSilenceMs)) ||
      phraseDurationMs >= o.maxPhraseMs;
    if (shouldBreak) {
      phrases.push({ startMs: current[0].startMs, endMs: current[current.length - 1].endMs, words: current });
      current = [];
    }
  }
  if (current.length > 0) {
    phrases.push({ startMs: current[0].startMs, endMs: current[current.length - 1].endMs, words: current });
  }

  const merged = mergeShortAdjacent(phrases, o);
  padSpansMs(merged, o.edgePadMs);

  return merged.map((phrase) => {
    const enWords: CaptionWord[] = phrase.words.map((w) => ({
      id: uid('w'),
      text: w.text,
      start: w.startMs / 1000,
      end: w.endMs / 1000,
      confidence: w.confidence,
    }));
    // Apply phrase padding to first/last words so the karaoke clock matches the padded span.
    if (enWords.length) {
      enWords[0] = { ...enWords[0], start: phrase.startMs / 1000 };
      enWords[enWords.length - 1] = { ...enWords[enWords.length - 1], end: phrase.endMs / 1000 };
    }
    const text = phraseText(phrase.words);
    return {
      id: uid('seg'),
      words: enWords,
      styleId,
      layer,
      lang: /[඀-෿]/.test(text) ? (/[a-zA-Z]/.test(text) ? 'mixed' : 'si') : 'en',
    };
  });
}
