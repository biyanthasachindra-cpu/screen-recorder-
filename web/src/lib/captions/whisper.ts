// Whisper ASR running fully in the browser via @huggingface/transformers.
// Default models: the requested Sinhala fine-tunes (converted to ONNX on the HF hub),
// with Xenova/whisper-small as a guaranteed-compatible fallback.

import type { CaptionSegment, CaptionWord } from '../../types';
import { uid } from './srt';
import { detectSilencesRms, segmentWordsIntoPhrases } from './autoSegment';
import { cleanLoops } from './cleanLoops';
import { assignSpeakers } from './diarize';
import { loudnessDb, speechWindowsRms, speechPieces } from './speechPieces';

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

/**
 * Convert Whisper word chunks into caption segments using phrase-aware automatic
 * segmentation (ported from the Capptivo MIT auto-caption engine): sentence ends,
 * ≥700 ms word pauses, acoustic silences ≥1.5 s (RMS-detected in-browser) and a
 * 12 s runaway cap break phrases; tiny phrases are merged; spans are padded to
 * neighbour midpoints. No manual timing needed.
 */
function toSegments(
  chunks: { text: string; timestamp: [number, number] }[],
  audio: Float32Array | null,
  layer: 'primary' | 'secondary',
  styleId: string,
): CaptionSegment[] {
  const words: CaptionWord[] = cleanLoops(
    chunks
      .filter((c) => (c.text || '').trim().length > 0 && Array.isArray(c.timestamp))
      .map((c, i) => ({
        id: uid('w') + '-' + i,
        text: c.text.trim(),
        start: c.timestamp[0] ?? 0,
        end: c.timestamp[1] ?? (c.timestamp[0] ?? 0) + 0.3,
        confidence: 0.9,
      })),
  );
  const silences = audio ? detectSilencesRms(audio, 16000) : [];
  return segmentWordsIntoPhrases(words, silences, {}, layer, styleId);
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

  const audio = await decodeToMono16k(blob);
  const language = opts.language ?? (opts.model.includes('sinhala') ? 'si' : undefined);
  const isEnglish = language === 'en';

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

  // Speech-piece chunking (port of the desktop plugin's pipeline): short pieces are
  // transcribed independently and word times offset, which keeps fast/Sinhala + music
  // speech from stalling or looping inside Whisper's long windows.
  const { db } = loudnessDb(audio, 16000);
  const speech = speechWindowsRms(db);
  const pieces = speechPieces(db, speech, isEnglish ? 500 : 200, isEnglish ? 1400 : 600);
  opts.onProgress?.({
    status: pieces.length > 1 ? `transcribing ${pieces.length} speech pieces…` : 'transcribing…',
  });
  const hopSamples = Math.round(16000 / 50);
  const chunks: { text: string; timestamp: [number, number] }[] = [];
  const pLang = usedModel.includes('sinhala') ? 'si' : language;
  for (let i = 0; i < pieces.length; i += 1) {
    const piece = pieces[i];
    const from = piece.from * hopSamples;
    const to = Math.min(audio.length, piece.to * hopSamples);
    const slice = audio.slice(from, to);
    const at = piece.from * 0.02;
    try {
      const output = await transcriber(slice, {
        return_timestamps: 'word',
        task: opts.task ?? 'transcribe',
        ...(pLang ? { language: pLang } : {}),
      });
      for (const c of (output?.chunks as any[]) ?? []) {
        const start = Number(c?.timestamp?.[0] ?? 0);
        const end = Number(c?.timestamp?.[1] ?? 0);
        chunks.push({
          text: String(c?.text ?? ''),
          timestamp: [at + (Number.isFinite(start) ? start : 0), at + (Number.isFinite(end) ? end : (Number.isFinite(start) ? start : 0) + 0.3)],
        });
      }
      opts.onProgress?.({ status: 'transcribing', progress: Math.round(((i + 1) / pieces.length) * 100) });
    } catch (pieceErr: any) {
      console.warn(`[whisper] piece ${i + 1}/${pieces.length} failed:`, pieceErr);
      opts.onProgress?.({ status: `piece ${i + 1} failed (continuing)` });
    }
  }

  const segments = toSegments(chunks, audio, 'primary', 'classic-white');
  assignSpeakers(segments, audio, 16000);
  return { segments, raw: { model: usedModel, language: pLang ?? language } };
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
