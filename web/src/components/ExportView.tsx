import { useEffect, useRef, useState, type JSX } from 'react';
import {
  FileDown,
  Loader2,
  MonitorPlay,
  Monitor,
  CheckCircle2,
  Info,
  Clapperboard,
  FileVideo,
  Music4,
  UserRound,
  Droplets,
  Type,
} from 'lucide-react';
import { useStudio } from '../state/store';
import { ASPECTS } from '../lib/frame/aspect';
import { exportVideo, exportSrt, exportFmAbhayaSrt, exportVtt, exportTxt, exportCaptionPng, codecSupported, type ExportProgress } from '../lib/export/exporter';
import { autoBitrate, exportSummary } from '../lib/timeline/edit';
import {
  cacheExport,
  listCachedExports,
  deleteCachedExport,
  pruneExports,
  type CachedExport,
} from '../lib/export/cache';
import type { ExportSettings } from '../types';
import { MUSIC_TRACKS, renderMusicTrack } from '../lib/audio/music';
import { GEMINI_VOICES } from '../lib/audio/tts';
import { getSharedAudioContext } from '../lib/audio/sfx';

const RESOLUTIONS: { id: ExportSettings['resolution']; label: string; detail: string }[] = [
  { id: '720', label: '720p', detail: '1280×720' },
  { id: '1080', label: '1080p', detail: '1920×1080 · HD' },
  { id: '1440', label: '1440p', detail: '2560×1440 · QHD' },
  { id: '2160', label: '4K', detail: '3840×2160 · UHD' },
  { id: 'original', label: 'Source', detail: 'native size' },
];

function formatBytes(bytes: number) {
  if (bytes > 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes > 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

const COMPOSITION_BACKGROUNDS: { id: ExportSettings['background']; label: string; css: string }[] = [
  { id: 'blur', label: 'Blur', css: 'linear-gradient(135deg,#3a3a44,#17171d)' },
  { id: 'sunset', label: 'Sunset', css: 'linear-gradient(135deg,#ff9966,#ff5e62 45%,#8e2de2)' },
  { id: 'ocean', label: 'Ocean', css: 'linear-gradient(135deg,#43c6ac,#191654)' },
  { id: 'studio', label: 'Studio', css: 'radial-gradient(circle at 50% 40%, #2b2b33, #0b0b10)' },
  { id: 'light', label: 'Paper', css: 'linear-gradient(180deg,#f5f3ee,#d9d5cb)' },
  { id: 'black', label: 'Black', css: '#050507' },
  { id: 'custom', label: 'Custom', css: '#1e293b' },
];

export default function ExportView() {
  const { state, setExportSettings, toast, setStep } = useStudio();
  const { project, exportSettings, settings: appSettings } = state;

  const [phase, setPhase] = useState<ExportProgress['phase'] | 'idle' | 'done'>('idle');
  const [progress, setProgress] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<{ url: string; name: string; size: number; extension: string; resolution: string } | null>(null);
  // Whether the finished export also exists in IndexedDB for re-download.
  const [cached, setCached] = useState<boolean | null>(null);
  const [saved, setSaved] = useState<CachedExport[]>([]);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const cancelRef = useRef({ cancelled: false });
  const [musicPreview, setMusicPreview] = useState(false);
  const [musicRendering, setMusicRendering] = useState(false);
  const [speakerLabels, setSpeakerLabels] = useState(true);
  const hasSpeakers = project.captions.some((s) => s.speaker);
  const musicNodeRef = useRef<{ src: AudioBufferSourceNode; gain: GainNode } | null>(null);

  useEffect(() => () => {
    cancelRef.current.cancelled = true;
    try { musicNodeRef.current?.src.stop(); } catch { /* already stopped */ }
  }, []);

  const stopMusicPreview = () => {
    try { musicNodeRef.current?.src.stop(); } catch { /* already stopped */ }
    musicNodeRef.current?.gain.disconnect();
    musicNodeRef.current = null;
    setMusicPreview(false);
  };

  const toggleMusicPreview = async () => {
    if (musicPreview) { stopMusicPreview(); return; }
    if (exportSettings.music === 'none') { toast('info', 'Pick a backing track first'); return; }
    setMusicRendering(true);
    try {
      const buffer = await renderMusicTrack(exportSettings.music, 10);
      const ctx = getSharedAudioContext();
      if (ctx.state === 'suspended') await ctx.resume();
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = exportSettings.musicGain;
      src.connect(gain).connect(ctx.destination);
      src.onended = () => { setMusicPreview(false); musicNodeRef.current = null; };
      src.start();
      musicNodeRef.current = { src, gain };
      setMusicPreview(true);
    } catch (e: any) {
      toast('error', `Music preview failed: ${e?.message ?? e}`);
    } finally {
      setMusicRendering(false);
    }
  };

  // Load the durable copies so a reloaded tab can still download an old export.
  useEffect(() => {
    void listCachedExports().then(setSaved);
  }, [phase]);

  if (!project.sourceUrl) {
    return (
      <div className="main-area" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div className="empty-hint" style={{ maxWidth: 420 }}>
          <Clapperboard size={40} strokeWidth={1.5} color="#f5c518" />
          <div className="h1" style={{ fontSize: 18 }}>Nothing to export yet</div>
          <p className="dim">Record or import a video first — your exports will appear here.</p>
          <button className="btn btn-gold" onClick={() => setStep('record')}><Monitor size={16} /> Go to Recorder</button>
        </div>
      </div>
    );
  }

  /**
   * Start a download and watch it. A blob URL download gives no completion
   * signal, so we surface the risk instead of pretending: if the file is not in
   * the cache and the tab closes mid-download, the export is gone.
   */
  const downloadExport = () => {
    if (!result) return;
    setDownloadNote(
      cached === false
        ? 'Starting download. This build could not be cached, so keep this tab open until it finishes.'
        : 'Starting download. A copy is saved here, so you can download it again if the connection drops.',
    );
  };

  const removeSaved = async (id: string) => {
    await deleteCachedExport(id);
    setSaved(await listCachedExports());
  };

  const runExport = async () => {
    cancelRef.current = { cancelled: false };
    setResult(null);
    setPhase('preparing');
    setProgress(0);
    try {
      const res = await exportVideo(project, exportSettings, {
        signal: cancelRef.current,
        onProgress: (p) => {
          setPhase(p.phase);
          setProgress(p.progress);
          setElapsed(p.elapsedSec);
        },
      });
      const size = res.blob.size;
      const name = `${project.name.replace(/\s+/g, '-').toLowerCase() || 'framecast-export'}-${res.resolution.height}p.${res.extension}`;
      setResult({ url: res.url, name, size, extension: res.extension, resolution: `${res.resolution.width}×${res.resolution.height}` });
      // Keep a durable copy so a dropped download or a closed tab does not mean
      // re-rendering the whole timeline. Best-effort: never fails the export.
      void cacheExport({
        blob: res.blob,
        name,
        extension: res.extension,
        size,
        width: res.resolution.width,
        height: res.resolution.height,
      }).then(async (stored) => {
        if (stored) {
          setCached(true);
          await pruneExports(6);
        } else {
          setCached(false);
        }
      });
      setPhase('done');
      toast('success', `Export finished — ${formatBytes(size)} ${res.extension.toUpperCase()}`);
    } catch (e: any) {
      console.error(e);
      setPhase('idle');
      toast('error', e?.message ?? `Export failed: ${e}`);
    }
  };

  const cancel = () => {
    cancelRef.current.cancelled = true;
    setPhase('idle');
    toast('warn', 'Export cancelled');
  };

  const busy = phase === 'preparing' || phase === 'rendering' || phase === 'finalizing';
  const primaryLines = project.captions.filter((s) => s.layer === 'primary').length;

  return (
    <div className="export-layout">
      {/* ── Left: settings ── */}
      <section className="panel" style={{ padding: 18, overflowY: 'auto' }}>
        <div className="h1" style={{ fontSize: 19, display: 'flex', alignItems: 'center', gap: 10 }}>
          <FileDown size={22} color="#f5c518" /> Export your masterpiece
        </div>
        <p className="dim" style={{ marginTop: 6, lineHeight: 1.5 }}>
          MP4 / WebM up to 4K UHD with burned-in Sinhala or bilingual captions, green-screen background
          removal, text-behind-person and FM-Abhaya-compatible typography — straight from your browser.
        </p>

        <div className="h2" style={{ margin: '16px 0 8px' }}>Aspect ratio</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
          {ASPECTS.map((a) => (
            <button
              key={a.id}
              className={`res-card ${exportSettings.aspect === a.id ? 'active' : ''}`}
              style={{ flex: '1 1 92px', minWidth: 92 }}
              onClick={() => setExportSettings({ aspect: a.id })}
              title={a.note}
            >
              <strong>{a.label}</strong>
              <small>{a.note}</small>
            </button>
          ))}
        </div>
        <div className="h2" style={{ margin: '16px 0 8px' }}>Resolution</div>
        <div className="res-grid">
          {RESOLUTIONS.map((r) => (
            <button key={r.id} className={`res-card ${exportSettings.resolution === r.id ? 'active' : ''}`} onClick={() => setExportSettings({ resolution: r.id })}>
              <strong>{r.label}</strong>
              <small>{r.detail}</small>
            </button>
          ))}
        </div>
        {exportSettings.resolution === '2160' && (
          <p className="faint" style={{ fontSize: 10.5, marginTop: 6 }}>
            4K export renders on a 3840×2160 canvas — heavy on low-power machines; expect longer render times.
          </p>
        )}

        <div style={{ marginTop: 12 }}>
          <div className="h2" style={{ marginBottom: 8 }}>Motion blur</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 44px', gap: 10, alignItems: 'center', maxWidth: 320 }}>
            <input
              type="range" min={0} max={1} step={0.05}
              value={exportSettings.motionBlur ?? 0}
              aria-label="Motion blur"
              onChange={(e) => setExportSettings({ motionBlur: Number(e.target.value) })}
            />
            <span className="dim" style={{ fontSize: 10.5, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{Math.round((exportSettings.motionBlur ?? 0) * 100)}%</span>
          </div>
          <p className="faint" style={{ fontSize: 10, marginTop: 4 }}>Shutter-style smear on fast motion. 0 is off; 40–60% reads like a natural camera.</p>
        </div>

        <div className="h2" style={{ margin: '16px 0 8px' }}>Codec</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {([
            { id: 'h264', label: 'H.264', note: 'Plays everywhere' },
            { id: 'hevc', label: 'HEVC', note: 'Half the size' },
            { id: 'av1', label: 'AV1', note: 'Smallest' },
          ] as { id: NonNullable<ExportSettings['codec']>; label: string; note: string }[]).map((c) => {
            const ok = codecSupported(c.id);
            return (
              <button
                key={c.id}
                className={`res-card ${(exportSettings.codec ?? 'h264') === c.id ? 'active' : ''}`}
                style={{ flex: '1 1 100px', opacity: ok ? 1 : 0.45 }}
                disabled={!ok}
                data-testid={`codec-${c.id}`}
                onClick={() => setExportSettings({ codec: c.id })}
                title={ok ? `${c.label} — ${c.note}` : `${c.label} encoder is not on this device`}
              >
                <strong>{c.label}</strong>
                <small>{ok ? c.note : 'Not on this device'}</small>
              </button>
            );
          })}
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, fontSize: 11, cursor: 'pointer' }}>
          <input
            type="checkbox"
            data-testid="tenbit-toggle"
            checked={Boolean(exportSettings.tenBit)}
            onChange={(e) => setExportSettings({ tenBit: e.target.checked })}
          />
          10-bit colour
          <span className="faint" style={{ fontSize: 9.5 }}>
            — only when the footage is 10-bit and the encoder supports it; the browser recorder otherwise writes 8-bit
          </span>
        </label>
        <div style={{ marginTop: 12 }}>
          <div className="h2" style={{ marginBottom: 8 }}>Bitrate (Mbps)</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 74px', gap: 10, alignItems: 'center', maxWidth: 320 }}>
            <input
              type="range" min={2} max={80} step={1}
              aria-label="Bitrate"
              data-testid="bitrate-input"
              value={Math.round(((exportSettings.bitrate && exportSettings.bitrate > 0
                ? exportSettings.bitrate
                : autoBitrate(exportSettings.resolution === 'original' ? 1080 : Number(exportSettings.resolution) || 1080, exportSettings.fps, exportSettings.codec ?? 'h264', Boolean(exportSettings.tenBit))) / 1_000_000))}
              onChange={(e) => setExportSettings({ bitrate: Number(e.target.value) * 1_000_000 })}
            />
            <span className="dim" style={{ fontSize: 10.5, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
              {Math.round((exportSettings.bitrate && exportSettings.bitrate > 0
                ? exportSettings.bitrate
                : autoBitrate(exportSettings.resolution === 'original' ? 1080 : Number(exportSettings.resolution) || 1080, exportSettings.fps, exportSettings.codec ?? 'h264', Boolean(exportSettings.tenBit))) / 1_000_000)} Mbps
            </span>
          </div>
          <p className="faint" style={{ fontSize: 10, marginTop: 4 }}>
            Follows the upload targets until you move it: 5 Mbps at 720p, 8 at 1080p, 16 at 1440p, 40 at 4K; half again above 30 fps,
            less for HEVC and AV1, a quarter more at 10-bit.
            {exportSettings.bitrate ? (
              <button className="btn btn-sm btn-ghost" style={{ marginLeft: 6, fontSize: 9, padding: '1px 6px' }} onClick={() => setExportSettings({ bitrate: 0 })}>
                Follow guidance
              </button>
            ) : null}
          </p>
        </div>
        <div className="faint" data-testid="export-summary" style={{ marginTop: 10, fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>
          {exportSummary(exportSettings)}
        </div>

        <div style={{ display: 'flex', gap: 12, marginTop: 16, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 150 }}>
            <div className="h2" style={{ marginBottom: 8 }}>Frame rate</div>
            <div style={{ display: 'flex', gap: 6 }}>
              {[30, 60].map((f) => (
                <button key={f} className={`res-card ${exportSettings.fps === f ? 'active' : ''}`} style={{ flex: 1 }} onClick={() => setExportSettings({ fps: f as 30 | 60 })}>
                  <strong>{f}</strong><small>fps</small>
                </button>
              ))}
            </div>
          </div>
          <div style={{ flex: 1, minWidth: 190 }}>
            <div className="h2" style={{ marginBottom: 8 }}>Container</div>
            <div style={{ display: 'flex', gap: 6 }}>
              {([
                { id: 'auto', label: 'Auto' },
                { id: 'mp4', label: 'MP4' },
                { id: 'webm', label: 'WebM' },
              ] as { id: ExportSettings['container']; label: string }[]).map((c) => (
                <button key={c.id} className={`res-card ${exportSettings.container === c.id ? 'active' : ''}`} style={{ flex: 1 }} onClick={() => setExportSettings({ container: c.id })}>
                  <strong>{c.label}</strong><small>{c.id === 'auto' ? 'MP4 if supported' : c.id === 'mp4' ? 'H.264' : 'VP9'}</small>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="h2" style={{ margin: '16px 0 8px' }}>Cinematic features</div>
        <ExportToggle
          icon={<Type size={15} color="#3ddc84" />}
          label="Burn captions into video"
          hint="Word-by-word timing, 67 styles, Abhaya Libre (FM-Abhaya compatible)"
          on={exportSettings.burnCaptions}
          onToggle={() => setExportSettings({ burnCaptions: !exportSettings.burnCaptions })}
        />
        <ExportToggle
          icon={<FileDown size={15} color="#7cc4ff" />}
          label="Include bilingual second layer"
          hint="English translation rendered below the Sinhala line"
          on={exportSettings.secondaryLayer}
          onToggle={() => setExportSettings({ secondaryLayer: !exportSettings.secondaryLayer })}
        />
        <ExportToggle
          icon={<Droplets size={15} color="#f5c518" />}
          label="Auto blur background"
          hint="MediaPipe person segmentation keeps you sharp, blurs the room"
          on={exportSettings.blurBackground}
          onToggle={() => setExportSettings({ blurBackground: !exportSettings.blurBackground })}
        />
        <ExportToggle
          icon={<UserRound size={15} color="#ff9ecf" />}
          label="Text behind person"
          hint="The trending effect — big bold caption text sandwiched behind you"
          on={exportSettings.textBehindPerson}
          onToggle={() => setExportSettings({ textBehindPerson: !exportSettings.textBehindPerson, burnCaptions: true })}
        />
        <ExportToggle
          icon={<MonitorPlay size={15} color="#5dff8f" />}
          label="Green screen background (#00FF00)"
          hint="Chroma-key output for use in other editors — person only, transparent-ready"
          on={exportSettings.greenScreen}
          onToggle={() => setExportSettings({ greenScreen: !exportSettings.greenScreen })}
        />
        <ExportToggle
          icon={<Music4 size={15} color="#d5a6ff" />}
          label="Mix sound effects into audio"
          hint="Whooshes, pops and hits you placed on the timeline"
          on={exportSettings.includeSfx}
          onToggle={() => setExportSettings({ includeSfx: !exportSettings.includeSfx })}
        />

        {/* Background music picker */}
        <div className="panel" style={{ marginTop: 10, padding: 12, background: 'var(--panel-2)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div className="h2" style={{ fontSize: 11 }}><Music4 size={12} style={{ verticalAlign: -1 }} /> Backing track</div>
            <button className="btn btn-ghost btn-sm" onClick={toggleMusicPreview} disabled={musicRendering}>
              {musicRendering ? <Loader2 size={13} className="spin" /> : musicPreview ? 'Stop' : 'Preview'}
            </button>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
            {(['none', ...MUSIC_TRACKS.map((t) => t.id)] as const).map((id) => (
              <button
                key={id}
                className={`res-card ${exportSettings.music === id ? 'active' : ''}`}
                style={{ flex: '1 1 40%', padding: '8px 10px' }}
                onClick={() => { setExportSettings({ music: id }); stopMusicPreview(); }}
              >
                <strong style={{ fontSize: 11 }}>{id === 'none' ? 'Off' : MUSIC_TRACKS.find((t) => t.id === id)?.name}</strong>
                <small>{id === 'none' ? 'No music' : (MUSIC_TRACKS.find((t) => t.id === id)?.tags.join(' · '))}</small>
              </button>
            ))}
          </div>
          {exportSettings.music !== 'none' && (
            <div style={{ marginTop: 9, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }} className="dim">
                Mix level
                <input type="range" min={0} max={0.6} step={0.02} value={exportSettings.musicGain} onChange={(e) => setExportSettings({ musicGain: Number(e.target.value) })} style={{ flex: 1 }} />
                <span style={{ fontVariantNumeric: 'tabular-nums', width: 34, textAlign: 'right' }}>{Math.round(exportSettings.musicGain * 100)}%</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }} className="dim">
                <input
                  type="checkbox"
                  checked={exportSettings.musicDucking}
                  data-testid="music-ducking"
                  onChange={(e) => setExportSettings({ musicDucking: e.target.checked })}
                  style={{ accentColor: 'var(--gold)' }}
                />
                Duck under speech
                <input
                  type="range"
                  min={0}
                  max={0.8}
                  step={0.05}
                  value={exportSettings.musicDuckLevel}
                  data-testid="music-duck-level"
                  onChange={(e) => setExportSettings({ musicDuckLevel: Number(e.target.value) })}
                  disabled={!exportSettings.musicDucking}
                  style={{ flex: 1 }}
                />
                <span style={{ fontVariantNumeric: 'tabular-nums', width: 34, textAlign: 'right' }}>{Math.round(exportSettings.musicDuckLevel * 100)}%</span>
              </label>
            </div>
          )}
          <p className="faint" style={{ fontSize: 10, marginTop: 7 }}>Procedural tracks — synthesized live, no downloads, mixed under your voice. Preview plays 10 s.</p>
        </div>


        {/* Composition — padding / corners / shadow / backdrop */}
        <div className="panel" style={{ marginTop: 10, padding: 12, background: 'var(--panel-2)' }}>
          <div className="h2" style={{ fontSize: 11 }}><Clapperboard size={12} style={{ verticalAlign: -1 }} /> Composition</div>
          <p className="faint" style={{ fontSize: 10, marginTop: 5 }}>Pad the frame, round the corners, add a studio backdrop — the “almost too clean to be a screen recording” look.</p>
          <div style={{ display: 'flex', gap: 6, marginTop: 9, flexWrap: 'wrap' }}>
            {COMPOSITION_BACKGROUNDS.map((bg) => (
              <button
                key={bg.id}
                className={`comp-swatch ${exportSettings.background === bg.id ? 'active' : ''}`}
                style={{ background: bg.id === 'custom' ? exportSettings.backgroundColor : bg.css }}
                onClick={() => setExportSettings({ background: bg.id })}
                title={bg.label}
                aria-label={`Backdrop ${bg.label}`}
              >
                <span>{bg.label}</span>
              </button>
            ))}
            {exportSettings.background === 'custom' && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, alignSelf: 'center', fontSize: 11 }} className="dim">
                <input
                  type="color"
                  value={exportSettings.backgroundColor}
                  onChange={(e) => setExportSettings({ backgroundColor: e.target.value })}
                  aria-label="Backdrop colour"
                  style={{ width: 40, height: 28, padding: 0, border: '1px solid var(--border-strong)', borderRadius: 6, background: 'transparent', cursor: 'pointer' }}
                />
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>{exportSettings.backgroundColor}</span>
              </label>
            )}
          </div>
          {([
            { key: 'videoPadding', label: 'Padding', max: 0.18, fmt: (v: number) => `${Math.round(v * 100)}%` },
            { key: 'cornerRadius', label: 'Corners', max: 0.09, fmt: (v: number) => `${Math.round(v * 100)}%` },
            { key: 'shadow', label: 'Shadow', max: 1, fmt: (v: number) => `${Math.round(v * 100)}%` },
            { key: 'sharpen', label: 'Detail', max: 1, fmt: (v: number) => `${Math.round(v * 100)}%` },
          ] as const).map((row) => (
            <label key={row.key} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 9, fontSize: 11 }} className="dim">
              <span style={{ width: 58 }}>{row.label}</span>
              <input
                type="range"
                min={0}
                max={row.max}
                step={row.max > 0.5 ? 0.02 : 0.005}
                value={exportSettings[row.key]}
                onChange={(e) => setExportSettings({ [row.key]: Number(e.target.value) } as Partial<ExportSettings>)}
                style={{ flex: 1 }}
              />
              <span style={{ fontVariantNumeric: 'tabular-nums', width: 38, textAlign: 'right' }}>{row.fmt((exportSettings[row.key] as number | undefined) ?? 0)}</span>
            </label>
          ))}
        </div>

        {/* Captions-only see-through PNG — no video render needed */}
        <div className="panel" style={{ marginTop: 10, padding: 12, background: 'var(--panel-2)' }}>
          <div className="h2" style={{ fontSize: 11 }}><FileDown size={12} style={{ verticalAlign: -1 }} /> Captions as PNG <span style={{ color: 'var(--text-faint)' }}>· see-through, for other editors</span></div>
          <p className="faint" style={{ fontSize: 10, marginTop: 5, lineHeight: 1.45 }}>
            Renders the caption overlay on a fully transparent canvas at the longest caption line — drop it over
            your video in Premiere, DaVinci or CapCut, or stack several on separate tracks.
          </p>
          <button
            className="btn btn-sm btn-gold"
            style={{ marginTop: 8 }}
            data-testid="caption-png"
            onClick={() => {
              const primary = project.captions.filter((s) => s.layer === 'primary' && s.words.length);
              const longest = primary.slice().sort((a, b) => b.words.length - a.words.length)[0];
              const at = longest
                ? (longest.words[0].start + longest.words[longest.words.length - 1].end) / 2
                : 0;
              if (!longest) {
                toast('warn', 'Add captions first — the PNG shows the caption overlay');
                return;
              }
              exportCaptionPng(project, at, { fontFamily: appSettings.fontFamily, captionTiming: appSettings.captionTiming });
              toast('success', `Caption PNG rendered at ${at.toFixed(1)}s — transparent, ${primary.length} line(s) in view`);
            }}
          >
            <FileDown size={13} /> Export caption PNG
          </button>
        </div>

        {/* Progress / result */}
        <div style={{ marginTop: 18 }}>
          {busy && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span className="h2" style={{ fontSize: 10 }}>{phase === 'preparing' ? 'Preparing renderer…' : phase === 'finalizing' ? 'Finalising…' : 'Rendering frames…'}</span>
                <span className="dim" style={{ fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>{Math.round(progress * 100)}% · {elapsed.toFixed(1)}s</span>
              </div>
              <div className="progress-track" style={{ height: 10 }}>
                <div className="progress-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
              <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={cancel}>Cancel export</button>
            </div>
          )}
          {!busy && (
            <button className="btn btn-gold btn-block" style={{ fontSize: 16, padding: '14px 16px' }} onClick={runExport}>
              <FileDown size={19} /> Export video
            </button>
          )}
          {result && (
            <div className="panel" style={{ marginTop: 12, padding: 12, borderColor: 'rgba(61,220,132,0.4)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <CheckCircle2 size={17} color="#3ddc84" />
                <strong>Export ready — {result.resolution} · {formatBytes(result.size)} · {result.extension.toUpperCase()}</strong>
              </div>
              <video src={result.url} controls style={{ width: '100%', borderRadius: 8, background: '#000' }} />
              {hasSpeakers && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, fontSize: 11 }} className="dim">
                  <input type="checkbox" checked={speakerLabels} onChange={(e) => setSpeakerLabels(e.target.checked)} aria-label="Include speaker labels" />
                  Prefix subtitles with “Speaker 1 / Speaker 2” (from offline diarisation)
                </label>
              )}
              {downloadNote && (
                <p className="faint" style={{ fontSize: 9.5, marginTop: 8, lineHeight: 1.5 }} data-testid="download-note">
                  {downloadNote}
                </p>
              )}
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <a className="btn btn-gold" href={result.url} download={result.name} onClick={downloadExport} style={{ flex: 1, justifyContent: 'center' }}>
                  <FileVideo size={16} /> Download {result.extension.toUpperCase()}
                </a>
                <button className="btn" onClick={() => exportSrt(project, 'primary', speakerLabels)} title="Unicode .srt subtitles">
                  <FileDown size={16} /> SRT
                </button>
                <button className="btn btn-ghost" onClick={() => exportFmAbhayaSrt(project, 'primary', speakerLabels)} title="Legacy FM-Abhaya encoded .srt — for CapCut/Premiere setups with the FM Abhaya font installed">
                  <FileDown size={16} /> FM-Abhaya
                </button>
                <button className="btn btn-ghost" onClick={() => exportVtt(project, 'primary', speakerLabels)} title="WebVTT subtitles">
                  <FileDown size={16} /> VTT
                </button>
                <button className="btn btn-ghost" onClick={() => exportTxt(project, speakerLabels)} title="Plain-text transcript">
                  <FileDown size={16} /> TXT
                </button>
              </div>
              {cached === false && (
                <p className="faint" style={{ fontSize: 9.5, marginTop: 8, lineHeight: 1.5 }}>
                  Browser storage is full or blocked, so this export exists only in this tab. Download it
                  before closing.
                </p>
              )}
            </div>
          )}

          {/* Durable copies survive a reload, so a dropped download is recoverable. */}
          {saved.length > 0 && (
            <div className="panel" style={{ marginTop: 12, padding: 12 }} data-testid="saved-exports">
              <div className="h2" style={{ fontSize: 11, marginBottom: 8 }}>
                Saved on this device
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {saved.map((row) => (
                  <SavedExportRow key={row.id} row={row} onRemove={() => void removeSaved(row.id)} />
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── Right: summary ── */}
      <aside className="panel" style={{ padding: 18, alignSelf: 'start' }}>
        <div className="h2">Project summary</div>
        <div className="export-summary" style={{ marginTop: 10 }}>
          <div><span>Source</span><span style={{ color: 'var(--text)', textAlign: 'right' }}>{project.sourceName || 'Recording'}</span></div>
          <div><span>Timeline</span><span>{project.duration.toFixed(1)}s · {project.clips.length} clip{project.clips.length === 1 ? '' : 's'}</span></div>
          <div><span>Caption lines</span><span>{primaryLines}{state.project.captions.some((s) => s.layer === 'secondary') ? ' + EN layer' : ''}</span></div>
          <div><span>Zoom keyframes</span><span>{project.zooms.length}</span></div>
          <div><span>Transitions</span><span>{project.transitions.length}</span></div>
          <div><span>Sound effects</span><span>{project.sfx.length}</span></div>
          <div><span>AI voiceover</span><span>{project.voiceover ? `${GEMINI_VOICES.find((v) => v.id === project.voiceover?.voice)?.id ?? project.voiceover.voice} @ ${project.voiceover.at.toFixed(1)}s · ${project.voiceover.duration.toFixed(1)}s (mixed in)` : 'none'}</span></div>
          <div><span>Imported audio</span><span>{project.audioClip ? `${project.audioClip.name} @ ${project.audioClip.at.toFixed(1)}s · ${Math.round(project.audioClip.gain * 100)}% gain (mixed in)` : 'none'}</span></div>
          <div><span>Frames captured</span><span>{project.assets.frames.length}</span></div>
          <div><span>AI effects</span><span style={{ textAlign: 'right' }}>{[exportSettings.greenScreen && 'green screen', exportSettings.textBehindPerson && 'text-behind-person', exportSettings.blurBackground && 'blur bg', exportSettings.burnCaptions && 'burned captions'].filter(Boolean).join(' · ') || 'none'}</span></div>
          <div><span>Person segmentation</span><span style={{ textAlign: 'right' }}>bundled offline (MediaPipe)</span></div>
        </div>

        <div className="panel" style={{ marginTop: 14, padding: 12, background: 'var(--panel-2)' }}>
          <div className="h2" style={{ fontSize: 10, marginBottom: 8 }}><Info size={11} style={{ verticalAlign: -1 }} /> Good to know</div>
          <ul style={{ fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.6, paddingLeft: 16 }}>
            <li>AI person effects (blur / text-behind-person / green screen) run on the bundled offline MediaPipe selfie segmentation model — nothing leaves your machine. Tune the ASR model and Gemini key on <button className="linkish" onClick={() => setStep('models')} style={{ background: 'none', border: 'none', color: 'var(--gold)', cursor: 'pointer', font: 'inherit', padding: 0, textDecoration: 'underline' }}>AI Models</button>.</li>
            <li>MP4 (H.264) is selected automatically in Chrome &amp; Safari; Firefox/others fall back to WebM VP9.</li>
            <li>Abhaya Libre is the open, metric-compatible twin of FM Abhaya used for Sinhala caption rendering. If you have FM Abhaya installed, it will be used via your system font.</li>
            <li>SRT export writes standard SubRip — import into Premiere, DaVinci, CapCut or YouTube.</li>
            <li>Green screen keeps only the detected person on #00FF00 — ideal for chroma-key in any NLE.</li>
          </ul>
        </div>

        <div className="panel" style={{ marginTop: 12, padding: 12, background: 'var(--panel-2)' }}>
          <div className="h2" style={{ fontSize: 10, marginBottom: 8 }}>4K checklist</div>
          <ul style={{ fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.6, paddingLeft: 16 }}>
            <li>Source should be ≥1440p for a crisp 4K result.</li>
            <li>Close other heavy tabs — encoder runs in real time.</li>
            <li>Prefer “Original” if your source is already 4K.</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}

function ExportToggle({ icon, label, hint, on, onToggle }: { icon: JSX.Element; label: string; hint: string; on: boolean; onToggle: () => void }) {
  return (
    <div className="toggle-row" style={{ marginBottom: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ flexShrink: 0 }}>{icon}</span>
        <div>
          <div className="toggle-label">{label}</div>
          <div className="toggle-hint">{hint}</div>
        </div>
      </div>
      <button className="switch" data-on={on} onClick={onToggle} aria-pressed={on} aria-label={`Toggle ${label}`} />
    </div>
  );
}

/**
 * One row in the saved-exports list. Builds its blob URL on demand and revokes
 * it when unmounted, so a list of large videos does not leak object URLs.
 */
function SavedExportRow({ row, onRemove }: { row: CachedExport; onRemove: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const u = URL.createObjectURL(row.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [row.blob]);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 10.5 }}>
      <FileVideo size={13} style={{ flexShrink: 0, opacity: 0.7 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.name}</div>
        <div className="faint" style={{ fontSize: 9 }}>
          {row.width}×{row.height} · {formatBytes(row.size)} · {new Date(row.createdAt).toLocaleString()}
        </div>
      </div>
      {url && (
        <a className="btn btn-sm" href={url} download={row.name} style={{ textDecoration: 'none', fontSize: 10 }}>
          Download
        </a>
      )}
      <button className="btn btn-sm btn-ghost" onClick={onRemove} aria-label={`Remove ${row.name}`} style={{ padding: '2px 6px' }}>
        ×
      </button>
    </div>
  );
}
