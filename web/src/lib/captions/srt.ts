// SRT parse / serialize + caption time helpers
import type { CaptionSegment, CaptionWord } from '../../types';

export function pad2(n: number) {
  return String(Math.floor(n)).padStart(2, '0');
}
export function pad3(n: number) {
  return String(Math.floor(n)).padStart(3, '0');
}

export function formatSrtTimestamp(t: number): string {
  const ms = Math.max(0, Math.round(t * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const rem = ms % 1000;
  return `${pad2(h)}:${pad2(m)}:${pad2(s)},${pad3(rem)}`;
}

export function parseSrtTimestamp(s: string): number {
  const m = s.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, '0').slice(0, 3)) / 1000;
}

export function parseSrt(text: string): { start: number; end: number; text: string }[] {
  const blocks = text.replace(/\r/g, '').split(/\n\n+/);
  const cues: { start: number; end: number; text: string }[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').filter((l) => l.trim().length > 0);
    const timeLineIdx = lines.findIndex((l) => /-->/.test(l));
    if (timeLineIdx === -1) continue;
    const [a, b] = lines[timeLineIdx].split('-->').map((x) => x.trim());
    const body = lines.slice(timeLineIdx + 1).join('\n').trim();
    if (!body) continue;
    cues.push({ start: parseSrtTimestamp(a), end: parseSrtTimestamp(b), text: body });
  }
  return cues;
}

export function buildSrtFromSegments(segments: CaptionSegment[], speakerLabels = false): string {
  const cues = segments
    .map((seg) => ({
      start: seg.words[0]?.start ?? 0,
      end: seg.words[seg.words.length - 1]?.end ?? 0,
      text: (speakerLabels && seg.speaker ? `${seg.speaker}: ` : '') + seg.words.map((w) => w.text.trim()).filter(Boolean).join(' '),
    }))
    .filter((c) => c.text.length > 0)
    .sort((a, b) => a.start - b.start);

  return cues
    .map(
      (c, i) =>
        `${i + 1}\n${formatSrtTimestamp(c.start)} --> ${formatSrtTimestamp(c.end)}\n${c.text}\n`,
    )
    .join('\n');
}

// Convert SRT cues into word-level CaptionSegments (words evenly distributed across the cue).
export function segmentsFromSrt(
  cues: { start: number; end: number; text: string }[],
  layer: 'primary' | 'secondary' = 'primary',
  styleId = 'classic-white',
): CaptionSegment[] {
  return cues.map((cue, idx) => {
    const tokens = cue.text.split(/\s+/).filter(Boolean);
    const dur = Math.max(0.05, cue.end - cue.start);
    const per = dur / Math.max(1, tokens.length);
    const words: CaptionWord[] = tokens.map((tok, i) => ({
      id: `srt-w-${idx}-${i}-${Math.round(cue.start * 1000)}`,
      text: tok,
      start: cue.start + i * per,
      end: cue.start + (i + 1) * per,
      confidence: 1,
    }));
    return {
      id: `srt-seg-${idx}-${Math.round(cue.start * 1000)}`,
      words,
      styleId,
      layer,
      lang: /[඀-෿]/.test(cue.text) ? 'si' : 'en',
    };
  });
}

let uidCounter = 0;
export function uid(prefix = 'id'): string {
  uidCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${uidCounter}-${Math.random().toString(36).slice(2, 7)}`;
}

export function segmentText(seg: CaptionSegment): string {
  return seg.words.map((w) => w.text).join(' ').replace(/\s+([,.!?])/g, '$1').trim();
}

export function flattenWords(segments: CaptionSegment[]): CaptionWord[] {
  return segments.flatMap((s) => s.words);
}

export function buildVttFromSegments(segments: CaptionSegment[], speakerLabels = false): string {
  const cues = segments
    .map((seg) => ({
      start: seg.words[0]?.start ?? 0,
      end: seg.words[seg.words.length - 1]?.end ?? 0,
      text: (speakerLabels && seg.speaker ? `${seg.speaker}: ` : '') + seg.words.map((w) => w.text.trim()).filter(Boolean).join(' '),
    }))
    .filter((c) => c.text.length > 0)
    .sort((a, b) => a.start - b.start);

  const stamp = (t: number) => formatSrtTimestamp(t).replace(',', '.');
  return (
    'WEBVTT\n\n' +
    cues.map((c) => `${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}\n`).join('\n')
  );
}

export function buildTxtFromSegments(segments: CaptionSegment[], speakerLabels = false): string {
  return segments
    .map((seg) => (speakerLabels && seg.speaker ? `${seg.speaker}: ` : '') + seg.words.map((w) => w.text.trim()).filter(Boolean).join(' '))
    .filter(Boolean)
    .join('\n');
}
