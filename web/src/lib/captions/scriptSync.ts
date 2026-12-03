// Script ↔ audio synchronisation via Needleman–Wunsch global alignment.
// Aligns the creator's written script (Sinhala/English/Singlish) onto the
// ASR word timings so a perfect script replaces wobbly machine text while
// keeping exact speech timing.

import type { CaptionWord, CaptionSegment } from '../../types';
import { uid } from './srt';

export interface ScriptAlignResult {
  segments: CaptionSegment[];
  matchedPairs: number;
  coverage: number; // 0..1 fraction of script tokens anchored to ASR time
  usedFallback: boolean; // true when no ASR timings existed (even distribution)
}

function normalizeToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '') // strip punctuation (Sinhala + Latin)
    .trim();
}

function tokensOf(text: string): string[] {
  return text.split(/\s+/).map((t) => t.trim()).filter(Boolean);
}

function tokenSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  if (!a || !b) return 0;
  // Cheap character-level similarity (Dice coefficient on bigrams)
  const bigrams = (s: string) => {
    const m = new Map<string, number>();
    for (let i = 0; i < s.length - 1; i++) {
      const g = s.slice(i, i + 2);
      m.set(g, (m.get(g) ?? 0) + 1);
    }
    return m;
  };
  const A = bigrams(a), B = bigrams(b);
  let inter = 0;
  for (const [g, c] of A) inter += Math.min(c, B.get(g) ?? 0);
  return (2 * inter) / (Math.max(0, a.length - 1) + Math.max(0, b.length - 1) || 1);
}

const MATCH = 2;
const MISMATCH = -1;
const GAP = -1;
const MIN_PAIR_SIMILARITY = 0.55;

export function alignScriptToAsr(
  asrSegments: CaptionSegment[],
  scriptText: string,
  totalDuration: number,
  sampleEveryLines = 8,
): ScriptAlignResult {
  const asrWords = asrSegments.flatMap((s) => s.words);
  const scriptTokens = tokensOf(scriptText);

  if (scriptTokens.length === 0) {
    return { segments: [], matchedPairs: 0, coverage: 0, usedFallback: false };
  }

  // ── Fallback: no ASR timings — distribute evenly across the media ──────────
  if (asrWords.length === 0) {
    const per = Math.max(0.12, totalDuration / scriptTokens.length);
    const words: CaptionWord[] = scriptTokens.map((tok, i) => ({
      id: uid('sw'),
      text: tok,
      start: i * per,
      end: Math.min(totalDuration, (i + 1) * per),
      confidence: 0.5, // flagged amber so the creator knows timings are approximate
    }));
    return { segments: chunkIntoSegments(words), matchedPairs: 0, coverage: 0, usedFallback: true };
  }

  // ── Global alignment (Needleman–Wunsch) ────────────────────────────────────
  const a = asrWords.map((w) => normalizeToken(w.text));
  const b = scriptTokens.map(normalizeToken);
  const n = a.length;
  const m = b.length;

  const dp: Float32Array[] = Array.from({ length: n + 1 }, () => new Float32Array(m + 1));
  for (let i = 0; i <= n; i++) dp[i][0] = i * GAP;
  for (let j = 0; j <= m; j++) dp[0][j] = j * GAP;

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const sim = tokenSimilarity(a[i - 1], b[j - 1]);
      const diag = dp[i - 1][j - 1] + (sim >= MIN_PAIR_SIMILARITY ? MATCH * sim : MISMATCH);
      const up = dp[i - 1][j] + GAP;
      const left = dp[i][j - 1] + GAP;
      dp[i][j] = Math.max(diag, up, left);
    }
  }

  // Backtrack
  const pairs: { ai: number; si: number }[] = [];
  let i = n, j = m;
  while (i > 0 && j > 0) {
    const sim = tokenSimilarity(a[i - 1], b[j - 1]);
    const diag = dp[i - 1][j - 1] + (sim >= MIN_PAIR_SIMILARITY ? MATCH * sim : MISMATCH);
    if (Math.abs(dp[i][j] - diag) < 1e-6) {
      if (sim >= MIN_PAIR_SIMILARITY) pairs.push({ ai: i - 1, si: j - 1 });
      i -= 1;
      j -= 1;
    } else if (Math.abs(dp[i][j] - (dp[i - 1][j] + GAP)) < 1e-6) {
      i -= 1;
    } else {
      j -= 1;
    }
  }
  pairs.reverse();

  // ── Build script-timed words ───────────────────────────────────────────────
  const anchorByScript = new Map<number, number>(); // script index → asr index
  for (const p of pairs) anchorByScript.set(p.si, p.ai);

  const timed: CaptionWord[] = scriptTokens.map((tok, si) => {
    const ai = anchorByScript.get(si);
    if (ai !== undefined) {
      const ref = asrWords[ai];
      return { id: uid('sw'), text: tok, start: ref.start, end: ref.end, confidence: 0.98 };
    }
    // Interpolate later once anchors are known
    return { id: uid('sw'), text: tok, start: -1, end: -1, confidence: 0.85 };
  });

  // Interpolate unanchored words between neighbouring anchors
  let lastAnchorIdx = -1;
  for (let k = 0; k < timed.length; k++) {
    if (timed[k].start >= 0) {
      // Fill gap since lastAnchorIdx
      if (lastAnchorIdx >= 0 && k - lastAnchorIdx > 1) {
        const from = timed[lastAnchorIdx].end;
        const to = timed[k].start;
        const span = Math.max(0.04, to - from);
        const inner = k - lastAnchorIdx - 1;
        for (let g = 1; g <= inner; g++) {
          timed[lastAnchorIdx + g].start = from + (span * g) / (inner + 1);
          timed[lastAnchorIdx + g].end = from + (span * (g + 1)) / (inner + 1);
          timed[lastAnchorIdx + g].confidence = 0.75;
        }
      }
      lastAnchorIdx = k;
    }
  }
  // Leading/trailing unanchored words
  const firstAnchored = timed.findIndex((w) => w.start >= 0);
  const lastAnchored = (() => {
    for (let k = timed.length - 1; k >= 0; k--) if (timed[k].start >= 0) return k;
    return -1;
  })();
  if (firstAnchored > 0) {
    const end = timed[firstAnchored].start;
    const per = Math.max(0.1, end / (firstAnchored + 1));
    for (let k = 0; k < firstAnchored; k++) {
      timed[k].start = k * per;
      timed[k].end = (k + 1) * per;
      timed[k].confidence = 0.6;
    }
  }
  if (lastAnchored >= 0 && lastAnchored < timed.length - 1) {
    const start = timed[lastAnchored].end;
    const remaining = timed.length - lastAnchored - 1;
    const per = Math.max(0.12, (totalDuration - start) / (remaining + 1) || 0.25);
    for (let k = lastAnchored + 1; k < timed.length; k++) {
      const idx = k - lastAnchored - 1;
      timed[k].start = start + idx * per;
      timed[k].end = start + (idx + 1) * per;
      timed[k].confidence = 0.6;
    }
  }
  for (const w of timed) {
    if (w.start < 0) {
      w.start = 0;
      w.end = 0.3;
      w.confidence = 0.5;
    }
  }

  const coverage = pairs.length / Math.max(1, scriptTokens.length);
  return {
    segments: chunkIntoSegments(timed, sampleEveryLines),
    matchedPairs: pairs.length,
    coverage,
    usedFallback: false,
  };
}

function chunkIntoSegments(words: CaptionWord[], maxWords = 8): CaptionSegment[] {
  const segments: CaptionSegment[] = [];
  for (let i = 0; i < words.length; i += maxWords) {
    const slice = words.slice(i, i + maxWords);
    const text = slice.map((w) => w.text).join(' ');
    segments.push({
      id: uid('seg'),
      words: slice,
      styleId: 'classic-white',
      layer: 'primary',
      lang: /[඀-෿]/.test(text) ? (/[a-zA-Z]/.test(text) ? 'mixed' : 'si') : 'en',
    });
  }
  return segments;
}
