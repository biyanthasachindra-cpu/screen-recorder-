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
} from 'lucide-react';
import { useStudio } from '../state/store';
import { ScreenRecorder, importMediaFile } from '../lib/recorder/recorder';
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
      }
    };
    draw();
  }, []);

  useEffect(() => () => cancelAnimationFrame(previewRaf.current), []);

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
    setLevel(0);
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

  const importFile = async (file: File) => {
    const { url, durationSec, name } = await importMediaFile(file);
    importBlob.current = file;
    loadSource(name, url, Math.max(0.5, durationSec), []);
    toast('success', `Imported “${name}”`);
  };

  return (
    <div className="record-layout">
      {/* ── Stage ── */}
      <div className="record-stage">
        {recording ? (
          <>
            <canvas ref={previewCanvasRef} aria-label="Live screen preview" />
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
            </div>
          </div>

          {!recording && (
            <button className="btn btn-ghost btn-block" onClick={() => setStep('models')}>
              See the AI models that power Sinhala captions →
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
