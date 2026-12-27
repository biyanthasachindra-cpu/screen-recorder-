import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  Play,
  Pause,
  Wand2,
  Upload,
  FileDown,
  Type,
  Languages,
  Ear,
  Check,
  Trash2,
  Loader2,
  AlertCircle,
  Captions as CaptionsIcon,
  Copy,
  ChevronDown,
  ChevronUp,
  Shuffle,
} from 'lucide-react';
import { useStudio } from '../state/store';
import { ALL_CAPTION_STYLES as CAPTION_STYLES, STYLE_CATEGORIES, CAPTION_STYLE_MAP } from '../lib/captions/styles';
import { CaptionLine, CaptionStack } from './CaptionPreview';
import { CAPTION_FONTS, FONT_CATEGORIES, cssFontStack } from '../lib/captions/fonts';
import { parseSrt, segmentsFromSrt, buildSrtFromSegments, segmentText } from '../lib/captions/srt';
import { singlishToSinhala } from '../lib/captions/singlish';
import { CAPTION_LAYER_IDS, captionLayerLabel, captionLayerScale, captionLayerIndex, nextFreeLayer } from '../lib/captions/layers';
import { alignScriptToAsr } from '../lib/captions/scriptSync';
import { transcribeAudio, translateSegments, WHISPER_MODELS, NLLB_LANGS, type NllbLangName } from '../lib/captions/whisper';
import { downloadTextFile, exportSrt } from '../lib/export/exporter';
import { polishTextsWithGemini, readGeminiKey, realignWords } from '../lib/captions/gemini';
import type { CaptionSegment, CaptionWord } from '../types';
import { uid } from '../lib/captions/srt';

function formatClock(t: number) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const PREVIEW_SAMPLE = 'කැප්ෂන් caption කැප්ෂන්';

export default function CaptionsView() {
  const {
    state,
    toast,
    importBlob,
    setCaptions,
    updateWord,
    applyStyleToAll,
    applyStyleToSegments,
    removeSegment,
    buildSecondaryLayer,
    mutateProject,
    setSettings,
  } = useStudio();
  const { project, settings } = state;

  const videoRef = useRef<HTMLVideoElement>(null);
  const [t, setT] = useState(0);
  const [fontPreviewId, setFontPreviewId] = useState<string>('');
  // Multi-select: tick lines then restyle just those in one undo step (the
  // style grid becomes "Editing N lines"); with none ticked it still applies
  // to every line of the layer, as before.
  const [pickedSegs, setPickedSegs] = useState<string[]>([]);
  const [playing, setPlaying] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [progress, setProgress] = useState<{ file?: string; pct?: number; status: string } | null>(null);
  const [selectedWord, setSelectedWord] = useState<{ segId: string; word: CaptionWord } | null>(null);
  const [editText, setEditText] = useState('');
  const [category, setCategory] = useState<string>('Essential');
  const [singlish, setSinglish] = useState('api den karanne sinhala captions');
  const [scriptDraft, setScriptDraft] = useState('');
  const [scriptSyncing, setScriptSyncing] = useState(false);
  const [extraLang, setExtraLang] = useState<NllbLangName>('Tamil');
  const [addingLayer, setAddingLayer] = useState(false);
  const [singlishOut, setSinglishOut] = useState('');
  const [smartFilter, setSmartFilter] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [translateProgress, setTranslateProgress] = useState<string>('');
  const listenStopRef = useRef<number | null>(null);

  const primary = useMemo(() => project.captions.filter((s) => s.layer === 'primary'), [project.captions]);
  const secondary = useMemo(() => project.captions.filter((s) => s.layer === 'secondary'), [project.captions]);
  const extraLayers = useMemo(
    () => CAPTION_LAYER_IDS.filter((id) => id !== 'primary' && id !== 'secondary')
      .map((layer) => ({ layer, segments: project.captions.filter((s) => s.layer === layer) }))
      .filter((entry) => entry.segments.length > 0),
    [project.captions],
  );
  const allWords = useMemo(() => primary.flatMap((s) => s.words), [primary]);
  const lowConfidence = allWords.filter((w) => (w.confidence ?? 1) < 0.62).length;
  const activeStyleId = primary[0]?.styleId ?? 'classic-white';

  const activeExtraLayers = extraLayers
    .map(({ layer, segments }) => ({ layer, active: segments.find((s) => t >= s.words[0]?.start - 0.06 && t <= s.words[s.words.length - 1]?.end + 0.2) }))
    .filter((entry) => entry.active) as { layer: string; active: CaptionSegment }[];

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onTime = () => setT(v.currentTime);
    v.addEventListener('timeupdate', onTime);
    return () => v.removeEventListener('timeupdate', onTime);
  }, [project.sourceUrl]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const step = () => {
      const v = videoRef.current;
      if (v) setT(v.currentTime);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (playing) { v.pause(); setPlaying(false); }
    else { v.play(); setPlaying(true); }
  };

  const seekTo = (time: number) => {
    const v = videoRef.current;
    if (v) v.currentTime = Math.max(0, time);
    setT(time);
  };

  // ── Listen Again — replay just around one word ─────────────────────────────
  const listenAgain = useCallback((word: CaptionWord) => {
    const v = videoRef.current;
    if (!v) return;
    const stopAt = word.end + 0.9;
    if (listenStopRef.current) window.clearInterval(listenStopRef.current);
    v.currentTime = Math.max(0, word.start - 0.12);
    v.volume = 1;
    void v.play();
    listenStopRef.current = window.setInterval(() => {
      if (v.currentTime >= stopAt) {
        v.pause();
        if (listenStopRef.current) window.clearInterval(listenStopRef.current);
        listenStopRef.current = null;
        setPlaying(false);
      }
    }, 40);
  }, []);

  // ── Transcription ──────────────────────────────────────────────────────────
  const runTranscription = async () => {
    const blob = importBlob.current ?? (project.sourceUrl ? await (await fetch(project.sourceUrl)).blob() : null);
    if (!blob) {
      toast('error', 'No media to transcribe — record or import a video first');
      return;
    }
    setTranscribing(true);
    setProgress({ status: 'loading' });
    try {
      const { segments, raw } = await transcribeAudio(blob, {
        model: settings.whisperModel,
        language: settings.whisperModel.includes('sinhala') ? 'si' : undefined,
        onProgress: (p) => setProgress({ status: p.status, file: p.file, pct: p.progress }),
      });
      if (!segments.length) {
        toast('warn', 'The model returned no words — try the fallback Xenova/whisper-small in AI Models');
      } else {
        setCaptions([...project.captions.filter((s) => s.layer !== 'primary'), ...segments]);
        toast('success', `Transcribed ${segments.reduce((n, s) => n + s.words.length, 0)} words with ${(raw as any)?.model ?? settings.whisperModel}`);
      }
    } catch (e: any) {
      console.error(e);
      toast('error', `Transcription failed: ${e?.message ?? e}. Sinhala fine-tunes may lack ONNX exports — switch model in AI Models.`);
    } finally {
      setTranscribing(false);
      setProgress(null);
    }
  };

  // ── Optional: Gemini transcript polish (creator's own API key) ────────────
  const polishWithGemini = async () => {
    const segs = project.captions.filter((s) => s.layer === 'primary');
    if (!segs.length) {
      toast('warn', 'Generate captions first — Gemini polishes the primary layer');
      return;
    }
    const key = readGeminiKey();
    if (!key) {
      toast('warn', 'Add your Gemini API key on the AI Models page — it stays in your browser');
      return;
    }
    setTranslating(true);
    setTranslateProgress('Asking Gemini to polish punctuation and spelling…');
    try {
      const texts = segs.map(segmentText);
      const polished = await polishTextsWithGemini(texts, key);
      mutateProject((p) => {
        const next = [...p.captions];
        let i = 0;
        for (const seg of p.captions) {
          if (seg.layer !== 'primary') continue;
          const polishedText = polished[i];
          i += 1;
          if (!polishedText?.trim()) continue;
          const idx = next.findIndex((s2) => s2.id === seg.id);
          next[idx] = { ...seg, words: realignWords(polishedText, seg.words) };
        }
        return { ...p, captions: next };
      });
      toast('success', 'Transcript polished — word timings kept (re-timed only where the word count changed)');
    } catch (e: any) {
      toast('error', `Gemini polish failed: ${e?.message ?? e}`);
    } finally {
      setTranslating(false);
      setTranslateProgress('');
    }
  };

  // ── Layer stack (up to 5 caption layers) ─────────────────────────────────
  const presentLayers = useMemo(
    () => CAPTION_LAYER_IDS.filter((id) => project.captions.some((c) => c.layer === id)),
    [project.captions],
  );

  const removeLayer = (layerId: string) => {
    if (layerId === 'primary') {
      toast('warn', 'The primary layer cannot be removed — delete captions instead');
      return;
    }
    mutateProject((p) => ({ ...p, captions: p.captions.filter((c) => c.layer !== layerId) }));
    toast('info', `${captionLayerLabel(layerId)} removed`);
  };

  const addTranslationLayer = async () => {
    if (!primary.length) {
      toast('warn', 'Generate captions first — translation builds off the primary layer');
      return;
    }
    const free = nextFreeLayer(presentLayers);
    if (!free) {
      toast('warn', 'Five layers is the ceiling — remove a layer to add another');
      return;
    }
    setAddingLayer(true);
    setTranslating(true);
    setTranslateProgress(`Loading NLLB-200 for ${extraLang}…`);
    try {
      const primarySi = primary.some((seg) => /[\u0D80-\u0DFF]/.test(seg.words.map((w) => w.text).join(' ')));
      const srcCode = primarySi ? NLLB_LANGS.Sinhala : NLLB_LANGS.English;
      const tgtCode = NLLB_LANGS[extraLang];
      const texts = primary.map(segmentText);
      const translated = await translateSegments(texts, { src: srcCode, tgt: tgtCode }, (p) =>
        setTranslateProgress(p.progress ? `${p.status} ${Math.round(p.progress)}%` : p.status),
      );
      mutateProject((p) => {
        const next = [...p.captions];
        let i = 0;
        for (const seg of p.captions) {
          if (seg.layer !== 'primary') continue;
          const text = translated[i] ?? '';
          i += 1;
          next.push({
            id: `seg-${free}-${seg.id}`,
            words: seg.words.map((w, j) => ({
              ...w,
              id: `w-${free}-${seg.id}-${j}`,
              text: text.split(/\s+/)[j] ?? (j === 0 ? text : ''),
            })),
            styleId: 'classic-white',
            layer: free,
            lang: extraLang === 'Sinhala' ? 'si' : extraLang === 'English' ? 'en' : 'mixed',
          });
        }
        return { ...p, captions: next };
      });
      toast('success', `${captionLayerLabel(free)} added (${extraLang}) — edit words inline like any layer`);
    } catch (e: any) {
      toast('error', `Layer translation failed: ${e?.message ?? e}`);
    } finally {
      setAddingLayer(false);
      setTranslating(false);
      setTranslateProgress('');
    }
  };

  // ── SRT / VTT / TXT import/export ──────────────────────────────────────────
  const parseVtt = (text: string) => {
    // WebVTT: strip header + NOTE blocks, convert identifiers/timestamps, reuse the SRT parser.
    const body = text
      .replace(/^\uFEFF?/, '')
      .replace(/(^|\n)WEBVTT[^\n]*/g, '')
      .replace(/NOTE[^\n]*(\n(?!\n)[^\n]*)*/g, '')
      .replace(/(\d{2}:\d{2}:\d{2})\.(\d{3})/g, '$1,$2');
    return parseSrt(body);
  };

  const cuesFromPlainText = (text: string) => {
    // Plain script: chunk into ~7-word cues, distributed evenly across the video.
    const words = text.split(/\s+/).filter(Boolean);
    if (!words.length) return [] as { start: number; end: number; text: string }[];
    const duration = Math.max(1, project.duration || 60);
    const CHUNK = 7;
    const chunks: string[] = [];
    for (let i = 0; i < words.length; i += CHUNK) chunks.push(words.slice(i, i + CHUNK).join(' '));
    const totalWords = words.length;
    let acc = 0;
    return chunks.map((chunk) => {
      const w = chunk.split(' ').length;
      const start = (acc / totalWords) * duration;
      acc += w;
      const end = (acc / totalWords) * duration;
      return { start, end, text: chunk };
    });
  };

  const importSrtFile = async (file: File) => {
    const text = await file.text();
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    let cues: { start: number; end: number; text: string }[];
    if (ext === 'vtt') {
      cues = parseVtt(text);
    } else if (ext === 'txt') {
      cues = cuesFromPlainText(text);
    } else {
      cues = parseSrt(text);
    }
    if (!cues.length) {
      toast('error', `No usable caption text found in ${file.name}`);
      return;
    }
    const segs = segmentsFromSrt(cues, 'primary', activeStyleId);
    setCaptions(segs);
    toast('success', `Imported ${segs.length} caption cues from ${file.name}`);
  };

  // ── Bilingual layer ────────────────────────────────────────────────────────
  const translateToEnglish = async () => {
    if (!secondary.length) {
      buildSecondaryLayer();
      toast('info', 'Built English layer — translating…');
    }
    setTranslating(true);
    setTranslateProgress('Loading NLLB-200 translation model…');
    try {
      const sourceSegs = primary.length ? primary : secondary;
      const texts = sourceSegs.map(segmentText);
      const translated = await translateSegments(texts, 'si2en', (p) =>
        setTranslateProgress(p.progress ? `${p.status} ${Math.round(p.progress)}%` : p.status),
      );
      mutateProject((p) => {
        let i = 0;
        const next = p.captions.map((seg) => {
          if (seg.layer !== 'secondary') return seg;
          const srcIndex = Math.min(i, translated.length - 1);
          const line = translated[srcIndex] || seg.words.map((w) => w.text).join(' ');
          i += 1;
          const tokens = line.split(/\s+/).filter(Boolean);
          const per = (seg.words[seg.words.length - 1]?.end ?? 1) - (seg.words[0]?.start ?? 0);
          const perWord = per / Math.max(1, tokens.length);
          const start = seg.words[0]?.start ?? 0;
          return {
            ...seg,
            lang: 'en' as const,
            words: tokens.map((tok, j) => ({
              id: uid('tw'),
              text: tok,
              start: start + j * perWord,
              end: start + (j + 1) * perWord,
              confidence: 1,
            })),
          };
        });
        return { ...p, captions: next };
      });
      toast('success', 'English second caption layer generated');
    } catch (e: any) {
      toast('error', `Translation failed: ${e?.message ?? e}`);
    } finally {
      setTranslating(false);
      setTranslateProgress('');
    }
  };


  const syncScript = async () => {
    if (!scriptDraft.trim()) {
      toast('warn', 'Paste your script first — Sinhala, English or Singlish');
      return;
    }
    setScriptSyncing(true);
    try {
      let result = alignScriptToAsr(primary, scriptDraft, project.duration);
      let usedRomanized = false;
      if (result.coverage < 0.3 && /[a-zA-Z]/.test(scriptDraft)) {
        const converted = alignScriptToAsr(primary, singlishToSinhala(scriptDraft), project.duration);
        if (converted.coverage > result.coverage) {
          result = converted;
          usedRomanized = true;
        }
      }
      if (!result.segments.length) {
        toast('error', 'Script produced no words to sync');
        return;
      }
      mutateProject((p) => ({ ...p, captions: [...p.captions.filter((x) => x.layer === 'secondary'), ...result.segments] }));
      if (result.usedFallback) {
        toast('info', 'No ASR timings yet — distributed script evenly across the video. Generate captions first for speech-perfect sync.');
      } else {
        toast('success', `Script synced${usedRomanized ? ' (Singlish → Sinhala)' : ''} — ${Math.round(result.coverage * 100)}% of words anchored to speech (${result.matchedPairs} matches)`);
      }
    } catch (e: any) {
      toast('error', `Script sync failed: ${e?.message ?? e}`);
    } finally {
      setScriptSyncing(false);
    }
  };

  const convertSinglish = () => {
    setSinglishOut(singlishToSinhala(singlish));
  };

  const applySinglishToSelectedWord = () => {
    if (!selectedWord) {
      toast('warn', 'Select a word in the transcript first');
      return;
    }
    const converted = singlishToSinhala(singlish).trim();
    if (!converted) return;
    updateWord(selectedWord.segId, selectedWord.word.id, { text: converted });
    setSelectedWord(null);
    toast('success', 'Word replaced with Sinhala script');
  };

  const copySrt = async () => {
    const srt = buildSrtFromSegments(primary);
    await navigator.clipboard.writeText(srt).catch(() => {});
    toast('success', 'SRT copied to clipboard');
  };

  const selectedLayerWords = smartFilter ? allWords.filter((w) => (w.confidence ?? 1) < 0.62) : allWords;
  void selectedLayerWords;

  return (
    <div className="captions-layout">
      {/* ─────────── Preview + style browser ─────────── */}
      <div className="caption-preview-pane scroll">
        {/* Preview stage with live captions */}
        <div className="preview-stage" onClick={togglePlay} role="button" aria-label="Toggle playback">
          {project.sourceUrl && (
            <video ref={videoRef} src={project.sourceUrl} playsInline preload="auto" style={{ outline: 'none' }} />
          )}
          <div className="preview-grid" />
          {/* Caption layers — shared renderer with the Edit preview */}
          <CaptionStack
            captions={project.captions}
            t={t}
            fontFamily={settings.fontFamily}
            timing={settings.captionTiming}
            fontScale={settings.captionFontScale}
          />
          {/* Center play toggle */}
          {!playing && (
            <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none' }}>
              <div style={{ width: 72, height: 72, borderRadius: 999, background: 'rgba(10,10,14,0.62)', backdropFilter: 'blur(6px)', display: 'grid', placeItems: 'center', border: '1px solid rgba(255,255,255,0.18)' }}>
                <Play size={30} fill="#fff" color="#fff" style={{ marginLeft: 4 }} />
              </div>
            </div>
          )}
          <div style={{ position: 'absolute', top: 10, left: 10 }}>
            <span className="rec-badge" style={{ position: 'static', borderColor: 'var(--border-strong)', color: 'var(--text)' }}>
              {formatClock(t)} / {formatClock(project.duration)}
            </span>
          </div>
        </div>

        {/* Transport + caption actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button className="icon-toggle" style={{ background: 'var(--panel-2)', border: '1px solid var(--border-strong)' }} onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>
            {playing ? <Pause size={17} /> : <Play size={17} />}
          </button>
          <button className="btn btn-gold" onClick={runTranscription} disabled={transcribing || !project.sourceUrl}>
            {transcribing ? <Loader2 size={15} className="spin" /> : <Wand2 size={15} />}
            {transcribing ? 'Transcribing…' : 'Generate AI captions'}
          </button>
          <label className="btn btn-ghost" style={{ cursor: 'pointer' }}>
            <Upload size={15} /> Import SRT · VTT · TXT
            <input type="file" accept=".srt,.vtt,.txt,text/plain,text/vtt" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importSrtFile(f); e.target.value = ''; }} />
          </label>
          <button className="btn btn-ghost" onClick={() => exportSrt(project, 'primary')} disabled={!primary.length}>
            <FileDown size={15} /> SRT
          </button>
          <button className="btn btn-ghost" onClick={copySrt} disabled={!primary.length} title="Copy SRT to clipboard">
            <Copy size={15} />
          </button>
          {progress && (
            <div style={{ flexBasis: '100%', display: 'flex', flexDirection: 'column', gap: 5, marginTop: 2 }}>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${Math.round(progress.pct ?? (progress.status === 'fallback' ? 3 : 8))}%` }} />
              </div>
              <div className="faint" style={{ fontSize: 10.5 }}>
                {progress.status === 'fallback'
                  ? 'Requested Sinhala model unavailable — falling back to Xenova/whisper-small…'
                  : `${progress.status}${progress.file ? ` · ${progress.file.split('/').pop()}` : ''}${progress.pct ? ` · ${Math.round(progress.pct)}%` : ''}`}
                {' '}— first run downloads the model from Hugging Face and caches it locally.
              </div>
            </div>
          )}
        </div>

        {/* Whisper model picker */}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="h2" style={{ fontSize: 10 }}>Timing</span>
          <div className="seg-toggle" role="group" aria-label="Caption timing mode">
            <button className="seg-toggle-btn" data-active={settings.captionTiming === 'word'} onClick={() => setSettings({ captionTiming: 'word' })} title="Each word lights up as it is spoken (karaoke-style)">
              Word by word
            </button>
            <button className="seg-toggle-btn" data-active={settings.captionTiming === 'line'} onClick={() => setSettings({ captionTiming: 'line' })} title="The whole sentence appears at once and lingers">
              Line
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="h2" style={{ fontSize: 10 }}>Speech model</span>
          <select
            value={settings.whisperModel}
            onChange={(e) => setSettings({ whisperModel: e.target.value })}
            style={{ flex: 1, minWidth: 220, background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '7px 9px', fontSize: 11.5 }}
          >
            {WHISPER_MODELS.map((m) => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
          </select>
        </div>

        {/* Style browser */}
        {/* Singlish → Sinhala */}
        <div className="panel singlish-box" style={{ padding: 12 }}>
          <div className="h2" style={{ fontSize: 11 }}><Languages size={12} style={{ verticalAlign: -1 }} /> Singlish → Sinhala</div>
          <textarea
            className="singlish-input"
            value={singlish}
            onChange={(e) => setSinglish(e.target.value)}
            spellCheck={false}
            placeholder="Type romanized Sinhala… e.g. api kohomada"
            aria-label="Singlish input"
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-sm" onClick={convertSinglish}><Wand2 size={13} /> Convert</button>
            <button className="btn btn-sm btn-ghost" onClick={applySinglishToSelectedWord} title="Replace the currently selected transcript word">
              Replace selected word
            </button>
            <button className="btn btn-sm btn-ghost" onClick={() => { navigator.clipboard?.writeText(singlishOut).catch(() => {}); toast('info', 'Copied Sinhala text'); }} disabled={!singlishOut}>
              <Copy size={13} />
            </button>
          </div>
          {singlishOut && <div className="singlish-input sinhala" style={{ background: 'var(--gold-soft)', borderColor: 'var(--gold-border)', fontSize: 16 }}>{singlishOut}</div>}
        </div>

        {/* Script sync */}
        <div className="panel" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="h2" style={{ fontSize: 11 }}><CaptionsIcon size={12} style={{ verticalAlign: -1 }} /> Script sync — align your script to the audio</div>
          <p className="dim" style={{ fontSize: 11, lineHeight: 1.5 }}>
            Already know what you're going to say? Paste the full script — word-level Whisper timings are
            used to snap every script word to the exact speech moment (Needleman–Wunsch alignment).
          </p>
          <textarea
            className="singlish-input"
            value={scriptDraft}
            onChange={(e) => setScriptDraft(e.target.value)}
            spellCheck={false}
            placeholder="අද අපි කතා කරන්නේ… (or English / Singlish script)"
            aria-label="Clip script"
            style={{ minHeight: 64 }}
          />
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button className="btn btn-sm btn-gold" onClick={syncScript} disabled={scriptSyncing || !project.sourceUrl}>
              {scriptSyncing ? <Loader2 size={13} className="spin" /> : <Wand2 size={13} />}
              Align script to audio
            </button>
            <span className="faint" style={{ fontSize: 10 }}>Replaces primary-layer captions with your script, timed</span>
          </div>
        </div>

        {/* Bilingual + multi-layer stack */}
        <div className="panel" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="h2" style={{ fontSize: 11 }}><Languages size={12} style={{ verticalAlign: -1 }} /> Bilingual captions — layer stack (up to 5)</div>
          <p className="dim" style={{ fontSize: 11, lineHeight: 1.5 }}>
            Add a synchronised English second layer under your Sinhala (or vice-versa), then stack more translation layers — up to five in total, each automatically shrinking and stacking above the last.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-sm" onClick={buildSecondaryLayer} disabled={!primary.length}>Build English layer</button>
            <button className="btn btn-sm btn-gold" onClick={translateToEnglish} disabled={translating || !primary.length}>
              {translating ? <Loader2 size={13} className="spin" /> : <Wand2 size={13} />}
              {translating ? 'Translating…' : 'Auto-translate with NLLB-200'}
            </button>
            {secondary.length > 0 && <span className="badge-si" style={{ alignSelf: 'center' }}>{secondary.length} EN lines</span>}
          </div>
          {/* Extra layer stack — NLLB can translate to any supported language */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              value={extraLang}
              onChange={(e) => setExtraLang(e.target.value as NllbLangName)}
              style={{ background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 8px', fontSize: 11 }}
              aria-label="Extra layer language"
            >
              {Object.keys(NLLB_LANGS).filter((l) => l !== 'English').map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
            <button className="btn btn-sm btn-ghost" onClick={addTranslationLayer} disabled={addingLayer || !primary.length || !nextFreeLayer(presentLayers)}>
              {addingLayer ? <Loader2 size={13} className="spin" /> : <Wand2 size={13} />}
              {addingLayer ? 'Translating…' : 'Add translation layer'}
            </button>
          </div>
          {presentLayers.length > 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {presentLayers.filter((l) => l !== 'primary').map((l) => (
                <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 10.5 }}>
                  <span className="badge-si" style={{ minWidth: 74, textAlign: 'center' }}>{captionLayerLabel(l)}</span>
                  <span className="dim">scale ×{captionLayerScale(l).toFixed(2)} · bottom-to-top #{captionLayerIndex(l)}</span>
                  <button className="btn btn-sm btn-ghost" style={{ padding: '2px 8px', marginLeft: 'auto' }} onClick={() => removeLayer(l)} title="Remove this layer">×</button>
                </div>
              ))}
            </div>
          )}
          {translateProgress && <div className="faint" style={{ fontSize: 10.5 }}>{translateProgress}</div>}
        </div>
      </div>

      {/* ─────────── Style browser (middle column) ─────────── */}
      <div className="caption-styles-pane">
        <div className="panel caption-styles-card" style={{ padding: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div className="h2" style={{ fontSize: 11 }}><Type size={12} style={{ verticalAlign: -1 }} /> {CAPTION_STYLES.length} caption styles</div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button
                className="btn btn-sm btn-ghost"
                data-testid="surprise-me"
                onClick={() => {
                  const active = primary[0]?.styleId;
                  const pool = CAPTION_STYLES.filter((s) => s.id !== active);
                  const pick = pool[Math.floor(Math.random() * pool.length)];
                  if (!pick || !primary.length) return;
                  applyStyleToAll(pick.id, 'primary');
                  toast('info', `Surprise me — “${pick.name}”`);
                }}
                title="Pick a random caption look"
              >
                <Shuffle size={12} /> Surprise me
              </button>
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span className="faint" style={{ fontSize: 10 }}>Font</span>
              <select
                value={settings.fontFamily}
                onChange={(e) => setSettings({ fontFamily: e.target.value as any })}
                title="Sinhala script font used when a style does not pin its own face"
                style={{ background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '5px 7px', fontSize: 11 }}
              >
                <option value="abhaya">Abhaya Libre (FM-Abhaya compatible)</option>
                <option value="noto-sinhala">Noto Serif Sinhala</option>
                <option value="system">Inter (Latin)</option>
              </select>
              <select
                value={fontPreviewId}
                onChange={(e) => setFontPreviewId(e.target.value)}
                title="Preview the style cards in a specific face"
                style={{ background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '5px 7px', fontSize: 11 }}
              >
                {FONT_CATEGORIES.map((cat) => (
                  <optgroup key={cat} label={cat}>
                    {CAPTION_FONTS.filter((f) => f.category === cat).map((f) => (
                      <option key={f.id} value={f.id}>{f.name}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <input
                type="range" min={0.75} max={1.35} step={0.05} value={settings.captionFontScale}
                onChange={(e) => setSettings({ captionFontScale: Number(e.target.value) })}
                title="Caption size"
                style={{ width: 80 }}
              />
            </div>
          </div>
          <div className="category-tabs" style={{ margin: '10px 0' }}>
            {pickedSegs.length > 0 && (
              <button className="category-tab" onClick={() => setPickedSegs([])} title="Clear the caption selection">Clear selection ({pickedSegs.length})</button>
            )}
            {['All', ...STYLE_CATEGORIES].map((c) => (
              <button key={c} className="category-tab" data-active={category === c} onClick={() => setCategory(c)}>
                {c}
              </button>
            ))}
          </div>
          <div className="style-grid">
            {CAPTION_STYLES.filter((s) => category === 'All' || s.category === category).map((style) => (
              <button
                key={style.id}
                className={`style-card ${activeStyleId === style.id ? 'active' : ''}`}
                onClick={() => {
                  if (pickedSegs.length > 0) {
                    applyStyleToSegments(pickedSegs, style.id);
                    toast('success', `Style “${style.name}” applied to ${pickedSegs.length} selected line${pickedSegs.length === 1 ? '' : 's'}`);
                  } else {
                    applyStyleToAll(style.id, 'primary');
                    toast('success', `Style “${style.name}” applied to all caption lines`);
                  }
                }}
                title={`${style.name} · ${style.category}`}
              >
                <span
                  className="style-preview sinhala"
                  style={{
                    ...(style.gradientCss
                      ? { backgroundImage: style.gradientCss, WebkitBackgroundClip: 'text', backgroundClip: 'text', WebkitTextFillColor: 'transparent' }
                      : { color: style.colorCss }),
                    textShadow: style.gradientCss ? 'none' : style.textShadowCss,
                    background: style.backdrop !== 'none' ? style.backgroundCss : undefined,
                    padding: style.backdrop !== 'none' ? '2px 10px' : undefined,
                    borderRadius: style.backdrop === 'pill' ? 999 : style.backdrop && style.backdrop !== 'none' ? 6 : undefined,
                    fontWeight: style.fontWeight,
                    fontStyle: style.italic || style.fontItalic ? 'italic' : 'normal',
                    fontFamily: cssFontStack(style.fontId ?? fontPreviewId),
                    letterSpacing: style.tracking ? `${style.tracking}em` : undefined,
                    textTransform: style.uppercase ? 'uppercase' : 'none',
                  }}
                >
                  {PREVIEW_SAMPLE.split(' ')[0]}
                </span>
                <span className="style-name">{style.name}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ─────────── Transcript / smart correction ─────────── */}
      <div className="panel transcript-panel">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div className="h2" style={{ fontSize: 11 }}><CaptionsIcon size={12} style={{ verticalAlign: -1 }} /> Transcript · word-by-word</div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {lowConfidence > 0 && (
              <button className="category-tab" data-active={smartFilter} onClick={() => setSmartFilter(!smartFilter)} title="Show only low-confidence words">
                ⚠ {lowConfidence} to check
              </button>
            )}
            <button className="btn btn-sm btn-ghost" onClick={polishWithGemini} disabled={translating || !primary.length} title="Fix punctuation/spelling with Gemini (your own API key — set it on the AI Models page)">
              {translating ? <Loader2 size={13} className="spin" /> : <Wand2 size={13} />}
              Polish with Gemini
            </button>
            <span className="faint" style={{ fontSize: 10.5 }}>{allWords.length} words</span>
          </div>
        </div>

        <div className="transcript-scroll">
          {primary.length === 0 && (
            <div className="empty-hint" style={{ marginTop: 12 }}>
              <Wand2 size={28} color="#f5c518" />
              <div style={{ fontWeight: 700 }}>No captions yet</div>
              <p style={{ fontSize: 11.5, lineHeight: 1.5 }}>
                Press <strong>Generate AI captions</strong> — Sinhala speech is transcribed locally in your browser
                with word-level timestamps. Or import an SRT file.
              </p>
            </div>
          )}
          {primary.map((seg) => {
            const segActive = t >= seg.words[0]?.start - 0.06 && t <= seg.words[seg.words.length - 1]?.end + 0.2;
            const segWords = smartFilter ? seg.words.filter((w) => (w.confidence ?? 1) < 0.62) : seg.words;
            if (smartFilter && segWords.length === 0) return null;
            return (
              <div key={seg.id} className="segment-row" data-active={segActive}>
                <div className="segment-head">
                  <input
                    type="checkbox"
                    data-testid="caption-pick"
                    aria-label={`Select caption line ${(seg.words[0]?.text ?? '').slice(0, 20)}`}
                    checked={pickedSegs.includes(seg.id)}
                    onChange={(e) => setPickedSegs((prev) => (e.target.checked ? [...prev, seg.id] : prev.filter((x) => x !== seg.id)))}
                    style={{ marginRight: 4 }}
                  />
                  <button className="seg-time" onClick={() => seekTo(seg.words[0]?.start ?? 0)} title="Jump to line" style={{ textDecoration: 'underline dotted' }}>
                    {formatClock(seg.words[0]?.start ?? 0)} → {formatClock(seg.words[seg.words.length - 1]?.end ?? 0)}
                  </button>
                  {seg.speaker && (
                    <span
                      title="Offline diarisation — heuristic voice clustering"
                      style={{ fontSize: 9, fontWeight: 800, letterSpacing: '0.5px', padding: '2px 6px', borderRadius: 999, border: '1px solid', borderColor: seg.speaker === 'Speaker 1' ? 'rgba(124,196,255,0.5)' : 'rgba(255,170,80,0.5)', color: seg.speaker === 'Speaker 1' ? '#7cc4ff' : '#ffaa50' }}
                    >
                      {seg.speaker === 'Speaker 1' ? 'S1' : 'S2'}
                    </span>
                  )}
                  <button className="icon-toggle" style={{ width: 24, height: 24 }} onClick={() => removeSegment(seg.id)} title="Delete line">
                    <Trash2 size={12} />
                  </button>
                </div>
                <div>
                  {segWords.map((w) => {
                    const low = (w.confidence ?? 1) < 0.62;
                    const isSelected = selectedWord?.word.id === w.id;
                    return (
                      <button
                        key={w.id}
                        className={`word-chip sinhala ${low ? 'low-confidence' : ''} ${isSelected ? 'selected' : ''} ${w.corrected ? 'corrected' : ''}`}
                        onClick={() => { setSelectedWord({ segId: seg.id, word: w }); setEditText(w.text); seekTo(Math.max(0, w.start - 0.1)); }}
                        title={low ? `Low confidence (${Math.round((w.confidence ?? 0) * 100)}%) — check with Listen Again` : `${Math.round((w.confidence ?? 1) * 100)}%`}
                      >
                        {w.text}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Selected word — Listen Again / Smart Correction */}
        {selectedWord && (
          <div className="panel" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8, borderColor: 'var(--gold-border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="h2" style={{ fontSize: 10 }}>Smart word correction</span>
              <button className="icon-toggle" style={{ width: 22, height: 22 }} onClick={() => setSelectedWord(null)}><ChevronUp size={13} /></button>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                className="singlish-input sinhala"
                style={{ flex: 1, minHeight: 0, padding: '8px 10px' }}
                value={editText}
                autoFocus
                onChange={(e) => setEditText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { updateWord(selectedWord.segId, selectedWord.word.id, { text: editText }); setSelectedWord(null); } }}
                aria-label="Edit word"
              />
              <button className="btn btn-gold btn-sm" onClick={() => { updateWord(selectedWord.segId, selectedWord.word.id, { text: editText }); setSelectedWord(null); }} title="Apply correction">
                <Check size={15} />
              </button>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn btn-sm btn-ghost" style={{ flex: 1 }} onClick={() => listenAgain(selectedWord.word)}>
                <Ear size={14} /> Listen Again
              </button>
              <button className="btn btn-sm btn-ghost" style={{ flex: 1 }} onClick={() => updateWord(selectedWord.segId, selectedWord.word.id, { confidence: 1 })} title="Confirm this word is correct">
                <Check size={14} /> Looks right
              </button>
            </div>
            <p className="faint" style={{ fontSize: 10 }}>
              <AlertCircle size={10} style={{ verticalAlign: -1 }} /> Amber words are model-uncertain. Listen Again replays the exact moment.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Live caption line renderer (mirrors export styling) ─────────────────────
