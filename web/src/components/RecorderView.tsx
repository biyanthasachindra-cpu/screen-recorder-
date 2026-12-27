import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Monitor,
  Mic,
  Volume2,
  Circle,
  Square,
  Upload,
  Camera,
  Sparkles,
  Download,
  MonitorPlay,
  Captions as CaptionsIcon,
  Wand2,
  PenLine,
  Pencil,
  Highlighter,
  ArrowUpRight,
  SquareDashed,
  Eraser,
  Trash2,
} from 'lucide-react';
import { useStudio } from '../state/store';
import { ScreenRecorder, importMediaFile, type AnnotationStroke, type AnnotationTool } from '../lib/recorder/recorder';
import type { FrameCapture } from '../types';

function formatClock(sec: number) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function RecorderView() {
  const { loadSource, toast, importBlob, state, setStep } = useStudio();
  const { settings } = state;

  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [withMic, setWithMic] = useState(true);
  const [withSystem, setWithSystem] = useState(true);
  const [withWebcam, setWithWebcam] = useState(settings.webcam);
  const [webcamBlur, setWebcamBlur] = useState(settings.blurBackground);
  const [frames, setFrames] = useState<FrameCapture[]>([]);
  const [starting, setStarting] = useState(false);
  const [annotateOn, setAnnotateOn] = useState(false);
  const [annoTool, setAnnoTool] = useState<AnnotationTool | 'eraser'>('pen');
  const [annoColor, setAnnoColor] = useState('#f5c518');
  const [annoSize, setAnnoSize] = useState(9);
  const [aspect, setAspect] = useState<number | null>(null);
  const [boxSize, setBoxSize] = useState<{ width: number; height: number } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const currentStroke = useRef<AnnotationStroke | null>(null);
  const erasing = useRef(false);

  const recorderRef = useRef<ScreenRecorder | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const previewRaf = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const clockRef = useRef<number>(0);

  // Mirror the recorder's composite canvas into the on-screen preview
  const mirrorLoop = useCallback(() => {
    const draw = () => {
      previewRaf.current = requestAnimationFrame(draw);
      const recorderCanvas = recorderRef.current?.getCanvas();
      const target = previewCanvasRef.current;
      if (!target) return;
      if (recorderCanvas) {
        if (target.width !== recorderCanvas.width) target.width = recorderCanvas.width;
        if (target.height !== recorderCanvas.height) target.height = recorderCanvas.height;
        const ctx = target.getContext('2d')!;
        ctx.drawImage(recorderCanvas, 0, 0);
        const overlay = overlayRef.current;
        if (overlay && overlay.width !== recorderCanvas.width) {
          overlay.width = recorderCanvas.width;
          overlay.height = recorderCanvas.height;
        }
      }
    };
    draw();
  }, []);

  useEffect(() => () => cancelAnimationFrame(previewRaf.current), []);

  // Compute the contain-fit box (in px) for the composite aspect inside the stage.
  useEffect(() => {
    if (!recording || !aspect) return;
    const stage = stageRef.current;
    if (!stage) return;
    const compute = () => {
      const rect = stage.getBoundingClientRect();
      const pad = 14;
      const availW = Math.max(64, rect.width - pad);
      const availH = Math.max(64, rect.height - pad);
      let width = availW;
      let height = width / aspect;
      if (height > availH) {
        height = availH;
        width = height * aspect;
      }
      setBoxSize({ width: Math.floor(width), height: Math.floor(height) });
    };
    compute();
    const observer = new ResizeObserver(compute);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [recording, aspect]);

  useEffect(() => {
    if (!recording) return;
    clockRef.current = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(clockRef.current);
  }, [recording]);

  const startRecording = async () => {
    setStarting(true);
    setFrames([]);
    try {
      const recorder = new ScreenRecorder();
      recorderRef.current = recorder;
      await recorder.start(
        { withMic, withSystemAudio: withSystem, withWebcam, webcamBlur, maxWidth: 2560 },
        {
          onLevel: setLevel,
          onAutoFrame: (frame) => {
            setFrames((prev) => [...prev, frame].slice(-18));
            toast('info', 'Auto-captured a key moment frame');
          },
        },
      );
      const dims = recorder.getCanvas();
      if (dims) setAspect(dims.height ? dims.width / dims.height : null);
      mirrorLoop();
      setRecording(true);
      setElapsed(0);
      toast('success', 'Recording — capture plays back with speech-synced zooms in the Editor');
    } catch (e: any) {
      console.error(e);
      toast('error', e?.message === 'Permission denied' || e?.name === 'NotAllowedError'
        ? 'Screen capture was blocked. Pick a screen/window/tab and press “Share”.'
        : `Could not start recording: ${e?.message ?? e}`);
      recorderRef.current = null;
    } finally {
      setStarting(false);
    }
  };

  const stopRecording = async () => {
    const recorder = recorderRef.current;
    if (!recorder) return;
    const result = await recorder.stop();
    recorderRef.current = null;
    cancelAnimationFrame(previewRaf.current);
    setRecording(false);
    setAnnotateOn(false);
    setLevel(0);
    setAspect(null);
    if (!result) {
      toast('warn', 'Recording was empty');
      return;
    }
    importBlob.current = result.blob;
    const framesToKeep = [...frames, ...result.frames];
    loadSource('recording.webm', result.url, Math.max(0.5, result.durationSec), framesToKeep, result.cursorTrack);
    if ((result.cursorTrack?.length ?? 0) >= 4) {
      toast('success', `Tracked ${result.cursorTrack.filter((s) => s.click).length} clicks — try “Click zooms” in the editor`);
    }
    toast('success', `Saved ${formatClock(result.durationSec)} recording — ready to edit`);
  };

  const captureNow = () => {
    const frame = recorderRef.current?.captureFrameManual();
    if (frame) {
      setFrames((prev) => [...prev, frame].slice(-18));
      toast('success', 'Frame captured');
    }
  };

  // ── Annotation overlay (pen / highlighter / arrow / rect / eraser) ───────
  const overlayPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const el = overlayRef.current!;
    const rect = el.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const redrawOverlay = () => {
    const el = overlayRef.current;
    if (!el) return;
    const ctx = el.getContext('2d')!;
    ctx.clearRect(0, 0, el.width, el.height);
    const stroke = currentStroke.current;
    if (!stroke || stroke.points.length < 1) return;
    ctx.save();
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.size;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (stroke.tool === 'highlighter') ctx.globalAlpha = 0.38;
    const pts = stroke.points;
    if (stroke.tool === 'arrow') {
      const a = pts[0], b = pts[pts.length - 1];
      ctx.beginPath();
      ctx.moveTo(a.x * el.width, a.y * el.height);
      ctx.lineTo(b.x * el.width, b.y * el.height);
      ctx.stroke();
      const angle = Math.atan2((b.y - a.y) * el.height, (b.x - a.x) * el.width);
      const headLen = Math.max(18, stroke.size * 3.2);
      const spread = Math.PI / 6.5;
      const bx = b.x * el.width, by = b.y * el.height;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx - headLen * Math.cos(angle - spread), by - headLen * Math.sin(angle - spread));
      ctx.moveTo(bx, by);
      ctx.lineTo(bx - headLen * Math.cos(angle + spread), by - headLen * Math.sin(angle + spread));
      ctx.stroke();
    } else if (stroke.tool === 'rect') {
      const xs = pts.map((p) => p.x * el.width);
      const ys = pts.map((p) => p.y * el.height);
      ctx.strokeRect(Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    } else {
      ctx.beginPath();
      ctx.moveTo(pts[0].x * el.width, pts[0].y * el.height);
      for (const p of pts.slice(1)) ctx.lineTo(p.x * el.width, p.y * el.height);
      ctx.stroke();
    }
    ctx.restore();
  };

  const onOverlayDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!annotateOn) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pos = overlayPos(e);
    if (annoTool === 'eraser') {
      recorderRef.current?.eraseAt(pos.x, pos.y);
      erasing.current = true;
      return;
    }
    currentStroke.current = {
      id: `st-${Date.now().toString(36)}`,
      tool: annoTool,
      color: annoColor,
      size: annoSize,
      points: [pos],
    };
    redrawOverlay();
  };

  const onOverlayMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!annotateOn) return;
    const pos = overlayPos(e);
    if (erasing.current) {
      recorderRef.current?.eraseAt(pos.x, pos.y);
      return;
    }
    const stroke = currentStroke.current;
    if (!stroke) return;
    const last = stroke.points[stroke.points.length - 1];
    if (Math.hypot(pos.x - last.x, pos.y - last.y) < 0.004) return;
    if (stroke.tool === 'arrow' || stroke.tool === 'rect') {
      stroke.points = [stroke.points[0], pos];
    } else {
      stroke.points.push(pos);
    }
    redrawOverlay();
  };

  const onOverlayUp = () => {
    erasing.current = false;
    const stroke = currentStroke.current;
    currentStroke.current = null;
    if (stroke && stroke.points.length >= 2) {
      recorderRef.current?.addAnnotationStroke(stroke);
    }
    const el = overlayRef.current;
    if (el) el.getContext('2d')!.clearRect(0, 0, el.width, el.height);
  };

  const clearAnnotations = () => {
    recorderRef.current?.clearAnnotations();
    toast('info', 'Annotations cleared');
  };

  const importFile = async (file: File) => {
    const { url, durationSec, name } = await importMediaFile(file);
    importBlob.current = file;
    loadSource(name, url, Math.max(0.5, durationSec), []);
    toast('success', `Imported “${name}”`);
  };

  return (
    <div className="record-layout">
      {/* ── Stage ── */}
      <div className="record-stage" ref={stageRef}>
        {recording ? (
          <>
            <div
              className="preview-frame"
              style={boxSize ? { width: boxSize.width, height: boxSize.height } : aspect ? { aspectRatio: String(aspect), width: '100%' } : undefined}
            >
              <canvas ref={previewCanvasRef} aria-label="Live screen preview" />
              <canvas
                ref={overlayRef}
                className="annotation-overlay"
                style={{ pointerEvents: annotateOn ? 'auto' : 'none' }}
                onPointerDown={onOverlayDown}
                onPointerMove={onOverlayMove}
                onPointerUp={onOverlayUp}
                onPointerCancel={onOverlayUp}
                aria-hidden={!annotateOn}
              />
              {/* Annotation toolbar */}
              <div className="annotation-toolbar" role="toolbar" aria-label="Annotate the screen">
                <button className="anno-btn" data-active={annotateOn} onClick={() => setAnnotateOn((v) => !v)} title={annotateOn ? 'Annotation on — click to disable' : 'Enable annotations (draw on the recording)'} aria-pressed={annotateOn}>
                  <PenLine size={16} />
                </button>
                {annotateOn && (
                  <>
                    {([
                      { id: 'pen', icon: <Pencil size={15} />, label: 'Pen' },
                      { id: 'highlighter', icon: <Highlighter size={15} />, label: 'Highlighter' },
                      { id: 'arrow', icon: <ArrowUpRight size={15} />, label: 'Arrow' },
                      { id: 'rect', icon: <SquareDashed size={15} />, label: 'Rectangle' },
                      { id: 'eraser', icon: <Eraser size={15} />, label: 'Eraser' },
                    ] as const).map((t) => (
                      <button key={t.id} className="anno-btn" data-active={annoTool === t.id} onClick={() => setAnnoTool(t.id as AnnotationTool | 'eraser')} title={t.label} aria-pressed={annoTool === t.id}>
                        {t.icon}
                      </button>
                    ))}
                    <div className="anno-colors">
                      {['#f5c518', '#ff4b4b', '#3ddc84', '#5aa9ff', '#ffffff'].map((c) => (
                        <button key={c} className="anno-color" data-active={annoColor === c} style={{ background: c }} onClick={() => setAnnoColor(c)} aria-label={`Color ${c}`} />
                      ))}
                    </div>
                    <div className="anno-sizes">
                      {[5, 9, 15].map((size) => (
                        <button key={size} className="anno-size" data-active={annoSize === size} onClick={() => setAnnoSize(size)} aria-label={`Stroke ${size}px`}>
                          <span style={{ width: size + 3, height: size + 3 }} />
                        </button>
                      ))}
                    </div>
                    <button className="anno-btn" onClick={clearAnnotations} title="Clear all annotations">
                      <Trash2 size={15} />
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="rec-badge">
              <span className="rec-dot" />
              REC&nbsp;{formatClock(elapsed)}
            </div>
            <div className="auto-frame-toast-chip">
              <Sparkles size={13} /> Auto frame capture is on — key moments are saved automatically
            </div>
          </>
        ) : (
          <div className="stage-idle">
            <div className="stage-idle-icon">
              <MonitorPlay size={40} strokeWidth={1.6} />
            </div>
            <div>
              <div className="h1" style={{ marginBottom: 8 }}>Record anything.<br />Ship it like a pro.</div>
              <p className="dim" style={{ maxWidth: 440, margin: '0 auto', lineHeight: 1.55 }}>
                Capture your screen, window or tab with mic, system audio and webcam. FrameCast
                automatically grabs key frames and follows your speech so zooms, captions and cuts
                land on the right words — in Sinhala, English or both.
              </p>
            </div>
            <button className="btn btn-gold" style={{ fontSize: 15, padding: '12px 26px' }} onClick={startRecording} disabled={starting}>
              <Monitor size={18} />
              {starting ? 'Waiting for screen permission…' : 'Start Recording'}
            </button>
            <button className="btn btn-ghost" onClick={() => fileInputRef.current?.click()}>
              <Upload size={16} /> Import existing video…
            </button>
            <div className="dim" style={{ fontSize: 11 }}>
              Works in Chrome / Edge / Safari / Firefox — nothing leaves your machine until you export.
            </div>
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*,audio/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void importFile(f);
            e.target.value = '';
          }}
        />
      </div>

      {/* ── Control panel ── */}
      <aside className="panel side-panel">
        <div className="h2">Capture source</div>
        <div className="side-scroll">
          <div className="toggle-row">
            <div>
              <div className="toggle-label"><Mic size={13} style={{ verticalAlign: -2, marginRight: 6 }} />Microphone</div>
              <div className="toggle-hint">Your voice — drives Sinhala caption AI &amp; auto-zoom timing</div>
            </div>
            <button className="switch" data-on={withMic} onClick={() => setWithMic(!withMic)} aria-pressed={withMic} aria-label="Toggle microphone" />
          </div>

          <div className="toggle-row">
            <div>
              <div className="toggle-label"><Volume2 size={13} style={{ verticalAlign: -2, marginRight: 6 }} />System audio</div>
              <div className="toggle-hint">Audio from the shared tab/screen</div>
            </div>
            <button className="switch" data-on={withSystem} onClick={() => setWithSystem(!withSystem)} aria-pressed={withSystem} aria-label="Toggle system audio" />
          </div>

          <div className="toggle-row">
            <div>
              <div className="toggle-label">Webcam bubble</div>
              <div className="toggle-hint">Circular presenter overlay, bottom-right</div>
            </div>
            <button className="switch" data-on={withWebcam} onClick={() => setWithWebcam(!withWebcam)} aria-pressed={withWebcam} aria-label="Toggle webcam" />
          </div>

          <div className="toggle-row" style={{ opacity: withWebcam ? 1 : 0.5 }}>
            <div>
              <div className="toggle-label">Auto blur background <span className="badge-si" style={{ marginLeft: 4 }}>AI</span></div>
              <div className="toggle-hint">Person stays sharp, background melts away while you speak</div>
            </div>
            <button className="switch" data-on={webcamBlur} onClick={() => setWebcamBlur(!webcamBlur)} disabled={!withWebcam} aria-pressed={webcamBlur} aria-label="Toggle background blur" />
          </div>

          {/* Level meter */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span className="h2" style={{ fontSize: 10 }}>Input level</span>
              <span className="faint" style={{ fontSize: 10 }}>{recording ? 'live' : 'idle'}</span>
            </div>
            <div className="level-meter">
              <div className="level-meter-fill" style={{ width: `${Math.round(level * 100)}%` }} />
            </div>
          </div>

          {/* Record / stop */}
          {!recording ? (
            <button className="btn btn-gold btn-block" style={{ fontSize: 15, padding: '13px 16px' }} onClick={startRecording} disabled={starting}>
              <Circle size={17} fill="#141414" /> {starting ? 'Waiting…' : 'Start Recording'}
            </button>
          ) : (
            <>
              <button className="btn btn-red btn-block" style={{ fontSize: 15, padding: '13px 16px' }} onClick={stopRecording}>
                <Square size={16} fill="#1c0505" /> Stop &amp; Edit
              </button>
              <button className="btn btn-ghost btn-block" onClick={captureNow}>
                <Camera size={15} /> Capture frame now
              </button>
            </>
          )}

          {/* Auto-captured frames */}
          {frames.length > 0 && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span className="h2" style={{ fontSize: 10 }}>Auto frames ({frames.length})</span>
                <span className="faint" style={{ fontSize: 10 }}>saved to project</span>
              </div>
              <div className="frames-strip">
                {frames.map((f) => (
                  <div key={f.id} className="frame-thumb" title={f.label}>
                    <img src={f.dataUrl} alt={f.label} />
                    <span className="frame-tag">{f.auto ? 'AUTO' : 'SNAP'}</span>
                    <a className="frame-dl" href={f.dataUrl} download={`${f.id}.jpg`} title="Download PNG">
                      <Download size={12} />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Capabilities cheat sheet */}
          <div className="panel" style={{ background: 'var(--panel-2)', padding: 12 }}>
            <div className="h2" style={{ fontSize: 10, marginBottom: 8 }}>After you stop</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11, color: 'var(--text-dim)' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><ScissorsIcon /> Cut, trim, split &amp; ripple-delete on a pro timeline</div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Sparkles size={13} color="#f5c518" /> Speech-following auto zoom to the words that matter</div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><CaptionsIcon size={13} color="#3ddc84" /> Word-by-word Sinhala / English / mixed AI captions</div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Wand2 size={13} color="#b455ff" /> “Surprise Me” — a full edit in one click</div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Sparkles size={13} color="#7cc4ff" /> AI engines are mapped stage-by-stage on the AI Models page (Record → Edit → Captions → Export)</div>
            </div>
          </div>

          {!recording && (
            <button className="btn btn-ghost btn-block" onClick={() => setStep('models')} title="Live map of every AI engine wired into each stage">
              See how AI works in Record · Edit · Captions →
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}

function ScissorsIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#4aa3ff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="6" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <line x1="20" y1="4" x2="8.12" y2="15.88" />
      <line x1="14.47" y1="14.48" x2="20" y2="20" />
      <line x1="8.12" y1="8.12" x2="12" y2="12" />
    </svg>
  );
}
