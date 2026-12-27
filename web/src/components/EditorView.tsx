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
  RotateCw,
  FlipHorizontal2,
  FlipVertical2,
  Crop,
  Snowflake,
  Rewind,
  Flag,
  ArrowLeftToLine,
  ArrowRightToLine,
  Gauge,
  Zap,
  Palette,
  Sun,
  Mic,
  Volume2,
  FileAudio,
  Music2,
  Pipette,
  VolumeX,
  Ban,
  Droplets,
  Spline,
  Puzzle,
  Search,
  Diamond,
  MonitorPlay,
  Circle,
  Waves,
  Activity,
  Type,
  Sunset,
  AudioWaveform,
  Drum,
  LayoutTemplate,
  Eye,
  EyeOff,
  X,
  LayoutGrid,
  Plus,
  ScanLine,
  ScissorsLineDashed,
  BookOpen,
  Lock,
  Eraser,
  FilePlus,
} from 'lucide-react';
import { useStudio } from '../state/store';
import { listLookPresets, saveLookPreset, deleteLookPreset, type LookPreset } from '../lib/timeline/presets';
import { clipAtTime, clipDuration, repackClips, projectDuration, sourceTimeForClip, moveClip, toggleReverseClip, toggleFlipClip, rotateClip, setClipCrop, insertFreezeFrame, deleteClipBeforePlayhead, deleteClipAfterPlayhead, addMarker, removeMarkerAt, parseTimecode, splitClipAt, setClipSpeed, setClipSpeedCurve, setClipFilter, setClipFilterIntensity, setClipAdjust, resetClipColor, setChromaKey, hasSpeedRamp, setClipHslChannel, clearClipHsl, setClipCurves, clearClipCurves, addOverlay, removeOverlay, updateOverlay, addPipClip, removePipClip, updatePipClip, addOverlayKeyframe, removeOverlayKeyframe, clearOverlayPropertyKeyframes, addPipKeyframe, removePipKeyframe, clearPipPropertyKeyframes, setOverlayGlow, addAdjustment, addMotionFx, updateMotionFx, removeMotionFx, clearMotionFx, addMosaicRegion, updateMosaicRegion, removeMosaicRegion, clearMosaic, setCutout, updateCutout, updateAdjustment, removeAdjustment, setSplitLayout, setSplitSlot, updateSplit, setClipLut, updateClipLut, joinContiguousClips } from '../lib/timeline/project';
import { addTimeline, switchTimeline, renameTimeline, deleteTimeline, listTimelines, activeTimelineId } from '../lib/timeline/variants';
import { moveClipByMode, trackGaps, mainTrackOf, editsRipple } from '../lib/timeline/mainTrack';
import { FILTER_PRESETS, ADJUST_DEFAULTS, composeClipFilter } from '../lib/fx/color';
import { CHROMA_PRESETS, CHROMA_DEFAULTS } from '../lib/fx/chromaKey';
import { HSL_CHANNELS, identityCurve, hasColorGrade, applyColorGrade, isHslNeutral } from '../lib/fx/colorGrade';
import { applyBrushMask, hasBrush, frameToSource, sourceToFrame, appendStrokePoint } from '../lib/fx/brush';
import type { PaintLayout } from '../lib/fx/brush';
import { compositeBackdropUnder } from '../lib/export/exporter';
import { buildMergePlan, applyMergedClip } from '../lib/timeline/merge';
import { submitJobMulti, waitForJob, jobOutputUrl } from '../lib/media/backend';
import { parseCubeLut } from '../lib/fx/lut';
import { registerLut, getLut } from '../lib/fx/lutCache';
import type { ClipHsl } from '../types';
import CurveEditor from './CurveEditor';
import LookTiles from './LookTiles';
import BackendPanel from './BackendPanel';
import MainTrackPanel from './MainTrackPanel';
import { SHAPES, shapeThumbnail, SHAPE_DEFAULT_COLOR } from '../lib/overlays/shapes';
import { readGiphyKey, writeGiphyKey, searchGiphyStickers, GiphyError, type GiphySticker } from '../lib/overlays/giphy';
import { drawOverlays, drawPipSampled } from '../lib/overlays/render';
import { drawCursor, hasCursor } from '../lib/fx/cursor';
import { frameBitmap, frameIndexAt, getInterpolatedClip, interpolationIsCurrent, interpolateClip, resolveTargetFps, clearInterpolatedClip, clearFrameCache, detectSourceFps } from '../lib/fx/frameInterp';
import { sampleKeyframes, hasPropertyKeyframes } from '../lib/timeline/keyframes';
import KeyframePanel from './KeyframePanel';
import KeyframeCurves from './KeyframeCurves';
import { CaptionStack } from './CaptionPreview';
import { ALL_CAPTION_STYLES as CAPTION_STYLES, STYLE_CATEGORIES } from '../lib/captions/styles';
import { cssFontStack } from '../lib/captions/fonts';
import { removeSilences } from '../lib/timeline/silenceCut';
import { removeFillers } from '../lib/timeline/fillerCut';
import { sampleZooms, type ZoomIntensity } from '../lib/fx/autoZoom';
import { detectScenes, captureFrameAt } from '../lib/fx/sceneDetect';
import { SFX_LIBRARY, getSharedAudioContext, playSfx, type SfxName } from '../lib/audio/sfx';
import { captionWords, captionModelLabel, speechZoomCount, clickZoomCount, lowConfidenceWords, geminiKeySet } from '../lib/models/engines';
import { GEMINI_VOICES, synthesizeVoiceover, cacheVoiceover, getCachedVoiceover, dropCachedVoiceover } from '../lib/audio/tts';
import { decodeAudioFile, cacheAudioClip, getCachedAudioClip, dropCachedAudioClip } from '../lib/audio/import';
import { uid } from '../lib/captions/srt';
import type { AudioEffects, BrushStroke, ClipMask, FrameCapture, MaskShape, TemplateSlot, TransitionKind, VoiceEffectId, BeatPoint, VideoClip } from '../types';
import { ASPECTS, aspectRatio, coverRegion } from '../lib/frame/aspect';
import { TRANSITION_GROUPS, transitionPreviewCss, transitionOverlay } from '../lib/fx/transitions';
import { MASK_SHAPES } from '../lib/fx/mask';
import { motionAt, stabilizationScale } from '../lib/fx/stabilize';
import { getMotionKnots, setMotionKnots, clearMotionKnots, setAudioProcessing, clearAudioProcessing, getAudioProcessing, audioProcessingIsCurrent } from '../lib/audio/runtime';
import { analyzeMotion } from '../lib/fx/motionTrack';
import { analyzeReframe } from '../lib/fx/autoReframe';
import { VOICE_EFFECTS, processClipAudio, audioEffectsActive, audioEffectsKey } from '../lib/audio/effects';
import { detectBeats } from '../lib/audio/beat';
import { autoCutToBeats, DEFAULT_BEAT_CUT } from '../lib/timeline/beatCut';
import { TEMPLATE_LIBRARY, createTemplate, defaultSlotText } from '../lib/text/templates';
import { setClipMask, setClipStabilization, setClipFlow, setReframeFocus, setReframeFocusMap, setTextTemplate, updateTemplateSlot, setAudioEffects, setKeyframeEase, setKeyframeCurve, retimeKeyframe } from '../lib/timeline/project';
import { drawTextTemplate } from '../lib/text/renderTemplate';
import { SPLIT_LAYOUTS, ensureSplit } from '../lib/fx/splitScreen';
import { MOSAIC_STYLES, newMosaicRegion, activeMosaic, mosaicCss } from '../lib/fx/mosaic';
import { BLEND_MODES, type BlendMode } from '../lib/fx/blend';
import { LAYER_ANIMATIONS, type LayerAnimKind } from '../lib/fx/layerAnim';
import { MOTION_FX, newMotionFx, activeMotionFx, sampleMotionFxStack, motionFxCss } from '../lib/fx/motionFx';
import { CUTOUT_PRESETS, newCutout, cutoutBackdropCss, renderCutoutPreview } from '../lib/fx/cutout';
import { STORY_PRESETS, storyFromPreset, buildStoryProject, storySummary, storyDuration, type StoryPlan } from '../lib/timeline/story';
import { newAdjustmentLayer, stackedAdjustmentFilter, adjustmentTint, adjustmentGlow, activeAdjustments } from '../lib/fx/adjust';
import { ensureTracks, defaultTracks, addTrackItem, removeTrackItem, updateTrackItem, setTrackFlag, moveTrackItemToTrack, trackKind } from '../lib/timeline/tracks';
import {
  collectSnapEdges, snapStart, snapTime, levelEnvelope, envelopeAt, meterBand, decayMeter,
  cutItemAt, razorTarget,
} from '../lib/timeline/edit';

const SPEED_CURVES: { id: import('../types').SpeedCurveId; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'flashIn', label: 'Flash in' },
  { id: 'flashOut', label: 'Flash out' },
  { id: 'hero', label: 'Hero' },
  { id: 'montage', label: 'Montage' },
  { id: 'jump', label: 'Jump' },
  { id: 'bullet', label: 'Bullet' },
];
const SPEED_PRESETS = [0.25, 0.5, 1, 1.5, 2, 4, 8];

// Transition catalogue comes from lib/fx/transitions (groups + specs).

// Preview only needs a guaranteed array of lanes.
function ensureTracksForPreview(project: { tracks?: import('../types').TimelineTrack[] }) {
  if (!project.tracks || !project.tracks.length) return defaultTracks();
  return project.tracks;
}

// ── Cutout preview ────────────────────────────────────────────────────────
// Re-renders the masked person + replaced backdrop a few times a second while
// the transport plays (segmentation is too heavy for 60 fps, and the export
// samples per frame anyway). Hidden entirely when the clip has no cutout.
function CutoutPreview({
  cut, mainVideo, frameBox,
}: {
  cut: import('../types').CutoutSettings;
  mainVideo: React.RefObject<HTMLVideoElement | null>;
  frameBox: { w: number; h: number };
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const [ready, setReady] = useState(false);
  const key = `${cut.backdropStyle}-${cut.background}-${cut.background2}-${cut.feather}-${cut.opacity}`;
  useEffect(() => {
    let raf = 0;
    let last = 0;
    let busy = false;
    let stopped = false;
    const tick = (now: number) => {
      if (stopped) return;
      raf = requestAnimationFrame(tick);
      if (busy || now - last < 220) return;
      last = now;
      const v = mainVideo.current;
      const canvas = ref.current;
      if (!v || !canvas || v.readyState < 2) return;
      busy = true;
      void renderCutoutPreview(canvas, v, cut, frameBox.w, frameBox.h)
        .then((ok) => { if (ok) setReady(true); })
        .catch(() => {})
        .finally(() => { busy = false; });
    };
    raf = requestAnimationFrame(tick);
    return () => { stopped = true; cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mainVideo, frameBox.w, frameBox.h, key]);
  return (
    <canvas
      ref={ref}
      data-testid="cutout-canvas"
      data-cutout-ready={ready ? 'true' : 'false'}
      style={{
        position: 'absolute', inset: 0, width: '100%', height: '100%',
        zIndex: 1.6, pointerEvents: 'none', opacity: ready ? 1 : 0,
        transition: 'opacity 0.25s ease',
      }}
      aria-hidden
    />
  );
}

// ── Mosaic patch preview ──────────────────────────────────────────────────
// True mosaic, not a blurred overlay: the clip is drawn into a small offscreen
// canvas (one canvas pixel per mosaic cell) and upscaled with
// `image-rendering: pixelated`. That is the same downsample → nearest-neighbour
// upscale the exporter performs, so the preview shows the real result.
function MosaicPatch({
  region, sourceUrl, mainVideo, frameBox, frame,
}: {
  region: import('../types').MosaicRegion;
  sourceUrl: string;
  mainVideo: React.RefObject<HTMLVideoElement | null>;
  frameBox: { left: number; top: number; w: number; h: number };
  frame: { videoLeft: number; videoTop: number; videoW: number; videoH: number; rot: number; flipH: boolean; flipV: boolean } | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ video: mainVideo, box: frameBox, frame, region });
  stateRef.current = { video: mainVideo, box: frameBox, frame, region };

  // One loop for the component's whole life — it reads the latest props from a
  // ref, so no prop change can tear the loop down mid-draw.
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const small = document.createElement('canvas');
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 40) return;
      last = now;
      const { video, box, frame: f, region: r } = stateRef.current;
      const v = video.current;
      const canvas = canvasRef.current;
      if (!v || !canvas || !v.videoWidth || !box.w || !box.h) return;
      const strength = Math.max(0.02, Math.min(1, r.strength));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      // The canvas is the PATCH, not the frame — sizing it to the frame would
      // make every cell ~6x too coarse and break the alignment.
      const patchW = Math.max(2, r.width * box.w);
      const patchH = Math.max(2, r.height * box.h);
      const pw = Math.max(2, Math.round(patchW * dpr));
      const ph = Math.max(2, Math.round(patchH * dpr));
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      // The patch covers this rect of the output frame (CSS px).
      const patchX = (r.x - r.width / 2) * box.w;
      const patchY = (r.y - r.height / 2) * box.h;
      // Base-video layout inside the frame (same crop window as the export).
      const vLeft = f ? f.videoLeft : 0;
      const vTop = f ? f.videoTop : 0;
      const vW = f ? f.videoW : box.w;
      const vH = f ? f.videoH : box.h;

      // Map the patch to a source rectangle of the video. Using drawImage's
      // source-rect form keeps this exact: patch ↔ the same pixels that sit
      // underneath it in the output frame.
      const vvW = v.videoWidth;
      const vvH = v.videoHeight;
      const sx = ((patchX - vLeft) / vW) * vvW;
      const sy = ((patchY - vTop) / vH) * vvH;
      const sW = (patchW / vW) * vvW;
      const sH = (patchH / vH) * vvH;

      if (r.style === 'pixel') {
        // One small-canvas pixel per mosaic cell, measured in patch pixels.
        const cell = Math.max(3, Math.round(4 + (1 - strength) * 52));
        const sw = Math.max(2, Math.ceil(patchW / cell));
        const sh = Math.max(2, Math.ceil(patchH / cell));
        if (small.width !== sw || small.height !== sh) {
          small.width = sw;
          small.height = sh;
        }
        const sctx = small.getContext('2d');
        if (!sctx) return;
        sctx.clearRect(0, 0, sw, sh);
        sctx.save();
        if (r.rotation) {
          sctx.translate(sw / 2, sh / 2);
          sctx.rotate((r.rotation * Math.PI) / 180);
          sctx.translate(-sw / 2, -sh / 2);
        }
        if (f?.flipH || f?.flipV) {
          sctx.scale(f.flipH ? -1 : 1, f.flipV ? -1 : 1);
          sctx.translate(f.flipH ? -sw : 0, f.flipV ? -sh : 0);
        }
        sctx.drawImage(v, sx, sy, sW, sH, 0, 0, sw, sh);
        sctx.restore();
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, pw, ph);
        ctx.drawImage(small, 0, 0, pw, ph);
        ctx.imageSmoothingEnabled = true;
      } else {
        ctx.clearRect(0, 0, pw, ph);
        ctx.save();
        ctx.filter = `blur(${Math.max(2, strength * 26).toFixed(1)}px)`;
        if (r.rotation) {
          ctx.translate(pw / 2, ph / 2);
          ctx.rotate((r.rotation * Math.PI) / 180);
          ctx.translate(-pw / 2, -ph / 2);
        }
        if (f?.flipH || f?.flipV) {
          ctx.scale(f.flipH ? -1 : 1, f.flipV ? -1 : 1);
          ctx.translate(f.flipH ? -pw : 0, f.flipV ? -ph : 0);
        }
        ctx.drawImage(v, sx, sy, sW, sH, 0, 0, pw, ph);
        ctx.filter = 'none';
        ctx.restore();
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const strength = Math.max(0.02, Math.min(1, region.strength));
  const f = frameBox;
  const left = (region.x - region.width / 2) * f.w;
  const top = (region.y - region.height / 2) * f.h;
  const w = region.width * f.w;
  const h = region.height * f.h;
  return (
    <div
      data-testid="mosaic-frame"
      style={{ position: 'absolute', left: f.left, top: f.top, width: f.w, height: f.h, zIndex: 2.55, pointerEvents: 'none' }}
      aria-hidden
    >
      <div
        data-testid="mosaic-patch"
        data-mosaic-style={region.style}
        data-mosaic-strength={region.strength}
        style={{
          position: 'absolute',
          left,
          top,
          width: w,
          height: h,
          transform: region.rotation ? `rotate(${region.rotation}deg)` : undefined,
          overflow: 'hidden',
          // Match the export: patches are rectangular (feather is the softening).
          borderRadius: 0,
        }}
      >
        <canvas
          ref={canvasRef}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            imageRendering: region.style === 'pixel' ? 'pixelated' : undefined,
          }}
        />
        {(region.style === 'hex' || region.style === 'triangle') && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              backgroundImage:
                region.style === 'hex'
                  ? 'radial-gradient(circle at 50% 50%, rgba(0,0,0,0.18) 0 40%, transparent 42%)'
                  : 'repeating-linear-gradient(45deg, rgba(0,0,0,0.12) 0 8px, transparent 8px 16px)',
              backgroundSize: `${Math.max(10, strength * 46)}px ${Math.max(10, strength * 46)}px`,
              mixBlendMode: 'multiply',
            }}
          />
        )}
      </div>
    </div>
  );
}

// ── Split-screen live preview ─────────────────────────────────────────────
// Mirrors the export compositor: one box per cell, cover-fitted source.
// "program" cells clone the main <video> and follow its clock; track cells
// clone their lane item. Deliberately dumb — no audio, no controls.
function SplitPreview({
  project, mainVideo, frameBox,
}: {
  project: import('../types').Project;
  mainVideo: React.RefObject<HTMLVideoElement | null>;
  frameBox: { left: number; top: number; w: number; h: number };
}) {
  const split = project.split;
  const clones = useRef<Array<HTMLVideoElement | null>>([]);
  useEffect(() => {
    if (!split || split.layout === 'none') return;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const main = mainVideo.current;
      clones.current.forEach((v) => {
        if (!v || v.dataset.sync !== 'program' || !main) return;
        if (Math.abs(v.currentTime - main.currentTime) > 0.08) v.currentTime = main.currentTime;
        if (!main.paused && v.paused) void v.play().catch(() => {});
        if (main.paused && !v.paused) v.pause();
      });
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mainVideo, split?.layout, split]);

  if (!split || split.layout === 'none') return null;
  const spec = SPLIT_LAYOUTS[split.layout];
  const full = ensureSplit(split, split.layout);
  const gapPx = Math.max(0, split.gap) * (frameBox.h / 1080);
  const radiusPx = Math.max(0, split.radius) * (frameBox.h / 1080);
  const items = ensureTracks(project)
    .filter((tr) => tr.kind === 'video' && tr.id !== 'V1')
    .flatMap((tr) => tr.items);
  return (
    <div
      style={{
        position: 'absolute', left: frameBox.left, top: frameBox.top, width: frameBox.w, height: frameBox.h,
        background: split.background || '#000', zIndex: 2.6, pointerEvents: 'none', overflow: 'hidden',
      }}
      aria-hidden
    >
      {spec.cells.map((c, i) => {
        const slot = full.slots[i] ?? { source: 'program' };
        const item = slot.source.startsWith('track:') ? items.find((it) => it.id === slot.source.slice(6)) : null;
        const src = item ? item.sourceUrl : project.sourceUrl;
        if (!src) return null;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: c.x * frameBox.w + gapPx / 2,
              top: c.y * frameBox.h + gapPx / 2,
              width: Math.max(1, c.w * frameBox.w - gapPx),
              height: Math.max(1, c.h * frameBox.h - gapPx),
              borderRadius: radiusPx,
              overflow: 'hidden',
              background: '#000',
            }}
          >
            <video
              key={`${i}-${src}`}
              src={src}
              muted
              playsInline
              preload="auto"
              data-sync={item ? 'item' : 'program'}
              ref={(el) => { clones.current[i] = el; }}
              style={{
                position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover',
                transform: `scale(${Math.max(1, Math.min(3, slot.zoom ?? 1))})`,
              }}
            />
          </div>
        );
      })}
    </div>
  );
}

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
    applyStyleToAll,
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
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 960, h: 540 });
  const [srcSize, setSrcSize] = useState<{ w: number; h: number } | null>(null);
  const [tcValue, setTcValue] = useState('');
  const [voText, setVoText] = useState('');
  const [voVoice, setVoVoice] = useState('Kore');
  const [voBusy, setVoBusy] = useState(false);
  const voiceoverRef = useRef<AudioBufferSourceNode | null>(null);
  const audioClipRef = useRef<AudioBufferSourceNode | null>(null);
  const audioFileRef = useRef<HTMLInputElement>(null);
  const [audioBusy, setAudioBusy] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const [analysing, setAnalysing] = useState(false);
  const [transitionTarget, setTransitionTarget] = useState<'selected' | 'all'>('all');
  const [transitionKind, setTransitionKind] = useState<TransitionKind>('fade');
  const [transitionDur, setTransitionDur] = useState(0.5);
  const rafRef = useRef(0);
  const lastTsRef = useRef(0);
  const dragState = useRef<{ mode: 'move' | 'trim-left' | 'trim-right'; clipId: string; startX: number; origin: number; moved: boolean } | null>(null);
  // Cut-left/right of the selected clip leaves a gap that the magnetic switch
  // decides whether to close, so the move/anchor is kept here.
  const [razorOn, setRazorOn] = useState(false);
  // Shift-click adds clips to a selection so several can be joined.
  const [clipSel, setClipSel] = useState<string[]>([]);
  const [snapOn, setSnapOn] = useState(true);
  const [snapBadge, setSnapBadge] = useState<string | null>(null);
  const [meterOn, setMeterOn] = useState(true);
  const [meterEnv, setMeterEnv] = useState<import('../lib/timeline/edit').LevelBucket[]>([]);

  const clipIndexRef = useRef(0);

  const selectedClip = selectedClipId ? project.clips.find((c) => c.id === selectedClipId) ?? null : null;
  const markers = project.markers ?? [];

  const handleInsertFreeze = () => {
    if (!selectedClip) {
      toast('warn', 'Select a clip first');
      return;
    }
    mutateProject((p) => {
      const res = insertFreezeFrame(p, selectedClip.id, tRef.current, 2);
      toast(res.inserted ? 'success' : 'warn', res.inserted ? 'Inserted 2s freeze frame at playhead' : 'Playhead must sit inside the selected clip');
      return res.project;
    });
  };
  const handleRotate = () => {
    if (!selectedClip) return;
    mutateProject((p) => rotateClip(p, selectedClip.id, 1));
  };
  const handleFlip = (axis: 'h' | 'v') => {
    if (!selectedClip) return;
    mutateProject((p) => toggleFlipClip(p, selectedClip.id, axis));
  };
  const handleReverse = () => {
    if (!selectedClip) return;
    mutateProject((p) => toggleReverseClip(p, selectedClip.id));
    toast('success', selectedClip.reverse ? 'Reverse removed' : 'Clip will play backwards (audio muted)');
  };
  const handleCropReset = () => {
    if (!selectedClip) return;
    mutateProject((p) => setClipCrop(p, selectedClip.id, null));
  };
  const handleCropChange = (key: 'x' | 'y' | 'width' | 'height') => (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!selectedClipId) return;
    const v = Number(e.target.value);
    mutateProject((p) => {
      const cur = p.clips.find((c) => c.id === selectedClipId)?.crop ?? { x: 0, y: 0, width: 1, height: 1 };
      return setClipCrop(p, selectedClipId, { ...cur, [key]: v });
    });
  };
  const handleDeleteSide = (side: 'before' | 'after') => {
    if (!selectedClip) {
      toast('warn', 'Select a clip first');
      return;
    }
    mutateProject((p) => (side === 'before' ? deleteClipBeforePlayhead(p, selectedClip.id, tRef.current) : deleteClipAfterPlayhead(p, selectedClip.id, tRef.current)));
    toast('success', side === 'before' ? 'Deleted selected clip content before the playhead' : 'Deleted selected clip content after the playhead');
  };

  // ── Cut left / cut right (Q / W) with the magnetic-timeline rule ────────
  // The clip under the playhead (or the selection when it is over one) loses
  // everything before or after the playhead. In Quick mode the clip list is
  // repacked so the gap closes; in Pro mode the cut leaves a real gap.
  const handleCutSide = (side: 'left' | 'right') => {
    const at = tRef.current;
    const target =
      selectedClip && at > selectedClip.timelineStart + 0.02 && at < selectedClip.timelineStart + clipDuration(selectedClip) - 0.02
        ? selectedClip
        : (project.clips.find((c) => at > c.timelineStart + 0.02 && at < c.timelineStart + clipDuration(c) - 0.02) ?? null);
    if (!target) {
      toast('warn', 'Put the playhead inside a clip to cut left or right');
      return;
    }
    const res = cutItemAt(
      { id: target.id, start: target.timelineStart, end: target.timelineStart + clipDuration(target), sourceStart: target.sourceStart, speed: target.speed ?? 1 },
      at,
      side,
    );
    if (!res) {
      toast('warn', 'The playhead is on the clip edge — nothing to cut');
      return;
    }
    mutateProject((p) => {
      const clips = p.clips.map((c) => {
        if (c.id !== target.id) return c;
        if (side === 'left') return { ...c, sourceStart: res.sourceStart, sourceEnd: c.sourceEnd };
        return { ...c, sourceEnd: res.sourceStart + (res.end - res.start) * (c.speed ?? 1) };
      });
      // Quick mode repacks (gap closes); Pro mode keeps the cut position so a
      // gap is visible and editable.
      const nextClips = editsRipple(p) ? repackClips(clips) : clips;
      return { ...p, clips: nextClips, duration: projectDuration(nextClips) };
    });
    toast('success', side === 'left' ? 'Deleted everything before the playhead' : 'Deleted everything after the playhead');
  };

  // ── Razor (B) ────────────────────────────────────────────────────────────
  const razorClick = (e: React.MouseEvent) => {
    if (!razorOn) return;
    const lane = (e.target as HTMLElement).closest('.track-lane') as HTMLElement | null;
    if (!lane) return;
    const rect = lane.getBoundingClientRect();
    const at = (e.clientX - rect.left) / pxPerSec;
    const hit = razorTarget(project.clips.map((c) => ({ ...c, start: c.timelineStart, end: c.timelineStart + clipDuration(c) })), at);
    if (!hit) {
      toast('warn', 'Click inside a clip to cut it');
      return;
    }
    splitAtTime(at);
    toast('success', `Cut at ${fmtTime(at)}`);
    e.stopPropagation();
  };
  // Join the picked clips (Shift-click) into one. Contiguous only, and honest
  // about anything that could not be joined.
  const [joinBusy, setJoinBusy] = useState(false);
  const handleJoinClips = async () => {
    if (joinBusy) return;
    const ids = clipSel.length >= 2 ? clipSel : selectedClipId ? [selectedClipId] : [];
    if (ids.length < 2) {
      toast('warn', 'Shift-click two or more clips that sit back-to-back, then Join');
      return;
    }
    // Fast path: pieces of ONE file collapse in place — no render needed.
    const res = joinContiguousClips(project, ids);
    if (res.joined > 0) {
      mutateProject(() => res.project);
      toast('success', `Joined ${res.joined + 1} clips into one${res.skipped.length ? ` · ${res.skipped.length} left separate` : ''}`);
      setClipSel([]);
      return;
    }
    // Cross-file: the pieces come from different source files (or plain
    // contiguous clips the client refused), so render them to one new clip
    // on the server with ffmpeg, then swap the selection for the result.
    const { plan, reason } = buildMergePlan(project, ids);
    if (!plan) {
      toast('warn', reason ?? 'Nothing joined — clips must touch and play forward');
      return;
    }
    setJoinBusy(true);
    toast('info', `Rendering ${plan.segments.length} clips into one…`);
    try {
      const files = await Promise.all(
        plan.sources.map(async (url, i) => {
          const fetched = await fetch(url);
          if (!fetched.ok) throw new Error(`Could not read a clip's source file (${fetched.status})`);
          const blob = await fetched.blob();
          const ext = /\.(webm|mov|m4v)(\?|$)/i.exec(url)?.[1] ?? 'mp4';
          return new File([blob], `seg${i}.${ext}`, { type: blob.type || 'video/mp4' });
        }),
      );
      const job = await submitJobMulti('merge', { plan: JSON.stringify({ segments: plan.segments, fps: 30 }) }, files);
      const done = await waitForJob(job.id);
      if (done.state !== 'done') throw new Error(done.message || 'The merge job failed');
      const outUrl = jobOutputUrl(done.id);
      mutateProject((p) => applyMergedClip(p, plan, outUrl, uid('clip')));
      toast('success', `Merged ${plan.segments.length} clips into one new clip`);
      setClipSel([]);
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Merge failed');
    } finally {
      setJoinBusy(false);
    }
  };

  // ── Several timelines per project ──────────────────────────────────────
  const timelines = listTimelines(project);
  const [renamingTl, setRenamingTl] = useState<string | null>(null);
  const [tlNameDraft, setTlNameDraft] = useState('');
  const handleAddTimeline = () => {
    mutateProject((p) => addTimeline(p));
    setClipSel([]);
    toast('success', 'New timeline added — the previous one is kept');
  };
  const handleSwitchTimeline = (id: string) => {
    if (id === activeTimelineId(project)) return;
    mutateProject((p) => switchTimeline(p, id));
    setClipSel([]);
    setT(0);
    tRef.current = 0;
    toast('info', `Switched to ${listTimelines(project).find((t) => t.id === id)?.name ?? 'timeline'}`);
  };
  const commitRenameTimeline = () => {
    if (renamingTl) mutateProject((p) => renameTimeline(p, renamingTl, tlNameDraft));
    setRenamingTl(null);
  };

  const toggleRazor = () => {
    const next = !razorOn;
    setRazorOn(next);
    toast('info', next ? 'Razor on — click a clip to cut it on that frame' : 'Razor off');
  };

  // ── Snap (N) ─────────────────────────────────────────────────────────────
  const snapEdges = () =>
    collectSnapEdges({
      playhead: tRef.current,
      duration: project.duration,
      markers,
      clipEdges: project.clips.map((c) => ({ start: c.timelineStart, end: c.timelineStart + clipDuration(c) })),
      items: (project.tracks ?? []).flatMap((tr) => tr.items.map((i) => ({ id: i.id, start: i.start, end: i.end }))),
    });
  const snapThreshold = () => 8 / pxPerSec;

  // ── Level meter feed ─────────────────────────────────────────────────────
  // The meter is driven from the raw recording's PCM (decoded once and cached),
  // so it is live without depending on the video element routing its sound
  // through Web Audio (which would break the element's own output).
  const meterSourceRef = useRef<{ url: string; env: ReturnType<typeof levelEnvelope>; channels: 1 | 2 } | null>(null);
  // Levels follow whatever the playhead is over — the main recording or an
  // imported clip's own audio.
  const meterUrl = clipAtTime(project.clips, t).clip?.sourceUrl || project.sourceUrl;
  useEffect(() => {
    let cancelled = false;
    const url = meterUrl;
    if (!url || meterSourceRef.current?.url === url) return;
    setMeterEnv([]);
    setMeterLevels({ left: 0, right: 0 });
    const ctx = getSharedAudioContext();
    void (async () => {
      try {
        const res = await fetch(url);
        const buf = await ctx.decodeAudioData(await res.arrayBuffer());
        if (cancelled) return;
        const channels: 1 | 2 = buf.numberOfChannels > 1 ? 2 : 1;
        const l = buf.getChannelData(0);
        const r = channels === 2 ? buf.getChannelData(1) : null;
        const env = levelEnvelope([l, r ?? l], buf.sampleRate, 0.05, 2);
        meterSourceRef.current = { url, env, channels };
        setMeterEnv(env);
      } catch {
        // No readable audio track — the meter stays empty rather than lying.
      }
    })();
    return () => { cancelled = true; };
  }, [meterUrl]);
  // The meter reads the envelope at the playhead. During playback the bars
  // fall back smoothly (decayMeter) so a loud phrase leaves a trail instead
  // of flickering between frames.
  const meterReading = useMemo(() => {
    if (!meterEnv.length) return null;
    return envelopeAt(meterEnv, t);
  }, [meterEnv, t]);
  const [meterLevels, setMeterLevels] = useState<{ left: number; right: number }>({ left: 0, right: 0 });
  useEffect(() => {
    if (!meterReading) { setMeterLevels({ left: 0, right: 0 }); return; }
    setMeterLevels((prev) => ({
      left: decayMeter(prev.left, meterReading.left, 0.86),
      right: decayMeter(prev.right, meterReading.right, 0.86),
    }));
  }, [meterReading]);
  useEffect(() => { void meterLevels; }, [meterLevels]);

  // ── Keyboard shortcuts ───────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      switch (e.key.toLowerCase()) {
        case 'b':
          e.preventDefault();
          toggleRazor();
          break;
        case 'q':
          e.preventDefault();
          handleCutSide('left');
          break;
        case 'w':
          e.preventDefault();
          handleCutSide('right');
          break;
        case 'n': {
          e.preventDefault();
          const next = !snapOn;
          setSnapOn(next);
          toast('info', next ? 'Snap to edges on' : 'Snap to edges off');
          break;
        }
        case 'm':
          e.preventDefault();
          if (selectedClipId) {
            const c = project.clips.find((x) => x.id === selectedClipId);
            if (c) {
              mutateProject((p) => ({ ...p, clips: p.clips.map((x) => (x.id === selectedClipId ? { ...x, muted: !x.muted } : x)) }));
              toast('success', c.muted ? 'Clip unmuted' : 'Clip muted');
            }
          }
          break;
        case 'escape':
          if (razorOn) setRazorOn(false);
          break;
        case ' ':
          e.preventDefault();
          togglePlay();
          break;
        case 'arrowleft':
          e.preventDefault();
          seek(Math.max(0, tRef.current - 1 / Math.max(1, exportSettings.fps)));
          break;
        case 'arrowright':
          e.preventDefault();
          seek(Math.min(Math.max(project.duration, 1), tRef.current + 1 / Math.max(1, exportSettings.fps)));
          break;
        case 'home':
          e.preventDefault();
          seek(0);
          break;
        case 'end':
          e.preventDefault();
          seek(Math.max(project.duration, 1));
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [razorOn, snapOn, selectedClipId, project, exportSettings.fps]);

  // ── Detach / reattach audio ──────────────────────────────────────────────
  // Detaching pulls a clip's sound onto its own audio lane as a real track
  // item. The clip then mutes itself; the item points at the SAME source and
  // window, so the A-lane mixer in the exporter plays the sound unaltered. The
  // pair is remembered so Reattach can undo it exactly.
  const handleDetachAudio = () => {
    if (!selectedClip) {
      toast('warn', 'Select a clip with sound first');
      return;
    }
    const clip = selectedClip;
    const lane = ensureTracks(project).find((t) => t.id.startsWith('A') && t.items.every((i) => i.end <= clip.timelineStart || i.start >= clip.timelineStart + clipDuration(clip))) ?? ensureTracks(project).find((t) => t.id.startsWith('A'));
    if (!lane) {
      toast('error', 'No audio lane is free for the detached sound');
      return;
    }
    const itemId = uid('item');
    mutateProject((p) => {
      const withItem = addTrackItem(p, lane.id, {
        id: itemId,
        name: `${clip.name} · audio`,
        sourceUrl: clip.sourceUrl,
        start: clip.timelineStart,
        end: clip.timelineStart + clipDuration(clip),
        sourceStart: clip.sourceStart,
        speed: clip.speed ?? 1,
        volume: 1,
        gain: 1,
        offsetX: 0,
        offsetY: 0,
        opacity: 1,
        muted: false,
      });
      return {
        ...withItem,
        clips: withItem.clips.map((c) => (c.id === clip.id ? { ...c, muted: true, detachedTo: itemId } : c)),
      };
    });
    toast('success', `Audio detached to ${lane.id} — the picture is muted`);
  };
  const handleReattachAudio = (detId: string) => {
    mutateProject((p) => {
      const owner = p.clips.find((c) => c.detachedTo === detId);
      return {
        ...p,
        clips: p.clips.map((c) => (c.id === owner?.id ? { ...c, muted: false, detachedTo: undefined } : c)),
        tracks: ensureTracks(p).map((tr) => ({ ...tr, items: tr.items.filter((i) => i.id !== detId) })),
      };
    });
    toast('success', 'Audio reattached to its clip');
  };
  const handleTimecode = (action: 'go' | 'split') => {
    const parsed = parseTimecode(tcValue);
    if (parsed == null) {
      toast('warn', 'Enter a time like 1:15 or 75.5');
      return;
    }
    if (action === 'go') {
      seek(Math.min(parsed, duration));
      return;
    }
    splitAtTime(parsed);
  };
  const handleRemoveSilences = (minSilence: number) => {
    if (primaryCaptionCount === 0) {
      toast('warn', 'Generate AI captions first — their word timings drive the cuts');
      return;
    }
    mutateProject((p) => {
      const res = removeSilences(p, { minSilence, pad: 0.15 });
      toast(
        res.cuts > 0 ? 'success' : 'info',
        res.cuts > 0 ? `Removed ${res.removedSeconds.toFixed(1)}s of dead air in ${res.cuts} cut${res.cuts === 1 ? '' : 's'} — captions re-timed` : 'No dead air above the threshold',
      );
      return res.project;
    });
  };

  const handleRemoveFillers = () => {
    if (primaryCaptionCount === 0) {
      toast('warn', 'Generate AI captions first — their word timings drive the cuts');
      return;
    }
    mutateProject((p) => {
      const res = removeFillers(p, { pad: 0.08 });
      toast(
        res.removedWords > 0 ? 'success' : 'info',
        res.removedWords > 0
          ? `Cut ${res.removedWords} filler${res.removedWords === 1 ? '' : 's'} (${res.removedSeconds.toFixed(1)}s) — captions re-timed`
          : 'No filler words found in the captions',
      );
      return res.project;
    });
  };

  const handleAddMarker = () => {
    mutateProject((p) => addMarker(p, tRef.current));
    toast('success', `Marker added @ ${fmtTime(tRef.current)}`);
  };

  const stopVoiceoverPlayback = () => {
    const src = voiceoverRef.current;
    voiceoverRef.current = null;
    if (src) {
      try { src.stop(); } catch { /* already ended */ }
    }
  };
  const scheduleVoiceover = () => {
    const vuc = project.voiceover;
    if (!vuc) return;
    const buf = getCachedVoiceover(vuc.id);
    if (!buf) return;
    stopVoiceoverPlayback();
    const ctx = getSharedAudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    const delay = vuc.at - tRef.current;
    if (delay <= -buf.duration) return; // cue already finished
    const when = ctx.currentTime + Math.max(0, delay);
    const offset = delay < 0 ? Math.min(buf.duration, -delay) : 0;
    src.start(when, offset);
    voiceoverRef.current = src;
  };
  // Offline voiceover from the local backend. Mirrors generateVoiceover but
  // takes the finished WAV from the server and decodes it in-browser, so the
  // same runtime cache and export path serve both engines.
  const addVoiceoverFromBlob = async (blob: Blob) => {
    try {
      const ctx = getSharedAudioContext();
      const arrayBuf = await blob.arrayBuffer();
      const buffer = await ctx.decodeAudioData(arrayBuf);
      const id = uid('vo');
      cacheVoiceover(id, buffer);
      const label = 'Local voice (offline)';
      mutateProject((p) => ({
        ...p,
        voiceover: {
          id,
          text: label,
          voice: label,
          at: Math.round(tRef.current * 100) / 100,
          duration: Math.round(buffer.duration * 100) / 100,
        },
      }));
      toast('success', `Voiceover added — ${buffer.duration.toFixed(1)}s at the playhead`);
    } catch (err) {
      toast('warn', err instanceof Error ? err.message : 'Could not add that voice track');
    }
  };

  const generateVoiceover = async () => {
    const text = voText.trim();
    if (!text) { toast('warn', 'Write the voiceover script first'); return; }
    setVoBusy(true);
    try {
      const { buffer, duration: dur } = await synthesizeVoiceover(text, voVoice);
      const id = uid('vo');
      cacheVoiceover(id, buffer);
      mutateProject((p) => ({
        ...p,
        voiceover: { id, text, voice: voVoice, at: Math.round(tRef.current * 100) / 100, duration: Math.round(dur * 100) / 100 },
      }));
      setVoText('');
      toast('success', `Voiceover generated — ${dur.toFixed(1)}s at the playhead`);
    } catch (err) {
      toast('warn', err instanceof Error ? err.message : 'Voice generation failed');
    } finally {
      setVoBusy(false);
    }
  };
  const previewVoiceover = () => {
    const vuc = project.voiceover;
    if (!vuc) return;
    const buf = getCachedVoiceover(vuc.id);
    if (!buf) { toast('warn', 'Voice data lives in memory only — regenerate to preview'); return; }
    const ctx = getSharedAudioContext();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start();
  };
  const clearVoiceover = () => {
    mutateProject((p) => {
      if (p.voiceover) dropCachedVoiceover(p.voiceover.id);
      return { ...p, voiceover: null };
    });
  };

  const stopImportedAudio = () => {
    const src = audioClipRef.current;
    audioClipRef.current = null;
    if (src) {
      try { src.stop(); } catch { /* already ended */ }
    }
  };
  const scheduleImportedAudio = () => {
    const clip = project.audioClip;
    if (!clip) return;
    const buf = getCachedAudioClip(clip.id);
    if (!buf) return;
    stopImportedAudio();
    const ctx = getSharedAudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.value = clip.gain;
    src.connect(gain).connect(ctx.destination);
    const delay = clip.at - tRef.current;
    if (delay <= -buf.duration) return;
    const when = ctx.currentTime + Math.max(0, delay);
    const offset = delay < 0 ? Math.min(buf.duration, -delay) : 0;
    src.start(when, offset);
    audioClipRef.current = src;
  };
  const importAudio = async (file: File) => {
    setAudioBusy(true);
    try {
      const buffer = await decodeAudioFile(file);
      const id = uid('audio');
      cacheAudioClip(id, buffer);
      mutateProject((p) => ({
        ...p,
        audioClip: { id, name: file.name.replace(/\.[^.]+$/, '').slice(0, 60), at: Math.round(tRef.current * 100) / 100, duration: Math.round(buffer.duration * 100) / 100, gain: 0.9 },
      }));
      toast('success', `Imported “${file.name}” — cued at the playhead`);
    } catch (err) {
      toast('warn', err instanceof Error ? `Could not decode “${file.name}”` : 'Could not decode audio file');
    } finally {
      setAudioBusy(false);
    }
  };
  const previewImportedAudio = () => {
    const clip = project.audioClip;
    if (!clip) return;
    const buf = getCachedAudioClip(clip.id);
    if (!buf) { toast('warn', 'Audio data lives in memory only — import again to preview'); return; }
    const ctx = getSharedAudioContext();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.value = clip.gain;
    src.connect(gain).connect(ctx.destination);
    src.start();
  };
  const clearImportedAudio = () => {
    mutateProject((p) => {
      if (p.audioClip) dropCachedAudioClip(p.audioClip.id);
      return { ...p, audioClip: null };
    });
  };
  const moveImportedAudioToPlayhead = () => {
    mutateProject((p) => (p.audioClip ? { ...p, audioClip: { ...p.audioClip, at: Math.round(tRef.current * 100) / 100 } } : p));
    toast('success', 'Audio clip cued to the playhead');
  };

  // Voiceover playback follows the transport: stop whenever playback stops
  useEffect(() => {
    if (!playing) { stopVoiceoverPlayback(); stopImportedAudio(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);
  useEffect(() => () => { stopVoiceoverPlayback(); stopImportedAudio(); }, []);

  const duration = Math.max(project.duration, 1);

  // Measure the preview stage (used to lay out crop/rotate/flip regions)
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => setStageSize({ w: Math.max(16, el.clientWidth), h: Math.max(16, el.clientHeight) });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [project.sourceUrl]);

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
      lastTsRef.current = 0;
      const { clip, index } = clipAtTime(project.clips, clamped);
      clipIndexRef.current = Math.max(0, index);
      const v = videoRef.current;
      if (v && clip) {
        v.currentTime = sourceTimeForClip(clip, clamped);
        v.playbackRate = clip.speed ?? 1;
      }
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
    lastTsRef.current = 0;
    const { clip } = clipAtTime(project.clips, tRef.current);
    if (clip) {
      const stepped = clip.freezeAt != null || clip.reverse || hasSpeedRamp(clip);
      v.currentTime = sourceTimeForClip(clip, tRef.current);
      if (stepped) {
        v.pause();
      } else {
        v.playbackRate = clip.speed ?? 1;
        try {
          (v as HTMLVideoElement & { preservesPitch: boolean }).preservesPitch = true;
        } catch {
          /* preservesPitch unsupported — browser default applies */
        }
        // A source swap (cross-file clip boundary) can interrupt this — the
        // restore effect re-plays once the new media has metadata.
        v.play().catch(() => {});
      }
    } else {
      v.play().catch(() => {});
    }
    scheduleVoiceover();
    scheduleImportedAudio();
    setPlaying(true);
  }, [playing, duration, project.clips, seek]);

  // Playback loop — timeline-aware (honors cuts/trims/ripples)
  useEffect(() => {
    if (!playing) {
      cancelAnimationFrame(rafRef.current);
      return;
    }
    const goToNextClip = (v: HTMLVideoElement, fromIndex: number) => {
      const next = project.clips[fromIndex + 1];
      if (next) {
        tRef.current = next.timelineStart;
        setT(next.timelineStart);
        clipIndexRef.current = fromIndex + 1;
        v.currentTime = sourceTimeForClip(next, next.timelineStart);
        v.playbackRate = next.speed ?? 1;
        if (next.freezeAt == null && !next.reverse && !hasSpeedRamp(next)) {
          v.play().catch(() => {});
        } else {
          v.pause();
        }
        lastTsRef.current = 0;
      } else {
        v.pause();
        setPlaying(false);
        tRef.current = duration;
        setT(duration);
      }
    };

    const step = () => {
      const v = videoRef.current;
      if (!v) return;
      const now = performance.now();
      const dt = lastTsRef.current ? Math.min(0.25, (now - lastTsRef.current) / 1000) : 1 / 60;
      lastTsRef.current = now;
      const { clip, index } = clipAtTime(project.clips, tRef.current);
      if (!clip) {
        setPlaying(false);
        return;
      }

      // Freeze frames and reversed clips are stepped by wall clock — the
      // media element cannot hold a still or play backwards on its own.
      if (clip.freezeAt != null || clip.reverse || hasSpeedRamp(clip)) {
        if (!v.paused) v.pause();
        const clipEnd = clip.timelineStart + clipDuration(clip);
        const newT = Math.min(tRef.current + dt, duration);
        tRef.current = newT;
        setT(newT);
        v.currentTime = Math.max(clip.sourceStart, sourceTimeForClip(clip, Math.min(newT, clipEnd)));
        if (newT >= clipEnd - 0.001) {
          goToNextClip(v, index);
          if (tRef.current >= duration) return;
        }
        rafRef.current = requestAnimationFrame(step);
        return;
      }

      if (Math.abs(v.playbackRate - (clip.speed ?? 1)) > 0.001) v.playbackRate = clip.speed ?? 1;
      const local = v.currentTime - clip.sourceStart;
      const newT = clip.timelineStart + local / (clip.speed ?? 1);
      tRef.current = newT;
      setT(newT);

      if (v.currentTime >= clip.sourceEnd - 0.02 || v.ended) {
        const next = project.clips[index + 1];
        if (next) {
          goToNextClip(v, index);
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
  // Processed program audio (denoise + voice effect) drives preview playback
  // when prepared; the <video> element is muted so we don't double-play.
  const programAudioRef = useRef<AudioBufferSourceNode | null>(null);
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const buf = audioEffectsActive(project.audioEffects)
      && audioProcessingIsCurrent('program', audioEffectsKey(project.audioEffects))
      ? getAudioProcessing('program')
      : null;
    // A detached clip's sound is muted on the element — the A-lane item plays
    // it instead, so it is not heard twice.
    const activeClips = project.clips.filter((c) => c.timelineStart <= tRef.current && c.timelineStart + clipDuration(c) > tRef.current);
    const detachedNow = activeClips.some((c) => c.muted || c.detachedTo);
    v.muted = Boolean(buf) || detachedNow;
    return () => {
      v.muted = false;
    };
  }, [project.audioEffects, project.sourceUrl, project.clips, t]);

  useEffect(() => {
    const buf = getAudioProcessing('program');
    if (!buf) return;
    const stop = () => {
      try { programAudioRef.current?.stop(); } catch { /* already stopped */ }
      programAudioRef.current = null;
    };
    if (!playing) {
      stop();
      return;
    }
    const ctx = getSharedAudioContext();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    const offset = Math.min(buf.duration - 0.01, Math.max(0, tRef.current));
    try {
      src.start(ctx.currentTime + 0.03, Math.max(0, offset));
      programAudioRef.current = src;
    } catch {
      /* failed to start — video stays muted for this pass */
    }
    return stop;
  }, [playing]);

  useEffect(() => () => videoRef.current?.pause(), []);

  // ── Zoom sample for preview transform ─────────────────────────────────────
  const zoom = sampleZooms(project.zooms, t);
  const activeClip = clipAtTime(project.clips, t).clip;
  // The preview element follows the clip under the playhead — imported clips
  // bring their own source file, so the element swaps sources at boundaries.
  const previewSrc = activeClip?.sourceUrl || project.sourceUrl || undefined;
  const playingRef = useRef(playing);
  useEffect(() => { playingRef.current = playing; }, [playing]);
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    // A src swap restarts the media element; put the timeline back where it
    // was (and resume playback) once the new source has metadata.
    const restore = () => {
      const { clip } = clipAtTime(project.clips, tRef.current);
      if (!clip) return;
      try {
        v.currentTime = sourceTimeForClip(clip, tRef.current);
      } catch {
        /* metadata not seekable yet — the next seek wins */
      }
      v.playbackRate = clip.speed ?? 1;
      if (playingRef.current && clip.freezeAt == null && !clip.reverse && !hasSpeedRamp(clip)) {
        v.play().catch(() => {});
      }
    };
    v.addEventListener('loadedmetadata', restore, { once: true });
    return () => v.removeEventListener('loadedmetadata', restore);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewSrc]);
  const activeTransition = activeClip ? project.transitions.find((tr) => tr.atBoundary === activeClip.id) : undefined;
  let transitionProgress = 1;
  if (activeTransition && activeClip) {
    transitionProgress = Math.min(1, Math.max(0, (t - activeClip.timelineStart) / Math.max(0.05, activeTransition.duration)));
  }

  const overlayStyle = useMemo(() => {
    if (!activeTransition || activeTransition.kind === 'none') return undefined;
    const tint = transitionOverlay(activeTransition.kind, transitionProgress);
    if (tint) return { background: tint, opacity: 1 };
    if (activeTransition.kind === 'blur' || activeTransition.kind === 'mosaic' || activeTransition.kind === 'pixelate') {
      return { background: 'rgba(255,255,255,0.02)', backdropFilter: `blur(${(1 - transitionProgress) * 14}px)`, opacity: 1 };
    }
    return undefined;
  }, [activeTransition, transitionProgress]);

  // Incoming-frame CSS for the active transition (transform/clip/filter/opacity)
  const transitionCss = useMemo(
    () => (activeTransition && activeTransition.kind !== 'none' ? transitionPreviewCss(activeTransition.kind, transitionProgress) : {}),
    [activeTransition, transitionProgress],
  );

  // ── Output geometry: the stage is an aspect box (16:9 → 9:16 changes it) ──
  const outAspect = useMemo(() => aspectRatio(exportSettings.aspect), [exportSettings.aspect]);
  const frameBox = useMemo(() => {
    const availW = Math.max(80, stageSize.w);
    const availH = Math.max(80, stageSize.h);
    let w = availW;
    let h = w / outAspect;
    if (h > availH) {
      h = availH;
      w = h * outAspect;
    }
    return { w: Math.round(w), h: Math.round(h), left: Math.round((stageSize.w - w) / 2), top: Math.round((stageSize.h - h) / 2) };
  }, [stageSize, outAspect]);

  // Region layout for crop / rotate / flip / reframe / mask (mirrors export)
  const region = useMemo(() => {
    const clip = activeClip;
    if (!clip) return null;
    const rot = clip.rotation ?? 0;
    const crop = clip.crop ?? null;
    const flipH = Boolean(clip.flipH);
    const flipV = Boolean(clip.flipV);
    const mask = clip.mask ?? null;
    const focus = clip.reframeFocus ?? 0.5;
    const srcW = srcSize?.w ?? 1920;
    const srcH = srcSize?.h ?? 1080;
    const rsw = crop ? Math.max(2, crop.width * srcW) : srcW;
    const rsh = crop ? Math.max(2, crop.height * srcH) : srcH;
    // Auto reframe: visible window follows the subject when the output is
    // narrower than the source.
    const cover = coverRegion(rsw, rsh, outAspect, focus);
    const winW = cover.width * rsw;
    const winH = cover.height * rsh;
    const winX = cover.x * rsw;
    const winY = cover.y * rsh;
    const regionAspect = winW / winH;
    const sideways = rot % 180 !== 0;
    const boxW = frameBox.w;
    const boxH = frameBox.h;
    let destW = sideways ? boxH : boxW;
    let destH = destW / regionAspect;
    if (destH > (sideways ? boxW : boxH)) {
      destH = sideways ? boxW : boxH;
      destW = destH * regionAspect;
    }
    const needsRegion =
      Boolean(crop) || Boolean(mask) || rot !== 0 || flipH || flipV || Math.abs(focus - 0.5) > 0.001 || outAspect !== srcW / srcH;
    return {
      rot, flipH, flipV, mask,
      innerW: boxW,
      innerH: boxH,
      innerLeft: 0,
      innerTop: 0,
      // The <video> is laid out at the scaled *full* source size and shifted so
      // the reframe window sits in the middle of the stage.
      videoW: (destW * srcW) / winW,
      videoH: (destH * srcH) / winH,
      videoLeft: (boxW - destW) / 2 - (winX / srcW) * ((destW * srcW) / winW),
      videoTop: (boxH - destH) / 2 - (winY / srcH) * ((destH * srcH) / winH),
      needsRegion,
      maskScale: Math.min(boxW, boxH),
      stabZoom: (() => {
        const knots = clip.stabilize ? getMotionKnots(clip.id) : null;
        if (!knots || !knots.length) return 1;
        const k = motionAt(knots, t);
        return stabilizationScale(k, srcW / 8, srcH / 8, boxW, boxH);
      })(),
      stabShift: (() => {
        const knots = clip.stabilize ? getMotionKnots(clip.id) : null;
        if (!knots || !knots.length) return { x: 0, y: 0 };
        const k = motionAt(knots, t);
        return { x: (k.dx / Math.max(1, srcW)) * boxW * 0.5, y: (k.dy / Math.max(1, srcH)) * boxH * 0.5 };
      })(),
    };
  }, [activeClip, srcSize, stageSize, outAspect, frameBox, t]);

  const clipFilterStr = useMemo(() => composeClipFilter(activeClip), [activeClip]);
  // Hovering a look tile previews that look on the real video without applying it.
  const [hoverLook, setHoverLook] = useState<string | null>(null);
  // A hovered look overrides the clip's own filter in the preview only.
  const previewLookStr = useMemo(() => {
    if (!hoverLook) return null;
    const preset = FILTER_PRESETS.find((f) => f.id === hoverLook);
    if (!preset) return null;
    return preset.id === 'none' ? 'none' : preset.css(selectedClip?.filterIntensity ?? 0.85);
  }, [hoverLook, selectedClip?.filterIntensity]);
  const gradeNeeded = useMemo(() => hasColorGrade(activeClip), [activeClip]);
  // Everything that changes the graded pixels. The draw loop skips frames while
  // the video is paused and its time has not moved, so without this dependency a
  // strength/slider tweak would not repaint until playback resumed.
  const gradeSignature = useMemo(
    () =>
      JSON.stringify([
        activeClip?.hsl ?? null,
        activeClip?.curves ?? null,
        activeClip?.lut ? [activeClip.lut.id, activeClip.lut.strength] : null,
      ]),
    [activeClip?.hsl, activeClip?.curves, activeClip?.lut?.id, activeClip?.lut?.strength],
  );
  const gradeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const interpCanvasRef = useRef<HTMLCanvasElement | null>(null);
  // ── Smart brush: paint over background, removed in preview AND export ────
  const brushNeeded = useMemo(() => hasBrush(activeClip), [activeClip]);
  const [paintOn, setPaintOn] = useState(false);
  // Brush diameter in frame px at paint time (stored per stroke as a fraction
  // of source height, so it sticks to the picture through crop/aspect changes).
  const [brushSize, setBrushSize] = useState(48);
  const [brushDraft, setBrushDraft] = useState<BrushStroke | null>(null);
  const brushLayout = useMemo<PaintLayout | null>(
    () =>
      region && frameBox.w > 0
        ? {
            frameW: frameBox.w,
            frameH: frameBox.h,
            videoLeft: region.videoLeft,
            videoTop: region.videoTop,
            videoW: region.videoW,
            videoH: region.videoH,
            rot: region.rot,
            flipH: region.flipH,
            flipV: region.flipV,
            stabZoom: region.stabZoom,
            stabShiftX: region.stabShift.x,
            stabShiftY: region.stabShift.y,
          }
        : null,
    [region, frameBox.w, frameBox.h],
  );
  // Everything that changes the brushed pixels — the paused-frame draw loop
  // skips frames when time has not moved, so a stroke commit must re-arm it.
  const brushSig = useMemo(() => JSON.stringify(activeClip?.brush ?? null), [activeClip?.brush]);
  const brushTolerance = activeClip?.brush?.tolerance ?? 0.35;

  // Map a pointer on the paint overlay to normalised source coords. The overlay
  // lives inside the aspect box, so its rect already carries the preview
  // zoom/transition transform — ratio-map back to frame coords, then walk the
  // video layout's stabil/rotate/flip chain back to the source.
  const paintPoint = (e: React.PointerEvent<HTMLDivElement>): { x: number; y: number } | null => {
    if (!brushLayout) return null;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const fx = ((e.clientX - rect.left) / rect.width) * brushLayout.frameW;
    const fy = ((e.clientY - rect.top) / rect.height) * brushLayout.frameH;
    return frameToSource(brushLayout, fx, fy);
  };

  const onPaintDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!paintOn || !activeClip || !brushLayout) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = paintPoint(e);
    if (!p) return;
    // Radius as a fraction of source height so the stroke sticks to the picture
    // (rasterise runs at source resolution in preview and export alike).
    setBrushDraft({ points: [p], radius: (brushSize / 2) / Math.max(1, brushLayout.videoH), feather: 0.35 });
  };

  const onPaintMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const draft = brushDraft;
    if (!draft) return;
    const p = paintPoint(e);
    if (!p) return;
    const points = [...draft.points];
    if (appendStrokePoint(points, p)) setBrushDraft({ ...draft, points });
  };

  const commitBrushStroke = () => {
    const draft = brushDraft;
    setBrushDraft(null);
    if (!draft || !draft.points.length || !activeClip) return;
    const clipId = activeClip.id;
    const tolerance = activeClip.brush?.tolerance ?? 0.35;
    const feather = activeClip.brush?.feather ?? 0.4;
    // One history entry per stroke: undo removes the whole stroke.
    mutateProject((p) => ({
      ...p,
      clips: p.clips.map((c) =>
        c.id === clipId ? { ...c, brush: { strokes: [...(c.brush?.strokes ?? []), draft], tolerance, feather } } : c,
      ),
    }));
  };
  const [hslChannel, setHslChannel] = useState<keyof ClipHsl>('master');
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [elementTab, setElementTab] = useState<'stickers' | 'shapes'>('stickers');
  const [stickerQuery, setStickerQuery] = useState('party');
  const [stickerResults, setStickerResults] = useState<GiphySticker[]>([]);
  const [stickerBusy, setStickerBusy] = useState(false);
  const [stickerError, setStickerError] = useState<string | null>(null);
  const [giphyKeyInput, setGiphyKeyInput] = useState(() => readGiphyKey());
  const [giphyKeySaved, setGiphyKeySaved] = useState(() => Boolean(readGiphyKey()));
  const overlayDragRef = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const pipPreviewCacheRef = useRef(new Map<string, HTMLVideoElement>());
  const pipImagePreviewRef = useRef(new Map<string, HTMLImageElement>());
  const pipDragRef = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const pipFileRef = useRef<HTMLInputElement | null>(null);
  const pipImageFileRef = useRef<HTMLInputElement | null>(null);
  const [selectedPipId, setSelectedPipId] = useState<string | null>(null);
  const [storyPlan, setStoryPlan] = useState<StoryPlan | null>(null);
  const shapeThumbs = useMemo(() => Object.fromEntries(SHAPES.map((s) => [s.id, shapeThumbnail(s.id, SHAPE_DEFAULT_COLOR, 40)])) as Record<string, string | null>, []);

  const wrapperTransform = useMemo(() => {
    let s = zoom.scale;
    let x = (0.5 - zoom.x) * (s - 1) * 100;
    let y = (0.5 - zoom.y) * (s - 1) * 100;
    // Transition transforms come from the shared spec so preview matches export.
    const tCss = transitionCss as { transform?: string };
    if (tCss.transform) return `${tCss.transform} translate(${x}%, ${y}%) scale(${s})`;
    return `translate(${x}%, ${y}%) scale(${s})`;
  }, [zoom, transitionCss]);

  const wrapperClipPath = (transitionCss as { clipPath?: string }).clipPath;
  const transitionFilter = (transitionCss as { filter?: string }).filter;
  const transitionOpacity = (transitionCss as { opacity?: number }).opacity;

  // ── Adjustment layers + split-screen (preview mirrors the export) ──────
  const liveAdjustments = useMemo(() => activeAdjustments(project, t), [project, t]);
  const adjustmentCss = useMemo(() => stackedAdjustmentFilter(liveAdjustments), [liveAdjustments]);
  const adjustmentWashes = useMemo(
    () =>
      liveAdjustments.flatMap((a) => {
        const out: { id: string; background: string; kind: 'tint' | 'glow' }[] = [];
        const tint = adjustmentTint(a);
        if (tint) out.push({ id: `${a.id}-tint`, background: tint, kind: 'tint' });
        const glow = adjustmentGlow(a);
        if (glow) out.push({ id: `${a.id}-glow`, background: glow, kind: 'glow' });
        return out;
      }),
    [liveAdjustments],
  );
  const previewFilter = [transitionFilter, adjustmentCss === 'none' ? undefined : adjustmentCss]
    .filter(Boolean)
    .join(' ')
    .trim();
  const splitSpec = project.split && project.split.layout !== 'none' ? SPLIT_LAYOUTS[project.split.layout] : null;
  const splitActive = Boolean(splitSpec);

  // ── VN-style clip effects in the preview ────────────────────────────────
  const liveMotion = useMemo(() => {
    // Effects live on the selected clip (that is the one the panel edits), so
    // the preview samples them from the same place the UI wrote them.
    const owner = selectedClip ?? activeClip;
    const fx = activeMotionFx(owner, t);
    return fx.length ? sampleMotionFxStack(fx, t) : null;
  }, [activeClip, selectedClip, t]);
  const motionCss = liveMotion ? motionFxCss(liveMotion) : 'none';
  const [lutError, setLutError] = useState<string | null>(null);
  const captionsOverLayers = Boolean(project.captionSettings?.overLayers);
  // V1 hide/mute live on the tracks table (the clip list is V1's payload).
  const v1Track = project.tracks?.find((tr) => tr.id === 'V1') ?? null;
  const v1Hidden = Boolean(v1Track?.hidden);
  const v1Locked = Boolean(v1Track?.locked);
  const mainTrackGaps = trackGaps(project);

  // The main track can sit at the top or the bottom of the stack (VN's
  // "Main Track Position"). Rendering it through one function keeps both
  // placements identical instead of duplicating 80 lines of JSX.
  const renderMainTrack = () => (
    <>
            {/* Video track */}
            <div className="track-row" style={{ opacity: v1Hidden ? 0.45 : 1, outline: v1Locked ? '1px dashed rgba(245,197,24,0.4)' : undefined }}>
              <div className="track-label" style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                <button
                  className="icon-toggle"
                  style={{ width: 16, height: 16 }}
                  aria-label={v1Hidden ? 'Show the Video track' : 'Hide the Video track'}
                  title={v1Hidden ? 'Show the Video track (excluded from export)' : 'Hide the Video track (excluded from export)'}
                  onClick={() => mutateProject((pr) => setTrackFlag(pr, 'V1', 'hidden', !v1Hidden))}
                >
                  {v1Hidden ? <EyeOff size={9} /> : <Eye size={9} />}
                </button>
                <button
                  className="icon-toggle"
                  style={{ width: 16, height: 16 }}
                  aria-label={v1Muted ? 'Unmute the Video track' : 'Mute the Video track'}
                  title={v1Muted ? 'Unmute the Video track' : 'Mute the Video track'}
                  onClick={() => mutateProject((pr) => setTrackFlag(pr, 'V1', 'muted', !v1Muted))}
                >
                  {v1Muted ? <VolumeX size={9} /> : <Volume2 size={9} />}
                </button>
                <button
                  className="icon-toggle"
                  style={{ width: 16, height: 16, color: v1Locked ? 'var(--gold)' : undefined }}
                  data-testid="v1-lock"
                  aria-label={v1Locked ? 'Unlock the Video track' : 'Lock the Video track'}
                  title={v1Locked ? 'Unlock the Video track (clips cannot be moved or cut)' : 'Lock the Video track (clips cannot be moved or cut)'}
                  onClick={() => { mutateProject((pr) => setTrackFlag(pr, 'V1', 'locked', !v1Locked)); toast('info', v1Locked ? 'Video track unlocked' : 'Video track locked — clips stay put'); }}
                >
                  <Lock size={9} />
                </button>
                Video
              </div>
              <div className="track-lane">
                {/* Gaps are real in Pro mode; draw them so an empty stretch of
                    timeline reads as an editable gap rather than a rendering
                    bug. They are hit-testable but not draggable. */}
                {mainTrackGaps.map((gap) => (
                  <div
                    key={`gap-${gap.start.toFixed(3)}`}
                    className="clip-gap"
                    data-testid="track-gap"
                    style={{
                      position: 'absolute',
                      left: gap.start * pxPerSec,
                      width: Math.max(2, (gap.end - gap.start) * pxPerSec),
                      top: 0,
                      bottom: 0,
                      background:
                        'repeating-linear-gradient(45deg, rgba(255,255,255,0.045) 0 6px, transparent 6px 12px)',
                      borderLeft: '1px dashed rgba(255,255,255,0.18)',
                      borderRight: '1px dashed rgba(255,255,255,0.18)',
                      pointerEvents: 'none',
                    }}
                    title={`Gap ${gap.start.toFixed(2)}–${gap.end.toFixed(2)}s`}
                  />
                ))}
                {project.clips.map((clip) => {
                  const left = clip.timelineStart * pxPerSec;
                  const width = Math.max(24, clipDuration(clip) * pxPerSec);
                  const selected = clip.id === selectedClipId;
                  return (
                    <div
                      key={clip.id}
                      className={`clip-block ${selected ? 'selected' : ''}${clipSel.includes(clip.id) ? ' multi-picked' : ''}`}
                      style={{ left, width }}
                      onPointerDown={(e) => onClipPointerDown(e, clip.id, 'move')}
                      onPointerMove={onClipPointerMove}
                      onPointerUp={onClipPointerUp}
                      onClick={(e) => {
                        selectClip(clip.id);
                        if (e.shiftKey) {
                          setClipSel((prev) => (prev.includes(clip.id) ? prev.filter((x) => x !== clip.id) : [...prev, clip.id]));
                        } else {
                          setClipSel([clip.id]);
                        }
                      }}
                      role="button"
                      aria-label={`Clip ${clip.name}`}
                    >
                      <div className="clip-trim left" onPointerDown={(e) => onClipPointerDown(e, clip.id, 'trim-left')} onPointerMove={onClipPointerMove} onPointerUp={onClipPointerUp} />
                      <div className="clip-name">{clip.name}</div>
                      <div className="clip-badges">
                        {clip.reverse && <Rewind size={10} aria-label="Reversed" />}
                        {clip.freezeAt != null && <Snowflake size={10} aria-label="Freeze frame" />}
                        {(clip.rotation ?? 0) !== 0 && <RotateCw size={10} aria-label={`Rotated ${clip.rotation}°`} />}
                        {clip.flipH && <FlipHorizontal2 size={10} aria-label="Mirrored horizontally" />}
                        {clip.flipV && <FlipVertical2 size={10} aria-label="Mirrored vertically" />}
                        {clip.crop && <Crop size={10} aria-label="Cropped" />}
                        {clip.chromaKey && <Pipette size={10} aria-label="Chroma key" />}
                        {hasSpeedRamp(clip) && <Zap size={10} aria-label="Speed ramp" />}
                      </div>
                      {(clip.speed ?? 1) !== 1 && <div className="clip-speed">{(clip.speed ?? 1).toFixed(2)}×</div>}
                      <div className="clip-dur">{clipDuration(clip).toFixed(2)}s</div>
                      <div className="clip-trim right" onPointerDown={(e) => onClipPointerDown(e, clip.id, 'trim-right')} onPointerMove={onClipPointerMove} onPointerUp={onClipPointerUp} />
                    </div>
                  );
                })}
              </div>
            </div>
    </>
  );
  const mainTrackPosition = mainTrackOf(project).position;

  const v1Muted = Boolean(v1Track?.muted);
  // Fade to black — mirrors the export so the last frames match exactly.
  const fadeBlackSeconds = Math.max(0, Math.min(5, project.fadeToBlack ?? 0));
  const fadeBlackAlpha =
    fadeBlackSeconds > 0
      ? Math.max(0, Math.min(1, 1 - (Math.max(0.001, project.duration) - t) / fadeBlackSeconds))
      : 0;
  const previewTransform = useMemo(() => {
    const base = wrapperTransform === 'none' ? '' : wrapperTransform;
    return [base, motionCss === 'none' ? '' : motionCss].filter(Boolean).join(' ') || undefined;
  }, [wrapperTransform, motionCss]);
  const liveMosaic = useMemo(() => activeMosaic(activeClip), [activeClip]);
  // Mosaic patches paint with the base video's crop window. Keep this descriptor
  // referentially stable — a fresh object each render would restart the patch
  // draw loops on every state change.
  const mosaicFrameBox = useMemo(
    () => ({ left: frameBox.left, top: frameBox.top, w: frameBox.w, h: frameBox.h }),
    [frameBox.left, frameBox.top, frameBox.w, frameBox.h],
  );
  const mosaicFrameLayout = useMemo(
    () =>
      region
        ? { videoLeft: region.videoLeft, videoTop: region.videoTop, videoW: region.videoW, videoH: region.videoH, rot: region.rot, flipH: region.flipH, flipV: region.flipV }
        : null,
    [region?.videoLeft, region?.videoTop, region?.videoW, region?.videoH, region?.rot, region?.flipH, region?.flipV],
  );

  // ── HSL/Curves + smart-brush preview: redraw the frame each rAF while active ──
  useEffect(() => {
    if (!gradeNeeded && !brushNeeded && !paintOn) return;
    let raf = 0;
    let lastDrawn = -1;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const video = videoRef.current;
      const canvas = gradeCanvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;
      if (!playing && video.currentTime === lastDrawn) return;
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (!vw || !vh) return;
      if (canvas.width !== vw || canvas.height !== vh) {
        canvas.width = vw;
        canvas.height = vh;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      const lookStr = previewLookStr ?? clipFilterStr;
      ctx.filter = lookStr === 'none' ? 'none' : lookStr;
      ctx.drawImage(video, 0, 0, vw, vh);
      ctx.restore();
      try {
        const img = ctx.getImageData(0, 0, vw, vh);
        // Same order as the export pixel pass: brush first, then grade.
        const strokes = [
          ...(activeClip?.brush?.strokes ?? []),
          ...((paintOn && brushDraft ? [brushDraft] : []) as BrushStroke[]),
        ];
        if (strokes.length) {
          applyBrushMask(img, {
            strokes,
            tolerance: activeClip?.brush?.tolerance ?? 0.35,
            feather: activeClip?.brush?.feather ?? 0.4,
          });
        }
        if (gradeNeeded) applyColorGrade(img, activeClip);
        ctx.putImageData(img, 0, 0);
        if (strokes.length) {
          // Removed pixels reveal the scene backdrop — the export lays the same
          // backdrop down before the clip, so holes render identically.
          if (exportSettings.greenScreen) {
            ctx.globalCompositeOperation = 'destination-over';
            ctx.fillStyle = '#00ff00';
            ctx.fillRect(0, 0, vw, vh);
            ctx.globalCompositeOperation = 'source-over';
          } else {
            compositeBackdropUnder(ctx, video, vw, vh, vw, vh, exportSettings.background ?? 'blur', exportSettings.backgroundColor);
          }
        }
        lastDrawn = video.currentTime;
      } catch {
        /* cross-origin taint — leave the raw frame (matches export fallback) */
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gradeNeeded, brushNeeded, paintOn, brushDraft, playing, activeClip?.id, brushSig, clipFilterStr, previewLookStr, gradeSignature, exportSettings.background, exportSettings.backgroundColor, exportSettings.greenScreen]);

  // ── Interpolated clip preview (VN Optical Flow) ───────────────────────────
  // The <video> keeps playing underneath (it drives the clock and the audio),
  // and this canvas covers it with the synthesised frame for the current
  // instant — the same frames the exporter draws.
  const interpReady = Boolean(activeClip && interpolationIsCurrent(activeClip));
  useEffect(() => {
    if (!interpReady) return;
    let raf = 0;
    let busy = false;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      if (busy) return;
      const video = videoRef.current;
      const canvas = interpCanvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (!vw || !vh) return;
      if (canvas.width !== vw || canvas.height !== vh) {
        canvas.width = vw;
        canvas.height = vh;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const clipNow = clipAtTime(project.clips, tRef.current).clip;
      const interp = clipNow && interpolationIsCurrent(clipNow) ? getInterpolatedClip(clipNow.id) : null;
      if (!clipNow || !interp) return;
      const offset = tRef.current - clipNow.timelineStart;
      const index = frameIndexAt(interp, offset);
      busy = true;
      void frameBitmap(interp, index)
        .then((bitmap) => {
          ctx.drawImage(bitmap, 0, 0, vw, vh);
        })
        .catch(() => {
          /* fall back to the live video frame underneath */
        })
        .finally(() => {
          busy = false;
        });
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interpReady, activeClip?.id, playing]);

  // ── Overlays (stickers/GIFs/shapes): preview canvas + drag handling ───────
  const hasOverlays = project.overlays.length > 0 || (project.pip ?? []).length > 0 || Boolean(project.textTemplate);
  useEffect(() => {
    if (!hasOverlays) return;
    let raf = 0;
    let busy = false;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      if (busy) return;
      const canvas = overlayCanvasRef.current;
      const stage = stageRef.current;
      if (!canvas || !stage) return;
      // The canvas spans the *output frame* (aspect box), not the whole pane.
      const w = frameBox.w;
      const h = frameBox.h;
      if (!w || !h) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      busy = true;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);
      // Pointer + click ring over the video, under PiP/overlays — same order as
      // the exporter, so the preview and the file agree.
      const tt = tRef.current;
      if (hasCursor(project.cursorTrack) && clipAtTime(project.clips, tt).clip) {
        drawCursor(ctx, project.cursorTrack, tt, w, h);
      }
      // PiP clips first (below stickers, above the video) — same order as export
      for (const pip of project.pip ?? []) {
        if (tt < pip.start || tt > pip.end) continue;
        // Still-image layer: decode once, draw every frame.
        if (pip.media === 'image') {
          let img = pipImagePreviewRef.current.get(pip.id);
          if (!img) {
            img = new Image();
            img.src = pip.url;
            pipImagePreviewRef.current.set(pip.id, img);
          }
          if (img.complete && img.naturalWidth > 0) {
            drawPipSampled(ctx, img, img.naturalWidth, img.naturalHeight, pip, tt, w, h, { selectedId: selectedPipId, highlight: true });
          }
          continue;
        }
        const cache = pipPreviewCacheRef.current;
        let v = cache.get(pip.id);
        if (!v) {
          v = document.createElement('video');
          v.src = pip.url;
          v.muted = true;
          v.playsInline = true;
          v.loop = true;
          v.preload = 'auto';
          cache.set(pip.id, v);
        }
        if (playing) {
          if (v.paused) {
            const srcT = Math.max(0, tt - pip.start);
            if (Math.abs(v.currentTime - srcT) > 0.35) v.currentTime = srcT;
            void v.play().catch(() => {});
          }
        } else {
          const srcT = Math.min(Math.max(0, tt - pip.start), Math.max(0, (v.duration || pip.end - pip.start || 1) - 0.05));
          if (Math.abs(v.currentTime - srcT) > 0.08) v.currentTime = srcT;
        }
        if (v.readyState >= 2) {
          drawPipSampled(ctx, v, v.videoWidth || 1280, v.videoHeight || 720, pip, tt, w, h, { selectedId: selectedPipId, highlight: true });
        }
      }
      if (project.textTemplate) {
        drawTextTemplate(ctx, project.textTemplate, { width: w, height: h, time: tt });
      }
      void drawOverlays(ctx, project.overlays, tt, w, h, { selectedId: selectedOverlayId, highlight: true }).finally(() => {
        ctx.restore();
        busy = false;
      });
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasOverlays, project.overlays, project.pip, project.textTemplate, selectedOverlayId, selectedPipId, playing, frameBox, t]);

  useEffect(() => {
    for (const pip of project.pip ?? []) {
      const v = pipPreviewCacheRef.current.get(pip.id);
      if (!v) continue;
      if (playing) {
        const srcT = Math.max(0, tRef.current - pip.start);
        if (Math.abs(v.currentTime - srcT) > 0.3) v.currentTime = srcT;
        void v.play().catch(() => {});
      } else {
        v.pause();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  // ── Batch 13 state: masks, stabilisation, templates, audio fx, beats ──────
  const [stabBusy, setStabBusy] = useState(false);
  const [flowBusy, setFlowBusy] = useState(false);
  const [flowProgress, setFlowProgress] = useState(0);
  const [flowTarget, setFlowTarget] = useState<number>(60);
  const [reframeBusy, setReframeBusy] = useState(false);
  const [fxBusy, setFxBusy] = useState(false);
  const [beatBusy, setBeatBusy] = useState(false);
  const [beats, setBeats] = useState<BeatPoint[]>([]);
  const [beatSensitivity, setBeatSensitivity] = useState(0.5);
  const [styleCategory, setStyleCategory] = useState<string>('All');
  const [laneDrag, setLaneDrag] = useState<{ itemId: string } | null>(null);
  const trackFileRef = useRef<HTMLInputElement | null>(null);
  const [trackImportLane, setTrackImportLane] = useState<string | null>(null);
  const [beatEvery, setBeatEvery] = useState(2);
  const [templateId, setTemplateId] = useState<string>(TEMPLATE_LIBRARY[0]?.id ?? 'bold-hook');

  const applyMask = (shape: MaskShape) => {
    if (!selectedClipId) return;
    mutateProject((p) =>
      setClipMask(p, selectedClipId, shape === 'none' ? null : { shape, feather: 0.06, scale: 0.82, x: 0.5, y: 0.5 }),
    );
  };

  const patchMask = (patch: Partial<ClipMask>) => {
    if (!selectedClipId) return;
    const current = project.clips.find((c) => c.id === selectedClipId)?.mask;
    if (!current) return;
    mutateProject((p) => setClipMask(p, selectedClipId, { ...current, ...patch }), false);
  };

  const runStabilize = async () => {
    const clip = project.clips.find((c) => c.id === selectedClipId);
    const video = videoRef.current;
    if (!clip || !video) { toast('warn', 'Select a clip first'); return; }
    setStabBusy(true);
    try {
      const knots = await analyzeMotion(video, clip.sourceStart, clip.sourceEnd);
      if (!knots.length) { toast('warn', 'Not enough motion detail to stabilise this clip'); return; }
      setMotionKnots(clip.id, knots);
      mutateProject((p) => setClipStabilization(p, clip.id, { strength: 1 }));
      toast('success', `Stabilised ${knots.length} motion knots — preview and export now match`);
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Stabilisation failed');
    } finally {
      setStabBusy(false);
    }
  };

  // ── Frame interpolation (VN Optical Flow) ─────────────────────────────────
  const runFrameInterp = async () => {
    const clip = project.clips.find((c) => c.id === selectedClipId);
    const video = videoRef.current;
    if (!clip || !video) { toast('warn', 'Select a clip first'); return; }
    const requested = flowTarget;
    setFlowBusy(true);
    setFlowProgress(0);
    try {
      // Ask the browser what rate this clip really is; do not assume 30.
      const detected = await detectSourceFps(video);
      const sourceFps = detected ?? 30;
      const result = await interpolateClip({
        clipId: clip.id,
        video,
        sourceStart: clip.sourceStart,
        sourceEnd: clip.sourceEnd,
        sourceFps,
        targetFps: requested,
        onProgress: (p) => setFlowProgress(p),
      });
      mutateProject((pr) => setClipFlow(pr, clip.id, { targetFps: result.targetFps, sourceFps: result.sourceFps }));
      toast('success', `Interpolated to ${result.targetFps} fps — ${result.frames.length} frames ready for preview and export`);
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Frame interpolation failed');
    } finally {
      setFlowBusy(false);
    }
  };

  const clearFrameInterp = () => {
    if (!selectedClipId) return;
    clearInterpolatedClip(selectedClipId);
    clearFrameCache(selectedClipId);
    mutateProject((pr) => setClipFlow(pr, selectedClipId, null));
  };

  const clearStabilize = () => {
    if (!selectedClipId) return;
    clearMotionKnots(selectedClipId);
    mutateProject((p) => setClipStabilization(p, selectedClipId, null));
  };

  const runAutoReframe = async () => {
    const video = videoRef.current;
    if (!video || !project.clips.length) { toast('warn', 'Nothing to analyse yet'); return; }
    setReframeBusy(true);
    try {
      const res = await analyzeReframe(video, project.clips);
      mutateProject((p) => setReframeFocusMap(p, res.perClip));
      toast(res.usedMask ? 'success' : 'warn', res.usedMask
        ? 'Reframe track built — the crop now follows your subject'
        : 'Segmenter unavailable — framing centred on each clip instead');
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Auto reframe failed');
    } finally {
      setReframeBusy(false);
    }
  };

  const nudgeFocus = (delta: number) => {
    if (!activeClip) return;
    const cur = activeClip.reframeFocus ?? 0.5;
    mutateProject((p) => setReframeFocus(p, activeClip.id, cur + delta), false);
  };

  const prepareAudioFx = async () => {
    if (!videoRef.current) { toast('warn', 'Load a recording first'); return; }
    setFxBusy(true);
    try {
      const ctx = getSharedAudioContext();
      const res = await fetch(project.sourceUrl ?? '');
      const arr = await res.arrayBuffer();
      const buf = await ctx.decodeAudioData(arr);
      const channels = Math.min(2, buf.numberOfChannels);
      const interleaved = new Float32Array(buf.length * channels);
      for (let ch = 0; ch < channels; ch++) {
        const data = buf.getChannelData(ch);
        for (let i = 0; i < buf.length; i++) interleaved[i * channels + ch] = data[i];
      }
      const { pcm } = processClipAudio(interleaved, project.audioEffects, buf.sampleRate, channels);
      const out = ctx.createBuffer(channels, Math.floor(pcm.length / channels), buf.sampleRate);
      for (let ch = 0; ch < channels; ch++) {
        const target = out.getChannelData(ch);
        for (let i = 0, p = ch; i < target.length; i++, p += channels) target[i] = pcm[p] ?? 0;
      }
      setAudioProcessing('program', out, audioEffectsKey(project.audioEffects));
      toast('success', 'Processed audio prepared — preview playback and export use it');
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not process the audio');
    } finally {
      setFxBusy(false);
    }
  };

  const runBeatDetect = async () => {
    setBeatBusy(true);
    try {
      const ctx = getSharedAudioContext();
      const res = await fetch(project.sourceUrl ?? '');
      const buf = await ctx.decodeAudioData(await res.arrayBuffer());
      const mono = buf.getChannelData(0);
      const found = detectBeats(mono, buf.sampleRate, { sensitivity: beatSensitivity });
      setBeats(found);
      toast(found.length ? 'success' : 'warn', found.length ? `${found.length} beats found` : 'No clear beat found — try more sensitivity');
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Beat detection failed');
    } finally {
      setBeatBusy(false);
    }
  };

  const applyBeatCut = () => {
    if (!beats.length) { toast('warn', 'Detect beats first'); return; }
    const res = autoCutToBeats(project, beats, { ...DEFAULT_BEAT_CUT, everyBeats: beatEvery });
    if (!res.cuts) { toast('warn', 'No new cut points — try a tighter beat interval'); return; }
    mutateProject(() => res.project);
    toast('success', `Cut to the beat — ${res.cuts} new cuts${res.bpm ? ` · ~${Math.round(res.bpm)} BPM` : ''}`);
  };

  const addTemplate = () => {
    const duration = project.duration || 5;
    const tpl = createTemplate(templateId, duration);
    if (!tpl) return;
    // Anchor the template at the playhead, keeping relative slot offsets.
    const shift = Math.max(0, Math.min(Math.max(0.1, duration - 0.5), tRef.current));
    mutateProject((p) =>
      setTextTemplate(p, {
        ...tpl,
        slots: tpl.slots.map((s) => ({ ...s, start: s.start + shift, end: Math.min(duration, s.end + shift) })),
      }),
    );
    toast('success', `Added “${tpl.name}” at the playhead`);
  };

  const patchSlotText = (slotId: string, text: string) => {
    mutateProject((p) => updateTemplateSlot(p, slotId, { text }), false);
  };

  const stageFraction = (e: React.PointerEvent) => {
    const rect = stageRef.current!.getBoundingClientRect();
    return {
      fx: (e.clientX - rect.left) / rect.width,
      fy: (e.clientY - rect.top) / rect.height,
      w: rect.width,
      h: rect.height,
    };
  };

  const hitOverlay = (fx: number, fy: number, w: number, h: number) => {
    const base = Math.min(w, h);
    for (let i = project.overlays.length - 1; i >= 0; i--) {
      const o = project.overlays[i];
      const t = tRef.current;
      const size = Math.max(12, sampleKeyframes(o.keyframes, 'scale', t, o.scale) * 0.3 * base);
      const half = size / 2 + 8;
      const halfH = (o.kind === 'gif' ? size * 0.85 : size) / 2 + 8;
      const cx = sampleKeyframes(o.keyframes, 'x', t, o.x) * w;
      const cy = sampleKeyframes(o.keyframes, 'y', t, o.y) * h;
      if (Math.abs(fx * w - cx) <= half && Math.abs(fy * h - cy) <= halfH) return o;
    }
    return null;
  };

  const hitPip = (fx: number, fy: number, w: number, h: number) => {
    const t = tRef.current;
    for (let i = (project.pip ?? []).length - 1; i >= 0; i--) {
      const p = project.pip[i];
      if (t < p.start || t > p.end) continue;
      const v = pipPreviewCacheRef.current.get(p.id);
      const aspect = v && v.videoWidth > 0 && v.videoHeight > 0 ? v.videoWidth / v.videoHeight : 16 / 9;
      const pipW = p.scale * w;
      const pipH = pipW / aspect;
      const cx = sampleKeyframes(p.keyframes, 'x', t, p.x) * w;
      const cy = sampleKeyframes(p.keyframes, 'y', t, p.y) * h;
      if (Math.abs(fx * w - cx) <= pipW / 2 + 6 && Math.abs(fy * h - cy) <= pipH / 2 + 6) return p;
    }
    return null;
  };

  const onOverlayPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { fx, fy, w, h } = stageFraction(e);
    const overlayHit = hitOverlay(fx, fy, w, h);
    if (overlayHit) {
      setSelectedOverlayId(overlayHit.id);
      setSelectedPipId(null);
      const t = tRef.current;
      overlayDragRef.current = {
        id: overlayHit.id,
        dx: sampleKeyframes(overlayHit.keyframes, 'x', t, overlayHit.x) - fx,
        dy: sampleKeyframes(overlayHit.keyframes, 'y', t, overlayHit.y) - fy,
      };
      (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
      e.stopPropagation();
      return;
    }
    const pipHit = hitPip(fx, fy, w, h);
    if (pipHit) {
      setSelectedPipId(pipHit.id);
      setSelectedOverlayId(null);
      const t = tRef.current;
      pipDragRef.current = {
        id: pipHit.id,
        dx: sampleKeyframes(pipHit.keyframes, 'x', t, pipHit.x) - fx,
        dy: sampleKeyframes(pipHit.keyframes, 'y', t, pipHit.y) - fy,
      };
      (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
      e.stopPropagation();
    }
  };

  // Keyframe-aware position write: if the property is keyed, drop a keyframe
  // at the playhead instead of moving the static value (CapCut behaviour).
  const writeKeyedPosition = (kind: 'overlay' | 'pip', id: string, nx: number, ny: number) => {
    mutateProject((p) => {
      const t = tRef.current;
      const item = kind === 'overlay' ? p.overlays.find((o) => o.id === id) : (p.pip ?? []).find((c) => c.id === id);
      if (!item) return p;
      const hasX = hasPropertyKeyframes(item.keyframes, 'x');
      const hasY = hasPropertyKeyframes(item.keyframes, 'y');
      let np = p;
      if (hasX) np = kind === 'overlay' ? addOverlayKeyframe(np, id, { property: 'x', at: t, value: nx }) : addPipKeyframe(np, id, { property: 'x', at: t, value: nx });
      else np = kind === 'overlay' ? updateOverlay(np, id, { x: nx }) : updatePipClip(np, id, { x: nx });
      if (hasY) np = kind === 'overlay' ? addOverlayKeyframe(np, id, { property: 'y', at: t, value: ny }) : addPipKeyframe(np, id, { property: 'y', at: t, value: ny });
      else np = kind === 'overlay' ? updateOverlay(np, id, { y: ny }) : updatePipClip(np, id, { y: ny });
      return np;
    }, false);
  };

  const onOverlayPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { fx, fy } = stageFraction(e);
    const drag = overlayDragRef.current;
    if (drag) {
      const nx = Math.min(1, Math.max(0, fx + drag.dx));
      const ny = Math.min(1, Math.max(0, fy + drag.dy));
      writeKeyedPosition('overlay', drag.id, nx, ny);
      return;
    }
    const pipDrag = pipDragRef.current;
    if (pipDrag) {
      const nx = Math.min(1, Math.max(0, fx + pipDrag.dx));
      const ny = Math.min(1, Math.max(0, fy + pipDrag.dy));
      writeKeyedPosition('pip', pipDrag.id, nx, ny);
    }
  };

  const onOverlayPointerUp = () => {
    overlayDragRef.current = null;
    pipDragRef.current = null;
  };

  // Import a .cube LUT: parse, register the table in the runtime cache, and
  // attach the id to the selected clip. Failures are shown inline, not toasted
  // away — a rejected file needs to stay readable.
  const handleLutFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-picking the same file
    if (!file || !selectedClipId) return;
    try {
      const text = await file.text();
      const { lut, error } = parseCubeLut(text, file.name);
      if (!lut) {
        setLutError(error ?? 'That file is not a readable .cube LUT.');
        return;
      }
      setLutError(null);
      const id = registerLut(lut);
      mutateProject((pr) => setClipLut(pr, selectedClipId, { id, name: lut.title || file.name, strength: 1 }));
      toast('success', `LUT applied: ${lut.title || file.name}`);
    } catch (err) {
      setLutError(err instanceof Error ? err.message : 'Could not read that file.');
    }
  };

  // Adding a layer selects it, so its inspector (blend, keyframes, colour) opens
  // straight away instead of the user having to hunt for it on the canvas.
  // Adding a layer selects it, so its inspector (blend, keyframes, colour) opens
  // straight away. The id is minted here and handed to addOverlay: reading it
  // back from the reducer's return value would race the render's stale project.
  const addStickerOverlay = (sticker: GiphySticker) => {
    const id = uid('ov');
    mutateProject((p) =>
      addOverlay(p, { id, kind: 'gif', url: sticker.url, start: tRef.current, end: tRef.current + 3, x: 0.5, y: 0.3, scale: 0.6, rotation: 0 }),
    );
    setSelectedOverlayId(id);
    setSelectedPipId(null);
    toast('success', 'Sticker added at the playhead');
  };

  // Gradient layer — starts full-frame so it reads as a wash, then the user can
  // turn it into a sized layer from the inspector.
  const addGradientOverlay = () => {
    const id = uid('ov');
    mutateProject((p) =>
      addOverlay(p, {
        id,
        kind: 'gradient',
        start: tRef.current,
        end: tRef.current + 4,
        x: 0.5,
        y: 0.5,
        scale: 2,
        rotation: 0,
        gradient: {
          angle: 90,
          shape: 'linear',
          color: '#f5c518',
          color2: '#000000',
          opacity: 0.55,
          opacity2: 0,
          fullFrame: true,
        },
      }),
    );
    setSelectedOverlayId(id);
    setSelectedPipId(null);
    toast('success', 'Gradient layer added');
  };

  const addShapeOverlay = (shape: (typeof SHAPES)[number]['id']) => {
    const id = uid('ov');
    mutateProject((p) =>
      addOverlay(p, { id, kind: 'shape', shape, color: SHAPE_DEFAULT_COLOR, start: tRef.current, end: tRef.current + 3, x: 0.5, y: 0.35, scale: 0.55, rotation: 0 }),
    );
    setSelectedOverlayId(id);
    setSelectedPipId(null);
    toast('success', 'Shape added at the playhead');
  };

  // Keyframe-aware scalar write for overlay/pip sliders (CapCut diamond rules)
  const writeKeyedValue = (kind: 'overlay' | 'pip', id: string, prop: 'x' | 'y' | 'scale' | 'rotation' | 'opacity', value: number) => {
    mutateProject((p) => {
      const item = kind === 'overlay' ? p.overlays.find((o) => o.id === id) : (p.pip ?? []).find((c) => c.id === id);
      if (!item) return p;
      const tNow = tRef.current;
      if (hasPropertyKeyframes(item.keyframes, prop)) {
        return kind === 'overlay' ? addOverlayKeyframe(p, id, { property: prop, at: tNow, value }) : addPipKeyframe(p, id, { property: prop, at: tNow, value });
      }
      return kind === 'overlay' ? updateOverlay(p, id, { [prop]: value }) : updatePipClip(p, id, { [prop]: value });
    }, false);
  };

  const togglePropertyKeyframe = (kind: 'overlay' | 'pip', id: string, prop: 'x' | 'y' | 'scale' | 'rotation' | 'opacity') => {
    mutateProject((p) => {
      const item = kind === 'overlay' ? p.overlays.find((o) => o.id === id) : (p.pip ?? []).find((c) => c.id === id);
      if (!item) return p;
      const tNow = tRef.current;
      if (hasPropertyKeyframes(item.keyframes, prop)) {
        return kind === 'overlay' ? clearOverlayPropertyKeyframes(p, id, prop) : clearPipPropertyKeyframes(p, id, prop);
      }
      const base = prop === 'opacity' ? item.opacity ?? 1 : prop === 'x' ? item.x : prop === 'y' ? item.y : prop === 'scale' ? item.scale : item.rotation ?? 0;
      const current = sampleKeyframes(item.keyframes, prop, tNow, base);
      return kind === 'overlay' ? addOverlayKeyframe(p, id, { property: prop, at: tNow, value: current }) : addPipKeyframe(p, id, { property: prop, at: tNow, value: current });
    });
  };

  // ── Multi-track lanes: import a clip straight onto a chosen lane ──────────
  // ── Import a clip (main track): a second file becomes a real timeline clip
  const clipInputRef = useRef<HTMLInputElement | null>(null);
  const importClipFile = (file: File) => {
    const url = URL.createObjectURL(file);
    const probeVid = document.createElement('video');
    probeVid.preload = 'metadata';
    probeVid.src = url;
    probeVid.onloadedmetadata = () => {
      const dur = Math.max(0.5, probeVid.duration || 5);
      const id = uid('clip');
      const start = projectDuration(project.clips);
      mutateProject((p) => {
        const clip: VideoClip = {
          id,
          name: file.name.replace(/\.[^.]+$/, '') || 'Clip',
          sourceUrl: url,
          sourceStart: 0,
          sourceEnd: dur,
          timelineStart: start,
        };
        const clips = [...p.clips, clip];
        return { ...p, clips, duration: projectDuration(clips) };
      });
      selectClip(id);
      toast('success', `Added ${file.name} as a clip at the end of the timeline`);
    };
    probeVid.onerror = () => {
      URL.revokeObjectURL(url);
      toast('error', 'Could not read that file');
    };
  };

  const importTrackFile = (file: File, trackId: string) => {
    const url = URL.createObjectURL(file);
    const image = file.type.startsWith('image/');
    const start = tRef.current;
    const push = (dur: number, isImage = false) => {
      mutateProject((pr) =>
        addTrackItem(pr, trackId, {
          name: file.name.replace(/\.[^.]+$/, ''),
          sourceUrl: url,
          start,
          end: Math.min(start + dur, start + 600),
          sourceStart: 0,
          speed: 1,
          volume: 1,
          gain: 1,
          offsetX: 0,
          offsetY: 0,
          opacity: 1,
          muted: false,
          isImage,
          kenBurns: isImage ? 0.18 : 0,
        }),
      );
      toast('success', `Added ${isImage ? 'photo' : 'clip'} to ${trackId} at the playhead`);
    };
    if (image) {
      // Photos get a 4s hold with a gentle Ken Burns drift.
      const img = new Image();
      img.onload = () => push(4, true);
      img.onerror = () => { URL.revokeObjectURL(url); toast('error', 'Could not read that image'); };
      img.src = url;
      return;
    }
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.src = url;
    probe.onloadedmetadata = () => push(Math.max(0.5, probe.duration || 5));
    probe.onerror = () => {
      URL.revokeObjectURL(url);
      toast('error', 'Could not read that file');
    };
  };

  // Image layer (logo / overlay art): same layer type as PiP, so it inherits
  // position, scale, rotation, opacity, keyframes and blend for free.
  const importImageFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast('error', 'That file is not a PNG, JPG or WebP image');
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const id = uid('pip');
      const span = Math.min(8, Math.max(3, project.duration ? project.duration - tRef.current : 5));
      mutateProject((pr) =>
        addPipClip(pr, {
          id,
          name: file.name.replace(/\.[^.]+$/, ''),
          url,
          media: 'image',
          start: tRef.current,
          end: tRef.current + span,
          x: 0.5,
          y: 0.5,
          scale: 0.4,
          opacity: 1,
        }),
      );
      setSelectedPipId(id);
      setSelectedOverlayId(null);
      toast('success', 'Image layer added — drag or scale it in the preview');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      toast('error', 'Could not read that image');
    };
    img.src = url;
  };

  const importPipFile = (file: File) => {
    const url = URL.createObjectURL(file);
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.src = url;
    probe.onloadedmetadata = () => {
      const dur = Math.min(Math.max(1, probe.duration || 6), 60);
      mutateProject((p) =>
        addPipClip(p, {
          name: file.name.replace(/\.[^.]+$/, ''),
          url,
          start: tRef.current,
          end: tRef.current + dur,
          x: 0.78,
          y: 0.25,
          scale: 0.32,
          opacity: 1,
        }),
      );
      toast('success', 'PiP added at the playhead — drag it in the preview');
    };
    probe.onerror = () => {
      URL.revokeObjectURL(url);
      toast('error', 'Could not read that video file');
    };
  };

  const runStickerSearch = async () => {
    const q = stickerQuery.trim();
    if (!q) return;
    setStickerBusy(true);
    setStickerError(null);
    try {
      setStickerResults(await searchGiphyStickers(q, 24));
    } catch (err) {
      setStickerResults([]);
      if (err instanceof GiphyError) {
        setStickerError(err.message);
      } else {
        setStickerError('Search failed — please try again.');
      }
    } finally {
      setStickerBusy(false);
    }
  };

  // ── Timeline pointer interactions ─────────────────────────────────────────
  const onClipPointerDown = (e: React.PointerEvent, clipId: string, mode: 'move' | 'trim-left' | 'trim-right') => {
    e.stopPropagation();
    if (v1Locked) { toast('warn', 'The Video track is locked — unlock it to move or trim clips'); return; }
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
    // Snap to edges: the dragged edge sticks to the playhead, the markers and
    // any other clip's edge when it comes within a few pixels.
    const edges = snapOn ? snapEdges() : [];
    const threshold = snapThreshold();
    if (drag.mode === 'move') {
      const clip = project.clips.find((c) => c.id === drag.clipId);
      const len = clip ? clipDuration(clip) : 0;
      const rawStart = Math.max(0, drag.origin + deltaSec);
      const snapped = snapOn ? snapStart(rawStart, len, edges, threshold) : null;
      if (snapped?.snapped) setSnapBadge(`Snapped to ${snapped.snapped.label}`);
      mutateProject((p) => moveClipByMode(p, drag.clipId, snapped ? snapped.start : rawStart));
      if (snapped?.snapped) setTimeout(() => setSnapBadge(null), 900);
    } else if (drag.mode === 'trim-left') {
      const clip = project.clips.find((c) => c.id === drag.clipId);
      const rawIn = clip ? clip.sourceStart + deltaSec * (clip.speed ?? 1) : drag.origin + deltaSec;
      let snappedSource = drag.origin + deltaSec;
      if (snapOn && clip) {
        const edgeAbs = clip.timelineStart + (rawIn - clip.sourceStart) / (clip.speed ?? 1);
        const st = snapTime(edgeAbs, edges, threshold);
        if (st.snapped) snappedSource = clip.sourceStart + (st.at - clip.timelineStart) * (clip.speed ?? 1);
      }
      trimClip(drag.clipId, 'start', snappedSource - drag.origin);
    } else {
      const clip = project.clips.find((c) => c.id === drag.clipId);
      let snappedSource = drag.origin + deltaSec;
      if (snapOn && clip) {
        const edgeAbs = clip.timelineStart + (snappedSource - clip.sourceStart) / (clip.speed ?? 1);
        const st = snapTime(edgeAbs, edges, threshold);
        if (st.snapped) snappedSource = clip.sourceStart + (st.at - clip.timelineStart) * (clip.speed ?? 1);
      }
      trimClip(drag.clipId, 'end', snappedSource - drag.origin);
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
  const overlaysList = project.overlays;

  return (
    <div className="editor-layout">
      {/* ── Preview ── */}
      <div className="editor-preview-pane" ref={stageRef}>
        {/* Output aspect box — the export renders exactly this rectangle. */}
        <div
          data-testid="aspect-box"
          data-motion-fx={motionCss}
          style={{
            position: 'absolute', left: frameBox.left, top: frameBox.top, width: frameBox.w, height: frameBox.h,
            overflow: 'hidden', background: '#000', transform: previewTransform, clipPath: wrapperClipPath,
            filter: previewFilter || undefined, opacity: transitionOpacity,
            transition: playing ? 'none' : 'transform 0.35s ease',
            borderRadius: exportSettings.cornerRadius > 0 ? Math.max(2, Math.min(frameBox.w, frameBox.h) * exportSettings.cornerRadius) : 0,
          }}
        >
          {/* VN Cutout backdrop — covers the original background behind the person */}
          {activeClip?.cutout && <div style={{ position: 'absolute', inset: 0, zIndex: 0, ...cutoutBackdropCss(activeClip.cutout) }} aria-hidden />}
          <div
            style={{
              position: 'absolute', inset: 0,
              // Eye on the Video track hides the program picture in preview too.
              opacity: v1Hidden ? 0 : 1,
              clipPath: maskClipPath(region?.mask, frameBox),
            }}
          >
            <div
              style={{
                position: 'absolute', inset: 0,
                transform: region && (region.stabZoom !== 1 || region.stabShift.x || region.stabShift.y)
                  ? `scale(${region.stabZoom}) translate(${region.stabShift.x / Math.max(1, frameBox.w) * 100}%, ${region.stabShift.y / Math.max(1, frameBox.h) * 100}%)`
                  : undefined,
              }}
            >
              {/* Base frame — laid out from the SAME crop window the exporter
                  uses (cover-fit), so preview and burn-in agree for every
                  aspect, crop, reframe focus and rotation. */}
              {region ? (
                <div style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', transform: region.rot ? `rotate(${region.rot}deg)` : undefined, transformOrigin: 'center' }}>
                  <video
                    ref={videoRef}
                    src={previewSrc}
                    playsInline
                    onEnded={() => setPlaying(false)}
                    onLoadedMetadata={() => setSrcSize({ w: videoRef.current?.videoWidth ?? 1280, h: videoRef.current?.videoHeight ?? 720 })}
                    data-testid="base-video"
                    style={{ position: 'absolute', left: region.videoLeft, top: region.videoTop, width: region.videoW, height: region.videoH, transform: `scale(${region.flipH ? -1 : 1}, ${region.flipV ? -1 : 1})`, transformOrigin: 'center', background: '#000', filter: previewLookStr ?? clipFilterStr }}
                  />
                  {(gradeNeeded || brushNeeded || paintOn) && <canvas ref={gradeCanvasRef} data-testid="grade-canvas" style={{ position: 'absolute', left: region.videoLeft, top: region.videoTop, width: region.videoW, height: region.videoH, transform: `scale(${region.flipH ? -1 : 1}, ${region.flipV ? -1 : 1})`, transformOrigin: 'center', background: '#000', zIndex: 2, pointerEvents: 'none' }} aria-hidden />}
                  {interpReady && <canvas ref={interpCanvasRef} data-testid="interp-canvas" style={{ position: 'absolute', left: region.videoLeft, top: region.videoTop, width: region.videoW, height: region.videoH, transform: `scale(${region.flipH ? -1 : 1}, ${region.flipV ? -1 : 1})`, transformOrigin: 'center', zIndex: 3, pointerEvents: 'none' }} aria-hidden />}
                </div>
              ) : (
                <video
                  ref={videoRef}
                  src={previewSrc}
                  playsInline
                  onEnded={() => setPlaying(false)}
                  onLoadedMetadata={() => setSrcSize({ w: videoRef.current?.videoWidth ?? 1280, h: videoRef.current?.videoHeight ?? 720 })}
                  data-testid="base-video"
                  style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000', filter: previewLookStr ?? clipFilterStr }}
                />
              )}
              {!region && interpReady && (
                <canvas
                  ref={interpCanvasRef}
                  data-testid="interp-canvas"
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', zIndex: 3, pointerEvents: 'none' }}
                  aria-hidden
                />
              )}
            </div>
          </div>
        {/* Smart brush paint surface — only while painting; strokes render as a
            gold band mapped back through the video layout (crop/rot/flip/stab). */}
        {paintOn && activeClip && brushLayout && (
          <div
            data-testid="brush-paint"
            style={{ position: 'absolute', inset: 0, zIndex: 8, cursor: 'crosshair', touchAction: 'none' }}
            onPointerDown={onPaintDown}
            onPointerMove={onPaintMove}
            onPointerUp={commitBrushStroke}
            onPointerCancel={() => setBrushDraft(null)}
          >
            <svg
              data-testid="brush-strokes"
              width="100%"
              height="100%"
              viewBox={`0 0 ${frameBox.w} ${frameBox.h}`}
              style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
              aria-hidden
            >
              {([...(activeClip.brush?.strokes ?? []), ...(brushDraft ? [brushDraft] : [])]).map((s, i) => {
                const pts = s.points.map((pt) => sourceToFrame(brushLayout, pt.x, pt.y));
                const w = Math.max(3, s.radius * brushLayout.videoH * 2 * brushLayout.stabZoom);
                if (pts.length === 1) {
                  return (
                    <circle
                      key={i}
                      cx={pts[0].x}
                      cy={pts[0].y}
                      r={w / 2}
                      fill="rgba(245,197,24,0.22)"
                      stroke="rgba(245,197,24,0.9)"
                      strokeWidth={1.5}
                    />
                  );
                }
                return (
                  <polyline
                    key={i}
                    points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
                    fill="none"
                    stroke="rgba(245,197,24,0.42)"
                    strokeWidth={w}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                );
              })}
            </svg>
          </div>
        )}
        </div>
        {/* Extra video lanes V2..V5 — composited above V1, below overlays */}
        {!splitActive && ensureTracksForPreview(project)
          .filter((tr) => tr.kind === 'video' && tr.id !== 'V1' && !tr.hidden && !tr.muted && tr.items.some((i) => t >= i.start && t <= i.end))
          .map((tr) => {
            const item = tr.items.find((i) => t >= i.start && t <= i.end)!;
            if (item.isImage) {
              return (
                <img
                  key={`${tr.id}-${item.id}`}
                  src={item.sourceUrl}
                  alt=""
                  style={{
                    position: 'absolute',
                    left: frameBox.left + item.offsetX * frameBox.w,
                    top: frameBox.top + item.offsetY * frameBox.h,
                    width: frameBox.w,
                    height: frameBox.h,
                    objectFit: 'cover',
                    opacity: item.opacity,
                    zIndex: 2.5,
                    pointerEvents: 'none',
                    transform: item.kenBurns ? `scale(${1 + item.kenBurns * Math.min(1, Math.max(0, (t - item.start) / Math.max(0.05, item.end - item.start)))})` : undefined,
                  }}
                  aria-hidden
                />
              );
            }
            return (
              <video
                key={`${tr.id}-${item.id}`}
                src={item.sourceUrl}
                muted
                playsInline
                style={{
                  position: 'absolute',
                  left: frameBox.left + item.offsetX * frameBox.w,
                  top: frameBox.top + item.offsetY * frameBox.h,
                  width: frameBox.w,
                  height: frameBox.h,
                  objectFit: 'cover',
                  opacity: item.opacity,
                  zIndex: 2.5,
                  pointerEvents: 'none',
                }}
                ref={(el) => {
                  if (!el) return;
                  const target = item.sourceStart + (t - item.start) * (item.speed ?? 1);
                  if (Math.abs(el.currentTime - target) > 0.15) el.currentTime = Math.max(0, target);
                }}
                aria-hidden
              />
            );
          })}
        {/* Audio lanes A1..A5 — mixed in the browser during preview */}
        {ensureTracksForPreview(project)
          .filter((tr) => tr.kind === 'audio' && !tr.muted)
          .flatMap((tr) =>
            tr.items
              .filter((i) => !i.muted && t >= i.start && t <= i.end)
              .map((i) => (
                <audio
                  key={`${tr.id}-${i.id}`}
                  src={i.sourceUrl}
                  style={{ display: 'none' }}
                  ref={(el) => {
                    if (!el) return;
                    el.volume = Math.min(1, Math.max(0, (i.volume ?? 1) * (i.gain ?? 1)));
                    el.playbackRate = Math.min(16, Math.max(0.1, i.speed ?? 1));
                    const target = i.sourceStart + (t - i.start) * (i.speed ?? 1);
                    if (Math.abs(el.currentTime - target) > 0.25) el.currentTime = Math.max(0, target);
                  }}
                />
              )),
          )}
        {/* Mosaic / privacy patches — same geometry as the export pass */}
        {activeClip && liveMosaic.map((m) => (
          <MosaicPatch
            key={m.id}
            region={m}
            sourceUrl={activeClip.sourceUrl}
            mainVideo={videoRef}
            frameBox={mosaicFrameBox}
            frame={mosaicFrameLayout}
          />
        ))}
        {activeClip?.cutout && <CutoutPreview cut={activeClip.cutout} mainVideo={videoRef} frameBox={mosaicFrameBox} />}
        <SplitPreview project={project} mainVideo={videoRef} frameBox={frameBox} />
        {adjustmentWashes.map((w) => (
          <div key={w.id} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 2.7, background: w.background }} />
        ))}
        {(hasOverlays || project.textTemplate) && (
          <canvas
            ref={overlayCanvasRef}
            onPointerDown={onOverlayPointerDown}
            onPointerMove={onOverlayPointerMove}
            onPointerUp={onOverlayPointerUp}
            onPointerCancel={onOverlayPointerUp}
            style={{ position: 'absolute', left: frameBox.left, top: frameBox.top, width: frameBox.w, height: frameBox.h, zIndex: captionsOverLayers ? 3 : 5, touchAction: 'none', cursor: selectedOverlayId ? 'move' : 'default', pointerEvents: paintOn ? 'none' : undefined }}
            aria-label="Timed overlays — drag to reposition"
          />
        )}
        {/* Live captions — same renderer as the Captions page and the export */}    
        <div
          style={{ position: 'absolute', left: frameBox.left, top: frameBox.top, width: frameBox.w, height: frameBox.h, zIndex: captionsOverLayers ? 4 : 6, pointerEvents: 'none', overflow: 'hidden' }}
          aria-label="Caption preview"
        >
          <CaptionStack
            captions={project.captions}
            t={t}
            fontFamily={settings.fontFamily}
            timing={settings.captionTiming}
            fontScale={settings.captionFontScale * (frameBox.h / Math.max(240, stageSize.h))}
            sizeVw={(frameBox.w / Math.max(320, window.innerWidth || 1280)) * 2.6 * settings.captionFontScale}
            anchor={project.captionSettings?.y}
          />
        </div>
        {overlayStyle && <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', ...overlayStyle }} />}
        {fadeBlackAlpha > 0 && (
          <div
            data-testid="fade-to-black"
            aria-hidden
            style={{ position: 'absolute', inset: 0, background: '#000', opacity: fadeBlackAlpha, pointerEvents: 'none', zIndex: 7 }}
          />
        )}
        {primaryCaptionCount === 0 && (
          <button
            className="lane-empty"
            style={{ position: 'absolute', left: '50%', bottom: 76, transform: 'translateX(-50%)', zIndex: 5, pointerEvents: paintOn ? 'none' : 'auto' }}
            onClick={() => setStep('captions')}
          >
            No captions yet — generate them to see them here
          </button>
        )}
        <div style={{ position: 'absolute', top: 12, left: 12, display: 'flex', gap: 6 }}>
          <span className="rec-badge" style={{ position: 'static', borderColor: 'var(--border-strong)', color: 'var(--text)' }}>
            {fmtTime(t)} / {fmtTime(duration)}
          </span>
          {zoom.scale > 1.02 && (
            <span className="rec-badge" style={{ position: 'static', borderColor: 'var(--gold-border)', color: 'var(--gold)' }}>
              <ZoomIn size={12} /> {zoom.scale.toFixed(2)}×
            </span>
          )}
          {activeClip?.reverse && (
            <span className="rec-badge" style={{ position: 'static', borderColor: '#4aa3ff', color: '#7cc4ff' }}>
              <Rewind size={12} /> REVERSED
            </span>
          )}
          {activeClip?.freezeAt != null && (
            <span className="rec-badge" style={{ position: 'static', borderColor: '#b481ff', color: '#d3a6ff' }}>
              <Snowflake size={12} /> STILL
            </span>
          )}
          {(activeClip?.rotation ?? 0) !== 0 && (
            <span className="rec-badge" style={{ position: 'static', borderColor: '#4ade80', color: '#86efac' }}>
              <RotateCw size={12} /> {activeClip!.rotation}°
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

        {/* Speed — normal rate (pitch preserved) + ramp curves */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Gauge size={12} /> Speed <span style={{ color: 'var(--text-faint)' }}>· selected clip{selectedClip ? ` — ${(selectedClip.speed ?? 1).toFixed(2)}×` : ''}</span></div>
          <div className="effect-grid" style={{ gridTemplateColumns: 'repeat(7, 1fr)' }}>
            {SPEED_PRESETS.map((rate) => (
              <button
                key={rate}
                className={`effect-btn${selectedClip && (selectedClip.speed ?? 1) === rate ? ' active' : ''}`}
                disabled={!selectedClip}
                onClick={() => selectedClipId && mutateProject((p) => setClipSpeed(p, selectedClipId, rate))}
                title={`Play the clip at ${rate}×`}
              >
                {rate}×
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}>
            <input
              type="range" min={0.1} max={16} step={0.05}
              value={selectedClip?.speed ?? 1}
              disabled={!selectedClip}
              onChange={(e) => selectedClipId && mutateProject((p) => setClipSpeed(p, selectedClipId, Number(e.target.value)))}
              aria-label="Clip speed"
              style={{ flex: 1 }}
            />
            <span style={{ fontSize: 11, fontVariantNumeric: 'tabular-nums', minWidth: 42, textAlign: 'right' }}>{(selectedClip?.speed ?? 1).toFixed(2)}×</span>
          </div>
          <div className="faint" style={{ fontSize: 10, margin: '8px 0 4px', display: 'flex', alignItems: 'center', gap: 4 }}><Zap size={10} /> Ramp curves <span style={{ opacity: 0.7 }}>· frame-stepped, audio muted</span></div>
          <div className="effect-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
            {SPEED_CURVES.map((curve) => (
              <button
                key={curve.id}
                className={`effect-btn${selectedClip && (selectedClip.speedCurve ?? 'none') === curve.id ? ' active' : ''}`}
                disabled={!selectedClip}
                onClick={() => selectedClipId && mutateProject((p) => setClipSpeedCurve(p, selectedClipId, curve.id))}
                title={curve.id === 'none' ? 'Linear timing' : `Ramp: ${curve.label.toLowerCase()} timing curve`}
              >
                {curve.label}
              </button>
            ))}
          </div>
          <p className="faint" style={{ fontSize: 9.5, marginTop: 6, lineHeight: 1.45 }}>Normal speed preserves pitch where the browser supports <code>preservesPitch</code> (Chrome, Edge, Safari, Firefox). Curves warp timing within the clip — video is stepped frame-by-frame in preview and export, so curves are muted.</p>
        </div>

        {/* Clip tools — CapCut-style per-clip operations */}
        <div>
          <div className="h2" style={{ marginBottom: 8 }}>Clip tools <span style={{ color: 'var(--text-faint)' }}>· selected clip</span></div>
          <div className="effect-grid" style={{ gridTemplateColumns: 'repeat(6, 1fr)' }}>
            <button
              className={`effect-btn${selectedClip?.reverse ? ' active' : ''}`}
              onClick={handleReverse}
              disabled={!selectedClip}
              title="Reverse the trimmed clip (video only — audio is muted)"
            >
              <Rewind size={15} />
              Reverse
            </button>
            <button className="effect-btn" onClick={handleInsertFreeze} disabled={!selectedClip} title="Hold this frame for 2s at the playhead">
              <Snowflake size={15} />
              Freeze
            </button>
            <button className="effect-btn" onClick={handleRotate} disabled={!selectedClip} title="Rotate 90° clockwise (cycles 0/90/180/270)">
              <RotateCw size={15} />
              Rotate
            </button>
            <button
              className={`effect-btn${selectedClip?.flipH ? ' active' : ''}`}
              onClick={() => handleFlip('h')}
              disabled={!selectedClip}
              title="Mirror horizontally"
            >
              <FlipHorizontal2 size={15} />
              Flip H
            </button>
            <button
              className={`effect-btn${selectedClip?.flipV ? ' active' : ''}`}
              onClick={() => handleFlip('v')}
              disabled={!selectedClip}
              title="Mirror vertically"
            >
              <FlipVertical2 size={15} />
              Flip V
            </button>
            <button
              className={`effect-btn${selectedClip?.crop ? ' active' : ''}`}
              onClick={handleCropReset}
              disabled={!selectedClip}
              title={selectedClip?.crop ? 'Reset crop to full frame' : 'Crop is full frame — drag the sliders below to crop'}
            >
              <Crop size={15} />
              Crop
            </button>
          </div>

          {selectedClip && (
            <div style={{ marginTop: 8, display: 'grid', gridTemplateColumns: 'auto 1fr auto', gap: '4px 8px', alignItems: 'center', fontSize: 10.5 }}>
              <span className="dim" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <button
                  className="icon-toggle"
                  data-testid="clip-mute"
                  style={{ width: 18, height: 18, color: selectedClip.muted ? 'var(--gold)' : undefined }}
                  aria-label={selectedClip.muted ? 'Unmute the selected clip' : 'Mute the selected clip'}
                  title={selectedClip.muted ? 'Unmute this clip (M)' : 'Mute this clip (M)'}
                  onClick={() => mutateProject((p) => ({ ...p, clips: p.clips.map((c) => (c.id === selectedClip.id ? { ...c, muted: !c.muted } : c)) }))}
                >
                  {selectedClip.muted ? <VolumeX size={11} /> : <Volume2 size={11} />}
                </button>
                Level
              </span>
              <input
                type="range" min={0} max={2} step={0.01}
                data-testid="clip-volume"
                aria-label="Clip level"
                value={selectedClip.volume ?? 1}
                onChange={(e) => {
                  const id = selectedClip.id;
                  const v = Number(e.target.value);
                  mutateProject((p) => ({ ...p, clips: p.clips.map((c) => (c.id === id ? { ...c, volume: v } : c)) }), false);
                }}
                style={{ width: '100%' }}
              />
              <span style={{ fontVariantNumeric: 'tabular-nums', minWidth: 34, textAlign: 'right' }}>{Math.round((selectedClip.volume ?? 1) * 100)}%</span>
            </div>
          )}

          {selectedClip && (
            <div style={{ marginTop: 8, display: 'grid', gridTemplateColumns: 'auto 1fr auto', gap: '4px 8px', alignItems: 'center', fontSize: 10.5 }}>
              {([
                { key: 'x' as const, label: 'Crop X', max: 0.95 },
                { key: 'y' as const, label: 'Crop Y', max: 0.95 },
                { key: 'width' as const, label: 'Width', max: 1 },
                { key: 'height' as const, label: 'Height', max: 1 },
              ]).map(({ key, label, max }) => {
                const cur = selectedClip.crop ?? { x: 0, y: 0, width: 1, height: 1 };
                const min = key === 'width' || key === 'height' ? 0.05 : 0;
                return (
                  <div key={key} style={{ display: 'contents' }}>
                    <span className="dim">{label}</span>
                    <input
                      type="range" min={min} max={max} step={0.01}
                      value={cur[key]}
                      onChange={handleCropChange(key)}
                      aria-label={label}
                      style={{ width: '100%' }}
                    />
                    <span style={{ fontVariantNumeric: 'tabular-nums', minWidth: 34, textAlign: 'right' }}>{Math.round(cur[key] * 100)}%</span>
                  </div>
                );
              })}
            </div>
          )}

          <div style={{ display: 'flex', gap: 6, marginTop: 8, alignItems: 'center' }}>
            <input
              value={tcValue}
              onChange={(e) => setTcValue(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleTimecode('split'); }}
              placeholder="mm:ss or seconds…"
              aria-label="Timecode"
              style={{ width: 118, background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '7px 9px', fontSize: 11.5, color: 'inherit', fontVariantNumeric: 'tabular-nums' }}
            />
            <button className="btn btn-sm btn-ghost" onClick={() => handleTimecode('go')} title="Move the playhead here">Go</button>
            <button className="btn btn-sm" onClick={() => handleTimecode('split')} title="Split the clip at this exact time (Enter)"><Scissors size={12} /> Split at time</button>
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
            <button className="btn btn-sm btn-ghost" style={{ flex: 1 }} onClick={() => handleDeleteSide('before')} disabled={!selectedClip} title="Ripple-delete the selected clip's content before the playhead">
              <ArrowLeftToLine size={12} /> Del before
            </button>
            <button className="btn btn-sm btn-ghost" style={{ flex: 1 }} onClick={() => handleDeleteSide('after')} disabled={!selectedClip} title="Ripple-delete the selected clip's content after the playhead">
              Del after <ArrowRightToLine size={12} />
            </button>
          </div>
        </div>

        {/* Local media backend: offline voice generation and video upscaling */}
        <div>
          <BackendPanel
            sourceUrl={activeClip?.sourceUrl ?? null}
            onAudioReady={(blob) => void addVoiceoverFromBlob(blob)}
          />
        </div>

        <div>
          <MainTrackPanel />
        </div>

        {/* Filters — CapCut-style looks with intensity */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Palette size={12} /> Filters <span style={{ color: 'var(--text-faint)' }}>· selected clip</span></div>
          <LookTiles
            presets={FILTER_PRESETS}
            getSource={() => videoRef.current}
            hasSource={Boolean(activeClip)}
            activeId={selectedClip?.filterId ?? 'none'}
            onPick={(id) => selectedClipId && mutateProject((p) => setClipFilter(p, selectedClipId, id))}
            onHover={(id) => setHoverLook(id)}
          />
          {hoverLook && (
            <p className="faint" style={{ fontSize: 9, marginTop: 4 }}>
              Previewing <strong>{FILTER_PRESETS.find((f) => f.id === hoverLook)?.label ?? hoverLook}</strong> — click a tile to apply it.
            </p>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}>
            <span className="dim" style={{ fontSize: 10.5 }}>Intensity</span>
            <input
              type="range" min={0} max={1} step={0.01}
              value={selectedClip?.filterIntensity ?? 0.8}
              disabled={!selectedClip || !selectedClip.filterId || selectedClip.filterId === 'none'}
              onChange={(e) => selectedClipId && mutateProject((p) => setClipFilterIntensity(p, selectedClipId, Number(e.target.value)))}
              aria-label="Filter intensity"
              style={{ flex: 1 }}
            />
            <span style={{ fontSize: 11, fontVariantNumeric: 'tabular-nums', minWidth: 34, textAlign: 'right' }}>{Math.round((selectedClip?.filterIntensity ?? 0.8) * 100)}%</span>
          </div>
        </div>

        {/* Adjust — basic correction (brightness / contrast / saturation / white balance) */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Sun size={12} /> Adjust <span style={{ color: 'var(--text-faint)' }}>· basic correction</span></div>
          {([
            { key: 'brightness' as const, label: 'Brightness', min: 0.5, max: 1.5, def: 1, fmt: (v: number) => v.toFixed(2) },
            { key: 'contrast' as const, label: 'Contrast', min: 0.5, max: 1.5, def: 1, fmt: (v: number) => v.toFixed(2) },
            { key: 'saturation' as const, label: 'Saturation', min: 0, max: 2, def: 1, fmt: (v: number) => v.toFixed(2) },
            { key: 'temperature' as const, label: 'Temperature', min: -1, max: 1, def: 0, fmt: (v: number) => (v > 0 ? '+' : '') + v.toFixed(2) },
            { key: 'tint' as const, label: 'Tint', min: -1, max: 1, def: 0, fmt: (v: number) => (v > 0 ? '+' : '') + v.toFixed(2) },
          ]).map(({ key, label, min, max, def, fmt }) => {
            const value = selectedClip?.adjust?.[key] ?? ADJUST_DEFAULTS[key];
            return (
              <div key={key} style={{ display: 'grid', gridTemplateColumns: '76px 1fr 38px', gap: 8, alignItems: 'center', marginTop: 4 }}>
                <span className="dim" style={{ fontSize: 10.5 }}>{label}</span>
                <input
                  type="range" min={min} max={max} step={0.01}
                  value={value}
                  disabled={!selectedClip}
                  onChange={(e) => selectedClipId && mutateProject((p) => setClipAdjust(p, selectedClipId, { [key]: Number(e.target.value) }))}
                  aria-label={label}
                  onDoubleClick={() => selectedClipId && mutateProject((p) => setClipAdjust(p, selectedClipId, { [key]: def }))}
                />
                <span style={{ fontSize: 10, fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>{fmt(value)}</span>
              </div>
            );
          })}
          <button className="btn btn-sm btn-ghost btn-block" style={{ marginTop: 8 }} disabled={!selectedClip} onClick={() => selectedClipId && mutateProject((p) => resetClipColor(p, selectedClipId))}>
            Reset filters &amp; adjust
          </button>
          <p className="faint" style={{ fontSize: 9.5, marginTop: 6, lineHeight: 1.45 }}>Temperature/tint are directional approximations via CSS filters (warm = sepia, cool = hue shift). Double-click any slider to reset it. For per-colour control use the HSL and Curves panels below — both are baked per-pixel and render identically in preview and export.</p>
        </div>

        {/* HSL — colour-range grading (per-pixel; preview + export parity) */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Droplets size={12} /> HSL <span style={{ color: 'var(--text-faint)' }}>· colour ranges</span></div>
          <div style={{ display: 'flex', gap: 4, marginBottom: 6, flexWrap: 'wrap' }}>
            {HSL_CHANNELS.map((ch) => (
              <button
                key={ch.key}
                className="btn btn-sm"
                style={{
                  flex: '1 0 21%',
                  padding: '3px 0',
                  fontSize: 9.5,
                  fontWeight: 700,
                  background: hslChannel === ch.key ? 'var(--gold)' : 'transparent',
                  color: hslChannel === ch.key ? '#0d0d0d' : 'var(--text-dim)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 6,
                }}
                onClick={() => setHslChannel(ch.key)}
                aria-pressed={hslChannel === ch.key}
              >
                {ch.label}
              </button>
            ))}
          </div>
          {([
            { key: 'hue' as const, label: 'Hue', min: -100, max: 100 },
            { key: 'saturation' as const, label: 'Saturation', min: -100, max: 100 },
            { key: 'luminance' as const, label: 'Luminance', min: -100, max: 100 },
          ]).map(({ key, label, min, max }) => {
            const value = selectedClip?.hsl?.[hslChannel]?.[key] ?? 0;
            return (
              <div key={key} style={{ display: 'grid', gridTemplateColumns: '76px 1fr 38px', gap: 8, alignItems: 'center', marginTop: 4 }}>
                <span className="dim" style={{ fontSize: 10.5 }}>{label}</span>
                <input
                  type="range" min={min} max={max} step={1}
                  value={value}
                  disabled={!selectedClip}
                  onChange={(e) => selectedClipId && mutateProject((p) => setClipHslChannel(p, selectedClipId, hslChannel, { [key]: Number(e.target.value) }))}
                  aria-label={`${hslChannel} ${label}`}
                  onDoubleClick={() => selectedClipId && mutateProject((p) => setClipHslChannel(p, selectedClipId, hslChannel, { [key]: 0 }))}
                />
                <span style={{ fontSize: 10, fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>{value > 0 ? '+' : ''}{Math.round(value)}</span>
              </div>
            );
          })}
          <button className="btn btn-sm btn-ghost btn-block" style={{ marginTop: 8 }} disabled={!selectedClip || isHslNeutral(selectedClip?.hsl)} onClick={() => selectedClipId && mutateProject((p) => clearClipHsl(p, selectedClipId))}>
            Clear HSL
          </button>
          <p className="faint" style={{ fontSize: 9, marginTop: 6, lineHeight: 1.4 }}>Six 60° ranges with smooth overlap + master. Double-click a slider to reset it. Applied per-pixel; the backdrop/person passes reuse the graded frame in export.</p>
        </div>

        {/* 3D LUT — import a .cube look */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Palette size={12} /> LUT <span style={{ color: 'var(--text-faint)' }}>· .cube look</span></div>
          {selectedClip ? (
            <>
              <div style={{ display: 'flex', gap: 6 }}>
                <label className="btn btn-sm btn-ghost" style={{ flex: 1, textAlign: 'center', cursor: 'pointer' }}>
                  {selectedClip.lut ? 'Replace .cube…' : 'Import .cube…'}
                  <input
                    type="file"
                    accept=".cube,text/plain"
                    data-testid="lut-file-input"
                    style={{ display: 'none' }}
                    onChange={handleLutFile}
                  />
                </label>
                {selectedClip.lut && (
                  <button
                    className="btn btn-sm btn-ghost"
                    aria-label="Remove LUT"
                    onClick={() => mutateProject((pr) => setClipLut(pr, selectedClipId!, null))}
                  >
                    Remove
                  </button>
                )}
              </div>
              {lutError && (
                <p style={{ fontSize: 9, marginTop: 6, color: 'var(--danger, #ff6b6b)', lineHeight: 1.45 }} data-testid="lut-error">{lutError}</p>
              )}
              {selectedClip.lut && (
                <div style={{ marginTop: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="dim" style={{ fontSize: 9, width: 44 }}>Strength</span>
                    <input type="range" min={0} max={1} step={0.01}
                      value={selectedClip.lut.strength}
                      aria-label="LUT strength"
                      onChange={(e) => mutateProject((pr) => updateClipLut(pr, selectedClipId!, { strength: Number(e.target.value) }))}
                      style={{ flex: 1 }} />
                    <span className="dim" style={{ fontSize: 9, width: 30, textAlign: 'right' }}>{Math.round(selectedClip.lut.strength * 100)}%</span>
                  </div>
                  <p className="faint" style={{ fontSize: 9, marginTop: 4, wordBreak: 'break-all' }}>{selectedClip.lut.name} · {(getLut(selectedClip.lut.id)?.size ?? 0)}³</p>
                </div>
              )}
              {!selectedClip.lut && (
                <p className="faint" style={{ fontSize: 9, marginTop: 6, lineHeight: 1.45 }}>Adobe / Resolve 3D LUTs (.cube) grade this clip. The file stays in your browser — nothing is uploaded.</p>
              )}
            </>
          ) : (
            <p className="faint" style={{ fontSize: 10 }}>Select a clip to import a LUT.</p>
          )}
        </div>

        {/* Curves — master + per-channel tonal curves */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Spline size={12} /> Curves <span style={{ color: 'var(--text-faint)' }}>· tonal</span></div>
          {selectedClip && selectedClipId ? (
            <CurveEditor
              curves={selectedClip.curves ?? null}
              onChange={(channel, points) => mutateProject((p) => setClipCurves(p, selectedClipId, channel, points))}
              onReset={(channel) => mutateProject((p) => setClipCurves(p, selectedClipId, channel, identityCurve()))}
            />
          ) : (
            <p className="faint" style={{ fontSize: 10 }}>Select a clip to edit its curves.</p>
          )}
          <button className="btn btn-sm btn-ghost btn-block" style={{ marginTop: 8 }} disabled={!selectedClip || !selectedClip.curves} onClick={() => selectedClipId && mutateProject((p) => clearClipCurves(p, selectedClipId))}>
            Clear curves
          </button>
        </div>

        {/* Elements — stickers / GIFs (Giphy, your key) + offline shapes */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Puzzle size={12} /> Elements <span style={{ color: 'var(--text-faint)' }}>· stickers, GIFs, shapes</span></div>
          <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
            {([['stickers', 'Stickers & GIFs'], ['shapes', 'Shapes']] as const).map(([tab, label]) => (
              <button
                key={tab}
                className="btn btn-sm"
                style={{
                  flex: 1, padding: '4px 0', fontSize: 10.5, fontWeight: 700,
                  background: elementTab === tab ? 'var(--gold)' : 'transparent',
                  color: elementTab === tab ? '#0d0d0d' : 'var(--text-dim)',
                  border: '1px solid var(--border-strong)', borderRadius: 6,
                }}
                onClick={() => setElementTab(tab)}
                aria-pressed={elementTab === tab}
              >
                {label}
              </button>
            ))}
          </div>

          {elementTab === 'stickers' && (
            <div>
              {!giphyKeySaved ? (
                <div style={{ border: '1px solid var(--border-strong)', borderRadius: 10, padding: 10, background: 'var(--panel-2)' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 4 }}>Giphy API key (yours)</div>
                  <p className="faint" style={{ fontSize: 9.5, lineHeight: 1.45, marginBottom: 6 }}>
                    Stickers and GIFs come from Giphy. Create a free key at developers.giphy.com, paste it here — it stays in this browser (localStorage), never on our servers.
                  </p>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="password"
                      value={giphyKeyInput}
                      onChange={(e) => setGiphyKeyInput(e.target.value)}
                      placeholder="Paste Giphy key…"
                      aria-label="Giphy API key"
                      style={{ flex: 1, minWidth: 0, fontSize: 11, padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--panel)', color: 'var(--text)' }}
                    />
                    <button className="btn btn-sm btn-gold" onClick={() => { writeGiphyKey(giphyKeyInput); setGiphyKeySaved(Boolean(giphyKeyInput.trim())); toast('success', giphyKeyInput.trim() ? 'Giphy key saved' : 'Giphy key cleared'); }}>
                      Save
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                    <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
                      <Search size={12} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', opacity: 0.6 }} />
                      <input
                        value={stickerQuery}
                        onChange={(e) => setStickerQuery(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') void runStickerSearch(); }}
                        placeholder="Search stickers… (party, arrow, wow)"
                        aria-label="Search Giphy stickers"
                        style={{ width: '100%', fontSize: 11, padding: '7px 8px 7px 26px', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--panel)', color: 'var(--text)', boxSizing: 'border-box' }}
                      />
                    </div>
                    <button className="btn btn-sm btn-gold" disabled={stickerBusy} onClick={() => void runStickerSearch()}>
                      {stickerBusy ? <Loader2 size={13} className="spin" /> : 'Search'}
                    </button>
                  </div>
                  {stickerError && <p style={{ fontSize: 10, color: '#ff8a8a', margin: '4px 0 6px' }}>{stickerError}</p>}
                  {overlaysList.length > 0 && (
                    <div style={{ marginBottom: 6 }}>
                      <div className="faint" style={{ fontSize: 8.5, marginBottom: 3 }}>Body glow on a sticker</div>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {overlaysList.map((ov) => (
                          <div key={ov.id} style={{ display: 'flex', alignItems: 'center', gap: 2, border: '1px solid var(--border-strong)', borderRadius: 6, padding: '1px 5px' }}>
                            <span style={{ fontSize: 9, maxWidth: 64, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ov.kind === 'shape' ? ov.shape : 'gif'}</span>
                            <input type="color" value={ov.glow?.color ?? '#3ddc84'} aria-label="Glow colour" style={{ width: 16, height: 14, border: 'none', background: 'transparent' }}
                              onChange={(e) => mutateProject((pr) => setOverlayGlow(pr, ov.id, { color: e.target.value, width: ov.glow?.width ?? 0.4, pulse: ov.glow?.pulse ?? 0.3 }))} />
                            <button className="icon-toggle" style={{ width: 14, height: 14 }} title={ov.glow ? 'Remove glow' : 'Add glow'} aria-label="Toggle glow"
                              onClick={() => mutateProject((pr) => setOverlayGlow(pr, ov.id, ov.glow ? null : { color: '#3ddc84', width: 0.4, pulse: 0.3 }))}>
                              <Sparkles size={8} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {stickerResults.length > 0 && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, maxHeight: 132, overflowY: 'auto' }}>
                      {stickerResults.map((s) => (
                        <button
                          key={s.id}
                          onClick={() => addStickerOverlay(s)}
                          title={s.title}
                          style={{ background: '#1c1c1c', border: '1px solid var(--border-strong)', borderRadius: 8, padding: 3, cursor: 'pointer', aspectRatio: '1' }}
                        >
                          <img src={s.previewUrl} alt={s.title} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                        </button>
                      ))}
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, alignItems: 'center' }}>
                    <span className="faint" style={{ fontSize: 8.5 }}>Via Giphy · tap to add at playhead (3s)</span>
                    <button className="btn btn-sm btn-ghost" style={{ fontSize: 9, padding: '2px 6px' }} onClick={() => { writeGiphyKey(''); setGiphyKeyInput(''); setGiphyKeySaved(false); setStickerResults([]); }}>
                      Clear key
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            className="btn btn-sm btn-ghost btn-block"
            style={{ marginBottom: 6 }}
            onClick={addGradientOverlay}
          >
            + Gradient layer
          </button>

          {elementTab === 'shapes' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 4 }}>
              {SHAPES.map((shape) => (
                <button
                  key={shape.id}
                  onClick={() => addShapeOverlay(shape.id)}
                  title={shape.label}
                  style={{ background: '#1c1c1c', border: '1px solid var(--border-strong)', borderRadius: 8, padding: 4, cursor: 'pointer', aspectRatio: '1', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  {shapeThumbs[shape.id]
                    ? <img src={shapeThumbs[shape.id]!} alt={shape.label} width={40} height={40} />
                    : <span style={{ fontSize: 14 }}>★</span>}
                </button>
              ))}
            </div>
          )}

          {/* Selected overlay controls */}
          {(() => {
            const ov = selectedOverlayId ? project.overlays.find((o) => o.id === selectedOverlayId) ?? null : null;
            if (!ov) return null;
            return (
              <div style={{ marginTop: 8, border: '1px solid var(--gold-border)', borderRadius: 10, padding: 8, background: 'var(--panel-2)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontSize: 10.5, fontWeight: 700 }}>{ov.kind === 'gif' ? 'Sticker / GIF' : 'Shape'}</span>
                  <button className="icon-toggle" style={{ width: 22, height: 22 }} onClick={() => { mutateProject((p) => removeOverlay(p, ov.id)); setSelectedOverlayId(null); }} title="Remove overlay" aria-label="Remove overlay">
                    <Trash2 size={12} />
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr auto 1fr', gap: '4px 8px', alignItems: 'center' }}>
                  <span className="dim" style={{ fontSize: 9.5 }}>Start</span>
                  <input type="number" step={0.1} min={0} value={ov.start.toFixed(1)} aria-label="Overlay start (s)"
                    onChange={(e) => mutateProject((p) => updateOverlay(p, ov.id, { start: Number(e.target.value) }))}
                    style={{ fontSize: 10.5, width: 56, padding: '2px 4px', borderRadius: 4, border: '1px solid var(--border-strong)', background: 'var(--panel)', color: 'var(--text)' }} />
                  <span className="dim" style={{ fontSize: 9.5 }}>End</span>
                  <input type="number" step={0.1} min={0} value={ov.end.toFixed(1)} aria-label="Overlay end (s)"
                    onChange={(e) => mutateProject((p) => updateOverlay(p, ov.id, { end: Number(e.target.value) }))}
                    style={{ fontSize: 10.5, width: 56, padding: '2px 4px', borderRadius: 4, border: '1px solid var(--border-strong)', background: 'var(--panel)', color: 'var(--text)' }} />
                </div>
                {([
                  { key: 'x' as const, label: 'X', min: 0, max: 1, step: 0.01, fmt: (v: number) => v.toFixed(2) },
                  { key: 'y' as const, label: 'Y', min: 0, max: 1, step: 0.01, fmt: (v: number) => v.toFixed(2) },
                  { key: 'scale' as const, label: 'Scale', min: 0.2, max: 3, step: 0.05, fmt: (v: number) => v.toFixed(2) },
                  { key: 'rotation' as const, label: 'Rotate°', min: 0, max: 360, step: 1, fmt: (v: number) => String(Math.round(v)) },
                  { key: 'opacity' as const, label: 'Opacity', min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
                ]).map(({ key, label, min, max, step, fmt }) => {
                  const baseFallback = key === 'opacity' ? ov.opacity ?? 1 : key === 'x' ? ov.x : key === 'y' ? ov.y : key === 'scale' ? ov.scale : ov.rotation;
                  const value = sampleKeyframes(ov.keyframes, key, t, baseFallback);
                  const keyed = hasPropertyKeyframes(ov.keyframes, key);
                  return (
                    <div key={key} style={{ display: 'grid', gridTemplateColumns: '44px 1fr 40px 20px', gap: 8, alignItems: 'center', marginTop: 4 }}>
                      <span className="dim" style={{ fontSize: 9.5 }}>{label}</span>
                      <input type="range" min={min} max={max} step={step} value={value} aria-label={`Overlay ${label}`}
                        onChange={(e) => writeKeyedValue('overlay', ov.id, key, Number(e.target.value))} />
                      <span style={{ fontSize: 9.5, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmt(value)}</span>
                      <KeyDiamond active={keyed} onToggle={() => togglePropertyKeyframe('overlay', ov.id, key)} label={`Key ${label} at playhead`} />
                    </div>
                  );
                })}
                <KeyframeCurves
                  keyframes={ov.keyframes}
                  playhead={t - ov.start}
                  span={Math.max(0.1, ov.end - ov.start)}
                  onSeek={(local) => seek(ov.start + local)}
                  edits={{
                    onRetime: (kfId, localAt) => mutateProject((p) => retimeKeyframe(p, 'overlay', ov.id, kfId, localAt)),
                    onRemove: (id) => mutateProject((p) => removeOverlayKeyframe(p, ov.id, id)),
                    onClear: (prop) => mutateProject((p) => clearOverlayPropertyKeyframes(p, ov.id, prop)),
                    onEase: (kfId, ease) => mutateProject((p) => setKeyframeEase(p, 'overlay', ov.id, kfId, ease)),
                    onCurve: (kfId, curve) => mutateProject((p) => setKeyframeCurve(p, 'overlay', ov.id, kfId, curve)),
                  }}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                  <span className="dim" style={{ fontSize: 9.5 }}>Anim</span>
                  <select
                    aria-label="Layer animation"
                    value={ov.anim?.kind ?? 'none'}
                    onChange={(e) => mutateProject((pr) => updateOverlay(pr, ov.id, {
                      anim: { kind: e.target.value as LayerAnimKind, duration: ov.anim?.duration ?? 0.6 },
                    }))}
                    style={{ flex: 1, fontSize: 9.5, padding: '2px 4px', background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--border-strong)', borderRadius: 5 }}
                  >
                    {LAYER_ANIMATIONS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
                  </select>
                  {ov.anim && ov.anim.kind !== 'none' && (
                    <input type="number" min={0.1} max={3} step={0.1}
                      value={ov.anim.duration}
                      aria-label="Layer animation duration"
                      onChange={(e) => mutateProject((pr) => updateOverlay(pr, ov.id, { anim: { kind: ov.anim!.kind, duration: Number(e.target.value) } }))}
                      style={{ width: 42, fontSize: 9, padding: '1px 4px', background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--border-strong)', borderRadius: 5 }} />
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                  <span className="dim" style={{ fontSize: 9.5 }}>Blend</span>
                  <select
                    aria-label="Overlay blend mode"
                    value={ov.blendMode ?? 'normal'}
                    onChange={(e) => mutateProject((p) => updateOverlay(p, ov.id, { blendMode: e.target.value as BlendMode }))}
                    style={{ flex: 1, fontSize: 9.5, padding: '2px 4px', background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--border-strong)', borderRadius: 5 }}
                  >
                    {BLEND_MODES.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
                  </select>
                </div>
                {ov.kind === 'gradient' && ov.gradient && (
                  <div style={{ marginTop: 6 }} data-testid="gradient-controls">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className="dim" style={{ fontSize: 9.5, width: 40 }}>Angle</span>
                      <input type="range" min={0} max={360} step={1}
                        value={ov.gradient.angle}
                        aria-label="Gradient angle"
                        disabled={ov.gradient.shape === 'radial'}
                        onChange={(e) => mutateProject((pr) => updateOverlay(pr, ov.id, { gradient: { ...ov.gradient!, angle: Number(e.target.value) } }))}
                        style={{ flex: 1 }} />
                      <span style={{ fontSize: 9, width: 30, textAlign: 'right' }}>{Math.round(ov.gradient.angle)}°</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                      <span className="dim" style={{ fontSize: 9.5, width: 40 }}>Shape</span>
                      <button className={`btn btn-sm ${ov.gradient.shape === 'linear' ? 'btn-gold' : 'btn-ghost'}`} style={{ flex: 1, padding: '2px 6px', fontSize: 9.5 }}
                        onClick={() => mutateProject((pr) => updateOverlay(pr, ov.id, { gradient: { ...ov.gradient!, shape: 'linear' } }))}>Linear</button>
                      <button className={`btn btn-sm ${ov.gradient.shape === 'radial' ? 'btn-gold' : 'btn-ghost'}`} style={{ flex: 1, padding: '2px 6px', fontSize: 9.5 }}
                        onClick={() => mutateProject((pr) => updateOverlay(pr, ov.id, { gradient: { ...ov.gradient!, shape: 'radial' } }))}>Radial</button>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                      <span className="dim" style={{ fontSize: 9.5, width: 40 }}>From</span>
                      <input type="color" value={ov.gradient.color} aria-label="Gradient colour one"
                        onChange={(e) => mutateProject((pr) => updateOverlay(pr, ov.id, { gradient: { ...ov.gradient!, color: e.target.value } }), false)}
                        style={{ width: 26, height: 20, padding: 0, border: 'none', background: 'none' }} />
                      <input type="range" min={0} max={1} step={0.01} value={ov.gradient.opacity} aria-label="Gradient opacity one"
                        onChange={(e) => mutateProject((pr) => updateOverlay(pr, ov.id, { gradient: { ...ov.gradient!, opacity: Number(e.target.value) } }))}
                        style={{ flex: 1 }} />
                      <span style={{ fontSize: 9, width: 28, textAlign: 'right' }}>{Math.round(ov.gradient.opacity * 100)}%</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                      <span className="dim" style={{ fontSize: 9.5, width: 40 }}>To</span>
                      <input type="color" value={ov.gradient.color2} aria-label="Gradient colour two"
                        onChange={(e) => mutateProject((pr) => updateOverlay(pr, ov.id, { gradient: { ...ov.gradient!, color2: e.target.value } }), false)}
                        style={{ width: 26, height: 20, padding: 0, border: 'none', background: 'none' }} />
                      <input type="range" min={0} max={1} step={0.01} value={ov.gradient.opacity2} aria-label="Gradient opacity two"
                        onChange={(e) => mutateProject((pr) => updateOverlay(pr, ov.id, { gradient: { ...ov.gradient!, opacity2: Number(e.target.value) } }))}
                        style={{ flex: 1 }} />
                      <span style={{ fontSize: 9, width: 28, textAlign: 'right' }}>{Math.round(ov.gradient.opacity2 * 100)}%</span>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, fontSize: 9.5 }}>
                      <input type="checkbox" checked={ov.gradient.fullFrame}
                        aria-label="Gradient fills the frame"
                        onChange={(e) => mutateProject((pr) => updateOverlay(pr, ov.id, { gradient: { ...ov.gradient!, fullFrame: e.target.checked }, scale: e.target.checked ? 2 : 0.6 }))} />
                      Fill the whole frame
                    </label>
                  </div>
                )}
                {ov.kind === 'shape' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                    <span className="dim" style={{ fontSize: 9.5 }}>Colour</span>
                    <input type="color" value={ov.color ?? SHAPE_DEFAULT_COLOR} aria-label="Shape colour"
                      onChange={(e) => mutateProject((p) => updateOverlay(p, ov.id, { color: e.target.value }), false)}
                      style={{ width: 28, height: 22, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }} />
                  </div>
                )}
                <p className="faint" style={{ fontSize: 8.5, marginTop: 6 }}>Drag the overlay in the preview to reposition. First click an element above to add it at the playhead.</p>
              </div>
            );
          })()}
          {project.overlays.length === 0 && (
            <p className="faint" style={{ fontSize: 9, marginTop: 6, lineHeight: 1.4 }}>Overlays appear above the video and below captions, and render in export exactly as previewed.</p>
          )}
        </div>

        {/* Caption style — pick a look without leaving the Edit page */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Type size={12} /> Caption style
            <button className="btn btn-sm btn-ghost" style={{ marginLeft: 'auto' }} onClick={() => setStep('captions')}>
              Captions →
            </button>
          </div>
          <div className="category-tabs" style={{ marginBottom: 6 }}>
            {['All', ...STYLE_CATEGORIES].map((c) => (
              <button key={c} className="category-tab" data-active={styleCategory === c} onClick={() => setStyleCategory(c)}>
                {c}
              </button>
            ))}
          </div>
          <div className="style-grid" style={{ maxHeight: 210 }}>
            {CAPTION_STYLES.filter((s) => styleCategory === 'All' || s.category === styleCategory).map((style) => {
              const active = (project.captions.find((c) => c.layer === 'primary')?.styleId ?? 'classic-white') === style.id;
              return (
                <button
                  key={style.id}
                  className={`style-card ${active ? 'active' : ''}`}
                  onClick={() => {
                    if (primaryCaptionCount === 0) { toast('warn', 'Generate AI captions first — then pick a style'); return; }
                    applyStyleToAll(style.id, 'primary');
                    toast('success', `Style “${style.name}” applied to all caption lines`);
                  }}
                  title={`${style.name} · ${style.category}`}
                >
                  <span
                    className="style-preview sinhala"
                    style={{
                      ...(style.gradientCss
                        ? { backgroundImage: style.gradientCss, WebkitBackgroundClip: 'text' as const, backgroundClip: 'text' as const, WebkitTextFillColor: 'transparent' }
                        : { color: style.colorCss }),
                      textShadow: style.gradientCss ? 'none' : style.textShadowCss,
                      background: style.backdrop !== 'none' ? style.backgroundCss : undefined,
                      padding: style.backdrop !== 'none' ? '2px 10px' : undefined,
                      borderRadius: style.backdrop === 'pill' ? 999 : style.backdrop && style.backdrop !== 'none' ? 6 : undefined,
                      fontWeight: style.fontWeight,
                      fontStyle: style.italic || style.fontItalic ? 'italic' : 'normal',
                      fontFamily: cssFontStack(style.fontId),
                      letterSpacing: style.tracking ? `${style.tracking}em` : undefined,
                      textTransform: style.uppercase ? 'uppercase' : 'none',
                    }}
                  >
                    {(project.captions.find((c) => c.layer === 'primary')?.words?.[0]?.text ?? 'කැප්ෂන්').slice(0, 12)}
                  </span>
                  <span className="style-name">{style.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Text templates — designed cards */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><LayoutTemplate size={12} /> Text templates</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6, marginBottom: 6 }}>
            {TEMPLATE_LIBRARY.map((tpl) => (
              <button
                key={tpl.id}
                className={`btn btn-sm ${templateId === tpl.id ? 'btn-gold' : 'btn-ghost'}`}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2, padding: '6px 8px', textAlign: 'left' }}
                onClick={() => setTemplateId(tpl.id)}
                title={tpl.hint}
              >
                <span style={{ fontWeight: 800, fontSize: 10 }}>{tpl.name}</span>
                <span className="dim" style={{ fontSize: 8.5, lineHeight: 1.25 }}>{tpl.preview.headline}</span>
              </button>
            ))}
          </div>
          <button className="btn btn-sm btn-gold btn-block" onClick={addTemplate}>
            <LayoutTemplate size={11} /> Add “{TEMPLATE_LIBRARY.find((t) => t.id === templateId)?.name}” at playhead
          </button>
          {project.textTemplate && (
            <div style={{ marginTop: 8, border: '1px solid var(--gold-border)', borderRadius: 8, padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {project.textTemplate.slots.map((slot) => (
                <div key={slot.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="dim" style={{ fontSize: 9 }}>{slot.label}</span>
                    <span className="seg-time">{slot.start.toFixed(1)}–{slot.end.toFixed(1)}s</span>
                  </div>
                  <input
                    value={slot.text}
                    onChange={(e) => patchSlotText(slot.id, e.target.value)}
                    style={{ width: '100%', fontSize: 10.5, padding: '3px 5px', borderRadius: 4, border: '1px solid var(--border-strong)', background: 'var(--panel)', color: 'var(--text)' }}
                    aria-label={`${slot.label} text`}
                  />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, marginTop: 3 }}>
                    <input type="number" step={0.1} value={slot.start.toFixed(1)} aria-label={`${slot.label} start`}
                      onChange={(e) => mutateProject((pr) => updateTemplateSlot(pr, slot.id, { start: Number(e.target.value) }), false)}
                      style={{ fontSize: 9.5, padding: '2px 4px', borderRadius: 4, border: '1px solid var(--border)', background: 'var(--panel)', color: 'var(--text)' }} />
                    <input type="number" step={0.1} value={slot.end.toFixed(1)} aria-label={`${slot.label} end`}
                      onChange={(e) => mutateProject((pr) => updateTemplateSlot(pr, slot.id, { end: Number(e.target.value) }), false)}
                      style={{ fontSize: 9.5, padding: '2px 4px', borderRadius: 4, border: '1px solid var(--border)', background: 'var(--panel)', color: 'var(--text)' }} />
                  </div>
                </div>
              ))}
              <button className="btn btn-sm btn-ghost" onClick={() => { mutateProject((pr) => setTextTemplate(pr, null)); toast('info', 'Template removed'); }}>
                Remove template
              </button>
            </div>
          )}
        </div>

        {/* Audio effects + denoise */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><AudioWaveform size={12} /> Voice effects & denoise</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 4, marginBottom: 6 }}>
            {VOICE_EFFECTS.map((v) => {
              const active = (project.audioEffects?.voice ?? 'none') === v.id;
              return (
                <button key={v.id} className={`btn btn-sm ${active ? 'btn-gold' : 'btn-ghost'}`} style={{ fontSize: 9.5 }} title={v.hint}
                  onClick={() => mutateProject((pr) => setAudioEffects(pr, { voice: v.id as VoiceEffectId }))}>
                  {v.label}
                </button>
              );
            })}
          </div>
          {([
            { k: 'denoise' as const, label: 'Denoise', min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
            { k: 'denoiseLowCut' as const, label: 'Low cut', min: 40, max: 300, step: 5, fmt: (v: number) => `${Math.round(v)} Hz` },
            { k: 'denoiseGateDb' as const, label: 'Gate', min: -60, max: -10, step: 1, fmt: (v: number) => `${Math.round(v)} dB` },
          ]).map(({ k, label, min, max, step, fmt }) => {
            const val = Number(project.audioEffects?.[k] ?? (k === 'denoise' ? 0 : k === 'denoiseLowCut' ? 90 : -38));
            return (
              <div key={k} style={{ display: 'grid', gridTemplateColumns: '46px 1fr 48px', gap: 8, alignItems: 'center', marginTop: 3 }}>
                <span className="dim" style={{ fontSize: 9.5 }}>{label}</span>
                <input type="range" min={min} max={max} step={step} value={val} aria-label={label}
                  onChange={(e) => mutateProject((pr) => setAudioEffects(pr, { [k]: Number(e.target.value) } as Partial<AudioEffects>), false)} />
                <span style={{ fontSize: 9, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmt(val)}</span>
              </div>
            );
          })}
          <button className="btn btn-sm btn-ghost btn-block" style={{ marginTop: 6 }} onClick={prepareAudioFx} disabled={fxBusy}
            data-testid="prepare-audio-fx"
            data-state={!audioEffectsActive(project.audioEffects) ? 'idle'
              : audioProcessingIsCurrent('program', audioEffectsKey(project.audioEffects)) ? 'ready' : 'stale'}>
            {fxBusy ? 'Processing audio…'
              : !audioEffectsActive(project.audioEffects) ? 'No effect selected'
              : audioProcessingIsCurrent('program', audioEffectsKey(project.audioEffects)) ? 'Re-process audio'
              : 'Prepare processed audio'}
          </button>
          <p className="faint" style={{ fontSize: 9, lineHeight: 1.4, marginTop: 4 }}>
            {audioEffectsActive(project.audioEffects) && !audioProcessingIsCurrent('program', audioEffectsKey(project.audioEffects)) && getAudioProcessing('program')
              ? 'Settings changed — the prepared audio is out of date, so preview and export will play the original voice until you re-process.'
              : 'Processing runs offline in your browser. “Prepare” builds the audio the preview and the export both use — no upload.'}
          </p>
        </div>

        {/* Beat detection + auto cut */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Drum size={12} /> Cut to the beat</div>
          <div style={{ display: 'grid', gridTemplateColumns: '46px 1fr 40px', gap: 8, alignItems: 'center' }}>
            <span className="dim" style={{ fontSize: 9.5 }}>Sensitivity</span>
            <input type="range" min={0} max={1} step={0.05} value={beatSensitivity} aria-label="Beat sensitivity" onChange={(e) => setBeatSensitivity(Number(e.target.value))} />
            <span style={{ fontSize: 9.5, textAlign: 'right' }}>{Math.round(beatSensitivity * 100)}%</span>
          </div>
          <div style={{ display: 'flex', gap: 4, marginTop: 6, alignItems: 'center' }}>
            <span className="dim" style={{ fontSize: 9.5 }}>Every</span>
            {[1, 2, 4].map((n) => (
              <button key={n} className={`btn btn-sm ${beatEvery === n ? 'btn-gold' : 'btn-ghost'}`} onClick={() => setBeatEvery(n)}>{n} beat{n > 1 ? 's' : ''}</button>
            ))}
          </div>
          <button className="btn btn-sm btn-ghost btn-block" style={{ marginTop: 6 }} onClick={runBeatDetect} disabled={beatBusy}>
            <Activity size={11} /> {beatBusy ? 'Listening…' : beats.length ? `Re-detect (${beats.length} beats)` : 'Detect beats'}
          </button>
          <button className="btn btn-sm btn-gold btn-block" style={{ marginTop: 4 }} onClick={applyBeatCut} disabled={!beats.length}>
            <Scissors size={11} /> Cut timeline to beats
          </button>
        </div>

        {/* PiP — picture-in-picture second video */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><MonitorPlay size={12} /> PiP <span style={{ color: 'var(--text-faint)' }}>· picture-in-picture</span></div>
          <input
            ref={pipFileRef}
            type="file"
            accept="video/*"
            style={{ display: 'none' }}
            aria-hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) importPipFile(f); e.target.value = ''; }}
          />
          <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
            <button className="btn btn-sm btn-ghost" style={{ flex: 1 }} onClick={() => pipFileRef.current?.click()}>
              Import PiP video…
            </button>
            <button className="btn btn-sm btn-ghost" style={{ flex: 1 }} onClick={() => pipImageFileRef.current?.click()}>
              Add image…
            </button>
          </div>
          <input
            ref={pipImageFileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            data-testid="image-layer-input"
            style={{ display: 'none' }}
            aria-hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) importImageFile(f); e.target.value = ''; }}
          />
          {(project.pip ?? []).map((pip) => (
            <div
              key={pip.id}
              onClick={() => { setSelectedPipId(pip.id); setSelectedOverlayId(null); }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { setSelectedPipId(pip.id); setSelectedOverlayId(null); } }}
              style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, padding: '5px 8px', borderRadius: 6, border: '1px solid', borderColor: selectedPipId === pip.id ? 'var(--gold-border)' : 'var(--border-strong)', background: selectedPipId === pip.id ? 'rgba(245,197,24,0.08)' : 'var(--panel-2)', cursor: 'pointer', marginBottom: 4 }}
            >
              <MonitorPlay size={11} color={pip.media === 'image' ? '#f5c518' : '#6fa8ff'} style={{ flexShrink: 0 }} />
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pip.name}</span>
              {pip.media === 'image' && <span className="dim" style={{ fontSize: 8.5, padding: '0 4px', border: '1px solid var(--border-strong)', borderRadius: 4 }}>IMG</span>}
              <span className="dim" style={{ fontSize: 9, fontVariantNumeric: 'tabular-nums' }}>{pip.start.toFixed(1)}–{pip.end.toFixed(1)}s</span>
              <button className="icon-toggle" style={{ width: 20, height: 20 }} onClick={(e) => { e.stopPropagation(); URL.revokeObjectURL(pip.url); mutateProject((p) => removePipClip(p, pip.id)); if (selectedPipId === pip.id) setSelectedPipId(null); }} title="Remove PiP clip" aria-label="Remove PiP clip">
                <Trash2 size={11} />
              </button>
            </div>
          ))}
          {(() => {
            const pip = selectedPipId ? (project.pip ?? []).find((c) => c.id === selectedPipId) ?? null : null;
            if (!pip) return (project.pip ?? []).length === 0 ? <p className="faint" style={{ fontSize: 9, lineHeight: 1.4 }}>A second video composited above your recording — webcam, slides, b-roll. Drag it in the preview; export matches exactly.</p> : null;
            return (
              <div style={{ marginTop: 6, border: '1px solid var(--gold-border)', borderRadius: 10, padding: 8, background: 'var(--panel-2)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontSize: 10.5, fontWeight: 700 }}>PiP clip</span>
                  <button className="icon-toggle" style={{ width: 22, height: 22 }} onClick={() => { URL.revokeObjectURL(pip.url); mutateProject((p) => removePipClip(p, pip.id)); setSelectedPipId(null); }} title="Remove PiP" aria-label="Remove PiP">
                    <Trash2 size={12} />
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr auto 1fr', gap: '4px 8px', alignItems: 'center' }}>
                  <span className="dim" style={{ fontSize: 9.5 }}>Start</span>
                  <input type="number" step={0.1} min={0} value={pip.start.toFixed(1)} aria-label="PiP start (s)"
                    onChange={(e) => mutateProject((p) => updatePipClip(p, pip.id, { start: Number(e.target.value) }))}
                    style={{ fontSize: 10.5, width: 54, padding: '2px 4px', borderRadius: 4, border: '1px solid var(--border-strong)', background: 'var(--panel)', color: 'var(--text)' }} />
                  <span className="dim" style={{ fontSize: 9.5 }}>End</span>
                  <input type="number" step={0.1} min={0} value={pip.end.toFixed(1)} aria-label="PiP end (s)"
                    onChange={(e) => mutateProject((p) => updatePipClip(p, pip.id, { end: Number(e.target.value) }))}
                    style={{ fontSize: 10.5, width: 54, padding: '2px 4px', borderRadius: 4, border: '1px solid var(--border-strong)', background: 'var(--panel)', color: 'var(--text)' }} />
                </div>
                {([
                  { key: 'x' as const, label: 'X', min: 0, max: 1, step: 0.01, fmt: (v: number) => v.toFixed(2) },
                  { key: 'y' as const, label: 'Y', min: 0, max: 1, step: 0.01, fmt: (v: number) => v.toFixed(2) },
                  { key: 'scale' as const, label: 'Size', min: 0.1, max: 0.9, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
                  { key: 'rotation' as const, label: 'Rotate°', min: 0, max: 360, step: 1, fmt: (v: number) => String(Math.round(v)) },
                  { key: 'opacity' as const, label: 'Opacity', min: 0, max: 1, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
                ]).map(({ key, label, min, max, step, fmt }) => {
                  const baseFallback = key === 'opacity' ? pip.opacity ?? 1 : key === 'x' ? pip.x : key === 'y' ? pip.y : key === 'scale' ? pip.scale : pip.rotation ?? 0;
                  const value = sampleKeyframes(pip.keyframes, key, t, baseFallback);
                  const keyed = hasPropertyKeyframes(pip.keyframes, key);
                  return (
                    <div key={key} style={{ display: 'grid', gridTemplateColumns: '44px 1fr 40px 20px', gap: 8, alignItems: 'center', marginTop: 4 }}>
                      <span className="dim" style={{ fontSize: 9.5 }}>{label}</span>
                      <input type="range" min={min} max={max} step={step} value={value} aria-label={`PiP ${label}`}
                        onChange={(e) => writeKeyedValue('pip', pip.id, key, Number(e.target.value))} />
                      <span style={{ fontSize: 9.5, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmt(value)}</span>
                      <KeyDiamond active={keyed} onToggle={() => togglePropertyKeyframe('pip', pip.id, key)} label={`Key ${label} at playhead`} />
                    </div>
                  );
                })}
                <KeyframeCurves
                  keyframes={pip.keyframes}
                  playhead={t - pip.start}
                  span={Math.max(0.1, pip.end - pip.start)}
                  onSeek={(local) => seek(pip.start + local)}
                  edits={{
                    onRetime: (kfId, localAt) => mutateProject((p) => retimeKeyframe(p, 'pip', pip.id, kfId, localAt)),
                    onRemove: (id) => mutateProject((p) => removePipKeyframe(p, pip.id, id)),
                    onClear: (prop) => mutateProject((p) => clearPipPropertyKeyframes(p, pip.id, prop)),
                    onEase: (kfId, ease) => mutateProject((p) => setKeyframeEase(p, 'pip', pip.id, kfId, ease)),
                    onCurve: (kfId, curve) => mutateProject((p) => setKeyframeCurve(p, 'pip', pip.id, kfId, curve)),
                  }}
                />
              </div>
            );
          })()}
        </div>

        {/* Motion FX — timed motion effects on the selected clip */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Sparkles size={12} /> Motion FX <span style={{ color: 'var(--text-faint)' }}>· zoom, shake, spin…</span></div>
          {selectedClip ? (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {MOTION_FX.map((fx) => (
                  <button
                    key={fx.id}
                    className="btn btn-sm btn-ghost"
                    style={{ padding: '4px 8px', fontSize: 10 }}
                    title={fx.hint}
                    onClick={() => {
                      // Keep the window inside the clip AND make sure it always has length.
                      const clipStart = selectedClip.timelineStart;
                      const clipEnd = clipStart + clipDuration(selectedClip);
                      const start = Math.min(clipEnd - 0.25, Math.max(clipStart, tRef.current));
                      const end = Math.min(clipEnd, Math.max(start + 1.2, tRef.current + 1.5));
                      mutateProject((pr) => addMotionFx(pr, selectedClipId!, newMotionFx(start, end, fx.id)));
                    }}
                  >
                    + {fx.label}
                  </button>
                ))}
              </div>
              {(selectedClip.motionFx ?? []).length === 0 && (
                <p className="faint" style={{ fontSize: 9.5, marginTop: 6 }}>Pick an effect — it lands at the playhead and can be resized on the clip.</p>
              )}
              {(selectedClip.motionFx ?? []).map((fx) => (
                <div key={fx.id} style={{ border: '1px solid var(--border-strong)', borderRadius: 9, padding: '6px 8px', marginTop: 6, background: 'var(--panel-2)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <strong style={{ fontSize: 10.5, textTransform: 'capitalize', flex: 1 }}>{fx.kind}</strong>
                    <span className="dim" style={{ fontSize: 9, fontVariantNumeric: 'tabular-nums' }}>{fmtTime(fx.start)} → {fmtTime(fx.end)}</span>
                    <button className="icon-toggle" style={{ width: 18, height: 18 }} title="Remove effect" aria-label="Remove motion effect"
                      onClick={() => mutateProject((pr) => removeMotionFx(pr, selectedClip.id, fx.id))}><Trash2 size={9} /></button>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 4 }}>
                    <button className="btn btn-sm btn-ghost" style={{ padding: '2px 6px', fontSize: 9 }}
                      title="Move the playhead into this effect so you can see it"
                      onClick={() => seek((fx.start + fx.end) / 2)}>
                      Preview
                    </button>
                    <span className="dim" style={{ fontSize: 9 }}>start</span>
                    <input type="number" step={0.1} min={selectedClip.timelineStart} max={selectedClip.timelineStart + clipDuration(selectedClip)} value={fx.start.toFixed(1)} aria-label="Motion FX start"
                      style={{ width: 44, fontSize: 9, padding: '1px 4px', background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--border-strong)', borderRadius: 5 }}
                      onChange={(e) => { const v = Number(e.target.value); mutateProject((pr) => updateMotionFx(pr, selectedClip.id, fx.id, { start: Math.min(v, fx.end - 0.2) })); }} />
                    <span className="dim" style={{ fontSize: 9 }}>end</span>
                    <input type="number" step={0.1} min={selectedClip.timelineStart} max={selectedClip.timelineStart + clipDuration(selectedClip)} value={fx.end.toFixed(1)} aria-label="Motion FX end"
                      style={{ width: 44, fontSize: 9, padding: '1px 4px', background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--border-strong)', borderRadius: 5 }}
                      onChange={(e) => { const v = Number(e.target.value); mutateProject((pr) => updateMotionFx(pr, selectedClip.id, fx.id, { end: Math.max(v, fx.start + 0.2) })); }} />
                  </div>
                  {([['amount', 'Amount', 0, 1, 0.01], ['frequency', 'Speed', 0.2, 8, 0.1], ['fade', 'Fade', 0, 0.45, 0.01]] as const).map(([key, label, min, max, step]) => (
                    <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                      <span className="dim" style={{ fontSize: 9, width: 40 }}>{label}</span>
                      <input type="range" min={min} max={max} step={step} value={fx[key]} aria-label={`Motion FX ${label}`}
                        onChange={(e) => mutateProject((pr) => updateMotionFx(pr, selectedClip.id, fx.id, { [key]: Number(e.target.value) }))}
                        style={{ flex: 1 }} />
                    </div>
                  ))}
                </div>
              ))}
            </>
          ) : (
            <p className="faint" style={{ fontSize: 10 }}>Select a clip to add motion effects.</p>
          )}
        </div>

        {/* Mosaic / privacy */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><ScanLine size={12} /> Mosaic &amp; blur <span style={{ color: 'var(--text-faint)' }}>· privacy</span></div>
          {selectedClip ? (
            <>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {MOSAIC_STYLES.map((s) => (
                  <button
                    key={s.id}
                    className="btn btn-sm btn-ghost"
                    style={{ padding: '4px 8px', fontSize: 10 }}
                    title={s.hint}
                    onClick={() => mutateProject((pr) => addMosaicRegion(pr, selectedClipId!, { ...newMosaicRegion(), style: s.id }))}
                  >
                    + {s.label}
                  </button>
                ))}
              </div>
              {(selectedClip.mosaic ?? []).length === 0 && (
                <p className="faint" style={{ fontSize: 9.5, marginTop: 6 }}>Add a patch to blur or pixelate a face, screen or name — the preview and the export use the same path.</p>
              )}
              {(selectedClip.mosaic ?? []).map((m) => (
                <div key={m.id} style={{ border: '1px solid var(--border-strong)', borderRadius: 9, padding: '6px 8px', marginTop: 6, background: 'var(--panel-2)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <select className="input" value={m.style} aria-label="Mosaic style" style={{ flex: 1, fontSize: 10, padding: '2px 6px' }}
                      onChange={(e) => mutateProject((pr) => updateMosaicRegion(pr, selectedClip.id, m.id, { style: e.target.value as import('../types').MosaicRegion['style'] }))}>
                      {MOSAIC_STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                    </select>
                    <button className="icon-toggle" style={{ width: 18, height: 18 }} title="Remove patch" aria-label="Remove mosaic patch"
                      onClick={() => mutateProject((pr) => removeMosaicRegion(pr, selectedClip.id, m.id))}><Trash2 size={9} /></button>
                  </div>
                  {([['x', 'X', 0, 1, 0.01], ['y', 'Y', 0, 1, 0.01], ['width', 'Width', 0.02, 1, 0.01], ['height', 'Height', 0.02, 1, 0.01], ['strength', 'Strength', 0, 1, 0.01], ['feather', 'Feather', 0, 0.4, 0.01], ['rotation', 'Rotate', -180, 180, 1]] as const).map(([key, label, min, max, step]) => (
                    <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                      <span className="dim" style={{ fontSize: 9, width: 42 }}>{label}</span>
                      <input type="range" min={min} max={max} step={step} value={m[key]} aria-label={`Mosaic ${label}`}
                        onChange={(e) => mutateProject((pr) => updateMosaicRegion(pr, selectedClip.id, m.id, { [key]: Number(e.target.value) }))}
                        style={{ flex: 1 }} />
                    </div>
                  ))}
                </div>
              ))}
            </>
          ) : (
            <p className="faint" style={{ fontSize: 10 }}>Select a clip to add mosaic patches.</p>
          )}
        </div>

        {/* Smart brush — paint over background; removed in preview and export */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Eraser size={12} /> Smart brush <span style={{ color: 'var(--text-faint)' }}>· remove background</span>
          </div>
          {activeClip ? (
            <>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  className={`btn btn-sm ${paintOn ? 'btn-gold' : 'btn-ghost'}`}
                  data-testid="brush-toggle"
                  onClick={() => {
                    setPaintOn((v) => !v);
                    setBrushDraft(null);
                  }}
                >
                  {paintOn ? 'Done painting' : 'Paint background'}
                </button>
                {(activeClip.brush?.strokes.length ?? 0) > 0 && (
                  <button
                    className="btn btn-sm btn-ghost"
                    data-testid="brush-clear"
                    onClick={() => {
                      const clipId = activeClip.id;
                      mutateProject((p) => ({
                        ...p,
                        clips: p.clips.map((c) => (c.id === clipId && c.brush ? { ...c, brush: { ...c.brush, strokes: [] } } : c)),
                      }));
                    }}
                  >
                    Clear {activeClip.brush!.strokes.length}
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                <span className="dim" style={{ fontSize: 9, width: 42 }}>Size</span>
                <input
                  type="range"
                  min={8}
                  max={160}
                  step={2}
                  value={brushSize}
                  data-testid="brush-size"
                  aria-label="Brush size"
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                  style={{ flex: 1 }}
                />
                <span className="dim" style={{ fontSize: 9, width: 30, textAlign: 'right' }}>{brushSize}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                <span className="dim" style={{ fontSize: 9, width: 42 }}>Match</span>
                <input
                  type="range"
                  min={0.05}
                  max={0.9}
                  step={0.01}
                  value={brushTolerance}
                  data-testid="brush-tolerance"
                  aria-label="Brush colour match tolerance"
                  onChange={(e) => {
                    if (!activeClip) return;
                    const v = Number(e.target.value);
                    const clipId = activeClip.id;
                    mutateProject(
                      (p) => ({
                        ...p,
                        clips: p.clips.map((c) =>
                          c.id === clipId
                            ? { ...c, brush: { strokes: c.brush?.strokes ?? [], tolerance: v, feather: c.brush?.feather ?? 0.4 } }
                            : c,
                        ),
                      }),
                      false,
                    );
                  }}
                  style={{ flex: 1 }}
                />
                <span className="dim" style={{ fontSize: 9, width: 30, textAlign: 'right' }}>{brushTolerance.toFixed(2)}</span>
              </div>
              <p className="faint" style={{ fontSize: 9, marginTop: 6, lineHeight: 1.45 }}>
                Paint over what you want gone: each stroke samples the colours under it in the current frame and removes only the
                matching pixels inside the stroke — a subject that crosses the stroke survives when its colour differs. Preview and
                export run the same pass; removed areas reveal the scene background (Export → Background).
              </p>
            </>
          ) : (
            <p className="faint" style={{ fontSize: 10 }}>Put the playhead over a clip to paint its background away.</p>
          )}
        </div>

        {/* End fades — Capify: fade picture to black + sound out */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Sunset size={12} /> End fades <span style={{ color: 'var(--text-faint)' }}>· finish</span></div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="dim" style={{ fontSize: 9, width: 42 }}>Picture</span>
            <input type="range" min={0} max={5} step={0.1}
              value={project.fadeToBlack ?? 0}
              aria-label="Fade picture to black"
              onChange={(e) => mutateProject((pr) => ({ ...pr, fadeToBlack: Number(e.target.value) }))}
              style={{ flex: 1 }} />
            <span className="dim" style={{ fontSize: 9, width: 30, textAlign: 'right' }}>{(project.fadeToBlack ?? 0).toFixed(1)}s</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
            <span className="dim" style={{ fontSize: 9, width: 42 }}>Sound</span>
            <input type="range" min={0} max={5} step={0.1}
              value={project.audioFadeOut ?? 0}
              aria-label="Fade sound out"
              onChange={(e) => mutateProject((pr) => ({ ...pr, audioFadeOut: Number(e.target.value) }))}
              style={{ flex: 1 }} />
            <span className="dim" style={{ fontSize: 9, width: 30, textAlign: 'right' }}>{(project.audioFadeOut ?? 0).toFixed(1)}s</span>
          </div>
          <p className="faint" style={{ fontSize: 9, marginTop: 4, lineHeight: 1.45 }}>Picture fade darkens the last frames in the preview and the export; sound fade is applied to the exported mix.</p>
        </div>

        {/* Captions placement — Capify: captions over the layers */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Type size={12} /> Captions <span style={{ color: 'var(--text-faint)' }}>· placement</span></div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="dim" style={{ fontSize: 9 }}>Height</span>
            <input type="range" min={0.06} max={0.94} step={0.01}
              value={project.captionSettings?.y ?? 0.915}
              aria-label="Caption vertical position"
              onChange={(e) => mutateProject((pr) => ({ ...pr, captionSettings: { ...(pr.captionSettings ?? { y: 0.915, overLayers: true }), y: Number(e.target.value) } }))}
              style={{ flex: 1 }} />
            <span className="dim" style={{ fontSize: 9, width: 26, textAlign: 'right' }}>{Math.round((project.captionSettings?.y ?? 0.915) * 100)}%</span>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, fontSize: 10 }}>
            <input type="checkbox"
              checked={project.captionSettings?.overLayers ?? true}
              aria-label="Captions over the layers"
              onChange={(e) => mutateProject((pr) => ({ ...pr, captionSettings: { ...(pr.captionSettings ?? { y: 0.915, overLayers: true }), overLayers: e.target.checked } }))} />
            Draw captions over stickers &amp; PiP
          </label>
          <p className="faint" style={{ fontSize: 9, marginTop: 4, lineHeight: 1.45 }}>Same placement in the preview and the export.</p>
        </div>

        {/* Cutout — AI background replacement */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><ScissorsLineDashed size={12} /> Cutout <span style={{ color: 'var(--text-faint)' }}>· replace background</span></div>
          {selectedClip ? (
            <>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className={`btn btn-sm ${selectedClip.cutout ? 'btn-gold' : 'btn-ghost'}`} style={{ flex: 1 }}
                  onClick={() => mutateProject((pr) => setCutout(pr, selectedClipId!, selectedClip.cutout ? null : newCutout()))}>
                  {selectedClip.cutout ? 'Cutout on' : 'Enable cutout'}
                </button>
              </div>
              {selectedClip.cutout && (
                <div style={{ marginTop: 6 }}>
                  <div className="dim" style={{ fontSize: 9.5, marginBottom: 4 }}>Backdrop</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {CUTOUT_PRESETS.map((preset) => (
                      <button key={preset.label} className="btn btn-sm btn-ghost" style={{ padding: '3px 7px', fontSize: 9.5 }}
                        onClick={() => mutateProject((pr) => updateCutout(pr, selectedClipId!, { backdropStyle: preset.style, background: preset.background, background2: preset.background2 }))}>
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                    <span className="dim" style={{ fontSize: 9 }}>Colour</span>
                    <input type="color" value={selectedClip.cutout.background} aria-label="Cutout background colour"
                      onChange={(e) => mutateProject((pr) => updateCutout(pr, selectedClipId!, { background: e.target.value }))} style={{ width: 30, height: 22, border: 'none', background: 'transparent' }} />
                    <button className="btn btn-sm btn-ghost" style={{ padding: '3px 7px', fontSize: 9.5 }}
                      onClick={() => mutateProject((pr) => updateCutout(pr, selectedClipId!, { backdropStyle: 'blur' }))}>Keep blur</button>
                    <button className="btn btn-sm btn-ghost" style={{ padding: '3px 7px', fontSize: 9.5 }}
                      onClick={() => mutateProject((pr) => updateCutout(pr, selectedClipId!, { backdropStyle: 'gradient' }))}>Gradient</button>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                    <span className="dim" style={{ fontSize: 9 }}>Soft edge</span>
                    <input type="range" min={0} max={1} step={0.01} value={selectedClip.cutout.feather} aria-label="Cutout feather"
                      onChange={(e) => mutateProject((pr) => updateCutout(pr, selectedClipId!, { feather: Number(e.target.value) }))} style={{ flex: 1 }} />
                    <span className="dim" style={{ fontSize: 9 }}>Blur</span>
                    <input type="range" min={0} max={1} step={0.01} value={selectedClip.cutout.blurBackdrop} aria-label="Cutout background blur"
                      onChange={(e) => mutateProject((pr) => updateCutout(pr, selectedClipId!, { blurBackdrop: Number(e.target.value) }))} style={{ flex: 1 }} />
                  </div>
                  <p className="faint" style={{ fontSize: 9, marginTop: 4, lineHeight: 1.45 }}>Uses the on-device person segmenter (same engine as background blur). If a mask can't be produced the export falls back to the original frame.</p>
                </div>
              )}
            </>
          ) : (
            <p className="faint" style={{ fontSize: 10 }}>Select a clip to cut out its background.</p>
          )}
        </div>

        {/* Stories — plan sections, then build the timeline */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><BookOpen size={12} /> Stories <span style={{ color: 'var(--text-faint)' }}>· plan first</span></div>
          <div style={{ display: 'flex', gap: 6 }}>
            <select className="input" value={storyPlan?.presetId ?? 'vlog'} aria-label="Story preset" style={{ flex: 1 }}
              onChange={(e) => setStoryPlan(storyFromPreset(e.target.value, project.name))}>
              {STORY_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
            <button className="btn btn-sm btn-ghost" onClick={() => setStoryPlan(storyFromPreset('blank', project.name))}>Reset</button>
          </div>
          <input
            className="input"
            value={storyPlan?.title ?? project.name}
            onChange={(e) => setStoryPlan((prev) => (prev ? { ...prev, title: e.target.value } : null))}
            aria-label="Story title"
            style={{ width: '100%', marginTop: 6, fontSize: 11 }}
          />
          {storyPlan ? (
            <>
              <div className="dim" style={{ fontSize: 9.5, margin: '6px 0 4px', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span>{storySummary(storyPlan)}</span>
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>≈ {fmtTime(storyDuration(storyPlan))}</span>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 9.5 }} className="dim">
                <input type="checkbox" checked={storyPlan.showSectionTitles}
                  onChange={(e) => setStoryPlan({ ...storyPlan, showSectionTitles: e.target.checked })} />
                Show section titles as caption clips
              </label>
              <div className="side-scroll" style={{ maxHeight: 190, overflowY: 'auto', marginTop: 6 }}>
                {storyPlan.sections.map((sec) => (
                  <div key={sec.id} style={{ border: '1px solid var(--border-strong)', borderRadius: 9, padding: '6px 8px', marginBottom: 6, background: 'var(--panel-2)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <input className="input" value={sec.title} aria-label="Section title" style={{ flex: 1, fontSize: 10.5, padding: '2px 6px', fontWeight: 700 }}
                        onChange={(e) => setStoryPlan({ ...storyPlan, sections: storyPlan.sections.map((s) => (s.id === sec.id ? { ...s, title: e.target.value } : s)) })} />
                      <button className="icon-toggle" style={{ width: 17, height: 17 }} title="Remove section" aria-label="Remove section"
                        onClick={() => setStoryPlan({ ...storyPlan, sections: storyPlan.sections.filter((s) => s.id !== sec.id) })}><Trash2 size={8} /></button>
                    </div>
                    {sec.beats.map((beat) => (
                      <div key={beat.id} style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4 }}>
                        <span className="dim" style={{ fontSize: 9, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{beat.label}{beat.media ? ' ✓' : ''}</span>
                        <input type="number" min={0.5} max={120} step={0.5} value={beat.duration} aria-label="Beat duration"
                          style={{ width: 42, fontSize: 9, padding: '1px 4px', background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--border-strong)', borderRadius: 5 }}
                          onChange={(e) => setStoryPlan({ ...storyPlan, sections: storyPlan.sections.map((s) => (s.id === sec.id ? { ...s, beats: s.beats.map((b) => (b.id === beat.id ? { ...b, duration: Number(e.target.value) } : b)) } : s)) })} />
                        <button className="icon-toggle" style={{ width: 16, height: 16 }} title="Remove beat" aria-label="Remove beat"
                          onClick={() => setStoryPlan({ ...storyPlan, sections: storyPlan.sections.map((s) => (s.id === sec.id ? { ...s, beats: s.beats.filter((b) => b.id !== beat.id) } : s)) })}><X size={7} /></button>
                      </div>
                    ))}
                    <button className="btn btn-sm btn-ghost" style={{ width: '100%', padding: '2px 6px', fontSize: 9, marginTop: 4 }}
                      onClick={() => setStoryPlan({ ...storyPlan, sections: storyPlan.sections.map((s) => (s.id === sec.id ? { ...s, beats: [...s.beats, { id: `beat-${Math.random().toString(36).slice(2, 8)}`, label: 'New beat', description: '', duration: 3, media: null }] } : s)) })}>
                      + beat
                    </button>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 5, marginTop: 6 }}>
                <button className="btn btn-sm btn-ghost" style={{ flex: 1 }}
                  onClick={() => setStoryPlan({ ...storyPlan, sections: [...storyPlan.sections, { id: `sec-${Math.random().toString(36).slice(2, 8)}`, title: 'New section', beats: [] }] })}>
                  + section
                </button>
                <button className="btn btn-sm btn-gold" style={{ flex: 1 }}
                  onClick={() => {
                    const result = buildStoryProject(project, storyPlan);
                    mutateProject(() => result.project);
                    toast('success', `Story built · ${result.beatsPlaced} beats${result.titlesPlaced ? ` · ${result.titlesPlaced} titles` : ''}`);
                    result.notes.forEach((n) => toast('warn', n));
                  }}>
                  Build timeline
                </button>
              </div>
            </>
          ) : (
            <p className="faint" style={{ fontSize: 10 }}>Plan a story to lay out sections on the timeline.</p>
          )}
        </div>

        {/* Split-screen / collage */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><LayoutGrid size={12} /> Split screen <span style={{ color: 'var(--text-faint)' }}>· collage</span></div>
          <select
            className="input"
            value={project.split?.layout ?? 'none'}
            onChange={(e) => mutateProject((p) => setSplitLayout(p, e.target.value as import('../types').SplitLayout))}
            aria-label="Split-screen layout"
            style={{ width: '100%' }}
          >
            {(Object.keys(SPLIT_LAYOUTS) as import('../types').SplitLayout[]).map((l) => (
              <option key={l} value={l}>{SPLIT_LAYOUTS[l].label}</option>
            ))}
          </select>
          {project.split && project.split.layout !== 'none' && (() => {
            const split = ensureSplit(project.split, project.split.layout);
            const cellCount = SPLIT_LAYOUTS[split.layout].cells.length;
            const videoItems = ensureTracks(project)
              .filter((tr) => tr.kind === 'video' && tr.id !== 'V1')
              .flatMap((tr) => tr.items.map((it) => ({ ...it, lane: tr.id })));
            return (
              <div style={{ marginTop: 8 }}>
                {Array.from({ length: cellCount }).map((_, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                    <span className="dim" style={{ fontSize: 9.5, width: 34 }}>cell {i + 1}</span>
                    <select
                      className="input"
                      value={split.slots[i]?.source ?? 'program'}
                      onChange={(e) => mutateProject((p) => setSplitSlot(p, i, { source: e.target.value }))}
                      aria-label={`Cell ${i + 1} source`}
                      style={{ flex: 1, fontSize: 10, padding: '3px 6px' }}
                    >
                      <option value="program">Main recording</option>
                      {videoItems.map((it) => (
                        <option key={it.id} value={`track:${it.id}`}>{it.lane} · {it.name}</option>
                      ))}
                    </select>
                  </div>
                ))}
                <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                  <label style={{ flex: 1, fontSize: 9.5 }} className="dim">Gap
                    <input type="range" min={0} max={40} step={1} value={split.gap} aria-label="Split gap"
                      onChange={(e) => mutateProject((p) => updateSplit(p, { gap: Number(e.target.value) }))} style={{ width: '100%' }} />
                  </label>
                  <label style={{ flex: 1, fontSize: 9.5 }} className="dim">Round
                    <input type="range" min={0} max={80} step={1} value={split.radius} aria-label="Split corner radius"
                      onChange={(e) => mutateProject((p) => updateSplit(p, { radius: Number(e.target.value) }))} style={{ width: '100%' }} />
                  </label>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Adjustment layers */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Wand2 size={12} /> Adjustment layers <span style={{ color: 'var(--text-faint)' }}>· grade below</span></div>
          <button
            className="btn btn-sm btn-ghost"
            onClick={() => mutateProject((p) => addAdjustment(p, newAdjustmentLayer(tRef.current, Math.min(project.duration || tRef.current + 5, tRef.current + 5))))}
            style={{ width: '100%' }}
          >
            <Plus size={12} /> Add adjustment layer
          </button>
          {(project.adjustments ?? []).map((a) => (
            <div key={a.id} style={{ border: '1px solid var(--border-strong)', borderRadius: 10, padding: '7px 9px', marginTop: 7, background: 'var(--panel-2)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Wand2 size={11} />
                <input
                  className="input"
                  value={a.name}
                  onChange={(e) => mutateProject((p) => updateAdjustment(p, a.id, { name: e.target.value }))}
                  aria-label="Adjustment layer name"
                  style={{ flex: 1, fontSize: 10.5, padding: '2px 6px' }}
                />
                <button className="icon-toggle" style={{ width: 20, height: 20 }} title="Remove adjustment layer" aria-label="Remove adjustment layer"
                  onClick={() => mutateProject((p) => removeAdjustment(p, a.id))}><Trash2 size={10} /></button>
              </div>
              <div className="dim" style={{ fontSize: 9.5, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{fmtTime(a.start)} → {fmtTime(a.end)}</div>
              {([
                ['brightness', 'Brightness', -100, 100, 1],
                ['contrast', 'Contrast', -100, 100, 1],
                ['saturation', 'Saturation', -100, 100, 1],
                ['temperature', 'Temperature', -1, 1, 0.01],
                ['blur', 'Blur', 0, 1, 0.01],
                ['glow', 'Glow', 0, 1, 0.01],
                ['opacity', 'Opacity', 0, 1, 0.01],
              ] as const).map(([key, label, min, max, step]) => (
                <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                  <span className="dim" style={{ fontSize: 9.5, width: 62 }}>{label}</span>
                  <input
                    type="range" min={min} max={max} step={step}
                    value={a[key]}
                    aria-label={`Adjustment ${label}`}
                    onChange={(e) => mutateProject((p) => updateAdjustment(p, a.id, { [key]: Number(e.target.value) }))}
                    style={{ flex: 1 }}
                  />
                  <span style={{ fontSize: 9, width: 30, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{a[key]}</span>
                </div>
              ))}
            </div>
          ))}
        </div>

        {/* Imported audio — music / recordings mixed into preview + export */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><FileAudio size={12} /> Audio <span style={{ color: 'var(--text-faint)' }}>· imported track</span></div>
          <input
            ref={audioFileRef}
            type="file"
            accept="audio/*"
            style={{ display: 'none' }}
            aria-hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void importAudio(f); e.target.value = ''; }}
          />
          {project.audioClip ? (
            <div style={{ border: '1px solid var(--border-strong)', borderRadius: 10, padding: '8px 10px', background: 'var(--panel-2)' }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}><Music2 size={12} /> <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{project.audioClip.name}</span></div>
              <div className="dim" style={{ fontSize: 10, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>starts at {fmtTime(project.audioClip.at)} · {project.audioClip.duration.toFixed(1)}s</div>
              <div style={{ display: 'flex', gap: 6, marginTop: 6, alignItems: 'center' }}>
                <span className="dim" style={{ fontSize: 10 }}>Gain</span>
                <input
                  type="range" min={0} max={1.5} step={0.01}
                  value={project.audioClip.gain}
                  onChange={(e) => mutateProject((p) => (p.audioClip ? { ...p, audioClip: { ...p.audioClip, gain: Number(e.target.value) } } : p))}
                  aria-label="Audio gain"
                  style={{ flex: 1 }}
                />
                <span style={{ fontSize: 10, minWidth: 32, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{Math.round(project.audioClip.gain * 100)}%</span>
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                <button className="btn btn-sm btn-ghost" onClick={previewImportedAudio}><Volume2 size={12} /> Preview</button>
                <button className="btn btn-sm btn-ghost" onClick={moveImportedAudioToPlayhead} title="Move the cue point to the current playhead">Move to playhead</button>
                <button className="icon-toggle" style={{ width: 28, height: 28, marginLeft: 'auto' }} onClick={clearImportedAudio} title="Remove imported audio" aria-label="Remove imported audio"><Trash2 size={13} /></button>
              </div>
            </div>
          ) : (
            <button className="btn btn-ghost btn-block" onClick={() => audioFileRef.current?.click()} disabled={audioBusy}>
              {audioBusy ? <Loader2 size={14} className="spin" /> : <FileAudio size={14} />}
              {audioBusy ? 'Decoding…' : 'Import audio file (mp3, wav, m4a…)'}
            </button>
          )}
          <p className="faint" style={{ fontSize: 9.5, marginTop: 6, lineHeight: 1.45 }}>Decoded locally and cued at the playhead — played with transport and mixed into the MP4 export at that position. For narration, see AI Voiceover below.</p>
        </div>

        {/* AI Voiceover — Gemini TTS, mixed into preview + export */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Mic size={12} /> AI Voiceover <span style={{ color: 'var(--text-faint)' }}>· Gemini TTS</span></div>
          {project.voiceover ? (
            <div style={{ border: '1px solid var(--border-strong)', borderRadius: 10, padding: '8px 10px', background: 'var(--panel-2)' }}>
              <div style={{ fontSize: 11.5, lineHeight: 1.4, maxHeight: 60, overflow: 'hidden', textOverflow: 'ellipsis' }}>“{project.voiceover.text}”</div>
              <div className="dim" style={{ fontSize: 10, marginTop: 6, fontVariantNumeric: 'tabular-nums' }}>
                {GEMINI_VOICES.find((v) => v.id === project.voiceover?.voice)?.label.split(' — ')[0] ?? project.voiceover.voice} · starts at {fmtTime(project.voiceover.at)} · {project.voiceover.duration.toFixed(1)}s
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                <button className="btn btn-sm btn-ghost" onClick={previewVoiceover} title="Play the generated voice standalone"><Volume2 size={12} /> Preview</button>
                <button className="btn btn-sm btn-ghost" onClick={() => { setVoText(project.voiceover!.text); setVoVoice(project.voiceover!.voice); clearVoiceover(); }} title="Load the script back into the editor to tweak">Edit script</button>
                <button className="icon-toggle" style={{ width: 28, height: 28, marginLeft: 'auto' }} onClick={clearVoiceover} title="Remove voiceover" aria-label="Remove voiceover"><Trash2 size={13} /></button>
              </div>
            </div>
          ) : (
            <>
              <textarea
                value={voText}
                onChange={(e) => setVoText(e.target.value)}
                placeholder="Write what you want the AI voice to say at this exact playhead position…"
                aria-label="Voiceover script"
                rows={2}
                style={{ width: '100%', resize: 'vertical', background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 9px', fontSize: 11.5, color: 'inherit', lineHeight: 1.45, minHeight: 44 }}
              />
              <div style={{ display: 'flex', gap: 6, marginTop: 6, alignItems: 'center' }}>
                <select
                  value={voVoice}
                  onChange={(e) => setVoVoice(e.target.value)}
                  aria-label="Voice"
                  style={{ flex: 1, background: 'var(--panel-2)', border: '1px solid var(--border)', borderRadius: 8, padding: '7px 8px', fontSize: 11.5 }}
                >
                  {GEMINI_VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
                </select>
                <button className="btn btn-sm btn-gold" onClick={generateVoiceover} disabled={voBusy} title="Generate speech from the script and cue it at the playhead">
                  {voBusy ? <Loader2 size={13} className="spin" /> : <Mic size={13} />} {voBusy ? 'Generating…' : `Generate @ ${fmtTime(t)}`}
                </button>
              </div>
            </>
          )}
          <p className="faint" style={{ fontSize: 9.5, marginTop: 6, lineHeight: 1.45 }}>
            Uses your Gemini key (AI Models page) — nothing is proxied through us. The cue plays with the transport and is mixed into the MP4 export. Raw 24 kHz PCM decoded in-browser; voice data stays in memory. One cue per project for now; Sinhala script is supported as well as Gemini renders it.
          </p>
        </div>

        {/* Output aspect + auto reframe */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Crop size={12} /> Frame & auto reframe</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 8 }}>
            {ASPECTS.map((a) => (
              <button
                key={a.id}
                className={`btn btn-sm ${exportSettings.aspect === a.id ? 'btn-gold' : 'btn-ghost'}`}
                onClick={() => setExportSettings({ aspect: a.id })}
                title={`${a.label} — ${a.note}`}
              >
                {a.label}
              </button>
            ))}
          </div>
          <p className="faint" style={{ fontSize: 9, lineHeight: 1.4, marginBottom: 6 }}>
            Switching to 9:16, 1:1 or 4:5 crops the output to that shape. Use auto reframe so the crop follows your subject instead of the centre.
          </p>
          <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
            <button className="btn btn-sm btn-ghost" style={{ flex: 1 }} onClick={runAutoReframe} disabled={reframeBusy}>
              <Wand2 size={11} /> {reframeBusy ? 'Analysing…' : 'Auto reframe subject'}
            </button>
            <button className="btn btn-sm btn-ghost" onClick={() => nudgeFocus(-0.05)} title="Move crop window left">◀</button>
            <button className="btn btn-sm btn-ghost" onClick={() => nudgeFocus(0.05)} title="Move crop window right">▶</button>
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => activeClip && mutateProject((pr) => setReframeFocus(pr, activeClip.id, 0.5))}
              title="Centre the crop window"
            >
              Centre
            </button>
          </div>
        </div>

        {/* Shape mask */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Circle size={12} /> Mask <span style={{ color: 'var(--text-faint)' }}>· shape crop</span></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, marginBottom: 6 }}>
            {MASK_SHAPES.map((m) => {
              const active = (selectedClip?.mask?.shape ?? 'none') === m.id;
              return (
                <button
                  key={m.id}
                  className={`btn btn-sm ${active ? 'btn-gold' : 'btn-ghost'}`}
                  onClick={() => applyMask(m.id)}
                  title={`Mask: ${m.label}`}
                  style={{ fontSize: 9, padding: '4px 2px' }}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
          {selectedClip?.mask && selectedClip.mask.shape !== 'none' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '44px 1fr 34px', gap: 8, alignItems: 'center' }}>
                {([
                  { k: 'scale' as const, label: 'Size', min: 0.2, max: 1.5, step: 0.01 },
                  { k: 'feather' as const, label: 'Feather', min: 0, max: 0.5, step: 0.01 },
                  { k: 'rotation' as const, label: 'Rotation', min: -180, max: 180, step: 1, dflt: 0 },
                  { k: 'x' as const, label: 'X', min: 0, max: 1, step: 0.01 },
                  { k: 'y' as const, label: 'Y', min: 0, max: 1, step: 0.01 },
                ]).map(({ k, label, min, max, step, dflt }) => (
                  <div key={k} style={{ display: 'contents' }}>
                    <span className="dim" style={{ fontSize: 9.5 }}>{label}</span>
                    <input
                      type="range" min={min} max={max} step={step}
                      value={Number(selectedClip.mask![k] ?? dflt ?? 0)}
                      aria-label={`Mask ${label}`}
                      onChange={(e) => patchMask({ [k]: Number(e.target.value) } as Partial<ClipMask>)}
                    />
                    <span style={{ fontSize: 9.5, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{Number(selectedClip.mask![k] ?? dflt ?? 0).toFixed(step >= 1 ? 0 : 2)}</span>
                  </div>
                ))}
                {selectedClip.mask.shape === 'mirror' && (
                  <div style={{ display: 'contents' }}>
                    <span className="dim" style={{ fontSize: 9.5 }}>Thickness</span>
                    <input
                      type="range" min={0.02} max={1} step={0.01}
                      value={selectedClip.mask.thickness ?? 0.35}
                      aria-label="Mask thickness"
                      onChange={(e) => patchMask({ thickness: Number(e.target.value) })}
                    />
                    <span style={{ fontSize: 9.5, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{(selectedClip.mask.thickness ?? 0.35).toFixed(2)}</span>
                  </div>
                )}
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, fontSize: 10, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  data-testid="mask-invert"
                  checked={Boolean(selectedClip.mask.invert)}
                  onChange={(e) => patchMask({ invert: e.target.checked })}
                />
                Invert — keep the outside of the shape
              </label>
            </>
          )}
        </div>

        {/* Stabilisation */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Waves size={12} /> Stabilisation</div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button className="btn btn-sm btn-ghost" style={{ flex: 1 }} onClick={runStabilize} disabled={stabBusy || !selectedClip}>
              <Activity size={11} /> {stabBusy ? 'Analysing motion…' : selectedClip?.stabilize ? 'Re-analyse' : 'Stabilise clip'}
            </button>
            {selectedClip?.stabilize && (
              <button className="btn btn-sm btn-ghost" onClick={clearStabilize} title="Remove stabilisation">
                <Trash2 size={11} />
              </button>
            )}
          </div>
          {selectedClip?.stabilize && (
            <div style={{ display: 'grid', gridTemplateColumns: '44px 1fr 34px', gap: 8, alignItems: 'center', marginTop: 6 }}>
              <span className="dim" style={{ fontSize: 9.5 }}>Strength</span>
              <input
                type="range" min={0} max={1} step={0.05}
                value={selectedClip.stabilize.strength}
                aria-label="Stabilisation strength"
                onChange={(e) => {
                  const id = selectedClip.id;
                  const v = Number(e.target.value);
                  mutateProject((pr) => setClipStabilization(pr, id, { ...selectedClip.stabilize!, strength: v }), false);
                }}
              />
              <span style={{ fontSize: 9.5, textAlign: 'right' }}>{Math.round((selectedClip.stabilize.strength ?? 1) * 100)}%</span>
            </div>
          )}
          <p className="faint" style={{ fontSize: 9, lineHeight: 1.4, marginTop: 4 }}>
            Estimates camera motion, then counters it with a small zoom so no borders show. Best on shake, not on deliberate pans.
          </p>
        </div>

        {/* Frame interpolation — VN [Video Quality] → [Optical Flow] */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Sparkles size={12} /> Frame interpolation</div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6 }}>
            {[30, 50, 60].map((f) => (
              <button
                key={f}
                data-testid={`flow-fps-${f}`}
                className={`btn btn-sm ${flowTarget === f ? 'btn-gold' : 'btn-ghost'}`}
                style={{ flex: 1, fontSize: 10 }}
                onClick={() => setFlowTarget(f)}
                title={`Interpolate this clip to ${f} fps`}
              >
                {f} fps
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button
              className="btn btn-sm btn-ghost"
              style={{ flex: 1 }}
              data-testid="flow-run"
              onClick={runFrameInterp}
              disabled={flowBusy || !selectedClip}
            >
              <Sparkles size={11} /> {flowBusy ? `Interpolating… ${Math.round(flowProgress * 100)}%` : interpolationIsCurrent(selectedClip ?? { id: '' }) ? 'Re-interpolate' : selectedClip?.flow ? 'Re-interpolate (frames stale)' : 'Interpolate clip'}
            </button>
            {selectedClip?.flow && (
              <button className="btn btn-sm btn-ghost" onClick={clearFrameInterp} title="Remove interpolation" data-testid="flow-clear">
                <Trash2 size={11} />
              </button>
            )}
          </div>
          {flowBusy && (
            <div style={{ height: 4, background: 'var(--border)', borderRadius: 2, marginTop: 6, overflow: 'hidden' }}>
              <div style={{ width: `${Math.round(flowProgress * 100)}%`, height: '100%', background: 'var(--gold)' }} />
            </div>
          )}
          {selectedClip?.flow && interpolationIsCurrent(selectedClip) && (
            <p className="faint" style={{ fontSize: 9, lineHeight: 1.4, marginTop: 6 }} data-testid="flow-status">
              Playing at {selectedClip.flow.targetFps} fps — in-between frames synthesised from motion. Timeline length and audio are unchanged.
            </p>
          )}
          {selectedClip?.flow && !interpolationIsCurrent(selectedClip) && (
            <p className="faint" style={{ fontSize: 9, lineHeight: 1.4, marginTop: 6, color: 'var(--warn, #e0a030)' }} data-testid="flow-stale">
              The frames for this clip were cleared or its trim changed — run interpolation again, or the clip plays and exports at its source rate.
            </p>
          )}
          {!selectedClip?.flow && !flowBusy && (
            <p className="faint" style={{ fontSize: 9, lineHeight: 1.4, marginTop: 4 }}>
              Analyses movement between frames and synthesises the ones in between, so smooth slow-motion and 30→60 fps footage stop stuttering. Processing runs offline in your browser.
            </p>
          )}
          {selectedClip && resolveTargetFps(selectedClip.flow?.sourceFps ?? 30, flowTarget) == null && (
            <p className="faint" style={{ fontSize: 9, lineHeight: 1.4, marginTop: 4, color: 'var(--warn, #e0a030)' }}>
              This clip is already {selectedClip.flow?.sourceFps ?? 30} fps — pick a higher target, or there are no frames to add.
            </p>
          )}
          {!selectedClip && (
            <p className="faint" style={{ fontSize: 9, lineHeight: 1.4, marginTop: 4 }}>Select a clip to interpolate it.</p>
          )}
        </div>

        {/* Chroma key — key out green/blue screen footage (export-time) */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Pipette size={12} /> Chroma key <span style={{ color: 'var(--text-faint)' }}>· key colour</span></div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, cursor: 'pointer' }} className="dim">
            <input
              type="checkbox"
              checked={Boolean(selectedClip?.chromaKey)}
              disabled={!selectedClip}
              onChange={(e) => selectedClipId && mutateProject((p) => setChromaKey(p, selectedClipId, e.target.checked ? { ...CHROMA_DEFAULTS } : null))}
              aria-label="Enable chroma key"
            />
            Key out a solid backdrop (green / blue screen)
          </label>
          {selectedClip?.chromaKey && (
            <div style={{ marginTop: 8, display: 'grid', gap: 6 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="color"
                  value={selectedClip.chromaKey.color}
                  onChange={(e) => selectedClipId && mutateProject((p) => setChromaKey(p, selectedClipId, { color: e.target.value }))}
                  aria-label="Key colour"
                  style={{ width: 40, height: 28, padding: 0, border: '1px solid var(--border-strong)', borderRadius: 6, background: 'transparent', cursor: 'pointer' }}
                />
                {CHROMA_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => selectedClipId && mutateProject((p) => setChromaKey(p, selectedClipId, { color: preset.color }))}
                    title={`${preset.label} key`}
                    aria-label={`${preset.label} key`}
                    style={{ width: 26, height: 26, borderRadius: 6, background: preset.color, border: selectedClip.chromaKey!.color.toLowerCase() === preset.color ? '2px solid var(--gold)' : '1px solid var(--border-strong)', cursor: 'pointer' }}
                  />
                ))}
                <span style={{ fontSize: 10, fontVariantNumeric: 'tabular-nums' }}>{selectedClip.chromaKey.color}</span>
              </div>
              {([
                { key: 'strength' as const, label: 'Strength' },
                { key: 'feather' as const, label: 'Feather' },
                { key: 'shadow' as const, label: 'Shadow' },
                { key: 'spill' as const, label: 'Spill' },
              ]).map(({ key, label }) => {
                const value = key === 'spill' ? (selectedClip.chromaKey!.spill ?? 0.6) : selectedClip.chromaKey![key];
                return (
                  <div key={key} style={{ display: 'grid', gridTemplateColumns: '56px 1fr 34px', gap: 8, alignItems: 'center' }}>
                    <span className="dim" style={{ fontSize: 10.5 }}>{label}</span>
                    <input
                      type="range" min={0} max={1} step={0.01}
                      data-testid={`chroma-${key}`}
                      value={value}
                      onChange={(e) => selectedClipId && mutateProject((p) => setChromaKey(p, selectedClipId, { [key]: Number(e.target.value) }))}
                      aria-label={label}
                    />
                    <span style={{ fontSize: 10, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{Math.round(value * 100)}</span>
                  </div>
                );
              })}
              <button className="btn btn-sm btn-ghost" onClick={() => selectedClipId && mutateProject((p) => setChromaKey(p, selectedClipId, null))}>Remove chroma key</button>
            </div>
          )}
          <p className="faint" style={{ fontSize: 9.5, marginTop: 6, lineHeight: 1.45 }}>Per-pixel keyer (RGB distance + despill) applied at export — preview shows props only. Strength widens the keyed range, Feather softens the edge, Shadow retains dark floor shadows, Spill pulls the green/blue fringe off edges. Heavy on 4K sources.</p>
        </div>

        {/* Transitions */}
        <div>
          <div className="h2" style={{ marginBottom: 8 }}>Transitions</div>
          <div className="effect-grid">
            {TRANSITION_GROUPS.map((group) => (
              <div key={group.group} style={{ gridColumn: '1 / -1' }}>
                <div className="faint" style={{ fontSize: 9, margin: '4px 0 3px', letterSpacing: 0.6 }}>{group.group.toUpperCase()}</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                  {group.kinds.map((kind) => (
                    <button
                      key={kind.id}
                      className={`effect-btn ${transitionKind === kind.id ? 'active' : ''}`}
                      onClick={() => setTransitionKind(kind.id)}
                      style={{ fontSize: 9.5, padding: '4px 3px' }}
                    >
                      {kind.label}
                    </button>
                  ))}
                </div>
              </div>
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

        {/* Remove silences — auto-cut dead air, re-time captions */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><VolumeX size={12} /> De-silence <span style={{ color: 'var(--text-faint)' }}>· AI dead-air cut</span></div>
          <div className="effect-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            {([{ label: '0.5s · tight', v: 0.5 }, { label: '0.7s · normal', v: 0.7 }, { label: '1.0s · gentle', v: 1.0 }]).map(({ label, v }) => (
              <button key={v} className="effect-btn" onClick={() => handleRemoveSilences(v)} title="Cut silences longer than this (word timings drive the boundaries) — undoable">
                {label}
              </button>
            ))}
          </div>
          <p className="faint" style={{ fontSize: 9.5, marginTop: 6, lineHeight: 1.45 }}>Uses Whisper word timings to find dead air. Captions, zooms, SFX, markers, voiceover and audio cues are re-timed automatically. Undo restores everything.</p>
        </div>

        {/* De-filler — cut "um"/"uh" style fillers in one press */}
        <div>
          <div className="h2" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Ban size={12} /> De-filler <span style={{ color: 'var(--text-faint)' }}>· one-press um & uh cut</span></div>
          <div className="effect-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            <button className="effect-btn" data-testid="de-filler" onClick={handleRemoveFillers} title="Remove filler words (um, uh, like…) from captions and cut their audio — undoable">
              Cut fillers
            </button>
          </div>
          <p className="faint" style={{ fontSize: 9.5, marginTop: 6, lineHeight: 1.45 }}>Finds filler words in the captions and cuts their audio spans out — speech keeps its rhythm. Captions, zooms and SFX are re-timed automatically. Undo restores everything.</p>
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
          {/* Several timelines per project — click a chip to switch (one undo step). */}
          <span data-testid="timeline-switcher" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
            {timelines.map((tl) =>
              renamingTl === tl.id ? (
                <input
                  key={tl.id}
                  autoFocus
                  value={tlNameDraft}
                  onChange={(e) => setTlNameDraft(e.target.value)}
                  onBlur={commitRenameTimeline}
                  onKeyDown={(e) => { if (e.key === 'Enter') commitRenameTimeline(); if (e.key === 'Escape') setRenamingTl(null); }}
                  aria-label="Timeline name"
                  style={{ width: 90, fontSize: 10, padding: '1px 4px' }}
                />
              ) : (
                <button
                  key={tl.id}
                  className={`btn btn-sm ${tl.active ? 'btn-gold' : 'btn-ghost'}`}
                  data-testid={tl.active ? 'timeline-active' : 'timeline-chip'}
                  data-timeline-id={tl.id}
                  onClick={() => { if (!tl.active) handleSwitchTimeline(tl.id); }}
                  onDoubleClick={() => { setRenamingTl(tl.id); setTlNameDraft(tl.name); }}
                  title={tl.active ? 'Current timeline — double-click to rename' : `Switch to ${tl.name} (double-click the active one to rename)`}
                  style={{ fontSize: 9.5, padding: '2px 7px' }}
                >
                  {tl.name}
                </button>
              ),
            )}
            <button
              className="btn btn-sm btn-ghost"
              data-testid="timeline-add"
              onClick={handleAddTimeline}
              title="Add another timeline to this project — the current one is kept"
              style={{ fontSize: 9.5, padding: '2px 7px' }}
            >+ Timeline</button>
            {timelines.length > 1 && timelines.filter((tl) => !tl.active).map((tl) => (
              <button
                key={`del-${tl.id}`}
                className="icon-toggle"
                data-testid="timeline-delete"
                data-timeline-id={tl.id}
                onClick={() => mutateProject((p) => deleteTimeline(p, tl.id))}
                title={`Delete ${tl.name}`}
                aria-label={`Delete ${tl.name}`}
                style={{ width: 18, height: 18 }}
              >×</button>
            ))}
          </span>
          <span className="faint" style={{ fontSize: 10 }}>· drag clips to move · drag edges to trim · double-click zoom dots to delete</span>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
            <button className="btn btn-sm btn-ghost" onClick={undo}>Undo</button>
            <button className="btn btn-sm btn-ghost" onClick={redo}>Redo</button>
            <button className="btn btn-sm" onClick={() => splitAtTime(tRef.current)} title="Split at playhead (S)"><Scissors size={13} /> Split</button>
            <button
              className={`btn btn-sm ${razorOn ? 'btn-gold' : 'btn-ghost'}`}
              data-testid="razor-toggle"
              onClick={toggleRazor}
              title="Razor — click a clip to cut it on that frame (B)"
            ><Scissors size={13} /> Razor</button>
            <button
              className="btn btn-sm btn-ghost"
              data-testid="join-clips"
              onClick={handleJoinClips}
              disabled={joinBusy}
              title="Join the picked clips (Shift-click) into one — same-file pieces join in place; different files render to a new clip on the backend"
            >
              {joinBusy ? 'Merging…' : 'Join'}
            </button>
            <button
              className="btn btn-sm btn-ghost"
              data-testid="import-clip"
              onClick={() => clipInputRef.current?.click()}
              title="Import another video file as a new clip at the end of the timeline"
            >
              <FilePlus size={13} /> Clip
            </button>
            <input
              ref={clipInputRef}
              type="file"
              accept="video/*"
              data-testid="import-clip-input"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importClipFile(f);
                e.target.value = '';
              }}
            />
            <button className="btn btn-sm btn-ghost" data-testid="cut-left" onClick={() => handleCutSide('left')} title="Delete left — cut the clip from its start to the playhead (Q)">⇤ Left</button>
            <button className="btn btn-sm btn-ghost" data-testid="cut-right" onClick={() => handleCutSide('right')} title="Delete right — cut the clip from the playhead to its end (W)">Right ⇥</button>
            <button
              className={`btn btn-sm ${snapOn ? 'btn-gold' : 'btn-ghost'}`}
              data-testid="snap-toggle"
              onClick={() => { const next = !snapOn; setSnapOn(next); toast('info', next ? 'Snap to edges on' : 'Snap to edges off'); }}
              title="Snap to edges — dragged clips stick to the playhead, markers and other clips (N)"
            >Snap</button>
            <button
              className={`btn btn-sm ${meterOn ? 'btn-gold' : 'btn-ghost'}`}
              data-testid="meter-toggle"
              onClick={() => setMeterOn((v) => !v)}
              title="Level meters — show how loud the timeline plays (left and right)"
            >Meters</button>
            <button className="btn btn-sm btn-ghost" onClick={handleDetachAudio} disabled={!selectedClip} title="Detach audio — pull this clip's sound onto its own lane">Detach audio</button>
            <button className="btn btn-sm btn-ghost" onClick={captureFrameNow} title="Capture a frame at the playhead"><Camera size={13} /> Frame</button>
            <button className="btn btn-sm btn-ghost" onClick={analyzeScenes} disabled={analysing} title="AI scene-cut detection + automatic frame capture">
              {analysing ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />} {analysing ? 'AI scan…' : 'AI scan'}
            </button>
            <button className="btn btn-sm btn-ghost" onClick={handleAddMarker} title="Drop a marker at the playhead (click a marker flag to jump; double-click to delete)"><Flag size={13} /> Mark</button>
            <button className="btn btn-sm btn-ghost" onClick={() => setStep('captions')}>Captions →</button>
          </div>
        </div>
        <div className="timeline-scroll">
          <div
            className="timeline-inner"
            ref={timelineRef}
            data-testid="timeline-body"
            style={{ width: trackLabelWidth + laneWidth + 8, cursor: razorOn ? 'col-resize' : undefined }}
            onClick={razorClick}
          >
            {snapBadge && (
              <div
                data-testid="snap-badge"
                style={{ position: 'absolute', top: 2, right: 8, zIndex: 30, fontSize: 9, fontWeight: 700, color: '#141414', background: 'var(--gold)', borderRadius: 4, padding: '1px 6px' }}
              >{snapBadge}</div>
            )}
            {/* Ruler */}
            <div
              className="ruler"
              style={{ marginLeft: trackLabelWidth, cursor: 'pointer' }}
              data-testid="timeline-ruler"
              title="Click to move the playhead"
              onPointerDown={(e) => {
                // Clicking the ruler seeks. Without this the only way to move the
                // playhead was to drag it, which made "split at playhead" awkward.
                const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
                const local = e.clientX - rect.left;
                seek(Math.max(0, Math.min(project.duration, local / pxPerSec)));
              }}
            >
              {Array.from({ length: Math.floor(duration / 5) + 1 }, (_, i) => i * 5).map((tick) => (
                <div key={tick} className="ruler-tick" style={{ left: tick * pxPerSec }}>{fmtTime(tick)}</div>
              ))}
              {markers.map((m, i) => (
                <button
                  key={`marker-${i}-${m}`}
                  className="marker-flag"
                  style={{ left: m * pxPerSec }}
                  title={`Marker @ ${fmtTime(m)} — click to jump, double-click to delete`}
                  onClick={() => seek(m)}
                  onDoubleClick={() => mutateProject((p) => removeMarkerAt(p, i))}
                  aria-label={`Marker at ${fmtTime(m)}`}
                >
                  <Flag size={11} fill="#f5c518" />
                </button>
              ))}
            </div>

            {/* Playhead */}
            <div className="playhead" style={{ left: trackLabelWidth + t * pxPerSec }} />

            {mainTrackPosition === 'top' && renderMainTrack()}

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

            {/* PiP & Elements lane */}
            {((project.pip ?? []).length > 0 || project.overlays.length > 0) && (
              <div className="track-row" style={{ height: 34 }}>
                <div className="track-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><MonitorPlay size={11} /> PiP/Elem</div>
                <div className="track-lane">
                  {(project.pip ?? []).map((pip) => (
                    <button
                      key={pip.id}
                      className="sfx-marker"
                      style={{ position: 'absolute', left: pip.start * pxPerSec, width: Math.max(16, (pip.end - pip.start) * pxPerSec), height: 20, top: 6, borderColor: selectedPipId === pip.id ? 'var(--gold)' : 'rgba(111,168,255,0.45)', background: 'rgba(111,168,255,0.15)', color: '#8db8ff', display: 'flex', alignItems: 'center', gap: 4, padding: '0 6px', fontSize: 8.5, borderRadius: 5, overflow: 'hidden', whiteSpace: 'nowrap' }}
                      title={`PiP — ${pip.name} (${pip.start.toFixed(1)}s → ${pip.end.toFixed(1)}s)`}
                      onClick={() => { setSelectedPipId(pip.id); setSelectedOverlayId(null); }}
                    >
                      <MonitorPlay size={10} /> {pip.name.slice(0, 16)}
                    </button>
                  ))}
                  {project.overlays.map((ov) => (
                    <button
                      key={ov.id}
                      className="sfx-marker"
                      style={{ position: 'absolute', left: ov.start * pxPerSec, width: Math.max(10, (ov.end - ov.start) * pxPerSec), height: 20, top: 6, borderColor: selectedOverlayId === ov.id ? 'var(--gold)' : 'rgba(245,197,24,0.35)', background: 'rgba(245,197,24,0.12)', color: 'var(--gold)', display: 'flex', alignItems: 'center', gap: 4, padding: '0 6px', fontSize: 8.5, borderRadius: 5, overflow: 'hidden', whiteSpace: 'nowrap' }}
                      title={`${ov.kind === 'gif' ? 'Sticker' : ov.shape} (${ov.start.toFixed(1)}s → ${ov.end.toFixed(1)}s)`}
                      onClick={() => { setSelectedOverlayId(ov.id); setSelectedPipId(null); }}
                    >
                      <Puzzle size={10} /> {ov.kind === 'gif' ? 'GIF' : ov.shape}
                    </button>
                  ))}
                </div>
              </div>
            )}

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

            {/* Imported audio lane */}
            {project.audioClip && (
              <div className="track-row" style={{ height: 36 }}>
                <div className="track-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><FileAudio size={11} /> Audio</div>
                <div className="track-lane">
                  <button
                    className="caption-block"
                    style={{ left: project.audioClip.at * pxPerSec, width: Math.max(28, project.audioClip.duration * pxPerSec), borderColor: '#4aa3ff', color: '#a8d4ff', cursor: 'pointer', textAlign: 'left' }}
                    title={`${project.audioClip.name} — click to jump to its start`}
                    onClick={() => seek(project.audioClip!.at)}
                  >
                    {project.audioClip.name}
                  </button>
                </div>
              </div>
            )}

            {mainTrackPosition === 'bottom' && renderMainTrack()}

            {/* Multi-track lanes — V2..V5 video, A1..A5 audio */}
            <input
              ref={trackFileRef}
              type="file"
              accept="video/*,audio/*,image/*"
              style={{ display: 'none' }}
              aria-hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f && trackImportLane) importTrackFile(f, trackImportLane);
                e.target.value = '';
                setTrackImportLane(null);
              }}
            />
            {ensureTracks(project).filter((tr) => tr.id !== 'V1').map((tr) => (
              <div
                key={tr.id}
                className="track-row"
                style={{ height: 30, opacity: tr.muted || tr.hidden ? 0.45 : 1 }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const itemId = e.dataTransfer.getData('text/track-item');
                  if (itemId) mutateProject((pr) => moveTrackItemToTrack(pr, itemId, tr.id));
                }}
              >
                <div className="track-label" style={{ display: 'flex', alignItems: 'center', gap: 2, fontSize: 8.5 }}>
                  <button
                    className="icon-toggle"
                    style={{ width: 15, height: 15 }}
                    title={tr.muted ? `Unmute ${tr.id}` : `Mute ${tr.id}`}
                    onClick={() => mutateProject((pr) => setTrackFlag(pr, tr.id, 'muted', !tr.muted))}
                  >
                    {tr.muted ? <VolumeX size={9} /> : <Volume2 size={9} />}
                  </button>
                  {trackKind(tr.id) === 'video' && (
                    <button
                      className="icon-toggle"
                      style={{ width: 15, height: 15 }}
                      title={tr.hidden ? `Show ${tr.id}` : `Hide ${tr.id}`}
                      onClick={() => mutateProject((pr) => setTrackFlag(pr, tr.id, 'hidden', !tr.hidden))}
                    >
                      {tr.hidden ? <EyeOff size={9} /> : <Eye size={9} />}
                    </button>
                  )}
                  <button
                    className="icon-toggle"
                    style={{ width: 15, height: 15, color: tr.locked ? 'var(--gold)' : undefined }}
                    title={tr.locked ? `Unlock ${tr.id}` : `Lock ${tr.id}`}
                    onClick={() => mutateProject((pr) => setTrackFlag(pr, tr.id, 'locked', !tr.locked))}
                  >
                    <Lock size={9} />
                  </button>
                  <span>{tr.id}</span>
                </div>
                <div className="track-lane" style={{ minHeight: 28 }}>
                  {tr.items.map((item) => (
                    <div
                      key={item.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/track-item', item.id);
                        setLaneDrag({ itemId: item.id });
                      }}
                      onDragEnd={() => setLaneDrag(null)}
                      onClick={() => seek(item.start)}
                      title={`${item.name} — ${fmtTime(item.start)} → ${fmtTime(item.end)}`}
                      style={{
                        position: 'absolute',
                        left: item.start * pxPerSec,
                        width: Math.max(14, (item.end - item.start) * pxPerSec),
                        top: 4,
                        height: 20,
                        borderRadius: 5,
                        border: `1px solid ${laneDrag?.itemId === item.id ? 'var(--gold)' : trackKind(tr.id) === 'video' ? 'rgba(111,168,255,0.45)' : 'rgba(61,220,132,0.45)'}`,
                        background: trackKind(tr.id) === 'video' ? 'rgba(111,168,255,0.16)' : 'rgba(61,220,132,0.14)',
                        color: trackKind(tr.id) === 'video' ? '#8db8ff' : '#8ff0b8',
                        fontSize: 8,
                        padding: '0 5px',
                        overflow: 'hidden',
                        whiteSpace: 'nowrap',
                        cursor: 'grab',
                        userSelect: 'none',
                      }}
                    >
                      {project.clips.some((c) => c.detachedTo === item.id) && (
                        <button
                          className="icon-toggle"
                          data-testid="reattach-audio"
                          style={{ width: 13, height: 13 }}
                          title="Reattach audio to its clip"
                          aria-label="Reattach audio"
                          onClick={(e) => { e.stopPropagation(); handleReattachAudio(item.id); }}
                        >
                          <Lock size={8} />
                        </button>
                      )}
                      {item.name}
                      <button
                        className="icon-toggle"
                        style={{ position: 'absolute', right: 1, top: 1, width: 13, height: 13 }}
                        title="Remove item"
                        onClick={(e) => { e.stopPropagation(); mutateProject((pr) => removeTrackItem(pr, item.id)); }}
                      >
                        <X size={8} />
                      </button>
                    </div>
                  ))}
                  <button
                    className="btn btn-sm btn-ghost"
                    style={{ position: 'absolute', left: 2, top: 4, height: 20, padding: '0 6px', fontSize: 8.5 }}
                    title={`Add media to ${tr.id} at the playhead`}
                    onClick={() => { setTrackImportLane(tr.id); trackFileRef.current?.click(); }}
                  >
                    + {tr.id}
                  </button>
                </div>
              </div>
            ))}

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
        {meterOn && (
          <div className="level-meters" data-testid="level-meters" title="Level meters — how loud the timeline plays, left and right">
            {(['left', 'right'] as const).map((ch) => {
              const v = meterLevels[ch];
              const y = meterReading ? meterReading.peak : 0;
              return (
                <div key={ch} className="meter-col" style={{ position: 'relative', width: 7, height: '100%', background: 'rgba(255,255,255,0.06)', borderRadius: 3, overflow: 'hidden' }}>
                  <div
                    className="meter-fill"
                    style={{
                      position: 'absolute', bottom: 0, left: 0, right: 0,
                      height: `${Math.min(100, Math.max(0, v * 100))}%`,
                      background: meterBand(y) === 'red' ? 'linear-gradient(to top, #3ddc84 0 55%, #f5c518 55% 78%, #ff4d4d 78% 100%)'
                        : meterBand(y) === 'yellow' ? 'linear-gradient(to top, #3ddc84 0 60%, #f5c518 60% 100%)' : '#3ddc84',
                      transition: 'height 60ms linear',
                    }}
                  />
                </div>
              );
            })}
            <span className="faint" style={{ fontSize: 8, writingMode: 'vertical-rl', textAlign: 'center' }}>
              {meterReading ? `${meterReading.peakDb === -Infinity ? '−∞' : Math.round(meterReading.peakDb)} dB` : 'L/R'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

// CSS mask helpers for the preview — mirror lib/fx/mask.ts paths.
function maskClipPath(mask: ClipMask | null | undefined, box: { w: number; h: number }): string | undefined {
  if (!mask || mask.shape === 'none') return undefined;
  const s = Math.min(box.w, box.h) * Math.max(0.05, mask.scale);
  const cx = mask.x * 100;
  const cy = mask.y * 100;
  const sw = (s / Math.max(1, box.w)) * 100;
  const sh = (s / Math.max(1, box.h)) * 100;
  switch (mask.shape) {
    case 'circle':
    case 'ellipse':
      return `ellipse(${sw / 2}% ${sh / 2}% at ${cx}% ${cy}%)`;
    case 'rounded':
      return `inset(${Math.max(0, cy - sh / 2)}% ${Math.max(0, 100 - cx - sw / 2)}% ${Math.max(0, 100 - cy - sh / 2)}% ${Math.max(0, cx - sw / 2)}% round ${Math.min(sw, sh) * 0.14}%)`;
    case 'triangle':
      return `polygon(${cx}% ${cy - sh / 2}%, ${cx + sw / 2}% ${cy + sh / 2}%, ${cx - sw / 2}% ${cy + sh / 2}%)`;
    case 'hexagon': {
      const pts: string[] = [];
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 3;
        pts.push(`${cx + Math.cos(a) * (sw / 2)}% ${cy + Math.sin(a) * (sh / 2)}%`);
      }
      return `polygon(${pts.join(', ')})`;
    }
    case 'star': {
      const pts: string[] = [];
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 1 : 0.42;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        pts.push(`${cx + Math.cos(a) * (sw / 2) * r}% ${cy + Math.sin(a) * (sh / 2) * r}%`);
      }
      return `polygon(${pts.join(', ')})`;
    }
    case 'heart':
      return `path("M ${cx} ${cy + sh * 0.45} C ${cx - sw * 0.68} ${cy - sh * 0.1}, ${cx - sw * 0.35} ${cy - sh * 0.6}, ${cx} ${cy - sh * 0.45} C ${cx + sw * 0.35} ${cy - sh * 0.6}, ${cx + sw * 0.68} ${cy - sh * 0.1}, ${cx} ${cy + sh * 0.45} Z")`;
    default:
      return undefined;
  }
}

function KeyDiamond({ active, onToggle, label }: { active: boolean; onToggle: () => void; label: string }) {
  return (
    <button
      type="button"
      className="icon-toggle"
      style={{ width: 20, height: 20, color: active ? 'var(--gold)' : 'var(--text-faint)' }}
      onClick={onToggle}
      title={label}
      aria-pressed={active}
      aria-label={label}
    >
      <Diamond size={11} fill={active ? 'var(--gold)' : 'none'} strokeWidth={2} />
    </button>
  );
}

function CaptionsSmall() {
  return <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ verticalAlign: -2 }}><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 15h4M7 11h10M7 12h2"/></svg>;
}
