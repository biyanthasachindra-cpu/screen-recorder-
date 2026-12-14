// "Local AI & Media" panel.
//
// Presents the capabilities the local backend actually has, measured at load.
// Anything unavailable is shown disabled WITH its reason and what would unlock
// it — no placeholder buttons that pretend to work, and no "coming soon" that
// hides the real blocker.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Cpu, Loader2, Volume2, Video, Download, AlertTriangle, CheckCircle2, RefreshCw, AudioLines } from 'lucide-react';
import {
  probeBackend,
  submitJob,
  waitForJob,
  fetchJobOutput,
  formatBytes,
  type BackendState,
  type JobSummary,
} from '../lib/media/backend';
import { blobUrlToFile } from '../lib/media/toFile';

type Tab = 'voice' | 'upscale' | 'models';

export default function BackendPanel({
  onAudioReady,
  sourceUrl,
}: {
  /** Receives a finished WAV so the editor can drop it on the timeline. */
  onAudioReady?: (blob: Blob, label: string) => void;
  /**
   * The selected clip's blob URL. Clips keep a URL rather than a File, so the
   * panel re-fetches the bytes when the user runs an upscale.
   */
  sourceUrl?: string | null;
}) {
  const [state, setState] = useState<BackendState>({ status: 'checking' });
  const [tab, setTab] = useState<Tab>('voice');

  const refresh = useCallback(async () => {
    setState({ status: 'checking' });
    setState(await probeBackend());
  }, []);

  useEffect(() => {
    let alive = true;
    probeBackend().then((s) => {
      if (alive) setState(s);
    });
    return () => {
      alive = false;
    };
  }, []);

  const caps = state.status === 'online' ? state.capabilities : null;

  return (
    <div data-testid="backend-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="h2" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <Cpu size={12} /> Local AI &amp; media
        <button
          className="btn btn-sm btn-ghost"
          style={{ marginLeft: 'auto', padding: '2px 6px' }}
          onClick={refresh}
          title="Re-check what the backend can do"
          aria-label="Refresh backend status"
        >
          <RefreshCw size={11} />
        </button>
      </div>

      {state.status === 'checking' && (
        <p className="dim" style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Loader2 size={12} className="spin" /> Checking the local backend…
        </p>
      )}

      {state.status === 'offline' && (
        <div data-testid="backend-offline" style={{ fontSize: 11.5, lineHeight: 1.55 }}>
          <p style={{ display: 'flex', gap: 6, alignItems: 'flex-start', color: 'var(--text-dim)' }}>
            <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{state.reason}</span>
          </p>
          <pre
            style={{
              marginTop: 8,
              padding: 8,
              borderRadius: 6,
              background: 'var(--panel-2)',
              fontSize: 10.5,
              overflowX: 'auto',
            }}
          >
            cd web{'\n'}npm run media
          </pre>
          <p className="faint" style={{ fontSize: 10, marginTop: 6 }}>
            Voice generation and video upscaling run in this local process. Everything else in the
            editor keeps working without it.
          </p>
        </div>
      )}

      {caps && (
        <>
          <div style={{ display: 'flex', gap: 4 }}>
            {(
              [
                ['voice', 'Voice', <Volume2 size={11} key="v" />],
                ['upscale', 'Upscale', <Video size={11} key="u" />],
                ['models', 'Models', <Cpu size={11} key="m" />],
              ] as const
            ).map(([id, label, icon]) => (
              <button
                key={id}
                className={`btn btn-sm${tab === id ? '' : ' btn-ghost'}`}
                style={{ flex: 1, fontSize: 10.5, padding: '4px 2px' }}
                onClick={() => setTab(id as Tab)}
                data-testid={`backend-tab-${id}`}
              >
                {icon} {label}
              </button>
            ))}
          </div>

          {tab === 'voice' && <VoiceTab caps={caps} onAudioReady={onAudioReady} />}
          {tab === 'upscale' && <UpscaleTab caps={caps} sourceUrl={sourceUrl} />}
          {tab === 'models' && <ModelsTab caps={caps} />}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function VoiceTab({
  caps,
  onAudioReady,
}: {
  caps: NonNullable<Extract<BackendState, { status: 'online' }>['capabilities']>;
  onAudioReady?: (blob: Blob, label: string) => void;
}) {
  const [text, setText] = useState('');
  const [voice, setVoice] = useState('en-us');
  const [speed, setSpeed] = useState(165);
  const [pitch, setPitch] = useState(50);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [sample, setSample] = useState<File | null>(null);

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const disabled = !caps.tts.available || busy || !text.trim();

  async function generate() {
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      const job = await submitJob('tts', { text, voice, speed, pitch });
      const done = await waitForJob(job.id);
      if (done.state === 'error') throw new Error(done.message ?? 'Speech generation failed');
      const blob = await fetchJobOutput(done);
      if (preview) URL.revokeObjectURL(preview);
      const url = URL.createObjectURL(blob);
      setPreview(url);
      setStatus(done.message ?? 'Speech ready');
      onAudioReady?.(blob, `Voice (${caps.tts.voices.find((v) => v.id === voice)?.label ?? voice})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function matchSample() {
    if (!sample) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      const job = await submitJob('voiceclone', { text, voice, speed, pitch }, sample);
      const done = await waitForJob(job.id);
      if (done.state === 'error') throw new Error(done.message ?? 'Voice match failed');
      const blob = await fetchJobOutput(done);
      if (preview) URL.revokeObjectURL(preview);
      const url = URL.createObjectURL(blob);
      setPreview(url);
      setStatus(done.message ?? 'Voice match ready');
      onAudioReady?.(blob, 'Voice (matched to your sample)');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }} data-testid="voice-tab">
      {!caps.tts.available && (
        <p style={{ fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.5 }}>
          <AlertTriangle size={12} style={{ verticalAlign: -2, marginRight: 4 }} />
          {caps.tts.reason}
        </p>
      )}

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Type what you want spoken…"
        aria-label="Speech text"
        rows={4}
        style={{
          width: '100%',
          resize: 'vertical',
          padding: 8,
          borderRadius: 6,
          border: '1px solid var(--border-strong)',
          background: 'var(--panel-2)',
          color: 'var(--text)',
          fontSize: 11.5,
          lineHeight: 1.5,
        }}
      />

      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5 }}>
        <span className="dim" style={{ width: 44 }}>Voice</span>
        <select
          value={voice}
          onChange={(e) => setVoice(e.target.value)}
          aria-label="Speech voice"
          disabled={!caps.tts.available}
          style={{ flex: 1, fontSize: 10.5, padding: '3px 4px' }}
        >
          {caps.tts.voices.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </select>
      </label>

      <NumberRow label="Speed" value={speed} min={80} max={450} onChange={setSpeed} suffix="wpm" />
      <NumberRow label="Pitch" value={pitch} min={0} max={99} onChange={setPitch} />

      <label
        style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, cursor: 'pointer' }}
        data-testid="voice-sample-label"
      >
        <span className="dim" style={{ width: 44 }}>Sample</span>
        <input
          type="file"
          accept="audio/*"
          disabled={busy}
          onChange={(e) => setSample(e.target.files?.[0] ?? null)}
          style={{ flex: 1, fontSize: 10 }}
          aria-label="Voice sample to match"
        />
      </label>
      {sample && (
        <button
          className="btn btn-sm btn-gold"
          onClick={() => void matchSample()}
          disabled={disabled}
          data-testid="voice-clone"
          title="Analyse the sample's pitch and pace, then speak the script at the same pitch and pace"
        >
          <AudioLines size={12} /> Match sample & speak
        </button>
      )}

      <button className="btn btn-sm" onClick={generate} disabled={disabled} data-testid="tts-generate">
        {busy ? <Loader2 size={12} className="spin" /> : <Volume2 size={12} />}
        {busy ? ' Generating…' : ' Generate speech'}
      </button>

      {error && (
        <p style={{ fontSize: 10.5, color: '#ff8a8a', lineHeight: 1.5 }} data-testid="tts-error">
          {error}
        </p>
      )}
      {status && !error && (
        <p style={{ fontSize: 10.5, color: 'var(--text-dim)', display: 'flex', gap: 4, alignItems: 'center' }}>
          <CheckCircle2 size={11} /> {status}
        </p>
      )}
      {preview && (
        <audio ref={audioRef} src={preview} controls style={{ width: '100%', height: 30 }} data-testid="tts-preview" />
      )}

      <p className="faint" style={{ fontSize: 9.5, lineHeight: 1.5 }}>
        Engine: {caps.tts.engine}. Formant synthesis, offline — clear but noticeably synthetic.
        Neural voices need model weights this machine cannot download.
        <br />
        <strong>Voice match</strong> measures your sample's pitch (median F0) and pace (syllable
        rate) and re-synthesises at those values — pitch &amp; pace transfer, not a neural clone:
        the timbre stays the engine's own.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------

function UpscaleTab({
  caps,
  sourceUrl,
}: {
  caps: NonNullable<Extract<BackendState, { status: 'online' }>['capabilities']>;
  sourceUrl?: string | null;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [scale, setScale] = useState(2);
  const [strength, setStrength] = useState(0.65);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ url: string; name: string; message: string | null } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Adopt the selected clip as the input, fetching its bytes back from the blob
  // URL. Cleanup guards against a stale async result overwriting a newer pick.
  useEffect(() => {
    if (!sourceUrl) return;
    let alive = true;
    blobUrlToFile(sourceUrl, 'clip').then((f) => {
      if (alive && f) setFile(f);
    });
    return () => {
      alive = false;
    };
  }, [sourceUrl]);

  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result.url);
    },
    [result],
  );

  async function run() {
    if (!file) return;
    setBusy(true);
    setError(null);
    setProgress(0);
    setResult(null);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const job = await submitJob('upscale', { scale, strength }, file);
      const done = await waitForJob(job.id, (j) => setProgress(j.progress), controller.signal);
      if (done.state === 'error') throw new Error(done.message ?? 'Upscale failed');
      const blob = await fetchJobOutput(done);
      setResult({ url: URL.createObjectURL(blob), name: done.outputName ?? 'upscaled.mp4', message: done.message });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }

  if (!caps.upscale.available) {
    return (
      <p style={{ fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.5 }} data-testid="upscale-unavailable">
        <AlertTriangle size={12} style={{ verticalAlign: -2, marginRight: 4 }} />
        {caps.ffmpeg.reason ?? 'No video encoder available.'}
      </p>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }} data-testid="upscale-tab">
      <label style={{ fontSize: 10.5 }}>
        <span className="dim">Source clip</span>
        <input
          type="file"
          accept="video/*,image/*"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          aria-label="Upscale source file"
          style={{ display: 'block', marginTop: 4, fontSize: 10, width: '100%' }}
        />
      </label>
      {file && (
        <p className="faint" style={{ fontSize: 9.5 }} data-testid="upscale-source-name">
          {file.name} · {formatBytes(file.size)}
        </p>
      )}

      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5 }}>
        <span className="dim" style={{ width: 44 }}>Scale</span>
        <select
          value={scale}
          onChange={(e) => setScale(Number(e.target.value))}
          aria-label="Upscale factor"
          style={{ flex: 1, fontSize: 10.5, padding: '3px 4px' }}
        >
          <option value={1.5}>1.5×</option>
          <option value={2}>2×</option>
          <option value={3}>3×</option>
          <option value={4}>4×</option>
        </select>
      </label>

      <label style={{ fontSize: 10.5 }}>
        <span className="dim">Sharpening {Math.round(strength * 100)}%</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={strength}
          onChange={(e) => setStrength(Number(e.target.value))}
          aria-label="Sharpen strength"
          style={{ width: '100%' }}
        />
      </label>

      <button className="btn btn-sm" onClick={run} disabled={!file || busy} data-testid="upscale-run">
        {busy ? <Loader2 size={12} className="spin" /> : <Video size={12} />}
        {busy ? ` Upscaling ${Math.round(progress * 100)}%` : ' Upscale'}
      </button>

      {busy && (
        <div style={{ height: 3, background: 'var(--panel-2)', borderRadius: 2, overflow: 'hidden' }}>
          <div style={{ width: `${Math.round(progress * 100)}%`, height: '100%', background: 'var(--gold)', transition: 'width .3s' }} />
        </div>
      )}

      {error && (
        <p style={{ fontSize: 10.5, color: '#ff8a8a', lineHeight: 1.5 }} data-testid="upscale-error">
          {error}
        </p>
      )}

      {result && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }} data-testid="upscale-result">
          <p style={{ fontSize: 10, color: 'var(--text-dim)', lineHeight: 1.5 }}>{result.message}</p>
          <a className="btn btn-sm" href={result.url} download={result.name} style={{ textDecoration: 'none' }}>
            <Download size={11} /> Download {result.name}
          </a>
        </div>
      )}

      <p className="faint" style={{ fontSize: 9.5, lineHeight: 1.5 }}>
        {caps.upscale.note} This raises resolution and edge definition; it cannot invent detail that
        was never in the source.
        {caps.neuralUpscale.available ? '' : ` Neural super-resolution: ${caps.neuralUpscale.reason}`}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------

function ModelsTab({
  caps,
}: {
  caps: NonNullable<Extract<BackendState, { status: 'online' }>['capabilities']>;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }} data-testid="models-tab">
      <p className="dim" style={{ fontSize: 10.5, lineHeight: 1.5 }}>
        Neural features need weights. This machine cannot reach model hosts, so anything that needs
        one is reported unavailable rather than faked. Drop a file into{' '}
        <code style={{ fontSize: 9.5 }}>web/.media-data/models/</code> to enable it.
      </p>
      {caps.models.map((m) => (
        <div
          key={m.id}
          style={{
            border: '1px solid var(--border-strong)',
            borderRadius: 6,
            padding: 8,
            fontSize: 10,
            lineHeight: 1.5,
            opacity: m.present ? 1 : 0.75,
            background: 'var(--panel-2)',
          }}
          data-testid={`model-${m.id}`}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
            {m.present ? (
              <CheckCircle2 size={11} style={{ color: '#7bd88f' }} />
            ) : (
              <AlertTriangle size={11} style={{ color: '#e0b060' }} />
            )}
            {m.label}
          </div>
          <div className="faint" style={{ fontSize: 9.5, marginTop: 3 }}>
            {formatBytes(m.bytes)} · {m.license} · {m.present ? 'installed' : 'not installed'}
          </div>
          <div style={{ fontSize: 9.5, marginTop: 4, color: 'var(--text-dim)' }}>{m.note}</div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------

function NumberRow({
  label,
  value,
  min,
  max,
  onChange,
  suffix,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  suffix?: string;
}) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5 }}>
      <span className="dim" style={{ width: 44 }}>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={`Speech ${label.toLowerCase()}`}
        style={{ flex: 1 }}
      />
      <span className="faint" style={{ width: 40, textAlign: 'right', fontSize: 9.5 }}>
        {value}
        {suffix ? ` ${suffix}` : ''}
      </span>
    </label>
  );
}
