// Hugging Face model registry — the exact models requested for this project,
// plus honest per-model integration status.

export type ModelKind = 'asr' | 'tts' | 'dataset';
export type ModelStatus = 'in-browser' | 'local-recipe' | 'evaluation';

export interface ModelEntry {
  id: string;
  hfId: string;
  kind: ModelKind;
  label: string;
  purpose: string;
  status: ModelStatus;
  statusNote: string;
  url: string;
}

export const HF_MODELS: ModelEntry[] = [
  {
    id: 'whisper-sinhala-run12',
    hfId: 'SinhaSpeech/whisper-small-sinhala-run12-best',
    kind: 'asr',
    label: 'Whisper Small Sinhala (SinhaSpeech run12-best)',
    purpose: 'Sinhala speech → Sinhala text, word-level timestamps for word-by-word captions.',
    status: 'in-browser',
    statusNote:
      'Runs in the browser with transformers.js (WebGPU/WASM). If the hub repo has no ONNX export yet, the app automatically falls back to Xenova/whisper-small.',
    url: 'https://huggingface.co/SinhaSpeech/whisper-small-sinhala-run12-best',
  },
  {
    id: 'whisper-sinhala-alt',
    hfId: 'Lingalingeswaran/whisper-small-sinhala',
    kind: 'asr',
    label: 'Whisper Small Sinhala (Lingalingeswaran)',
    purpose: 'Alternative Sinhala ASR fine-tune — cross-check transcription quality or ensemble with the run12 model.',
    status: 'in-browser',
    statusNote:
      'Selectable in Settings → Speech model. Falls back to Xenova/whisper-small when ONNX weights are unavailable.',
    url: 'https://huggingface.co/Lingalingeswaran/whisper-small-sinhala',
  },
  {
    id: 'piper-sinhala-tts',
    hfId: 'intellisr/sinhala-tts-piper-v1',
    kind: 'tts',
    label: 'Sinhala TTS — Piper (intellisr)',
    purpose: 'Fast offline Sinhala voice for AI voiceovers and reading corrected captions aloud.',
    status: 'local-recipe',
    statusNote:
      'Piper is a native runtime, not a browser engine. Use the bundled recipe scripts/sinhala_tts_piper.py to synthesize WAV, then import it into the editor. In-browser, a rough si-LK reading via speechSynthesis is used as a preview.',
    url: 'https://huggingface.co/intellisr/sinhala-tts-piper-v1',
  },
  {
    id: 'f5-sinhala-tts',
    hfId: 'tharindumihi/tts-si-F5-TTS',
    kind: 'tts',
    label: 'Sinhala TTS — F5-TTS (tharindumihi)',
    purpose: 'High-fidelity flow-matching Sinhala speech synthesis for natural voiceovers.',
    status: 'local-recipe',
    statusNote:
      'F5-TTS is a PyTorch diffusion model. Use scripts/sinhala_tts_f5.py (requires Python + GPU recommended) to render WAV for import. Not runnable inside a browser tab.',
    url: 'https://huggingface.co/tharindumihi/tts-si-F5-TTS',
  },
  {
    id: 'nsina-dataset',
    hfId: 'Sinhala-NLP/NSINA',
    kind: 'dataset',
    label: 'NSINA — Sinhala ASR evaluation corpus',
    purpose: 'Benchmark the Sinhala caption models (Word Error Rate) directly from the app.',
    status: 'evaluation',
    statusNote:
      'Streams evaluation rows from the HF datasets-server and computes WER against the reference transcripts for the model you have loaded.',
    url: 'https://huggingface.co/datasets/Sinhala-NLP/NSINA',
  },
];

export async function probeModel(hfId: string): Promise<{ ok: boolean; detail: string }> {
  try {
    const res = await fetch(`https://huggingface.co/api/models/${encodeURIComponent(hfId)}`, {
      headers: { Accept: 'application/json' },
    });
    if (res.status === 404) {
      // Maybe a dataset
      const ds = await fetch(`https://huggingface.co/api/datasets/${encodeURIComponent(hfId)}`, {
        headers: { Accept: 'application/json' },
      });
      if (ds.ok) return { ok: true, detail: 'Dataset reachable on the Hugging Face hub' };
      return { ok: false, detail: 'Not found on the Hugging Face hub (check repo id / access)' };
    }
    if (!res.ok) return { ok: false, detail: `Hub responded with HTTP ${res.status}` };
    const info = await res.json();
    const siblings: string[] = (info?.siblings ?? []).map((s: any) => s?.rfilename ?? '');
    const hasOnnx = siblings.some((f) => f.endsWith('.onnx') || f.startsWith('onnx/'));
    return {
      ok: true,
      detail: hasOnnx
        ? 'Reachable · ONNX weights detected (browser-ready)'
        : 'Reachable · no ONNX export detected (PyTorch weights; app falls back to Xenova/whisper-small for ASR)',
    };
  } catch (e: any) {
    return { ok: false, detail: `Unreachable from this browser (${e?.message ?? e}). Check network/CORS.` };
  }
}
