// De-filler — cut filler words ("um", "uh", "like", …) out of the timeline.
//
// Capify's "cut out the pauses and 'um's" done our way: the primary caption
// layer's word timings are the speech map, so each filler *word* marks a span
// of time to remove — exactly like a silence, but located from the word
// boundaries instead of dead-air gaps. Clips are decomposed and everything
// downstream (captions, zooms, SFX, markers, voiceover, audio cues) is
// re-timed by the shared `applyTimelineCuts` machinery — one undo per press.

import type { Project, CaptionSegment, CaptionWord } from '../../types';
import { applyTimelineCuts } from './silenceCut';

// Filler tokens, lowercased and punctuation-stripped before matching.
// English pragmatic markers + a few common Sinhala hesitation syllables.
const FILLER_WORDS = new Set([
  // English
  'um', 'umm', 'ummm', 'uh', 'uhh', 'uhm', 'er', 'err', 'erm', 'ah', 'aha',
  'hmm', 'hm', 'mhm', 'mm', 'mmm', 'like', 'basically', 'literally', 'actually',
  // Sinhala hesitations / fillers
  'අම', 'උම', 'ඉම', 'හ්', 'ම්', 'ආ', 'ඉය', 'මොකද',
]);

export interface FillerCutResult {
  project: Project;
  removedSeconds: number;
  removedRanges: Array<[number, number]>;
  removedWords: number;
}

function strip(text: string): string {
  return text.toLowerCase().replace(/[^0-9a-zඅ-෿ෲ-෿\s]/g, '').replace(/\s+/g, ' ').trim();
}

/** Is this word a filler token? */
export function isFillerWord(text: string): boolean {
  const s = strip(text);
  return s.length > 0 && s.length <= 12 && FILLER_WORDS.has(s);
}

/**
 * Primary-layer filler words (with a small pad either side so the cut sounds
 * clean), merged into non-overlapping timeline ranges.
 */
export function fillerRanges(
  words: CaptionWord[],
  pad = 0.08,
): Array<[number, number]> {
  const spans = words
    .filter((w) => isFillerWord(w.text))
    .map((w) => [Math.max(0, w.start - pad), Math.max(0, w.end + pad)] as [number, number]);
  const sorted = spans.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const [s, e] of sorted) {
    const last = merged[merged.length - 1];
    if (last && s <= last[1] + 0.02) last[1] = Math.max(last[1], e);
    else merged.push([s, e]);
  }
  return merged;
}

/**
 * Cut every filler word's span out of the timeline. Fillers are dropped from
 * the captions (all layers), then the shared cut machinery re-times the rest.
 */
export function removeFillers(
  project: Project,
  opts: { pad?: number } = {},
): FillerCutResult {
  const pad = opts.pad ?? 0.08;
  const primary = project.captions.filter((s) => s.layer === 'primary');
  const ranges = fillerRanges(primary.flatMap((s) => s.words), pad);
  if (ranges.length === 0) {
    return { project, removedSeconds: 0, removedRanges: [], removedWords: 0 };
  }

  // Drop filler words from every layer's captions before remapping.
  const captions: CaptionSegment[] = project.captions
    .map((seg) => ({
      ...seg,
      words: seg.words.filter((w) => !isFillerWord(w.text)),
    }))
    .filter((seg) => seg.words.length > 0);

  const prefiltered: Project = { ...project, captions };
  const next = applyTimelineCuts(prefiltered, ranges);

  const removedSeconds = ranges.reduce((n, [a, b]) => n + (b - a), 0);
  return { project: next, removedSeconds, removedRanges: ranges, removedWords: ranges.length };
}
