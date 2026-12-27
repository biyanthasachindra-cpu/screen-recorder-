// NSINA (Sinhala-NLP/NSINA) evaluation — streams rows from the HF datasets-server
// and computes Word Error Rate (WER) of the currently selected Whisper model.

export interface NsinaRow {
  index: number;
  reference: string;
  audioUrl: string | null;
}

interface DatasetServerRow {
  row_idx: number;
  row: Record<string, unknown>;
}

async function fetchNsinaRows(offset: number, length: number): Promise<NsinaRow[]> {
  const url =
    'https://datasets-server.huggingface.co/rows?dataset=' +
    encodeURIComponent('Sinhala-NLP/NSINA') +
    '&config=default&split=train&offset=' +
    offset +
    '&length=' +
    length;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`datasets-server responded HTTP ${res.status}`);
  const data = await res.json();
  const rows: DatasetServerRow[] = data.rows ?? [];
  return rows.map((r) => {
    const row = r.row ?? {};
    // NSINA rows carry an audio column ({src}) and a transcript column; probe common names.
    const audioVal: any = row['audio'] ?? row['Audio'] ?? row['speech'] ?? null;
    const reference =
      (row['sentence'] as string) ??
      (row['transcription'] as string) ??
      (row['text'] as string) ??
      (row['transcript'] as string) ??
      (row['label'] as string) ??
      '';
    const audioUrl =
      typeof audioVal === 'string' ? audioVal : audioVal?.src ?? audioVal?.url ?? null;
    return { index: r.row_idx, reference: String(reference ?? ''), audioUrl };
  });
}

function normalize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

export function wordErrorRate(reference: string, hypothesis: string): number {
  const ref = normalize(reference);
  const hyp = normalize(hypothesis);
  if (ref.length === 0) return hyp.length === 0 ? 0 : 1;
  // Levenshtein DP
  const d: number[][] = Array.from({ length: ref.length + 1 }, (_, i) =>
    Array.from({ length: hyp.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= ref.length; i++) {
    for (let j = 1; j <= hyp.length; j++) {
      const cost = ref[i - 1] === hyp[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
    }
  }
  return d[ref.length][hyp.length] / ref.length;
}

// Evaluate up to `sampleCount` rows by transcribing each with the provided function.
export async function evaluateNsina(
  sampleCount: number,
  transcribe: (audioUrl: string) => Promise<string>,
  onRow?: (row: NsinaRow, wer: number, hypothesis: string) => void,
): Promise<{ rows: { row: NsinaRow; wer: number; hypothesis: string }[]; meanWer: number }> {
  const rows = (await fetchNsinaRows(0, Math.max(1, Math.min(25, sampleCount)))).filter(
    (r) => r.audioUrl && r.reference.trim().length > 0,
  );
  const results: { row: NsinaRow; wer: number; hypothesis: string }[] = [];
  for (const row of rows) {
    try {
      const hypothesis = await transcribe(row.audioUrl!);
      const wer = wordErrorRate(row.reference, hypothesis);
      results.push({ row, wer, hypothesis });
      onRow?.(row, wer, hypothesis);
    } catch (e) {
      console.warn('[nsina] row failed', row.index, e);
    }
  }
  const meanWer =
    results.length > 0 ? results.reduce((acc, r) => acc + r.wer, 0) / results.length : NaN;
  return { rows: results, meanWer };
}
