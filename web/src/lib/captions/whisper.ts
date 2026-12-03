// Whisper ASR running fully in the browser via @huggingface/transformers.
// Default models: the requested Sinhala fine-tunes (converted to ONNX on the HF hub),
// with Xenova/whisper-small as a guaranteed-compatible fallback.

import type { CaptionSegment, CaptionWord } from '../../types';
import { uid } from './srt';

export interface TranscribeProgress {
  status: string;
  progress?: number;
  file?: string;
}

export interface TranscribeOptions {
  model: string;
  language?: string; // 'si' | 'en' | undefined (auto)
  task?: 'transcribe' | 'translate';
  onProgress?: (p: TranscribeProgress) => void;
}

export const WHISPER_MODELS = [
  {
    id: 'SinhaSpeech/whisper-small-sinhala-run12-best',
    label: 'SinhaSpeech · whisper-small-sinhala-run12-best',
    note: 'Primary Sinhala ASR fine-tune requested for this project. Best Sinhala word accuracy when ONNX weights are published on the hub.',
    language: 'si' as const,
  },
  {
    id: 'Lingalingeswaran/whisper-small-sinhala',
    label: 'Lingalingeswaran · whisper-small-sinhala',
    note: 'Alternative Sinhala Whisper small fine-tune requested for this project.',
    language: 'si' as const,
  },
  {
    id: 'Xenova/whisper-small',
    label: 'Xenova · whisper-small (fallback)',
    note: 'Multilingual Whisper small converted to ONNX — guaranteed browser support, includes Sinhala. Used as automatic fallback.',
    language: undefined,
  },
  {
    id: 'Xenova/whisper-base',
    label: 'Xenova · whisper-base (fast)',
    note: 'Smallest ONNX fallback for weak machines / slow connections.',
    language: undefined,
  },
];


function readHfToken(): string | undefined {
  try {
    if (typeof localStorage !== 'undefined') {
      const v = localStorage.getItem('framecast.hfToken');
      if (v && v.trim()) return v.trim();
    }
  } catch {}
  return undefined;
}

async function decodeToMono16k(blob: Blob): Promise<Float32Array> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx: typeof AudioContext = window.AudioContext || (window as any).webkitAudioContext;
  const decodeCtx = new AudioCtx();
  const audioBuffer = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
  await decodeCtx.close();

  const targetRate = 16000;
  const frames = Math.ceil(audioBuffer.duration * targetRate);
  const offline = new OfflineAudioContext(1, Math.max(1, frames), targetRate);
  const source = offline.createBufferSource();
  const mono = offline.createBuffer(1, audioBuffer.length, audioBuffer.sampleRate);
  const monoData = mono.getChannelData(0);
  for (let ch = 0; ch < audioBuffer.numberOfChannels; ch++) {
    const data = audioBuffer.getChannelData(ch);
    for (let i = 0; i < data.length; i++) monoData[i] += data[i] / audioBuffer.numberOfChannels;
  }
  source.buffer = mono;
  source.connect(offline.destination);
  source.start(0);
  const rendered = await offline.startRendering();
  return rendered.getChannelData(0);
}

function toSegments(
  chunks: { text: string; timestamp: [number, number] }[],
  layer: 'primary' | 'secondary',
  styleId: string,
): CaptionSegment[] {
  const words: CaptionWord[] = chunks
    .filter((c) => (c.text || '').trim().length > 0 && Array.isArray(c.timestamp))
    .map((c, i) => ({
      id: uid('w') + '-' + i,
      text: c.text.trim(),
      start: c.timestamp[0] ?? 0,
      end: c.timestamp[1] ?? (c.timestamp[0] ?? 0) + 0.3,
      confidence: 0.9,
    }));

  // Group words into caption lines: max 8 words or 2.8s per line
  const segments: CaptionSegment[] = [];
  let current: CaptionWord[] = [];
  let segStart = 0;
  const flush = () => {
    if (!current.length) return;
    const text = current.map((w) => w.text).join(' ');
    segments.push({
      id: uid('seg'),
      words: current,
      styleId,
      layer,
      lang: /[඀-෿]/.test(text) ? (/[a-zA-Z]/.test(text) ? 'mixed' : 'si') : 'en',
    });
    current = [];
  };
  for (const w of words) {
    if (!current.length) segStart = w.start;
    current.push(w);
    const dur = w.end - segStart;
    const text = current.map((x) => x.text).join(' ');
    if (current.length >= 8 || dur >= 2.8 || /[.!?।]$/.test(text)) flush();
  }
  flush();
  return segments;
}

export async function transcribeAudio(
  blob: Blob,
  opts: TranscribeOptions,
): Promise<{ segments: CaptionSegment[]; raw: unknown }> {
  const { pipeline, env } = await import('@huggingface/transformers');
  env.allowLocalModels = false;
  (env as any).useBrowserCache = true;

  const progress_callback = (p: any) => {
    opts.onProgress?.({
      status: p?.status ?? 'loading',
      progress: typeof p?.progress === 'number' ? p.progress : undefined,
      file: p?.file,
    });
  };

  const build = (model: string, dtype: string) =>
    pipeline('automatic-speech-recognition', model, {
      dtype: dtype as any,
      device: 'webgpu' as any,
      progress_callback,
      ...(readHfToken() ? { token: readHfToken() } : {}),
    }).catch(() =>
      pipeline('automatic-speech-recognition', model, {
        dtype: dtype as any,
        progress_callback,
        ...(readHfToken() ? { token: readHfToken() } : {}),
      }),
    );

  let transcriber: any;
  let usedModel = opts.model;
  try {
    transcriber = await build(opts.model, 'q8');
  } catch (err) {
    // Fallback for hub repos without ONNX exports
    console.warn(`[whisper] ${opts.model} failed, falling back to Xenova/whisper-small:`, err);
    opts.onProgress?.({ status: 'fallback', file: 'Xenova/whisper-small' });
    usedModel = 'Xenova/whisper-small';
    transcriber = await build('Xenova/whisper-small', 'q8');
  }

  const audio = await decodeToMono16k(blob);
  const language = opts.language ?? (usedModel.includes('sinhala') ? 'si' : undefined);

  const output = await transcriber(audio, {
    return_timestamps: 'word',
    chunk_length_s: 30,
    stride_length_s: 5,
    task: opts.task ?? 'transcribe',
    ...(language ? { language } : {}),
  });

  const chunks: { text: string; timestamp: [number, number] }[] =
    (output?.chunks as any[])?.map((c) => ({
      text: String(c?.text ?? ''),
      timestamp: [Number(c?.timestamp?.[0] ?? 0) || 0, Number(c?.timestamp?.[1] ?? 0) || 0],
    })) ?? [];

  const segments = toSegments(chunks, 'primary', 'classic-white');
  return { segments, raw: { model: usedModel, language } };
}

export const NLLB_LANGS = {
  English: 'eng_Latn',
  Sinhala: 'sin_Sinh',
  Hindi: 'hin_Deva',
  Tamil: 'tam_Taml',
  Malayalam: 'mal_Mlym',
  Malay: 'zlm_Latn',
  Chinese: 'cmn_Hans',
  Japanese: 'jpn_Jpan',
} as const;
export type NllbLangName = keyof typeof NLLB_LANGS;

export async function translateSegments(
  texts: string[],
  direction: 'si2en' | 'en2si' | { src: string; tgt: string },
  onProgress?: (p: TranscribeProgress) => void,
): Promise<string[]> {
  const { pipeline, env } = await import('@huggingface/transformers');
  env.allowLocalModels = false;

  const progress_callback = (p: any) =>
    onProgress?.({ status: p?.status ?? 'loading', progress: p?.progress, file: p?.file });

  const translator: any = await pipeline('translation', 'Xenova/nllb-200-distilled-600M', {
    dtype: 'q8' as any,
    progress_callback,
    ...(readHfToken() ? { token: readHfToken() } : {}),
  });

  const src_lang = typeof direction === 'object' ? direction.src : direction === 'si2en' ? 'sin_Sinh' : 'eng_Latn';
  const tgt_lang = typeof direction === 'object' ? direction.tgt : direction === 'si2en' ? 'eng_Latn' : 'sin_Sinh';

  const out: string[] = [];
  for (const text of texts) {
    if (!text.trim()) { out.push(''); continue; }
    try {
      const res: any = await translator(text, { src_lang, tgt_lang });
      out.push(String(res?.[0]?.translation_text ?? res?.translation_text ?? ''));
    } catch (e) {
      console.warn('[translate] failed for segment:', e);
      out.push('');
    }
  }
  return out;
}
