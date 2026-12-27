// Unicode → legacy FM Abhaya SRT encoder.
// FM Abhaya is a legacy Sinhala encoding (pre-Unicode, still common in Sri Lanka).
// The mapping table is akuruAI/Pandukabhaya's fm_abhaya.json (MIT), reversed at load time.
// Ambiguous glyph pairs resolve to the first (base) mapping, matching legacy convention.
// Sinhala runs are converted; Latin/ASCII is passed through untouched.
// NOTE: output targets tools that render it with the FM Abhaya font installed.

import mapping from './fm-abhaya-mapping.json';

interface MappingFile {
  mappings: {
    singles: Record<string, string>;
    combos: Record<string, string>;
    rules?: Record<string, string>;
  };
}

const raw = (mapping as unknown as MappingFile).mappings;

// Build unicode→legacy inverse table (first legacy key wins on collision — base forms).
const inverse = new Map<string, string>();
for (const [legacy, unicode] of Object.entries({ ...raw.singles, ...raw.combos })) {
  if (!inverse.has(unicode)) inverse.set(unicode, legacy);
}

const legacyForUnicode = [...inverse.entries()].sort((a, b) => b[0].length - a[0].length);
const ESCAPED = legacyForUnicode.map(([u]) => u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const SPLIT_PATTERN = new RegExp(`(${ESCAPED.join('|')})`, 'g');

const SINHALA_RUN = /[\u0D80-\u0DFF\u200D]+/g;

function encodeRun(run: string): string {
  return run.split(SPLIT_PATTERN).map((part) => inverse.get(part) ?? part).join('');
}

export function unicodeToFmAbhaya(text: string): string {
  return text.replace(SINHALA_RUN, (run) => encodeRun(run));
}

/** Convert an entire SRT/VTT text payload — timestamps and cue indexes stay untouched. */
export function convertSrtToFmAbhaya(srt: string): string {
  return unicodeToFmAbhaya(srt);
}
