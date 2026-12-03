// AI engine map — pure helpers describing how every AI engine wires into the
// Record → Edit → Captions → Export pipeline. Used by the Models & Benchmarks
// page ("AI engines by stage" board) and by inline status chips in each view.
// No DOM access except the two guarded localStorage readers.

import type { CaptionSegment, Project, ZoomKeyframe } from '../../types';

export const CAPTION_LAYER_ORDER = ['primary', 'secondary', 'layer3', 'layer4', 'layer5'] as const;
export type CaptionLayerOrder = (typeof CAPTION_LAYER_ORDER)[number];

export function captionWords(project: Project, layer: string = 'primary'): number {
  return project.captions.filter((s) => s.layer === layer).reduce((n, s) => n + s.words.length, 0);
}

export function captionLayersPresent(project: Project): string[] {
  return CAPTION_LAYER_ORDER.filter((id) => project.captions.some((c) => c.layer === id));
}

export function lowConfidenceWords(project: Project, threshold = 0.62): number {
  return project.captions
    .filter((s) => s.layer === 'primary')
    .flatMap((s) => s.words)
    .filter((w) => (w.confidence ?? 1) < threshold).length;
}

/** Speech-timed zoom keyframes (excludes recorded click zooms). */
export function speechZoomCount(zooms: ZoomKeyframe[]): number {
  return zooms.filter((z) => z.id.startsWith('zoom-')).length;
}

/** Zoom keyframes generated from the recorded pointer/click track. */
export function clickZoomCount(zooms: ZoomKeyframe[]): number {
  return zooms.filter((z) => z.id.startsWith('clickzoom-')).length;
}

export function clickSamples(project: Project): number {
  return (project.cursorTrack ?? []).filter((s) => s.click).length;
}

export function cursorSamples(project: Project): number {
  return project.cursorTrack?.length ?? 0;
}

export function hasSpeechZooms(zooms: ZoomKeyframe[]): boolean {
  return speechZoomCount(zooms) > 0;
}

export function captionModelLabel(model: string): string {
  const name = model.split('/').pop() ?? model;
  return name.replace(/-best$/, '');
}

/** User override for the person-segmentation engine: tasks | legacy | auto (default). */
export function readSegmenterBackend(): 'auto' | 'tasks' | 'legacy' {
  try {
    const v = localStorage.getItem('framecast.segmenterBackend');
    return v === 'tasks' || v === 'legacy' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

export function geminiKeySet(): boolean {
  try {
    return Boolean(localStorage.getItem('framecast.geminiKey'));
  } catch {
    return false;
  }
}

export function hfTokenSet(): boolean {
  try {
    return Boolean(localStorage.getItem('framecast.hfToken'));
  } catch {
    return false;
  }
}
