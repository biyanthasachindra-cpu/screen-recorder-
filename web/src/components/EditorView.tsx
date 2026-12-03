import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Scissors,
  Trash2,
  Save,
  Wand2,
  ZoomIn,
  MousePointerClick,
  ZoomOut,
  Sparkles,
  Music4,
  Image as ImageIcon,
  Download,
  Loader2,
  ChevronRight,
  FolderOpen,
  Film,
  Camera,
} from 'lucide-react';
import { useStudio } from '../state/store';
import { listLookPresets, saveLookPreset, deleteLookPreset, type LookPreset } from '../lib/timeline/presets';
import { clipAtTime, clipDuration, sourceTimeForTimeline, moveClip } from '../lib/timeline/project';
import { sampleZooms, type ZoomIntensity } from '../lib/fx/autoZoom';
import { detectScenes, captureFrameAt } from '../lib/fx/sceneDetect';
import { SFX_LIBRARY, getSharedAudioContext, playSfx, type SfxName } from '../lib/audio/sfx';
import { captionWords, captionModelLabel, speechZoomCount, clickZoomCount, lowConfidenceWords, geminiKeySet } from '../lib/models/engines';
import { uid } from '../lib/captions/srt';
import type { FrameCapture, TransitionKind } from '../types';

const TRANSITION_KINDS: { id: TransitionKind; label: string }[] = [
  { id: 'fade', label: 'Fade' },
  { id: 'slide', label: 'Slide' },
  { id: 'zoom', label: 'Zoom' },
  { id: 'wipe', label: 'Wipe' },
  { id: 'blur', label: 'Blur' },
  { id: 'flash', label: 'Flash' },
];

function fmtTime(t: number) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ds = Math.floor((t % 1) * 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${ds}`;
}

export default function EditorView() {
  const {
    state,
    setStep,
    mutateProject,
    splitAtTime,
    deleteClip,
    trimClip,
    selectClip,
    undo,
    redo,
    toast,
    surpriseMe,
    generateZooms,
    clearAutoZooms,
    addClickZooms,
    setSettings,
    setExportSettings,
  } = useStudio();
  const { project, selectedClipId, surpriseLabel, lastSurpriseNotes, settings, exportSettings } = state;
  const [looks, setLooks] = useState<LookPreset[]>(() => listLookPresets());
  const [lookName, setLookName] = useState('');
  const clickCount = (project.cursorTrack ?? []).filter((s) => s.click).length;

  const videoRef = useRef<HTMLVideoElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const [t, setT] = useState(0);
  const tRef = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [containerWidth, setContainerWidth] = useState(1100);
  const [analysing, setAnalysing] = useState(false);
  const [transitionTarget, setTransitionTarget] = useState<'selected' | 'all'>('all');
  const [transitionKind, setTransitionKind] = useState<TransitionKind>('fade');
  const [transitionDur, setTransitionDur] = useState(0.5);
  const rafRef = useRef(0);
  const dragState = useRef<{ mode: 'move' | 'trim-left' | 'trim-right'; clipId: string; startX: number; origin: number; moved: boolean } | null>(null);
  const clipIndexRef = useRef(0);

  const duration = Math.max(project.duration, 1);

  // Measure timeline width
  useLayoutEffect(() => {
    const el = timelineRef.current;
    if (!el) return;
    const update = () => setContainerWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [project.sourceUrl]);

  const trackLabelWidth = 64;
  const pxPerSec = Math.max(10, (containerWidth - trackLabelWidth - 8) / duration);
  const laneWidth = duration * pxPerSec;

  const seek = useCallback(
    (time: number) => {
      const clamped = Math.min(Math.max(0, time), duration);
      tRef.current = clamped;
      setT(clamped);
      const { clip, index } = clipAtTime(project.clips, clamped);
      clipIndexRef.current = Math.max(0, index);
      const v = videoRef.current;
      if (v && clip) v.currentTime = sourceTimeForTimeline(clip, clamped);
    },
    [duration, project.clips],
  );

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (playing) {
      v.pause();
      setPlaying(false);
      return;
    }
    // Start from tRef (or 0 if at end)
    if (tRef.current >= duration - 0.05) seek(0);
    const { clip } = clipAtTime(project.clips, tRef.current);
    if (clip) v.currentTime = sourceTimeForTimeline(clip, tRef.current);
    v.play();
    setPlaying(true);
  }, [playing, duration, project.clips, seek]);

  // Playback loop — timeline-aware (honors cuts/trims/ripples)
  useEffect(() => {
    if (!playing) {
      cancelAnimationFrame(rafRef.current);
      return;
    }
    const step = () => {
      const v = videoRef.current;
      if (!v) return;
      const { clip, index } = clipAtTime(project.clips, tRef.current);
      if (!clip) {
        setPlaying(false);
        return;
      }
      const local = v.currentTime - clip.sourceStart;
      const newT = clip.timelineStart + local;
      tRef.current = newT;
      setT(newT);

      if (v.currentTime >= clip.sourceEnd - 0.02) {
        const next = project.clips[index + 1];
        if (next) {
          v.currentTime = next.sourceStart;
          clipIndexRef.current = index + 1;
        } else {
          v.pause();
          setPlaying(false);
          tRef.current = duration;
          setT(duration);
          return;
        }
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, [playing, project.clips, duration]);

  // Pause when component unmounts
  useEffect(() => () => videoRef.current?.pause(), []);

  // ── Zoom sample for preview transform ─────────────────────────────────────
  const zoom = sampleZooms(project.zooms, t);
  const activeClip = clipAtTime(project.clips, t).clip;
  const activeTransition = activeClip ? project.transitions.find((tr) => tr.atBoundary === activeClip.id) : undefined;
  let transitionProgress = 1;
  if (activeTransition && activeClip) {
    transitionProgress = Math.min(1, Math.max(0, (t - activeClip.timelineStart) / Math.max(0.05, activeTransition.duration)));
  }

  const overlayStyle = useMemo(() => {
    if (!activeTransition) return undefined;
    const p = transitionProgress;
    switch (activeTransition.kind) {
      case 'fade': return { background: '#000', opacity: 1 - p };
      case 'flash': return { background: '#fff', opacity: (1 - p) * 0.85 };
      case 'blur': return { background: 'rgba(255,255,255,0.02)', backdropFilter: `blur(${(1 - p) * 14}px)`, opacity: 1 };
      default: return undefined;
    }
  }, [activeTransition, transitionProgress]);

  const wrapperTransform = useMemo(() => {
    let s = zoom.scale;
    let x = (0.5 - zoom.x) * (s - 1) * 100;
    let y = (0.5 - zoom.y) * (s - 1) * 100;
    if (activeTransition?.kind === 'zoom') s *= 1 + (1 - transitionProgress) * 0.3;
    if (activeTransition?.kind === 'slide') x += (1 - transitionProgress) * 9;
    return `translate(${x}%, ${y}%) scale(${s})`;
  }, [zoom, activeTransition, transitionProgress]);

  // ── Timeline pointer interactions ─────────────────────────────────────────
  const onClipPointerDown = (e: React.PointerEvent, clipId: string, mode: 'move' | 'trim-left' | 'trim-right') => {
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const clip = project.clips.find((c) => c.id === clipId)!;
    dragState.current = {
      mode,
      clipId,
      startX: e.clientX,
      origin: mode === 'move' ? clip.timelineStart : mode === 'trim-left' ? clip.sourceStart : clip.sourceEnd,
      moved: false,
    };
    selectClip(clipId);
  };

  const onClipPointerMove = (e: React.PointerEvent) => {
    const drag = dragState.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    if (Math.abs(dx) > 3) drag.moved = true;
    void dx;
  };

  const onClipPointerUp = (e: React.PointerEvent) => {
    const drag = dragState.current;
    dragState.current = null;
    if (!drag) return;
    const deltaSec = (e.clientX - drag.startX) / pxPerSec;
    if (!drag.moved) return;
    if (drag.mode === 'move') {
      mutateProject((p) => moveClip(p, drag.clipId, drag.origin + deltaSec));
    } else if (drag.mode === 'trim-left') {
      trimClip(drag.clipId, 'start', deltaSec);
    } else {
      trimClip(drag.clipId, 'end', deltaSec);
    }
  };

  const applyTransition = () => {
    mutateProject((p) => {
      const sorted = [...p.clips].sort((a, b) => a.timelineStart - b.timelineStart);
      const boundaryClips = transitionTarget === 'all'
        ? sorted.slice(1)
        : (() => {
            const idx = sorted.findIndex((c) => c.id === selectedClipId);
            if (idx > 0) return [sorted[idx]];
            return sorted.slice(1, 2);
          })();
      if (!boundaryClips.length) return p;
      const ids = new Set(boundaryClips.map((c) => c.id));
      const kept = p.transitions.filter((tr) => !ids.has(tr.atBoundary));
      return {
        ...p,
        transitions: [...kept, ...boundaryClips.map((c) => ({ id: uid('tr'), kind: transitionKind, duration: transitionDur, atBoundary: c.id }))],
      };
    });
    toast('success', `Applied “${transitionKind}” transition`);
  };

  const addSfxAtPlayhead = (sfx: SfxName) => {
    mutateProject((p) => ({ ...p, sfx: [...p.sfx, { id: uid('sfx'), at: tRef.current, sfx, gain: 0.85 }] }));
    const ctx = getSharedAudioContext();
    playSfx(ctx, ctx.destination, sfx, 0, 0.6);
    toast('success', `Added “${sfx}” at ${fmtTime(tRef.current)}`);
  };

  const analyzeScenes = async () => {
    if (!project.sourceUrl) return;
    setAnalysing(true);
    try {
      const result = await detectScenes(project.sourceUrl, project.sourceDuration, undefined, 21, 0.5);
      const cuts = result.cutTimes.slice(0, 6);
      const frames: FrameCapture[] = [];
      for (const cutT of cuts) {
        const dataUrl = await captureFrameAt(project.sourceUrl, cutT, 640);
        if (dataUrl) frames.push({ id: uid('frame'), at: cutT, dataUrl, auto: true, label: `Scene cut @ ${cutT.toFixed(1)}s` });
      }
      // Also capture 0s establishing frame
      const first = await captureFrameAt(project.sourceUrl, 0.1, 640);
      if (first) frames.unshift({ id: uid('frame'), at: 0.1, dataUrl: first, auto: true, label: 'Opening frame' });
      mutateProject((p) => ({ ...p, assets: { frames: [...p.assets.frames, ...frames] } }));
      toast('success', `Scene analysis done — captured ${frames.length} frames, ${result.cutTimes.length} cuts detected`);
    } catch (e: any) {
      toast('error', `Scene analysis failed: ${e?.message ?? e}`);
    } finally {
      setAnalysing(false);
    }
  };

  const captureFrameNow = async () => {
    if (!project.sourceUrl) return;
    const dataUrl = await captureFrameAt(project.sourceUrl, tRef.current);
    if (!dataUrl) {
      toast('error', 'Frame capture failed for this moment');
      return;
    }
    mutateProject((p) => ({
      ...p,
      assets: {
        frames: [
          ...p.assets.frames,
          { id: uid('frame'), at: tRef.current, dataUrl, auto: false, label: `Manual @ ${fmtTime(tRef.current)}` },
        ],
      },
    }));
    toast('success', 'Frame captured at playhead');
  };

  if (!project.sourceUrl) {
    return (
      <div className="main-area" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div className="empty-hint" style={{ maxWidth: 420 }}>
          <Film size={40} strokeWidth={1.5} color="#f5c518" />
          <div className="h1" style={{ fontSize: 18 }}>Nothing to edit yet</div>
          <p className="dim">Record your screen or import an existing video, then come back here for the pro timeline.</p>
          <button className="btn btn-gold" onClick={() => setStep('record')}><FolderOpen size={16} /> Go to Recorder</button>
        </div>
      </div>
    );
  }

  const zoomCount = project.zooms.length;
  const primaryCaptionCount = project.captions.filter((s) => s.layer === 'primary').length;
  const captionWordCount = captionWords(project);
  const lowConfCount = lowConfidenceWords(project);
  const speechZoomsN = speechZoomCount(project.zooms);
  const clickZoomsN = clickZoomCount(project.zooms);
  const geminiReady = geminiKeySet();

  return (
    <div className="editor-layout">
      {/* ── Preview ── */}
      <div className="editor-preview-pane">
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', transform: wrapperTransform, transition: playing ? 'none' : 'transform 0.35s ease' }}>
          <video
            ref={videoRef}
            src={project.sourceUrl}
            playsInline
            onEnded={() => setPlaying(false)}
            style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000' }}
          />
        </div>
        {overlayStyle && <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', ...overlayStyle }} />}
        <div style={{ position: 'absolute', top: 12, left: 12, display: 'flex', gap: 6 }}>
          <span className="rec-badge" style={{ position: 'static', borderColor: 'var(--border-strong)', color: 'var(--text)' }}>
            {fmtTime(t)} / {fmtTime(duration)}
          </span>
          {zoom.scale > 1.02 && (
            <span className="rec-badge" style={{ position: 'static', borderColor: 'var(--gold-border)', color: 'var(--gold)' }}>
              <ZoomIn size={12} /> {zoom.scale.toFixed(2)}×
            </span>
          )}
        </div>
        <div style={{ position: 'absolute', bottom: 12, left: 0, right: 0, display: 'flex', justifyContent: 'center' }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', background: 'rgba(12,12,16,0.75)', backdropFilter: 'blur(8px)', padding: '6px 10px', borderRadius: 999, border: '1px solid var(--border-strong)' }}>
            <button className="icon-toggle" style={{ width: 30, height: 30 }} onClick={() => seek(Math.max(0, t - 5))} title="Back 5s"><span style={{ fontSize: 11, fontWeight: 800 }}>-5</span></button>
            <button className="icon-toggle" style={{ width: 40, height: 40, background: 'var(--gold)', color: '#141414', borderRadius: 999 }} onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>
              {playing ? <Pause size={18} fill="#141414" /> : <Play size={18} fill="#141414" style={{ marginLeft: 2 }} />}
            </button>
            <button className="icon-toggle" style={{ width: 30, height: 30 }} onClick={() => seek(Math.min(duration, t + 5))} title="Forward 5s"><span style={{ fontSize: 11, fontWeight: 800 }}>+5</span></button>
            <div style={{ width: 1, height: 20, background: 'var(--border-strong)' }} />
            <button className="icon-toggle" style={{ width: 30, height: 30 }} onClick={() => splitAtTime(tRef.current)} title="Split at playhead (S)"><Scissors size={15} /></button>
            <button className="icon-toggle" style={{ width: 30, height: 30 }} onClick={() => selectedClipId && deleteClip(selectedClipId)} title="Delete selected clip (Del)" disabled={!selectedClipId}><Trash2 size={15} /></button>
          </div>
        </div>
      </div>

      {/* ── Side panel ── */}
      <aside className="panel editor-side">
        {/* AI at work — live engine status, mirrors the Models page board */}
        <div className="surprise-card" style={{ background: 'linear-gradient(160deg, rgba(74,163,255,0.10), rgba(180,85,255,0.10))', borderColor: 'rgba(74,163,255,0.35)' }}>
          <div className="h2" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Sparkles size={13} color="#7cc4ff" /> AI at work</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '8px 0' }}>
            <span className={`ai-chip${captionWordCount ? ' green' : ''}`} title="Selected Whisper model on the AI Models page">
              Whisper: <strong>{captionWordCount ? captionModelLabel(settings.whisperModel) : 'not run yet'}</strong>
            </span>
            <span className="ai-chip" title="Speech-timed vs pointer click zoom keyframes">
              Zooms: <strong>{speechZoomsN} speech · {clickZoomsN} click</strong>
            </span>
            <span className="ai-chip" title="Primary caption words timed by Whisper">
              Words: <strong>{captionWordCount}</strong>{lowConfCount > 0 ? ` (${lowConfCount} to check)` : ''}
            </span>
            <span className={`ai-chip${geminiReady ? ' green' : ''}`} title="Optional transcript polish — add your key on the AI Models page">
              Gemini: <strong>{geminiReady ? 'key saved' : 'not set'}</strong>
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn btn-sm" style={{ flex: 1 }} onClick={() => setStep('captions')}>
              {captionWordCount ? 'Regenerate captions' : 'Generate AI captions'} <CaptionsSmall />
            </button>
            <button className="btn btn-sm btn-ghost" style={{ flex: 1 }} onClick={() => setStep('models')}>AI Models &amp; Benchmarks</button>
          </div>
        </div>

        {/* Surprise Me */}
        <div className="surprise-card">
          <div className="h2" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Wand2 size={13} /> Surprise Me</div>
          <p className="dim" style={{ fontSize: 11, margin: '6px 0 10px', lineHeight: 1.5 }}>
            One click: caption style, speech-synced zooms, beat cuts, transitions and SFX — picked for your video.
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-gold" style={{ flex: 1 }} onClick={() => surpriseMe(false)}>
              <Sparkles size={15} /> Surprise Me
            </button>
            <button className="btn" style={{ flex: 1 }} onClick={() => surpriseMe(true)} title="Cycle to the next combination">
              Try Another <ChevronRight size={15} />
            </button>
          </div>
          {surpriseLabel && (
            <div style={{ marginTop: 10 }}>
              <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--gold)' }}>Current: {surpriseLabel}</div>
              <ul className="surprise-notes">
                {lastSurpriseNotes.slice(0, 5).map((n, i) => <li key={i}>{n}</li>)}
              </ul>
            </div>
          )}
        </div>

        {/* Saved looks (presets) */}
        <div>
          <div className="h2" style={{ marginBottom: 8 }}>Saved looks <span style={{ color: 'var(--text-faint)' }}>· one-click style recall</span></div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
            <input
              value={lookName}
              onChange={(e) => setLookName(e.target.value)}
              placeholder="Name this look… e.g. “TikTok Sinhala Bold”"
              aria-label="Look name"
              style={{ flex: 1, background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '7px 9px', fontSize: 11.5, color: 'inherit' }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && lookName.trim()) {
                  saveLookPreset(lookName, settings, exportSettings);
                  setLooks(listLookPresets());
                  setLookName('');
                  toast('success', `Saved look “${lookName.trim()}”`);
                }
              }}
            />
            <button className="btn btn-sm btn-gold" disabled={!lookName.trim()} onClick={() => { saveLookPreset(lookName, settings, exportSettings); setLooks(listLookPresets()); setLookName(''); toast('success', 'Look saved'); }}>
              <Save size={13} /> Save
            </button>
          </div>
          {looks.length > 0 && (
            <div className="looks-list">
              {looks.map((look) => (
                <div key={look.id} className="look-row">
                  <button
                    className="look-apply"
                    title={`Apply “${look.name}” — font ${look.settings.fontFamily}, ${look.exportSettings.background} backdrop, ${Math.round(look.exportSettings.videoPadding * 100)}% padding`}
                    onClick={() => { setSettings(look.settings); setExportSettings(look.exportSettings); toast('success', `Applied look “${look.name}”`); }}
                  >
                    <span className="look-dot" style={{ background: look.exportSettings.background === 'sunset' ? 'linear-gradient(135deg,#ff9966,#8e2de2)' : look.exportSettings.background === 'ocean' ? 'linear-gradient(135deg,#43c6ac,#191654)' : look.exportSettings.background === 'light' ? '#e8e6e0' : look.exportSettings.background === 'black' ? '#050507' : look.exportSettings.background === 'studio' ? '#232329' : '#3a3a44' }} />
                    <span className="look-name">{look.name}</span>
                  </button>
                  <button className="icon-toggle" style={{ width: 26, height: 26 }} onClick={() => { deleteLookPreset(look.id); setLooks(listLookPresets()); }} aria-label={`Delete look ${look.name}`}>
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
          <p className="faint" style={{ fontSize: 10, marginTop: 6 }}>Captures caption font/timing/size + export resolution, backdrop, padding, corners, shadow, SFX &amp; music. Stored locally.</p>
        </div>

        {/* Auto zoom */}
        <div>
          <div className="h2" style={{ marginBottom: 8 }}>Auto zoom <span style={{ color: 'var(--text-faint)' }}>· speech-timed</span></div>
          <div className="effect-grid" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
            {([
              { id: 'subtle', label: 'Subtle 1.18×' },
              { id: 'dynamic', label: 'Dynamic 1.32×' },
              { id: 'bold', label: 'Bold 1.5×' },
            ] as { id: ZoomIntensity; label: string }[]).map((opt) => (
              <button key={opt.id} className="effect-btn" onClick={() => { generateZooms(opt.id); toast('success', `Auto zoom generated (${opt.id})`); }}>
                <ZoomIn size={16} />
                {opt.label}
              </button>
            ))}
            <button className="effect-btn" onClick={clearAutoZooms} title="Remove all auto zooms">
              <ZoomOut size={16} />
              Clear ({zoomCount})
            </button>
            <button className="effect-btn" onClick={() => { addClickZooms(); toast('success', `Click zooms added${clickCount ? ` from ${clickCount} tracked clicks` : ''}`); }} disabled={clickCount < 2} title={clickCount >= 2 ? 'Eased zooms at every click (captured while you recorded)' : 'Record a session with clicks first'}>
              <MousePointerClick size={16} />
              Click zooms{clickCount >= 2 ? ` (${clickCount})` : ''}
            </button>
          </div>
          <p className="faint" style={{ fontSize: 10, marginTop: 6 }}>
            Zooms follow your caption word timings — generate captions first for best results.
          </p>
        </div>

        {/* Transitions */}
        <div>
          <div className="h2" style={{ marginBottom: 8 }}>Transitions</div>
          <div className="effect-grid">
            {TRANSITION_KINDS.map((kind) => (
              <button
                key={kind.id}
                className={`effect-btn ${transitionKind === kind.id ? 'active' : ''}`}
                onClick={() => setTransitionKind(kind.id)}
              >
                {kind.label}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 8, alignItems: 'center' }}>
            <select
              value={transitionTarget}
              onChange={(e) => setTransitionTarget(e.target.value as 'selected' | 'all')}
              style={{ flex: 1, background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '7px 8px', fontSize: 11.5 }}
            >
              <option value="all">All clip boundaries</option>
              <option value="selected">Only before selected clip</option>
            </select>
            <input
              type="range" min={0.2} max={1.2} step={0.05} value={transitionDur}
              onChange={(e) => setTransitionDur(Number(e.target.value))}
              title={`Duration: ${transitionDur.toFixed(2)}s`}
              style={{ width: 90 }}
            />
            <button className="btn btn-sm btn-gold" onClick={applyTransition}>Apply</button>
          </div>
        </div>

        {/* Sound effects */}
        <div>
          <div className="h2" style={{ marginBottom: 8 }}><Music4 size={12} style={{ verticalAlign: -1 }} /> Sound FX <span style={{ color: 'var(--text-faint)' }}>· click to add at playhead</span></div>
          <div className="sfx-grid">
            {SFX_LIBRARY.map((s) => (
              <button key={s.id} className="sfx-btn" onClick={() => addSfxAtPlayhead(s.id)} title={s.hint}>
                <span style={{ fontSize: 15 }}>◉</span>
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Auto frames */}
        <div>
          <div className="h2" style={{ marginBottom: 8 }}><ImageIcon size={12} style={{ verticalAlign: -1 }} /> Automatic frame capture</div>
          <button className="btn btn-ghost btn-block" onClick={analyzeScenes} disabled={analysing}>
            {analysing ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
            {analysing ? 'Analysing scenes…' : 'Detect scene cuts & capture frames'}
          </button>
          {project.assets.frames.length > 0 && (
            <div className="frames-strip" style={{ marginTop: 8 }}>
              {project.assets.frames.slice(-8).map((f) => (
                <div key={f.id} className="frame-thumb" title={f.label}>
                  <img src={f.dataUrl} alt={f.label} />
                  <span className="frame-tag">{f.auto ? 'AUTO' : 'SNAP'}</span>
                  <a className="frame-dl" href={f.dataUrl} download={`${f.id}.png`}><Download size={12} /></a>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>

      {/* ── Timeline ── */}
      <div className="panel timeline-pane">
        <div className="timeline-toolbar">
          <span className="h2" style={{ fontSize: 10 }}>Timeline</span>
          <span className="faint" style={{ fontSize: 10 }}>· drag clips to move · drag edges to trim · double-click zoom dots to delete</span>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
            <button className="btn btn-sm btn-ghost" onClick={undo}>Undo</button>
            <button className="btn btn-sm btn-ghost" onClick={redo}>Redo</button>
            <button className="btn btn-sm" onClick={() => splitAtTime(tRef.current)}><Scissors size={13} /> Split</button>
            <button className="btn btn-sm btn-ghost" onClick={captureFrameNow} title="Capture a frame at the playhead"><Camera size={13} /> Frame</button>
            <button className="btn btn-sm btn-ghost" onClick={analyzeScenes} disabled={analysing} title="AI scene-cut detection + automatic frame capture">
              {analysing ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />} {analysing ? 'AI scan…' : 'AI scan'}
            </button>
            <button className="btn btn-sm btn-ghost" onClick={() => setStep('captions')}>Captions →</button>
          </div>
        </div>
        <div className="timeline-scroll">
          <div className="timeline-inner" ref={timelineRef} style={{ width: trackLabelWidth + laneWidth + 8 }}>
            {/* Ruler */}
            <div className="ruler" style={{ marginLeft: trackLabelWidth }}>
              {Array.from({ length: Math.floor(duration / 5) + 1 }, (_, i) => i * 5).map((tick) => (
                <div key={tick} className="ruler-tick" style={{ left: tick * pxPerSec }}>{fmtTime(tick)}</div>
              ))}
            </div>

            {/* Playhead */}
            <div className="playhead" style={{ left: trackLabelWidth + t * pxPerSec }} />

            {/* Video track */}
            <div className="track-row">
              <div className="track-label">Video</div>
              <div className="track-lane">
                {project.clips.map((clip) => {
                  const left = clip.timelineStart * pxPerSec;
                  const width = Math.max(24, clipDuration(clip) * pxPerSec);
                  const selected = clip.id === selectedClipId;
                  return (
                    <div
                      key={clip.id}
                      className={`clip-block ${selected ? 'selected' : ''}`}
                      style={{ left, width }}
                      onPointerDown={(e) => onClipPointerDown(e, clip.id, 'move')}
                      onPointerMove={onClipPointerMove}
                      onPointerUp={onClipPointerUp}
                      onClick={() => selectClip(clip.id)}
                      role="button"
                      aria-label={`Clip ${clip.name}`}
                    >
                      <div className="clip-trim left" onPointerDown={(e) => onClipPointerDown(e, clip.id, 'trim-left')} onPointerMove={onClipPointerMove} onPointerUp={onClipPointerUp} />
                      <div className="clip-name">{clip.name}</div>
                      <div className="clip-dur">{clipDuration(clip).toFixed(2)}s</div>
                      <div className="clip-trim right" onPointerDown={(e) => onClipPointerDown(e, clip.id, 'trim-right')} onPointerMove={onClipPointerMove} onPointerUp={onClipPointerUp} />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Frames lane */}
            <div className="track-row" style={{ height: 40 }}>
              <div className="track-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Camera size={11} /> Frames<span className="faint" style={{ fontSize: 9, marginLeft: 4 }}>{project.assets.frames.length}</span></div>
              <div className="track-lane">
                {project.assets.frames.length === 0 ? (
                  <button className="lane-empty" onClick={analyzeScenes} disabled={analysing}>
                    {analysing ? 'AI scene scan running…' : 'No captured frames yet — click to run AI scene scan (or “Frame” in the toolbar)'}
                  </button>
                ) : (
                  project.assets.frames.map((f) => (
                    <button
                      key={f.id}
                      className="frame-marker"
                      data-auto={f.auto}
                      style={{ left: f.at * pxPerSec }}
                      title={`${f.label} — click to download`}
                      onClick={() => {
                        const a = document.createElement('a');
                        a.href = f.dataUrl;
                        a.download = `${f.id}.jpg`;
                        a.click();
                      }}
                      aria-label={`Captured frame ${f.label}`}
                    >
                      <Camera size={12} />
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Zoom lane */}
            <div className="track-row zoom-lane">
              <div className="track-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><ZoomIn size={11} /> Zoom</div>
              <div className="track-lane">
                {project.zooms.map((z) => (
                  <button
                    key={z.id}
                    className="zoom-dot"
                    data-peak={z.scale > 1.05}
                    style={{ left: z.time * pxPerSec }}
                    title={`${z.time.toFixed(2)}s · ${z.scale.toFixed(2)}× — double-click to delete`}
                    onDoubleClick={() => mutateProject((p) => ({ ...p, zooms: p.zooms.filter((x) => x.id !== z.id) }))}
                    aria-label="Zoom keyframe"
                  />
                ))}
              </div>
            </div>

            {/* Caption lane */}
            <div className="track-row" style={{ height: 46 }}>
              <div className="track-label">Captions</div>
              <div className="track-lane">
                {primaryCaptionCount === 0 && (
                  <button className="lane-empty" onClick={() => setStep('captions')}>
                    No AI captions yet — click here to generate word-by-word Sinhala / English captions
                  </button>
                )}
                {project.captions.filter((s) => s.layer === 'primary').map((seg) => {
                  const start = seg.words[0]?.start ?? 0;
                  const end = seg.words[seg.words.length - 1]?.end ?? start + 1;
                  return (
                    <div
                      key={seg.id}
                      className="caption-block"
                      style={{ left: start * pxPerSec, width: Math.max(28, (end - start) * pxPerSec) }}
                      title={seg.words.map((w) => w.text).join(' ')}
                    >
                      {seg.words.map((w) => w.text).join(' ')}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* SFX lane */}
            <div className="track-row sfx-lane">
              <div className="track-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Music4 size={11} /> SFX</div>
              <div className="track-lane">
                {project.sfx.map((evt) => (
                  <button
                    key={evt.id}
                    className="sfx-marker"
                    style={{ left: evt.at * pxPerSec }}
                    title={`${evt.sfx} @ ${fmtTime(evt.at)} — click to preview, double-click to remove`}
                    onClick={() => playSfx(getSharedAudioContext(), getSharedAudioContext().destination, evt.sfx as SfxName, 0, evt.gain)}
                    onDoubleClick={() => mutateProject((p) => ({ ...p, sfx: p.sfx.filter((x) => x.id !== evt.id) }))}
                  >
                    <Music4 size={12} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function CaptionsSmall() {
  return <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ verticalAlign: -2 }}><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 15h4M7 11h10M7 12h2"/></svg>;
}
