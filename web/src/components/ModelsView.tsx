import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  Boxes,
  CheckCircle2,
  XCircle,
  Loader2,
  ExternalLink,
  Cpu,
  FlaskConical,
  Volume2,
  KeyRound,
  Info,
  RefreshCw,
  Terminal,
  BookOpenText,
} from 'lucide-react';
import { useStudio } from '../state/store';
import { HF_MODELS, probeModel } from '../lib/models/hf';
import { evaluateNsina } from '../lib/models/nsina';
import { transcribeAudio } from '../lib/captions/whisper';
import {
  captionWords,
  captionLayersPresent,
  lowConfidenceWords,
  captionModelLabel,
  speechZoomCount,
  clickZoomCount,
  cursorSamples,
  clickSamples,
  readSegmenterBackend,
  geminiKeySet,
  hfTokenSet,
} from '../lib/models/engines';
import { Monitor, Scissors, Captions as CaptionsStage, FileDown } from 'lucide-react';

type ProbeState = { status: 'idle' | 'checking' | 'ok' | 'bad'; detail?: string };

const SINHALA_TEST_LINE = 'අපි අද කතා කරන්නේ සිංහල සහ ඉංග්‍රීසි කැප්ෂන් ගැන';

export default function ModelsView() {
  const { state, toast, setSettings, setStep } = useStudio();
  const [probes, setProbes] = useState<Record<string, ProbeState>>({});
  const [tokenDraft, setTokenDraft] = useState(state.settings.hfToken);
  const [geminiDraft, setGeminiDraft] = useState(() => { try { return localStorage.getItem('framecast.geminiKey') ?? ''; } catch { return ''; } });
  const [nsinaRunning, setNsinaRunning] = useState(false);
  const [nsinaRows, setNsinaRows] = useState<{ reference: string; hypothesis: string; wer: number; index: number }[]>([]);
  const [nsinaMean, setNsinaMean] = useState<number | null>(null);
  const [nsinaStatus, setNsinaStatus] = useState('');
  const [sampleCount, setSampleCount] = useState(3);
  const autoProbed = useRef(false);

  // WebGPU availability
  const [webgpu, setWebgpu] = useState<'checking' | 'available' | 'missing'>('checking');
  useEffect(() => {
    (async () => {
      try {
        const gpu = (navigator as any).gpu;
        if (!gpu) return setWebgpu('missing');
        const adapter = await gpu.requestAdapter();
        setWebgpu(adapter ? 'available' : 'missing');
      } catch {
        setWebgpu('missing');
      }
    })();
  }, []);

  // ── Live stats for the engine board ─────────────────────────────────────
  const modelShort = captionModelLabel(state.settings.whisperModel);
  const primaryWordCount = captionWords(state.project);
  const lowConf = lowConfidenceWords(state.project);
  const layersPresent = captionLayersPresent(state.project);
  const speechZooms = speechZoomCount(state.project.zooms);
  const clickZooms = clickZoomCount(state.project.zooms);
  const cursorN = cursorSamples(state.project);
  const clicksN = clickSamples(state.project);
  const segBackend = readSegmenterBackend();
  const geminiSet = geminiKeySet();
  const hfSet = hfTokenSet();
  const es = state.exportSettings;
  const aiEffects = [es.blurBackground && 'background blur', es.textBehindPerson && 'text-behind-person', es.greenScreen && 'green screen'].filter(Boolean) as string[];

  const stageCard = (
    num: number,
    icon: ReactNode,
    title: string,
    rows: { name: string; role: string }[],
    status: string,
    ready: boolean,
    cta: string,
    onCta: () => void,
  ) => (
    <div className="panel engine-card" key={title}>
      <div className="engine-stage"><span className="stage-num">{num}</span>{icon}{title}</div>
      {rows.map((r) => (
        <div className="engine-row" key={r.name}>
          <div className="engine-name">{r.name}</div>
          <div className="engine-role">{r.role}</div>
        </div>
      ))}
      <div className={`engine-status${ready ? ' ready' : ''}`}>{status}</div>
      <div className="engine-foot">
        <span className="faint" style={{ fontSize: 9.5, textTransform: 'uppercase', letterSpacing: 0.6 }}>wired into this stage</span>
        <button className="btn btn-sm btn-ghost" onClick={onCta}>{cta} →</button>
      </div>
    </div>
  );

  const probeAll = async () => {
    for (const model of HF_MODELS) {
      setProbes((p) => ({ ...p, [model.id]: { status: 'checking' } }));
      const res = await probeModel(model.hfId);
      setProbes((p) => ({ ...p, [model.id]: { status: res.ok ? 'ok' : 'bad', detail: res.detail } }));
    }
  };

  useEffect(() => {
    if (autoProbed.current) return;
    autoProbed.current = true;
    void probeAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveGeminiKey = () => {
    const value = geminiDraft.trim();
    try {
      if (value) localStorage.setItem('framecast.geminiKey', value);
      else localStorage.removeItem('framecast.geminiKey');
    } catch {}
    toast('success', value ? 'Gemini key saved locally — captions can now be polished with Gemini' : 'Gemini key cleared');
  };

  const saveToken = () => {
    setSettings({ hfToken: tokenDraft.trim() });
    try {
      if (tokenDraft.trim()) localStorage.setItem('framecast.hfToken', tokenDraft.trim());
      else localStorage.removeItem('framecast.hfToken');
    } catch {}
    toast('success', tokenDraft.trim() ? 'Hugging Face token saved locally' : 'Token cleared');
  };

  const speakSinhala = () => {
    try {
      const utterance = new SpeechSynthesisUtterance(SINHALA_TEST_LINE);
      const voices = window.speechSynthesis.getVoices();
      const siVoice = voices.find((v) => v.lang.toLowerCase().startsWith('si'));
      if (siVoice) utterance.voice = siVoice;
      utterance.lang = siVoice?.lang ?? 'si-LK';
      utterance.rate = 0.92;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
      if (!siVoice) toast('info', 'No si-LK voice installed — using the browser default voice as a rough preview');
    } catch (e) {
      toast('error', 'Speech synthesis not available in this browser');
    }
  };

  const runNsina = async () => {
    setNsinaRunning(true);
    setNsinaRows([]);
    setNsinaMean(null);
    setNsinaStatus('Fetching NSINA evaluation rows…');
    try {
      const { rows, meanWer } = await evaluateNsina(sampleCount, async (audioUrl) => {
        const res = await fetch(audioUrl);
        const blob = await res.blob();
        const { segments } = await transcribeAudio(blob, {
          model: state.settings.whisperModel,
          language: 'si',
          onProgress: (p) => setNsinaStatus(typeof p.progress === 'number' ? `Loading model… ${Math.round(p.progress)}%` : `Loading… ${p.status}`),
        });
        return segments.flatMap((s) => s.words.map((w) => w.text)).join(' ');
      });
      setNsinaRows(rows.map((r) => ({ reference: r.row.reference, hypothesis: r.hypothesis, wer: r.wer, index: r.row.index })));
      setNsinaMean(meanWer);
      setNsinaStatus(rows.length ? '' : 'No rows could be evaluated — check network access to datasets-server.huggingface.co');
      if (rows.length) toast('success', `NSINA benchmark complete — mean WER ${(meanWer * 100).toFixed(1)}%`);
    } catch (e: any) {
      setNsinaStatus(`Benchmark failed: ${e?.message ?? e}`);
      toast('error', `NSINA benchmark failed: ${e?.message ?? e}`);
    } finally {
      setNsinaRunning(false);
    }
  };

  return (
    <div className="models-layout">
      <div style={{ maxWidth: 1240, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap', marginBottom: 6 }}>
          <div>
            <div className="h1" style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Boxes size={24} color="#f5c518" /> AI Models &amp; Benchmarks</div>
            <p className="dim" style={{ marginTop: 6, maxWidth: 720, lineHeight: 1.55 }}>
              The board below maps <strong>every AI engine to the part of FrameCast it powers</strong> — record, edit, captions, export —
              with live stats from your project. Sinhala Whisper models run <strong>entirely in your browser</strong> (WebGPU → WASM fallback);
              Sinhala TTS ships as local recipes because Piper and F5-TTS are native runtimes, not browser engines; NSINA evaluates caption accuracy.
            </p>
          </div>
          <button className="btn btn-ghost" onClick={() => void probeAll()}><RefreshCw size={15} /> Re-check hub</button>
        </div>

        {/* AI engines by stage — live map of where every engine is wired in */}
        <div className="engine-board" aria-label="AI engines by pipeline stage">
          {stageCard(
            1, <Monitor size={13} color="#4aa3ff" />, 'Record',
            [
              { name: 'Person segmentation · selfie_segmentation (bundled)', role: 'Webcam background blur while you speak — model committed in-repo, works fully offline (Tasks-Vision with legacy WASM fallback).' },
              { name: 'Activity detector + pointer tracker (~25 Hz)', role: 'Drives auto frame capture and the click-zoom timeline — no model download, pixel-diff and cursor sampling.' },
            ],
            `${segBackend === 'auto' ? 'Engine: auto (in-repo, offline)' : `Engine: ${segBackend} forced`} · ${cursorN} cursor samples · ${clicksN} clicks · ${state.project.assets.frames.length} frames`,
            true,
            'Open Recorder',
            () => state.step !== 'record' && setStep('record'),
          )}
          {stageCard(
            2, <Scissors size={13} color="#f5c518" />, 'Edit',
            [
              { name: 'Speech-timed auto zoom', role: 'Whisper word timestamps land eased zoom bursts on the words speech makes important (1.18/1.32/1.5×).' },
              { name: 'Click zooms (burst clustering)', role: 'Clicks are merged into bursts and given one 1.55× hold each — Screen-Studio-style, from your recorded pointer track.' },
              { name: 'Scene-cut frame capture', role: '8×8 luma grid diff flags cut points and auto-captures frames for the project.' },
            ],
            `${speechZooms} speech zoom keyframes · ${clickZooms} click-zoom keyframes · ${state.project.assets.frames.length} frames`,
            speechZooms + clickZooms > 0,
            'Open Editor',
            () => setStep('edit'),
          )}
          {stageCard(
            3, <CaptionsStage size={13} color="#3ddc84" />, 'AI Captions',
            [
              { name: `Whisper ASR · ${modelShort}`, role: 'Word-by-word Sinhala / English / mixed transcription, entirely in-browser (word_timestamps).' },
              { name: 'NLLB-200-distilled-600M', role: 'Sinhala ↔ English + 6 more languages — second layer, layer stack, fully editable afterwards.' },
              { name: 'Gemini polish (your own key)', role: 'Punctuation / spelling / ASR cleanup after Whisper. Browser → Google direct; key stays in your localStorage.' },
            ],
            `${primaryWordCount} words timed${lowConf ? ` · ${lowConf} to check` : ''} · layers: ${layersPresent.join(' + ') || 'none yet'} · Gemini key ${geminiSet ? 'saved' : 'not set'}`,
            primaryWordCount > 0,
            'Open Captions',
            () => setStep('captions'),
          )}
          {stageCard(
            4, <FileDown size={13} color="#ff8a3d" />, 'Export',
            [
              { name: 'Canvas compositor + person segmentation', role: 'Green screen (#00FF00), text-behind-person and background blur — same bundled offline segmentation model.' },
              { name: 'Caption burn-in from word timeline', role: 'Abhaya Libre Sinhala rendering (FM-Abhaya-compatible), up to 4K UHD with padding / corners / shadow.' },
            ],
            aiEffects.length ? `AI effects active: ${aiEffects.join(' · ')}` : 'No AI person effects enabled (toggle in Export)',
            aiEffects.length > 0,
            'Open Export',
            () => setStep('export'),
          )}
          {stageCard(
            5, <Boxes size={13} color="#b455ff" />, 'Models',
            [
              { name: 'NSINA benchmark (WER)', role: 'Streams NSINA audio, transcribes with your selected caption model and reports word error rate.' },
              { name: 'Hugging Face hub probes', role: 'Live availability checks for the requested ASR / TTS models + token support for gated repos.' },
            ],
            hfSet ? 'HF token saved locally' : 'No HF token — hub probes still work for public models',
            true,
            'Run NSINA benchmark',
            () => document.querySelector('.models-grid')?.parentElement?.scrollTo({ top: 0 }) ?? window.scrollTo({ top: 0, behavior: 'smooth' }),
          )}
        </div>

        {/* Runtime capabilities */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '12px 0 16px' }}>
          <CapabilityChip ok={webgpu === 'available'} label={webgpu === 'checking' ? 'WebGPU…' : webgpu === 'available' ? 'WebGPU acceleration' : 'WebGPU missing (uses WASM)'} />
          <CapabilityChip ok={Boolean((window as any).crossOriginIsolated)} label={(window as any).crossOriginIsolated ? 'Multi-threaded WASM (COOP/COEP)' : 'Single-thread WASM'} />
          <CapabilityChip ok={true} label={`${navigator.hardwareConcurrency ?? '?'} CPU threads · ${(navigator as any).deviceMemory ?? '?'} GB device memory`} />
        </div>

        {/* Model cards */}
        <div className="models-grid">
          {HF_MODELS.map((model) => {
            const probe = probes[model.id] ?? { status: 'idle' };
            return (
              <article key={model.id} className="panel model-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span className={`model-tag ${model.kind}`}>{model.kind === 'asr' ? 'Speech → Text' : model.kind === 'tts' ? 'Text → Speech' : 'Evaluation'}</span>
                  {probe.status === 'checking' && <span className="probe-checking"><Loader2 size={12} className="spin" style={{ verticalAlign: -2 }} /> checking…</span>}
                  {probe.status === 'ok' && <span className="probe-ok"><CheckCircle2 size={12} style={{ flexShrink: 0, marginTop: 1 }} />{probe.detail}</span>}
                  {probe.status === 'bad' && <span className="probe-bad"><XCircle size={12} style={{ flexShrink: 0, marginTop: 1 }} />{probe.detail}</span>}
                </div>
                <div style={{ fontWeight: 800, fontSize: 14.5, lineHeight: 1.35 }}>{model.label}</div>
                <p className="dim" style={{ fontSize: 11.5, lineHeight: 1.55 }}>{model.purpose}</p>
                <p className="faint" style={{ fontSize: 10.5, lineHeight: 1.55, borderLeft: '2px solid var(--border-strong)', paddingLeft: 8 }}>{model.statusNote}</p>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 'auto' }}>
                  <a className="btn btn-sm btn-ghost" href={model.url} target="_blank" rel="noreferrer">
                    Hugging Face <ExternalLink size={12} />
                  </a>
                  {model.kind === 'asr' && (
                    <button className="btn btn-sm" onClick={() => setSettings({ whisperModel: model.hfId })} title="Use this model for caption generation">
                      Use for captions
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        {/* TTS recipes */}
        <div className="panel" style={{ padding: 16, marginTop: 14 }}>
          <div className="h2" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Terminal size={14} /> Sinhala AI voiceover — local recipes</div>
          <p className="dim" style={{ fontSize: 11.5, margin: '8px 0 10px', lineHeight: 1.6 }}>
            Render Sinhala voiceovers with the requested TTS models, then import the WAV into the Recorder/Editor.
            The repo bundles a helper at <code>scripts/sinhala_tts.py</code> that downloads the model from Hugging Face and synthesises speech:
          </p>
          <div className="mono">{`# Piper (fast, CPU-friendly) — intellisr/sinhala-tts-piper-v1
pip install piper-tts huggingface_hub
python scripts/sinhala_tts.py --engine piper \
  --text "අපි අද කතා කරන්නේ සිංහල කැප්ෂන් ගැන" \
  --out sinhala-voice.wav

# F5-TTS (highest quality, GPU recommended) — tharindumihi/tts-si-F5-TTS
pip install f5-tts huggingface_hub
python scripts/sinhala_tts.py --engine f5 \
  --text "ඔයාගේ වීඩියෝවට සිංහල කටහඬ එකතු කරන්න" \
  --out sinhala-voice-f5.wav`}</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-sm" onClick={speakSinhala}><Volume2 size={14} /> Rough browser preview (si-LK)</button>
            <span className="faint" style={{ fontSize: 10.5, alignSelf: 'center' }}>Preview uses your system voice; final quality comes from the recipes above.</span>
          </div>
        </div>

        {/* NSINA benchmark */}
        <div className="panel" style={{ padding: 16, marginTop: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div className="h2" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><FlaskConical size={14} /> NSINA benchmark (Word Error Rate)</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <select value={sampleCount} onChange={(e) => setSampleCount(Number(e.target.value))} style={{ background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '7px 9px', fontSize: 11.5 }}>
                {[1, 3, 5].map((n) => <option key={n} value={n}>{n} NSINA samples</option>)}
              </select>
              <button className="btn btn-gold btn-sm" onClick={runNsina} disabled={nsinaRunning}>
                {nsinaRunning ? <Loader2 size={14} className="spin" /> : <Cpu size={14} />}
                {nsinaRunning ? 'Benchmarking…' : 'Run WER benchmark'}
              </button>
            </div>
          </div>
          <p className="dim" style={{ fontSize: 11.5, margin: '8px 0 0', lineHeight: 1.6 }}>
            Streams reference Sinhala audio from the NSINA corpus (<code>Sinhala-NLP/NSINA</code> via the Hugging Face datasets-server),
            transcribes each clip with your selected caption model (<code>{state.settings.whisperModel}</code>) and computes word-level error rate.
            First run downloads the model (~150–500 MB, cached in your browser).
          </p>
          {nsinaStatus && <div className="faint" style={{ fontSize: 11, marginTop: 8 }}>{nsinaStatus}</div>}
          {nsinaRows.length > 0 && (
            <div style={{ marginTop: 10, overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                <thead>
                  <tr style={{ color: 'var(--text-dim)', textAlign: 'left' }}>
                    <th style={th}>#</th>
                    <th style={th}>Reference (NSINA)</th>
                    <th style={th}>Hypothesis (model)</th>
                    <th style={{ ...th, textAlign: 'right' }}>WER</th>
                  </tr>
                </thead>
                <tbody>
                  {nsinaRows.map((r) => (
                    <tr key={r.index} style={{ borderTop: '1px solid var(--border)' }}>
                      <td style={td}>{r.index}</td>
                      <td className="sinhala" style={td}>{r.reference}</td>
                      <td className="sinhala" style={td}>{r.hypothesis}</td>
                      <td style={{ ...td, textAlign: 'right', color: r.wer < 0.25 ? 'var(--green)' : r.wer < 0.5 ? 'var(--gold)' : 'var(--red)', fontVariantNumeric: 'tabular-nums' }}>
                        {(r.wer * 100).toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {nsinaMean !== null && (
                <div style={{ marginTop: 10, fontSize: 13, fontWeight: 800 }}>
                  Mean WER: <span className="gold">{(nsinaMean * 100).toFixed(1)}%</span>
                  <span className="faint" style={{ fontWeight: 400 }}> — lower is better. Sinhala-specific fine-tunes should beat generic Whisper.</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Gemini key (your own) */}
        <div className="panel" style={{ padding: 16, marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="h2" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><KeyRound size={14} /> Gemini polish <span className="faint" style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>(optional, your own key)</span></div>
          <p className="dim" style={{ fontSize: 11.5, lineHeight: 1.6 }}>
            Optional accuracy boost: after Whisper generates captions, Gemini can fix punctuation, Sinhala spelling and obvious
            ASR mistakes. Audio and text go from your browser directly to Google — FrameCast never sees the key or the content.
            Keys come from Google AI Studio and have their own free tier and quota. Stored in localStorage only.
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="password"
              value={geminiDraft}
              onChange={(e) => setGeminiDraft(e.target.value)}
              placeholder="AIza…"
              autoComplete="off"
              spellCheck={false}
              style={{ flex: 1, background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '9px 11px', fontSize: 12.5, outline: 'none' }}
            />
            <button className="btn btn-sm btn-gold" onClick={saveGeminiKey}>Save</button>
          </div>
          <p className="faint" style={{ fontSize: 10.5, display: 'flex', gap: 6 }}><Info size={11} style={{ flexShrink: 0, marginTop: 1 }} /> Optional. Word timings are always kept on same word counts and re-spread evenly otherwise. Nothing is sent anywhere until you click “Polish with Gemini” in the caption editor.</p>
        </div>

        {/* HF token */}
        <div className="panel" style={{ padding: 16, marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="h2" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><KeyRound size={14} /> Hugging Face token <span className="faint" style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>(optional)</span></div>
          <p className="dim" style={{ fontSize: 11.5, lineHeight: 1.6 }}>
            Only needed for gated or private hub repositories. Stored in your browser's localStorage — never sent anywhere except huggingface.co.
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="password"
              value={tokenDraft}
              onChange={(e) => setTokenDraft(e.target.value)}
              placeholder="hf_…"
              autoComplete="off"
              spellCheck={false}
              style={{ flex: 1, background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '9px 11px', fontSize: 12.5, outline: 'none' }}
            />
            <button className="btn btn-sm btn-gold" onClick={saveToken}>Save</button>
          </div>
          <p className="faint" style={{ fontSize: 10.5, display: 'flex', gap: 6 }}><Info size={11} style={{ flexShrink: 0, marginTop: 1 }} /> The NSINA corpus and both Whisper fine-tunes are public — you can evaluate and caption without a token.</p>
        </div>

        {/* Provenance & licenses */}
        <p className="faint" style={{ fontSize: 10.5, marginTop: 14, lineHeight: 1.6 }}>
          <BookOpenText size={11} style={{ verticalAlign: -1 }} /> Model weights remain the property of their respective authors on the Hugging Face hub
          (SinhaSpeech, Lingalingeswaran, intellisr, tharindumihi, Sinhala-NLP) and are downloaded at runtime by your browser.
          FrameCast Studio Web is an MIT-licensed derivative of the OpenScreen project (© Siddharth Vaddem and contributors).
          Bunny's Caption Plugin integration ships under its author's authorization to this project.
        </p>
      </div>
    </div>
  );
}

const th: CSSProperties = { padding: '7px 8px', fontWeight: 700 };
const td: CSSProperties = { padding: '7px 8px', verticalAlign: 'top' };

function CapabilityChip({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 10.5, fontWeight: 700,
        padding: '6px 11px', borderRadius: 999, border: `1px solid ${ok ? 'rgba(61,220,132,0.4)' : 'var(--border-strong)'}`,
        color: ok ? '#8ff0b8' : 'var(--text-dim)', background: ok ? 'rgba(61,220,132,0.08)' : 'var(--panel-2)',
      }}
    >
      <span style={{ width: 7, height: 7, borderRadius: 99, background: ok ? '#3ddc84' : '#63647a' }} />
      {label}
    </span>
  );
}
