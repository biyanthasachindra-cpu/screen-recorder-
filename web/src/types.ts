// Shared project / timeline / caption types for FrameCast Studio Web

export interface CaptionWord {
  id: string;
  text: string;
  start: number; // seconds, media time
  end: number;
  confidence: number; // 0..1
  highlight?: boolean;
  corrected?: boolean;
}

export interface CaptionSegment {
  id: string;
  words: CaptionWord[];
  styleId: string;
  layer: 'primary' | 'secondary';
  lang: 'si' | 'en' | 'mixed';
}

export interface ZoomKeyframe {
  id: string;
  time: number;
  scale: number; // 1 = no zoom
  x: number; // focus point 0..1 (of frame width)
  y: number; // focus point 0..1
  easing: 'snap' | 'smooth';
}

export type TransitionKind = 'none' | 'fade' | 'slide' | 'zoom' | 'wipe' | 'blur' | 'flash';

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

export interface VideoClip {
  id: string;
  name: string;
  sourceUrl: string;
  sourceStart: number; // source in-point (seconds)
  sourceEnd: number; // source out-point (seconds)
  timelineStart: number; // position on timeline (seconds)
}

export interface FrameCapture {
  id: string;
  at: number;
  dataUrl: string;
  auto: boolean;
  label: string;
}

export interface ProjectAssets {
  frames: FrameCapture[];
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
  audioBitrate: number;
  includeSfx: boolean;
  music: 'none' | 'colombo-nights' | 'tropical-drift' | 'rising-waves';
  musicGain: number;
}

export interface AppSettings {
  fontFamily: 'abhaya' | 'noto-sinhala' | 'system';
  captionFontScale: number;
  captionTiming: 'word' | 'line';
  blurBackground: boolean;
  webcam: boolean;
  hfToken: string;
  whisperModel: string;
  translateModel: string;
  autoCaptureFrames: boolean;
  autoZoom: boolean;
  highlightWords: boolean;
}
