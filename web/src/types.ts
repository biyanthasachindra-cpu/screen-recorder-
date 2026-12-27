// Shared project / timeline / caption types for FrameCast Studio Web

import type { AspectId } from './lib/frame/aspect';

export interface CaptionWord {
  id: string;
  text: string;
  start: number; // seconds, media time
  end: number;
  confidence: number; // 0..1
  highlight?: boolean;
  corrected?: boolean;
}

/** Global caption placement / layering (Capify: "Captions > Over them"). */
export interface CaptionSettings {
  /** Vertical anchor as a fraction of frame height, 0 = top, 1 = bottom. */
  y: number;
  /** Draw captions above PiP / overlays / layers instead of beneath them. */
  overLayers: boolean;
}

export interface CaptionSegment {
  id: string;
  words: CaptionWord[];
  styleId: string;
  layer: string; // 'primary' | 'secondary' | 'layer3' | 'layer4' | 'layer5' (see lib/captions/layers.ts)
  lang: 'si' | 'en' | 'mixed';
  speaker?: string; // set by offline diarisation ('Speaker 1' | 'Speaker 2')
}

export interface ZoomKeyframe {
  id: string;
  time: number;
  scale: number; // 1 = no zoom
  x: number; // focus point 0..1 (of frame width)
  y: number; // focus point 0..1
  easing: 'snap' | 'smooth';
}

export type TransitionKind =
  | 'none'
  // classic
  | 'fade' | 'slide' | 'zoom' | 'wipe' | 'blur' | 'flash'
  // directional / geometric
  | 'slideUp' | 'slideDown' | 'pushLeft' | 'pushRight'
  | 'wipeRight' | 'wipeUp' | 'wipeDown' | 'iris' | 'circleOpen'
  | 'venetian' | 'blinds' | 'checker'
  // optical / light
  | 'spin' | 'zoomOut' | 'whip' | 'glitch' | 'shimmer' | 'lightLeak'
  | 'filmBurn' | 'neonPulse'
  // dissolves
  | 'crossDissolve' | 'mosaic' | 'pixelate' | 'softWipe';

export interface ClipTransition {
  id: string;
  kind: TransitionKind;
  duration: number; // seconds
  atBoundary: string; // clip id it precedes
}

export interface SfxEvent {
  id: string;
  at: number;
  sfx: string;
  gain: number;
}

export interface CropRect {
  x: number; // 0..1 fraction of source width
  y: number; // 0..1 fraction of source height
  width: number; // 0..1 fraction of source width
  height: number; // 0..1 fraction of source height
}

export type SpeedCurveId = 'none' | 'flashIn' | 'flashOut' | 'hero' | 'montage' | 'jump' | 'bullet';

export interface ImportedAudioClip {
  id: string;
  name: string;
  at: number; // timeline seconds where the clip starts
  duration: number;
  gain: number; // 0..1.5
}

export interface VoiceoverCue {
  id: string;
  text: string;
  voice: string;
  at: number; // timeline seconds where the cue starts
  duration: number; // seconds
}

export interface ChromaKeySettings {
  color: string; // hex, e.g. '#00b140' (green) or '#004de6' (blue)
  strength: number; // 0..1 — how far from the key colour pixels are removed
  feather: number; // 0..1 — softness of the removal edge
  shadow: number; // 0..1 — retain dark foreground-cast shadows near the floor
  /** 0..1 — how strongly the key colour's fringe is pulled off hair and edges.
   *  The keyer always does a light despill; this scales how much is removed. */
  spill?: number;
}

export interface ClipAdjust {
  brightness: number;
  contrast: number;
  saturation: number;
  temperature: number;
  tint: number;
}

export type MaskShape = 'none' | 'circle' | 'ellipse' | 'rounded' | 'triangle' | 'hexagon' | 'star' | 'heart' | 'linear' | 'mirror';

export interface ClipMask {
  shape: MaskShape;
  feather: number; // 0..0.5 fraction of the mask box — soft edge
  scale: number; // 0.2..1.5 fraction of the frame the mask covers
  x: number; // 0..1 mask centre
  y: number; // 0..1
  /** Keep the outside of the shape instead of the inside. */
  invert?: boolean;
  /** Degrees, clockwise — turns the shape (and the linear cut line) about the centre. */
  rotation?: number;
  /** `mirror` only: width of the kept band, as a fraction of the mask box. */
  thickness?: number;
}

export interface Stabilization {
  /**
   * 0..1 smoothing of the estimated transform. The motion track itself lives in
   * the runtime cache (keyed by clip id), which is why nothing here describes
   * the analysed range.
   */
  strength: number;
}

export interface VideoClip {
  id: string;
  name: string;
  sourceUrl: string;
  sourceStart: number; // source in-point (seconds)
  sourceEnd: number; // source out-point (seconds)
  timelineStart: number; // position on timeline (seconds)
  rotation?: 0 | 90 | 180 | 270; // quarter turns applied at render time
  flipH?: boolean;
  flipV?: boolean;
  crop?: CropRect | null; // composition crop (reframes the clip)
  reverse?: boolean; // play the trimmed window backwards (audio muted)
  muted?: boolean; // sound muted on this clip (M, or after Detach audio)
  volume?: number; // 0..2 clip gain applied to its own sound
  /** Id of the audio-lane item created by Detach audio, so Reattach finds it. */
  detachedTo?: string;
  freezeAt?: number | null; // if set, render a still of this source time for the whole clip
  speed?: number; // playback rate for the trimmed window (timeline seconds = window / speed)
  speedCurve?: SpeedCurveId; // non-linear ramp within the window (video-only, frame stepped)
  filterId?: string; // colour filter preset id (see lib/fx/color.ts)
  filterIntensity?: number; // 0..1
  adjust?: ClipAdjust; // basic correction: brightness/contrast/saturation/temperature/tint
  chromaKey?: ChromaKeySettings | null; // key out a solid colour backdrop (green/blue screen)
  hsl?: ClipHsl | null; // per-colour-range hue/saturation/luminance grading
  curves?: ClipCurves | null; // master + per-channel tonal curves
  reframeFocus?: number; // 0..1 horizontal focus when the output aspect is narrower (auto reframe)
  mask?: ClipMask | null; // shape mask (preview + export use the same path)
  stabilize?: Stabilization | null; // motion track metadata (knots live in the runtime cache)
  mosaic?: MosaicRegion[] | null; // blur / pixelate / hex / triangle privacy regions (VN-style)
  motionFx?: MotionFx[] | null; // timed motion effects (zoom / shake / spin / pulse ...)
  cutout?: CutoutSettings | null; // person cutout: seamless backdrop or transparent subject
  /** Imported .cube LUT applied to this clip (Capify / Resolve style). */
  lut?: LutSetting | null;
  /**
   * Frame interpolation (VN "Optical Flow"): the clip was processed to play at
   * `targetFps` with synthesised in-between frames. The frames themselves live
   * in the runtime registry (they are blobs), so this only records that the
   * pass ran and at what rate.
   */
  flow?: ClipFlow | null;
  /** Smart brush: paint over background in the preview; removed at render. */
  brush?: BrushMask | null;
}

export interface ClipFlow {
  targetFps: number;
  sourceFps: number;
}

/** A `.cube` LUT attached to a clip. The table lives in a runtime cache. */
export interface LutSetting {
  /** Cache key into the loaded LUT table (see lib/fx/lutCache). */
  id: string;
  name: string;
  /** 0..1 blend between the original frame and the graded result. */
  strength: number;
}

export type MosaicStyle = 'blur' | 'pixel' | 'hex' | 'triangle';

/** A free-form mosaic / blur patch that tracks a part of the frame. */
/** One smart-brush stroke: a painted path in normalised source coords. */
export interface BrushStroke {
  points: { x: number; y: number }[]; // 0..1 of source frame
  radius: number;   // brush radius as a fraction of frame height
  feather: number;  // 0..1 soft edge of the stroke
}

/** Smart-brush removal: painted strokes + how aggressively to key them out. */
export interface BrushMask {
  strokes: BrushStroke[];
  /** 0..1 — colour distance considered "the background you painted over". */
  tolerance: number;
  /** 0..1 — softness of the colour-match edge. */
  feather: number;
}

export interface MosaicRegion {
  id: string;
  style: MosaicStyle;
  x: number; // 0..1 centre
  y: number;
  width: number; // 0..1 of frame width
  height: number;
  rotation: number; // degrees
  /** 0..1 — blur radius / pixel cell size / pattern density. */
  strength: number;
  feather: number; // 0..0.5 soft edge
  /** Optional auto-tracking: follow the dominant motion of the clip. */
  track?: boolean;
}

export type MotionFxKind = 'zoom' | 'shake' | 'spin' | 'pulse' | 'swing' | 'wobble' | 'bounce' | 'slide';

/** A motion effect that plays for [start, end] seconds of the clip. */
export interface MotionFx {
  id: string;
  kind: MotionFxKind;
  start: number; // timeline seconds
  end: number;
  /** 0..1 effect amount (zoom depth, shake pixels, spin turns...). */
  amount: number;
  /** Cycles per second for rhythmic effects (pulse, wobble, bounce). */
  frequency: number;
  /** 0..1 how much the effect fades in/out at its edges. */
  fade: number;
}

/** VN Cutout: separate the person from the background in-clip. */
export interface CutoutSettings {
  /** 'backdrop' keeps the person and swaps the background. */
  mode: 'backdrop';
  /** 'solid' = flat colour · 'blur' = blur the original background ·
   *  'gradient' = studio gradient (uses `background` + `background2`). */
  backdropStyle: 'solid' | 'blur' | 'gradient';
  background: string; // hex — solid fill or gradient start
  background2: string; // hex — gradient end
  blurBackdrop: number; // 0..1 blur strength of the original background
  feather: number; // 0..1 mask softness
  opacity: number; // 0..1 subject opacity
}

/** Sticker / GIF with an optional soft body-follow halo (VN "Body FX"). */
export interface StickerGlow {
  color: string;
  width: number; // 0..1 relative halo width
  pulse: number; // 0..1 breathing amount
}


export type VoiceEffectId = 'none' | 'deep' | 'chipmunk' | 'robot' | 'echo' | 'phone' | 'radio' | 'whisper' | 'villain' | 'cave';

export interface AudioEffects {
  voice: VoiceEffectId; // applied to clip audio in preview cue playback + export mix
  denoise: number; // 0..1 high-pass + noise-gate strength for the program audio
  denoiseLowCut: number; // Hz, 40..300
  denoiseGateDb: number; // -60..-10 dBFS threshold
}

export interface TemplateSlot {
  id: string; // 'headline' | 'subhead' | 'accent' | 'badge' | 'cta'
  label: string;
  text: string; // what the slot displays
  start: number;
  end: number;
  x: number; // 0..1
  y: number;
  scale: number; // fraction of the smaller side
  styleId: string; // caption style id from lib/captions/styles.ts
  color: string;
  uppercase: boolean;
  letterSpacing: number;
  align: 'left' | 'center' | 'right';
  backdrop: boolean;
}

export interface TextTemplate {
  id: string; // template id (see lib/text/templates.ts)
  name: string;
  slots: TemplateSlot[];
}

export interface HslRangeAdjust {
  hue: number; // -100..100 (range: ±60°, master: ±180°)
  saturation: number; // -100..100
  luminance: number; // -100..100
}

export interface ClipHsl {
  master: HslRangeAdjust;
  red: HslRangeAdjust;
  yellow: HslRangeAdjust;
  green: HslRangeAdjust;
  cyan: HslRangeAdjust;
  blue: HslRangeAdjust;
  magenta: HslRangeAdjust;
}

export interface CurvePoint {
  x: number; // 0..1 input
  y: number; // 0..1 output
}

export interface ClipCurves {
  master: CurvePoint[];
  r: CurvePoint[];
  g: CurvePoint[];
  b: CurvePoint[];
}

export interface FrameCapture {
  id: string;
  at: number;
  dataUrl: string;
  auto: boolean;
  label: string;
}

export interface CursorSample {
  x: number; // 0..1 of the tab/viewport width
  y: number; // 0..1 of the tab/viewport height
  t: number; // seconds since recording start
  click: boolean;
}

export interface ProjectAssets {
  frames: FrameCapture[];
}

export type ShapeId =
  | 'arrow-right'
  | 'arrow-up-right'
  | 'circle'
  | 'ring'
  | 'star'
  | 'heart'
  | 'check'
  | 'cross'
  | 'lightning'
  | 'bubble'
  | 'burst'
  | 'line';

export type KeyframeEase = 'linear' | 'ease' | 'easeIn' | 'easeOut' | 'easeInOut' | 'hold';

/** Cubic-bezier timing curve (x1,y1,x2,y2) — the CapCut-style curve editor. */
export interface KeyframeCurve {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PropertyKeyframe {
  id: string;
  property: string; // e.g. 'x' | 'y' | 'scale' | 'rotation' | 'opacity'
  at: number; // timeline seconds
  value: number;
  ease?: KeyframeEase;
  curve?: KeyframeCurve; // per-keyframe custom bezier (overrides `ease` outgoing)
}

/** A two-colour gradient layer (Capify 1.1.1: + Layer > Gradient). */
export interface GradientSettings {
  /** Linear angle in degrees (0 = left→right). Ignored for radial. */
  angle: number;
  /** 'linear' or a centre-out radial. */
  shape: 'linear' | 'radial';
  color: string;
  color2: string;
  /** 0..1 alpha at the first stop (the other end is usually clear). */
  opacity: number;
  /** 0..1 alpha at the second stop. */
  opacity2: number;
  /** Cover the whole frame (true) or sit as a sized layer (false). */
  fullFrame: boolean;
}

export interface TimedOverlay {
  id: string;
  kind: 'gif' | 'shape' | 'gradient';
  url?: string; // gif: remote source (Giphy) — decoded + cached at use time
  shape?: ShapeId; // shape: which vector shape to draw
  color?: string; // shape: hex fill/stroke
  start: number; // timeline seconds
  end: number; // timeline seconds
  x: number; // 0..1 frame position (centre)
  y: number; // 0..1 frame position (centre)
  scale: number; // 0.2..3 — fraction of the frame's smaller side (gif base = 35%)
  rotation: number; // degrees
  flipH?: boolean;
  opacity?: number; // 0..1, defaults 1
  keyframes?: PropertyKeyframe[]; // animated x/y/scale/rotation/opacity
  glow?: StickerGlow | null; // soft halo that follows the sticker (body-fx look)
  blendMode?: import('./lib/fx/blend').BlendMode; // layer blend (Capify: 16 modes)
  gradient?: GradientSettings; // gradient layers
  /** Layer entrance/exit animation (Capify: 22 presets). */
  anim?: import('./lib/fx/layerAnim').LayerAnim;
}

export interface PipClip {
  id: string;
  name: string;
  url: string; // object URL — runtime only (not persisted across reloads)
  start: number; // timeline seconds
  end: number; // timeline seconds
  x: number; // 0..1 frame position (centre)
  y: number; // 0..1 frame position (centre)
  scale: number; // 0.1..0.9 — fraction of the output frame width
  rotation?: number; // degrees
  opacity?: number; // 0..1, defaults 1
  keyframes?: PropertyKeyframe[]; // animated x/y/scale/rotation/opacity
  blendMode?: import('./lib/fx/blend').BlendMode; // layer blend (Capify: 16 modes)
  /** 'video' (default) or a still image layer — PNG/JPG/WebP logo, overlay art. */
  media?: 'video' | 'image';
}

export type TrackKind = 'video' | 'audio';

/** A clip instance on a multi-track lane (V2..V5 video, A1..A5 audio). */
export interface TrackItem {
  id: string;
  name: string;
  sourceUrl: string;
  start: number; // timeline seconds
  end: number;
  sourceStart: number; // in-point in the source
  speed: number; // 0.1..16
  volume: number; // audio: 0..2
  gain: number; // audio: 0..2
  offsetX: number; // video: -0.5..0.5 position nudge
  offsetY: number;
  opacity: number; // 0..1
  muted: boolean;
  /** Item is a still image rather than a video. */
  isImage?: boolean;
  /** Ken Burns: 0..1 zoom drift across the item (stills only). */
  kenBurns?: number;
}

export interface TimelineTrack {
  id: string; // 'V1'..'V5' | 'A1'..'A5'
  kind: TrackKind;
  name: string;
  muted: boolean;
  hidden: boolean;
  locked: boolean;
  items: TrackItem[];
}

/**
 * Main Track Mode (VN). Controls how edits treat time on the primary track.
 *  - quick: clips stay connected; edits close gaps (the historical behaviour)
 *  - pro:   absolute timestamps; edits leave gaps unless autoRipple is on
 */
export interface MainTrackSettings {
  mode: 'quick' | 'pro';
  /** Pro only: pull later clips closed after an edit. Defaults to on. */
  autoRipple: boolean;
  /** Where the main track renders in the track stack. */
  position: 'top' | 'bottom';
}

/** Split-screen / collage layout for the program video. */
export type SplitLayout =
  | 'none'
  | 'two-h' | 'two-v'
  | 'three-left' | 'three-top'
  | 'four-grid'
  | 'six-grid'
  | 'nine-grid'
  | 'pip-corner';

/** A fill cell: what to draw in a split-screen region. */
export interface SplitSlot {
  /** 'program' = the main recording; 'track:<itemId>' = a V2..V5 item. */
  source: string;
  /** Optional trim inside the cell (0..1 of the cell) — reframing. */
  zoom?: number;
  offsetX?: number;
  offsetY?: number;
}

export interface SplitScreen {
  layout: SplitLayout;
  slots: SplitSlot[];
  gap: number; // px at 1080p reference
  radius: number; // rounded corner radius
  background: string; // hex colour filling the gaps
}

/** One adjustment layer: a stack of effect params applied to everything drawn
 *  below it between `start` and `end` (seconds). Values are multipliers /
 *  amounts in the same units as the export filters. */
export interface AdjustmentLayer {
  id: string;
  name: string;
  start: number;
  end: number;
  /** 0 = no change; positive brightens, negative darkens. */
  brightness: number;
  contrast: number;
  saturation: number;
  /** 0..1 — how much warm/cool the layer pushes (positive = warm). */
  temperature: number;
  /** 0..1 blur amount (0 = none). */
  blur: number;
  /** 0..1 haze/glow lift. */
  glow: number;
  /** Optional CSS filter string *in addition to* the numeric params. */
  extraFilter?: string;
  /** Blend of the layer's colour grade (0..1). */
  opacity: number;
}

/** Timeline-scoped slice of a project — everything a timeline variant owns. */
export interface TimelineState {
  clips: VideoClip[];
  tracks?: TimelineTrack[];
  zooms: ZoomKeyframe[];
  transitions: ClipTransition[];
  sfx: SfxEvent[];
  captions: CaptionSegment[];
  overlays: TimedOverlay[];
  pip: PipClip[];
  adjustments?: AdjustmentLayer[];
  markers?: number[];
  duration: number;
  fadeToBlack?: number;
  audioFadeOut?: number;
  voiceover?: VoiceoverCue | null;
  audioClip?: ImportedAudioClip | null;
  textTemplate?: TextTemplate | null;
  split?: SplitScreen | null;
  captionSettings?: CaptionSettings;
  mainTrack?: MainTrackSettings;
}

/** A parked timeline: id, display name, and its snapshot. */
export interface TimelineVariant {
  id: string;
  name: string;
  state: TimelineState;
}

export interface Project {
  name: string;
  sourceUrl: string | null;
  sourceName: string;
  duration: number; // seconds (timeline duration)
  sourceDuration: number;
  clips: VideoClip[];
  zooms: ZoomKeyframe[];
  transitions: ClipTransition[];
  sfx: SfxEvent[];
  captions: CaptionSegment[];
  assets: ProjectAssets;
  cursorTrack?: CursorSample[];
  markers?: number[]; // timeline positions (seconds) laid by the user
  voiceover?: VoiceoverCue | null; // AI voiceover cue (PCM kept in a runtime cache)
  audioClip?: ImportedAudioClip | null; // imported audio (PCM kept in a runtime cache)
  overlays: TimedOverlay[]; // stickers / GIFs / shapes on their own timed layer
  pip: PipClip[]; // picture-in-picture clips on their own timed layer
  textTemplate?: TextTemplate | null; // designed title/caption template cards
  audioEffects?: AudioEffects; // voice effects + denoise (preview + export)
  tracks?: TimelineTrack[]; // multi-track lanes (V2..V5 / A1..A5); V1 = clips[]
  mainTrack?: MainTrackSettings; // VN-style Quick/Pro timeline behaviour
  split?: SplitScreen | null; // split-screen / collage layout
  adjustments?: AdjustmentLayer[]; // adjustment layers (above tracks, below overlays)
  captionSettings?: CaptionSettings; // global caption placement + layering
  /** Fade the picture to black over the last N seconds (0 or absent = off). */
  fadeToBlack?: number;
  /** Fade the program audio out over the last N seconds (0 or absent = off). */
  audioFadeOut?: number;
  /** Snap dragged clips and trim edges to the playhead, markers and other
   *  clips. On by default; the tray toggle writes it. */
  snapEnabled?: boolean;
  /** Other timelines of this project (the active one lives in the fields above). */
  timelines?: TimelineVariant[];
  /** Id of the timeline the top-level fields currently hold. */
  activeTimelineId?: string;
}

export type BeatId = 'kick' | 'snare' | 'hat';

export interface BeatPoint {
  t: number; // timeline seconds
  strength: number; // 0..1
  kind: BeatId;
}


export type StudioStep = 'record' | 'edit' | 'captions' | 'export' | 'models';

export interface ExportSettings {
  resolution: '720' | '1080' | '1440' | '2160' | 'original';
  fps: 30 | 60;
  container: 'auto' | 'mp4' | 'webm';
  greenScreen: boolean;
  textBehindPerson: boolean;
  blurBackground: boolean;
  burnCaptions: boolean;
  secondaryLayer: boolean;
  includeSfx: boolean;
  music: 'none' | import('./lib/audio/music').MusicTrackId;
  musicGain: number;
  /** Dip the backing track under speech (caption word timings drive the envelope). */
  musicDucking: boolean;
  /** How deep the dip goes: 0..1 fraction of musicGain while speech is active. */
  musicDuckLevel: number;
  sharpen?: number; // 0..1 unsharp-mask / upscale pass on the program frame
  background: 'blur' | 'sunset' | 'ocean' | 'studio' | 'light' | 'black' | 'custom';
  backgroundColor: string; // used when background === 'custom'
  videoPadding: number;   // 0..0.18 fraction shrunk from the frame edges
  cornerRadius: number;   // 0..0.09 fraction of the content width
  shadow: number;         // 0..1 strength of the drop shadow under the frame
  aspect: AspectId;       // output aspect ratio (composition geometry)
  motionBlur: number;     // 0..1 — shutter-blur strength on fast motion
  /** 0 = follow the resolution/fps guidance; >0 = the user typed a bitrate. */
  bitrate?: number;
  /** Encoder choice. The browser build can offer H.264/VP9; the rest read as
   *  unavailable rather than being silently substituted. */
  codec?: 'h264' | 'hevc' | 'av1';
  /** Ask for a 10-bit encode where the encoder supports it. */
  tenBit?: boolean;
}

export interface AppSettings {
  fontFamily: 'abhaya' | 'noto-sinhala' | 'system';
  captionFontScale: number;
  captionTiming: 'word' | 'line';
  blurBackground: boolean;
  webcam: boolean;
  hfToken: string;
  whisperModel: string;
}
