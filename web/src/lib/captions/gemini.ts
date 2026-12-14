// Optional Google Gemini transcript polish — uses the creator's own API key, kept in
// their browser's localStorage only. Requests travel browser → Google directly.
// Purpose: fix punctuation, spelling and obvious ASR errors from the Whisper pass —
// never to rewrite meaning, translate, or invent content.

import type { CaptionWord } from '../../types';

const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

export function readGeminiKey(): string {
  try {
    return localStorage.getItem('framecast.geminiKey') ?? '';
  } catch {
    return '';
  }
}

function buildPrompt(texts: string[]): string {
  return [
    'You are correcting an automatic speech recognition transcript for Sinhala-language social-media captions.',
    'The transcript may mix Sinhala and English words.',
    'Rules:',
    '- Fix only punctuation, spacing, capitalization and obvious ASR spelling mistakes. Keep the spoken meaning exactly.',
    '- Keep intentional English words and common Singlish spellings when they read naturally.',
    '- Do not translate, do not add or drop information, do not reorder.',
    `- Return JSON: an array of exactly ${texts.length} strings, in the same order, nothing else.`,
    'Input lines (JSON array):',
    JSON.stringify(texts),
  ].join('\n');
}

function extractJsonArray(raw: string): string[] | null {
  const match = raw.match(/\[[\s\S]*\]/);
  if (!match) return null;
  try {
    const value = JSON.parse(match[0]);
    return Array.isArray(value) ? value.map((v) => String(v)) : null;
  } catch {
    return null;
  }
}

export async function polishTextsWithGemini(texts: string[], apiKey: string): Promise<string[]> {
  const key = apiKey.trim();
  if (!key) throw new Error('Add your Gemini API key on the AI Models page first');
  if (!texts.length) return [];

  const res = await fetch(GEMINI_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: buildPrompt(texts) }] }],
      generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
    }),
  });

  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 300);
    throw new Error(`Gemini request failed (HTTP ${res.status})${detail ? `: ${detail}` : ''}`);
  }
  const data: any = await res.json();
  const raw: string =
    data?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text ?? '').join('') ?? '';
  const parsed = extractJsonArray(raw);
  if (!parsed || parsed.length !== texts.length) {
    throw new Error('Gemini returned an unexpected shape — transcript left unchanged');
  }
  return parsed;
}

/**
 * Re-time words after a polished transcript line replaced the original text.
 * - Same word count → timings preserved exactly.
 * - Different count → words spread evenly across the original time window.
 * Words are always flagged `corrected: true`.
 */
export function realignWords(newText: string, oldWords: CaptionWord[]): CaptionWord[] {
  const tokens = newText.trim().split(/\s+/).filter(Boolean);
  if (!oldWords.length || !tokens.length) return [];

  if (tokens.length === oldWords.length) {
    return oldWords.map((w, i) => ({ ...w, text: tokens[i], corrected: true }));
  }
  const start = oldWords[0].start;
  const end = oldWords[oldWords.length - 1].end;
  const slice = Math.max(0.05, (end - start) / tokens.length);
  return tokens.map((tok, i) => ({
    id: `${oldWords[0].id}-retimed-${i}`,
    text: tok,
    start: start + i * slice,
    end: start + (i + 1) * slice,
    confidence: 0.99,
    corrected: true,
  }));
}
