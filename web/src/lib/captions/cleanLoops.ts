// Whisper hallucination/loop cleanup — browser port adapted from Bunny's Caption Plugin
// (https://github.com/uday629/Bunnys-Caption-Plugin, MIT License, Copyright (c) Bunnys Framelab).
// Whisper loops on fast or low-resource speech ("එන එන එන...", repeated phrases, "༼ ༼ ༼");
// this pass collapses the loops before caption segmentation.

import type { CaptionWord } from '../../types';

// Letters/digits we consider "content" — Latin, common Latin-1 supplement, Devanagari/Bengali
// (sister pipelines), plus Sinhala U+0D80–U+0DFF.
const CONTENT_RE = /[0-9a-zà-ɏऀ-ॿঀ-৿අ-෿]/;

function plain(t: string): string {
  return t.toLowerCase().replace(/[^0-9a-zà-ɏऀ-ॿঀ-৿අ-෿]/g, '');
}

export function cleanLoops(words: CaptionWord[]): CaptionWord[] {
  let filtered = words.filter((w, i) => {
    // A burst of ≥3 words sharing one tiny time slot is a hallucinated copy.
    let same = 0;
    for (let j = Math.max(0, i - 3); j <= Math.min(words.length - 1, i + 3); j++) {
      if (Math.abs(words[j].start - w.start) < 0.02 && words[j].end - words[j].start < 0.1) same += 1;
    }
    return same < 3;
  });

  // Collapse character-level loops ("එනඑනඑන" → "එන") and NFC-normalise.
  filtered = filtered.map((w) => ({
    ...w,
    text: w.text.replace(/(.{1,8}?)\1{2,}/gu, '$1').normalize('NFC'),
  }));

  // Cap consecutive duplicate words at 2.
  const out: CaptionWord[] = [];
  let run = 0;
  for (const word of filtered) {
    const prev = out[out.length - 1];
    if (prev && plain(prev.text) === plain(word.text)) {
      run += 1;
      if (run >= 2) {
        prev.end = Math.max(prev.end, word.end);
        continue;
      }
    } else {
      run = 0;
    }
    out.push({ ...word });
  }

  // A 3–8 word phrase repeated right away (≥75% identical): keep one copy.
  for (let k = 8; k >= 3; k -= 1) {
    for (let i = 0; i + 2 * k <= out.length; ) {
      let hit = 0;
      for (let m = 0; m < k; m += 1) {
        if (plain(out[i + m].text) === plain(out[i + k + m].text)) hit += 1;
      }
      if (hit >= Math.ceil(k * 0.75)) {
        out[i + k - 1] = {
          ...out[i + k - 1],
          end: Math.max(out[i + k - 1].end, out[i + 2 * k - 1].end),
        };
        out.splice(i + k, k);
      } else {
        i += 1;
      }
    }
  }

  // A "word" with no letters or digits at all is noise.
  return out.filter((w) => CONTENT_RE.test(w.text));
}
