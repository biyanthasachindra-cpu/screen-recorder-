// Timeline project model operations: splitting, ripple delete, trimming,
// clip insertion. All operations are pure functions over the project.

import type { AdjustmentLayer, AudioEffects, CutoutSettings, ClipMask, KeyframeCurve, KeyframeEase, ClipTransition, ClipAdjust, ChromaKeySettings, ClipCurves, ClipHsl, CropRect, HslRangeAdjust, PipClip, Project, MotionFx, MosaicRegion, SpeedCurveId, SplitLayout, SplitScreen, SplitSlot, Stabilization, StickerGlow, TemplateSlot, TextTemplate, TimedOverlay, VideoClip, ZoomKeyframe, LutSetting } from '../../types';
import { upsertKeyframe, removeKeyframe, removePropertyKeyframes, type PropertyKeyframe } from './keyframes';
import { defaultCurves, defaultHsl } from '../fx/colorGrade';
import { uid } from '../captions/srt';
import { SPLIT_LAYOUTS } from '../fx/splitScreen';

export function emptyProject(name = 'Untitled Project'): Project {
  return {
    name,
    sourceUrl: null,
    sourceName: '',
    duration: 0,
    sourceDuration: 0,
    clips: [],
    zooms: [],
    transitions: [],
    sfx: [],
    captions: [],
    assets: { frames: [] },
    overlays: [],
    pip: [],
    textTemplate: null,
    audioEffects: { voice: 'none', denoise: 0, denoiseLowCut: 90, denoiseGateDb: -38 },
  };
}

export function createClipFromSource(project: Project): VideoClip | null {
  if (!project.sourceUrl) return null;
  return {
    id: uid('clip'),
    name: project.sourceName || 'Recording',
    sourceUrl: project.sourceUrl,
    sourceStart: 0,
    sourceEnd: project.sourceDuration || 0,
    timelineStart: 0,
  };
}

export function clipDuration(clip: VideoClip): number {
  const rate = clip.speed ?? 1;
  return Math.max(0.05, (clip.sourceEnd - clip.sourceStart) / (rate > 0 ? rate : 1));
}

export function projectDuration(clips: VideoClip[]): number {
  return clips.reduce((end, c) => Math.max(end, c.timelineStart + clipDuration(c)), 0);
}

// Ripple-repack: after deletions/insertions, close gaps so clips play back-to-back.
export function repackClips(clips: VideoClip[]): VideoClip[] {
  const sorted = [...clips].sort((a, b) => a.timelineStart - b.timelineStart);
  let t = 0;
  return sorted.map((clip) => {
    const next = { ...clip, timelineStart: t };
    t += clipDuration(clip);
    return next;
  });
}

export function splitClipAt(project: Project, clipId: string, t: number): Project {
  const clip = project.clips.find((c) => c.id === clipId);
  if (!clip) return project;
  const local = t - clip.timelineStart;
  if (local <= 0.05 || local >= clipDuration(clip) - 0.05) return project;

  const localSrc = local * (clip.speed ?? 1);
  const left: VideoClip = { ...clip, id: uid('clip'), sourceEnd: clip.sourceStart + localSrc };
  const right: VideoClip = {
    ...clip,
    id: uid('clip'),
    sourceStart: clip.sourceStart + localSrc,
    timelineStart: t,
  };
  const clips = repackClips(project.clips.flatMap((c) => (c.id === clipId ? [left, right] : [c])));
  return { ...project, clips, duration: projectDuration(clips) };
}

export function deleteClipRipple(project: Project, clipId: string): Project {
  const clips = repackClips(project.clips.filter((c) => c.id !== clipId));
  const surviving = new Set(clips.map((c) => c.id));
  const transitions = project.transitions.filter((tr) => surviving.has(tr.atBoundary));
  return {
    ...project,
    clips,
    transitions,
    duration: projectDuration(clips),
  };
}

export function trimClip(
  project: Project,
  clipId: string,
  edge: 'start' | 'end',
  deltaSec: number,
): Project {
  const clips = project.clips.map((clip) => {
    if (clip.id !== clipId) return clip;
    const deltaSrc = deltaSec * (clip.speed ?? 1);
    if (edge === 'start') {
      const nextStart = clamp(clip.sourceStart + deltaSrc, 0, clip.sourceEnd - 0.05);
      return { ...clip, sourceStart: nextStart };
    }
    const nextEnd = clamp(clip.sourceEnd + deltaSrc, clip.sourceStart + 0.05, project.sourceDuration || clip.sourceEnd + deltaSrc);
    return { ...clip, sourceEnd: nextEnd };
  });
  const repacked = repackClips(clips);
  return { ...project, clips: repacked, duration: projectDuration(repacked) };
}

export function moveClip(project: Project, clipId: string, newTimelineStart: number): Project {
  const target = project.clips.find((c) => c.id === clipId);
  if (!target) return project;
  const others = project.clips.filter((c) => c.id !== clipId).sort((a, b) => a.timelineStart - b.timelineStart);
  const dur = clipDuration(target);
  let insertAt = clamp(newTimelineStart, 0, projectDuration(project.clips));
  // Snap to nearest gap position (start/end of other clips)
  const snapPoints = others.flatMap((c) => [c.timelineStart, c.timelineStart + clipDuration(c)]);
  snapPoints.push(0, projectDuration(project.clips));
  for (const p of snapPoints) {
    if (Math.abs(p - insertAt) < 0.18) { insertAt = p; break; }
  }
  others.splice(
    others.findIndex((c) => c.timelineStart >= insertAt) === -1
      ? others.length
      : others.findIndex((c) => c.timelineStart >= insertAt),
    0,
    { ...target, timelineStart: insertAt },
  );
  // Re-layout: keep order, close gaps, target placed at insertAt when possible
  let t = 0;
  const repacked = others
    .sort((a, b) => a.timelineStart - b.timelineStart)
    .map((c) => {
      const next = { ...c, timelineStart: t };
      t += clipDuration(c);
      return next;
    });
  return { ...project, clips: repacked, duration: projectDuration(repacked) };
}

export function clipAtTime(clips: VideoClip[], t: number): { clip: VideoClip | null; index: number } {
  for (let i = 0; i < clips.length; i++) {
    const clip = clips[i];
    if (t >= clip.timelineStart && t < clip.timelineStart + clipDuration(clip)) return { clip, index: i };
  }
  return { clip: null, index: -1 };
}

// Playback-aware source lookup. Freeze clips render a single still; reverse
// clips play the trimmed window backwards; a ramp curve warps the linear
// progression non-linearly. All editing math still operates on the window.
export function curvePos(curve: SpeedCurveId, u: number): number {
  const x = Math.min(1, Math.max(0, u));
  switch (curve) {
    case 'flashIn':
      return 1 - Math.pow(1 - x, 2.4); // starts hot, settles
    case 'flashOut':
      return Math.pow(x, 2.4); // cool start, slam into the end
    case 'hero': // slow bookends, fast middle (ease in-out cubic)
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'montage': // gentle slow-fast-slow swell, monotone
      return x + 0.12 * Math.sin(Math.PI * (2 * x - 1));
    case 'jump': // brief stutter, then near-linear
      return x < 0.15 ? Math.pow(x / 0.15, 2) * 0.05 : 0.05 + ((x - 0.15) / 0.85) * 0.95;
    case 'bullet': // bullet-time crawl, then snap release
      return x < 0.6 ? 0.15 * Math.pow(x / 0.6, 3) : 0.15 + 0.85 * Math.pow((x - 0.6) / 0.4, 0.72);
    case 'none':
    default:
      return x;
  }
}

export function sourceTimeForClip(clip: VideoClip, t: number): number {
  if (clip.freezeAt != null) return clip.freezeAt;
  const window = clip.sourceEnd - clip.sourceStart;
  const u = Math.min(1, Math.max(0, (t - clip.timelineStart) / clipDuration(clip)));
  const frac = clip.speedCurve && clip.speedCurve !== 'none' ? curvePos(clip.speedCurve, u) : u;
  return clip.reverse ? clip.sourceEnd - frac * window : clip.sourceStart + frac * window;
}

export function hasSpeedRamp(clip: VideoClip): boolean {
  return Boolean(clip.speedCurve && clip.speedCurve !== 'none');
}

export function setClipSpeed(project: Project, clipId: string, speed: number): Project {
  const rate = Math.min(16, Math.max(0.1, Number.isFinite(speed) ? speed : 1));
  return mutateClipById(project, clipId, (c) => ({ ...c, speed: rate }));
}

export function setClipSpeedCurve(project: Project, clipId: string, curve: SpeedCurveId): Project {
  return mutateClipById(project, clipId, (c) => ({ ...c, speedCurve: curve }));
}

export function setClipFilter(project: Project, clipId: string, filterId: string): Project {
  return mutateClipById(project, clipId, (c) => ({ ...c, filterId }));
}

export function setClipFilterIntensity(project: Project, clipId: string, intensity: number): Project {
  const i = Math.min(1, Math.max(0, Number.isFinite(intensity) ? intensity : 0.8));
  return mutateClipById(project, clipId, (c) => ({ ...c, filterIntensity: i }));
}

export function setClipAdjust(project: Project, clipId: string, patch: Partial<ClipAdjust>): Project {
  const clampNum = (v: number | undefined, lo: number, hi: number, fallback: number) =>
    v == null || !Number.isFinite(v) ? fallback : Math.min(hi, Math.max(lo, v));
  return mutateClipById(project, clipId, (c) => {
    const cur = c.adjust ?? { brightness: 1, contrast: 1, saturation: 1, temperature: 0, tint: 0 };
    return {
      ...c,
      adjust: {
        brightness: clampNum(patch.brightness, 0.5, 1.5, cur.brightness),
        contrast: clampNum(patch.contrast, 0.5, 1.5, cur.contrast),
        saturation: clampNum(patch.saturation, 0, 2, cur.saturation),
        temperature: clampNum(patch.temperature, -1, 1, cur.temperature),
        tint: clampNum(patch.tint, -1, 1, cur.tint),
      },
    };
  });
}

export function setChromaKey(
  project: Project,
  clipId: string,
  patch: Partial<ChromaKeySettings> | null,
): Project {
  const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
  return mutateClipById(project, clipId, (c) => {
    if (patch === null) {
      const next = { ...c };
      delete next.chromaKey;
      return next;
    }
    const cur = c.chromaKey ?? { color: '#00b140', strength: 0.4, feather: 0.35, shadow: 0.3 };
    return {
      ...c,
      chromaKey: {
        color: typeof patch.color === 'string' ? patch.color : cur.color,
        strength: clamp01(patch.strength ?? cur.strength),
        feather: clamp01(patch.feather ?? cur.feather),
        shadow: clamp01(patch.shadow ?? cur.shadow),
      },
    };
  });
}

const clampSigned100 = (v: number, fallback: number): number =>
  Number.isFinite(v) ? Math.min(100, Math.max(-100, v)) : fallback;

const normalizeRange = (r: HslRangeAdjust | undefined): HslRangeAdjust => ({
  hue: clampSigned100(r?.hue ?? 0, 0),
  saturation: clampSigned100(r?.saturation ?? 0, 0),
  luminance: clampSigned100(r?.luminance ?? 0, 0),
});

export function setClipHslChannel(
  project: Project,
  clipId: string,
  channel: keyof ClipHsl,
  patch: Partial<HslRangeAdjust>,
): Project {
  return mutateClipById(project, clipId, (c) => {
    const cur = c.hsl ?? defaultHsl();
    const range = { ...normalizeRange(cur[channel]), ...patch };
    return {
      ...c,
      hsl: { ...cur, [channel]: normalizeRange(range) },
    };
  });
}

export function clearClipHsl(project: Project, clipId: string): Project {
  return mutateClipById(project, clipId, (c) => {
    const next = { ...c };
    delete next.hsl;
    return next;
  });
}

export function setClipCurves(
  project: Project,
  clipId: string,
  channel: keyof ClipCurves,
  points: ClipCurves[keyof ClipCurves],
): Project {
  return mutateClipById(project, clipId, (c) => {
    const cur = c.curves ?? defaultCurves();
    const norm = points
      .map((p) => ({
        x: Number.isFinite(p.x) ? Math.min(1, Math.max(0, p.x)) : 0,
        y: Number.isFinite(p.y) ? Math.min(1, Math.max(0, p.y)) : 0,
      }))
      .sort((a, b) => a.x - b.x);
    return { ...c, curves: { ...cur, [channel]: norm } };
  });
}

export function clearClipCurves(project: Project, clipId: string): Project {
  return mutateClipById(project, clipId, (c) => {
    const next = { ...c };
    delete next.curves;
    return next;
  });
}

export function resetClipColor(project: Project, clipId: string): Project {
  return mutateClipById(project, clipId, (c) => {
    const next = { ...c };
    delete next.filterId;
    delete next.filterIntensity;
    delete next.adjust;
    delete next.hsl;
    delete next.curves;
    return next;
  });
}

function mutateClipById(
  project: Project,
  clipId: string,
  fn: (clip: VideoClip) => VideoClip,
): Project {
  const clips = project.clips.map((c) => (c.id === clipId ? fn(c) : c));
  return { ...project, clips, duration: projectDuration(clips) };
}

export function toggleReverseClip(project: Project, clipId: string): Project {
  return mutateClipById(project, clipId, (c) => {
    const next = { ...c, reverse: !c.reverse };
    if (next.reverse) delete next.freezeAt; // a still cannot play backwards
    return next;
  });
}

export function toggleFlipClip(project: Project, clipId: string, axis: 'h' | 'v'): Project {
  return mutateClipById(project, clipId, (c) => (axis === 'h' ? { ...c, flipH: !c.flipH } : { ...c, flipV: !c.flipV }));
}

export function rotateClip(project: Project, clipId: string, quarterTurns: 1 | 2 | 3 | 4): Project {
  const order: Array<0 | 90 | 180 | 270> = [0, 90, 180, 270];
  return mutateClipById(project, clipId, (c) => {
    const idx = order.indexOf(c.rotation ?? 0);
    const nextIdx = (((idx + quarterTurns) % 4) + 4) % 4;
    return { ...c, rotation: order[nextIdx] };
  });
}

export function setClipCrop(project: Project, clipId: string, crop: CropRect | null): Project {
  if (crop) {
    const clamp01 = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    const width = clamp01(crop.width, 0.05, 1);
    const height = clamp01(crop.height, 0.05, 1);
    const x = clamp01(crop.x, 0, 1 - width);
    const y = clamp01(crop.y, 0, 1 - height);
    crop = { x, y, width, height };
  }
  return mutateClipById(project, clipId, (c) => ({ ...c, crop }));
}

// Insert a still frame at the playhead: split the clip around a freeze
// window of `dur` seconds and mark the middle segment as frozen.
export function insertFreezeFrame(
  project: Project,
  clipId: string,
  t: number,
  dur = 2,
): { project: Project; inserted: boolean } {
  const target = project.clips.find((c) => c.id === clipId);
  if (!target) return { project, inserted: false };
  const clipStart = target.timelineStart;
  const clipEnd = target.timelineStart + clipDuration(target);
  if (t <= clipStart + 0.05 || t >= clipEnd - 0.05) return { project, inserted: false };
  const freezeEnd = Math.min(clipEnd, t + Math.max(0.2, dur));
  if (freezeEnd <= t + 0.05) return { project, inserted: false };

  const splitAt = (p: Project, clipIdToSplit: string, at: number): Project => splitClipAt(p, clipIdToSplit, at);
  let next = splitAt(project, clipId, t);
  // After the first split, find the clip that now starts at t (the right half)
  const rightClip = next.clips.find((c) => Math.abs(c.timelineStart - t) < 0.02);
  if (!rightClip) return { project, inserted: false };
  next = splitAt(next, rightClip.id, freezeEnd);
  const freezeClip = next.clips.find((c) => Math.abs(c.timelineStart - t) < 0.02);
  if (!freezeClip) return { project, inserted: false };
  const freezeSource = target.sourceStart + (t - target.timelineStart);
  const clips = next.clips.map((c) =>
    c.id === freezeClip.id
      ? { ...c, freezeAt: freezeSource, speed: 1, speedCurve: 'none' as const, name: `${c.name} · Freeze`.slice(0, 40) }
      : c,
  );
  return { project: { ...next, clips }, inserted: true };
}

// Timeline-split: keep only the part of the selected clip after (or before)
// the playhead. Works on the linear window, so reverse/freeze clips edit sanely.
export function deleteClipBeforePlayhead(project: Project, clipId: string, t: number): Project {
  const clip = project.clips.find((c) => c.id === clipId);
  if (!clip) return project;
  const d = t - clip.timelineStart;
  if (d <= 0.02) return project;
  if (clipDuration(clip) - d <= 0.05) {
    return deleteClipRipple(project, clipId);
  }
  const newStart = clip.sourceStart + d * (clip.speed ?? 1);
  const clips = repackClips(
    project.clips.map((c) => (c.id === clipId ? { ...c, sourceStart: newStart } : c)),
  );
  return { ...project, clips, duration: projectDuration(clips) };
}

export function deleteClipAfterPlayhead(project: Project, clipId: string, t: number): Project {
  const clip = project.clips.find((c) => c.id === clipId);
  if (!clip) return project;
  const d = t - clip.timelineStart;
  const dur = clipDuration(clip);
  if (d >= dur - 0.02) return project;
  if (d <= 0.05) {
    return deleteClipRipple(project, clipId);
  }
  const clips = repackClips(
    project.clips.map((c) => (c.id === clipId ? { ...c, sourceEnd: clip.sourceStart + Math.max(0.05, d * (c.speed ?? 1)) } : c)),
  );
  return { ...project, clips, duration: projectDuration(clips) };
}

// Markers — lightweight navigation aids on the timeline.
export function addMarker(project: Project, t: number): Project {
  const markers = [...(project.markers ?? []), Math.round(t * 1000) / 1000].sort((a, b) => a - b);
  return { ...project, markers };
}

export function removeMarkerAt(project: Project, index: number): Project {
  const markers = [...(project.markers ?? [])];
  if (index < 0 || index >= markers.length) return project;
  markers.splice(index, 1);
  return { ...project, markers };
}

// Parse a user-typed timecode: "75", "75.5", "1:15", "01:15.5".
export function parseTimecode(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  const parts = s.split(':');
  try {
    if (parts.length === 1) {
      const v = Number(parts[0]);
      return Number.isFinite(v) && v >= 0 ? v : null;
    }
    if (parts.length === 2) {
      const m = Number(parts[0]);
      const sec = Number(parts[1]);
      if (!Number.isFinite(m) || !Number.isFinite(sec) || m < 0 || sec < 0 || sec >= 60) return null;
      return m * 60 + sec;
    }
    if (parts.length === 3) {
      const h = Number(parts[0]);
      const m = Number(parts[1]);
      const sec = Number(parts[2]);
      if (![h, m, sec].every((v) => Number.isFinite(v) && v >= 0) || m >= 60 || sec >= 60) return null;
      return h * 3600 + m * 60 + sec;
    }
  } catch {
    return null;
  }
  return null;
}

export interface TimelineBeat {
  start: number;
  end: number;
  index: number;
}

// Split a project into rhythmic beats (used by Surprise Me). Preserves source timing exactly.
export function splitIntoBeats(project: Project, minLen = 4.2, maxLen = 6.8): Project {
  const rng = mulberry32(1234);
  const newClips: VideoClip[] = [];
  for (const clip of project.clips) {
    const total = clipDuration(clip);
    let offset = 0;
    while (offset < total - 0.05) {
      const len = Math.min(total - offset, minLen + rng() * (maxLen - minLen));
      newClips.push({
        ...clip,
        id: uid('clip'),
        sourceStart: clip.sourceStart + offset,
        sourceEnd: clip.sourceStart + offset + len,
        timelineStart: 0,
      });
      offset += len;
    }
  }
  const clips = repackClips(newClips);
  return { ...project, clips, duration: projectDuration(clips) };
}

export function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}



// ── Overlays (stickers / GIFs / shapes) ─────────────────────────────────────

// ── Keyframe timing: ease + custom bezier per keyframe ─────────────────────
function mutateKeyframe(
  project: Project,
  kind: 'overlay' | 'pip',
  ownerId: string,
  kfId: string,
  fn: (kf: PropertyKeyframe) => PropertyKeyframe,
): Project {
  const apply = <T extends { id: string; keyframes?: PropertyKeyframe[] }>(item: T): T =>
    item.id === ownerId && item.keyframes
      ? { ...item, keyframes: item.keyframes.map((k) => (k.id === kfId ? fn(k) : k)) }
      : item;
  return kind === 'overlay'
    ? { ...project, overlays: project.overlays.map(apply) }
    : { ...project, pip: (project.pip ?? []).map(apply) };
}

/** Move a keyframe along time. Dopesheet dragging retimes through here. */
export function retimeKeyframe(
  project: Project,
  kind: 'overlay' | 'pip',
  ownerId: string,
  kfId: string,
  at: number,
): Project {
  const safe = Math.max(0, at);
  return mutateKeyframe(project, kind, ownerId, kfId, (k) => ({ ...k, at: Math.round(safe * 1000) / 1000 }));
}

export function setKeyframeEase(
  project: Project,
  kind: 'overlay' | 'pip',
  ownerId: string,
  kfId: string,
  ease: KeyframeEase,
): Project {
  return mutateKeyframe(project, kind, ownerId, kfId, (k) => ({ ...k, ease, curve: undefined }));
}

export function setKeyframeCurve(
  project: Project,
  kind: 'overlay' | 'pip',
  ownerId: string,
  kfId: string,
  curve: KeyframeCurve | undefined,
): Project {
  return mutateKeyframe(project, kind, ownerId, kfId, (k) => ({ ...k, ease: curve ? 'linear' : k.ease, curve }));
}

// ── Output geometry: aspect ratio + auto-reframe focus ─────────────────────
export function setReframeFocus(project: Project, clipId: string, focus: number): Project {
  return {
    ...project,
    clips: project.clips.map((c) => (c.id === clipId ? { ...c, reframeFocus: clamp(focus, 0, 1) } : c)),
  };
}

/** Bulk write of the per-frame focus track produced by the auto-reframe pass. */
export function setReframeFocusMap(project: Project, focuses: Record<string, number>): Project {
  return {
    ...project,
    clips: project.clips.map((c) =>
      focuses[c.id] != null ? { ...c, reframeFocus: clamp(focuses[c.id], 0, 1) } : c,
    ),
  };
}

// ── Shape masks ────────────────────────────────────────────────────────────
export function setClipMask(project: Project, clipId: string, mask: ClipMask | null): Project {
  const next = mask
    ? {
        ...mask,
        feather: clamp(mask.feather, 0, 0.5),
        scale: clamp(mask.scale, 0.2, 1.5),
        x: clamp(mask.x, 0, 1),
        y: clamp(mask.y, 0, 1),
      }
    : null;
  return { ...project, clips: project.clips.map((c) => (c.id === clipId ? { ...c, mask: next } : c)) };
}

// ── Stabilisation ──────────────────────────────────────────────────────────
export function setClipStabilization(project: Project, clipId: string, stab: Stabilization | null): Project {
  const next = stab ? { ...stab, strength: clamp(stab.strength, 0, 1) } : null;
  return { ...project, clips: project.clips.map((c) => (c.id === clipId ? { ...c, stabilize: next } : c)) };
}

// ── Frame interpolation (VN Optical Flow) ──────────────────────────────────
/**
 * Record that a clip was interpolated (or clear it). The synthesised frames
 * themselves stay in the runtime registry, keyed by clip id — this only flips
 * the flag so preview and export agree that the pass ran.
 */
export function setClipFlow(project: Project, clipId: string, flow: { targetFps: number; sourceFps: number } | null): Project {
  return { ...project, clips: project.clips.map((c) => (c.id === clipId ? { ...c, flow } : c)) };
}

// ── Text templates ─────────────────────────────────────────────────────────
export function setTextTemplate(project: Project, template: TextTemplate | null): Project {
  return { ...project, textTemplate: template };
}

export function updateTemplateSlot(project: Project, slotId: string, patch: Partial<TemplateSlot>): Project {
  if (!project.textTemplate) return project;
  return {
    ...project,
    textTemplate: {
      ...project.textTemplate,
      slots: project.textTemplate.slots.map((s) => {
        if (s.id !== slotId) return s;
        const merged = { ...s, ...patch };
        return {
          ...merged,
          start: clamp(merged.start, 0, 600),
          end: clamp(merged.end, merged.start + 0.1, 600),
          x: clamp(merged.x, 0, 1),
          y: clamp(merged.y, 0, 1),
          scale: clamp(merged.scale, 0.05, 1.2),
        };
      }),
    },
  };
}

// ── Audio effects (voice + denoise) ────────────────────────────────────────
export function setAudioEffects(project: Project, patch: Partial<AudioEffects>): Project {
  const base: AudioEffects = project.audioEffects ?? { voice: 'none', denoise: 0, denoiseLowCut: 90, denoiseGateDb: -38 };
  return {
    ...project,
    audioEffects: {
      ...base,
      ...patch,
      denoise: clamp(patch.denoise ?? base.denoise, 0, 1),
      denoiseLowCut: clamp(patch.denoiseLowCut ?? base.denoiseLowCut, 40, 300),
      denoiseGateDb: clamp(patch.denoiseGateDb ?? base.denoiseGateDb, -60, -10),
    },
  };
}

export function addOverlay(project: Project, overlay: Omit<TimedOverlay, 'id'> & { id?: string }): Project {
  const item: TimedOverlay = {
    ...overlay,
    id: overlay.id ?? uid('ov'),
    start: Math.max(0, overlay.start),
    end: Math.max(overlay.start + 0.1, overlay.end),
    x: Math.min(1, Math.max(0, overlay.x)),
    y: Math.min(1, Math.max(0, overlay.y)),
    scale: Math.min(3, Math.max(0.2, overlay.scale)),
    rotation: ((overlay.rotation % 360) + 360) % 360,
  };
  return { ...project, overlays: [...project.overlays, item] };
}

export function removeOverlay(project: Project, overlayId: string): Project {
  return { ...project, overlays: project.overlays.filter((o) => o.id !== overlayId) };
}

export function updateOverlay(project: Project, overlayId: string, patch: Partial<TimedOverlay>): Project {
  return {
    ...project,
    overlays: project.overlays.map((o) => {
      if (o.id !== overlayId) return o;
      const next: TimedOverlay = {
        ...o,
        ...patch,
        id: o.id,
        kind: o.kind,
        start: Math.max(0, patch.start ?? o.start),
        end: Math.max((patch.start ?? o.start) + 0.1, patch.end ?? o.end),
        x: Math.min(1, Math.max(0, patch.x ?? o.x)),
        y: Math.min(1, Math.max(0, patch.y ?? o.y)),
        scale: Math.min(3, Math.max(0.2, patch.scale ?? o.scale)),
      };
      return next;
    }),
  };
}

// ── PiP clips ───────────────────────────────────────────────────────────────

export function addPipClip(project: Project, clip: Omit<PipClip, 'id'> & { id?: string }): Project {
  const item: PipClip = {
    ...clip,
    rotation: ((clip.rotation ?? 0) % 360 + 360) % 360,
    id: clip.id ?? uid('pip'),
    start: Math.max(0, clip.start),
    end: Math.max(clip.start + 0.1, clip.end),
    x: Math.min(1, Math.max(0, clip.x)),
    y: Math.min(1, Math.max(0, clip.y)),
    scale: Math.min(0.9, Math.max(0.1, clip.scale)),
    opacity: Math.min(1, Math.max(0, clip.opacity ?? 1)),
  };
  return { ...project, pip: [...(project.pip ?? []), item] };
}

export function removePipClip(project: Project, pipId: string): Project {
  return { ...project, pip: (project.pip ?? []).filter((c) => c.id !== pipId) };
}

export function updatePipClip(project: Project, pipId: string, patch: Partial<PipClip>): Project {
  return {
    ...project,
    pip: (project.pip ?? []).map((c) => {
      if (c.id !== pipId) return c;
      const start = Math.max(0, patch.start ?? c.start);
      const next: PipClip = {
        ...c,
        ...patch,
        id: c.id,
        start,
        end: Math.max(start + 0.1, patch.end ?? c.end),
        x: Math.min(1, Math.max(0, patch.x ?? c.x)),
        y: Math.min(1, Math.max(0, patch.y ?? c.y)),
        scale: Math.min(0.9, Math.max(0.1, patch.scale ?? c.scale)),
        opacity: Math.min(1, Math.max(0, patch.opacity ?? c.opacity ?? 1)),
      };
      return next;
    }),
  };
}

// ── Keyframe editing ───────────────────────────────────────────────────────

type KeyedItem = { keyframes?: PropertyKeyframe[] };

/** Apply a mutator to the keyframes of either an overlay or a pip clip. */
export function mutateKeyframes<T extends KeyedItem>(item: T, fn: (kfs: PropertyKeyframe[] | undefined) => PropertyKeyframe[]): T {
  return { ...item, keyframes: fn(item.keyframes) };
}

export function addOverlayKeyframe(
  project: Project,
  overlayId: string,
  kf: Omit<PropertyKeyframe, 'id'> & { id?: string },
): Project {
  return {
    ...project,
    overlays: project.overlays.map((o) =>
      o.id === overlayId
        ? mutateKeyframes(o, (kfs) => upsertKeyframe(kfs, { ...kf, id: kf.id ?? uid('kf') }))
        : o,
    ),
  };
}

export function removeOverlayKeyframe(project: Project, overlayId: string, kfId: string): Project {
  return {
    ...project,
    overlays: project.overlays.map((o) =>
      o.id === overlayId ? { ...o, keyframes: removeKeyframe(o.keyframes, kfId) } : o,
    ),
  };
}

export function clearOverlayPropertyKeyframes(project: Project, overlayId: string, property: string): Project {
  return {
    ...project,
    overlays: project.overlays.map((o) =>
      o.id === overlayId ? { ...o, keyframes: removePropertyKeyframes(o.keyframes, property) } : o,
    ),
  };
}

export function addPipKeyframe(
  project: Project,
  pipId: string,
  kf: Omit<PropertyKeyframe, 'id'> & { id?: string },
): Project {
  return {
    ...project,
    pip: (project.pip ?? []).map((c) =>
      c.id === pipId
        ? mutateKeyframes(c, (kfs) => upsertKeyframe(kfs, { ...kf, id: kf.id ?? uid('kf') }))
        : c,
    ),
  };
}

export function removePipKeyframe(project: Project, pipId: string, kfId: string): Project {
  return {
    ...project,
    pip: (project.pip ?? []).map((c) => (c.id === pipId ? { ...c, keyframes: removeKeyframe(c.keyframes, kfId) } : c)),
  };
}

export function clearPipPropertyKeyframes(project: Project, pipId: string, property: string): Project {
  return {
    ...project,
    pip: (project.pip ?? []).map((c) =>
      c.id === pipId ? { ...c, keyframes: removePropertyKeyframes(c.keyframes, property) } : c,
    ),
  };
}

// ── Split-screen / collage ──────────────────────────────────────────────────

export function setSplitLayout(project: Project, layout: SplitLayout): Project {
  const prev = project.split ?? { layout: 'none' as SplitLayout, slots: [], gap: 6, radius: 0, background: '#000000' };
  const slots = prev.slots.slice(0, SPLIT_LAYOUTS[layout].cells.length);
  while (slots.length < SPLIT_LAYOUTS[layout].cells.length) slots.push({ source: 'program' });
  return { ...project, split: { ...prev, layout, slots } };
}

export function setSplitSlot(project: Project, index: number, patch: Partial<SplitSlot>): Project {
  if (!project.split) return project;
  const slots = project.split.slots.map((s, i) => (i === index ? { ...s, ...patch } : s));
  return { ...project, split: { ...project.split, slots } };
}

export function updateSplit(project: Project, patch: Partial<Omit<SplitScreen, 'layout' | 'slots'>>): Project {
  if (!project.split) return project;
  return { ...project, split: { ...project.split, ...patch } };
}

// ── Adjustment layers ───────────────────────────────────────────────────────

export function addAdjustment(project: Project, layer: AdjustmentLayer): Project {
  return { ...project, adjustments: [...(project.adjustments ?? []), layer] };
}

export function updateAdjustment(project: Project, id: string, patch: Partial<AdjustmentLayer>): Project {
  return {
    ...project,
    adjustments: (project.adjustments ?? []).map((a) => (a.id === id ? { ...a, ...patch } : a)),
  };
}

export function removeAdjustment(project: Project, id: string): Project {
  return { ...project, adjustments: (project.adjustments ?? []).filter((a) => a.id !== id) };
}

// ── VN-style clip effects: mosaic, motion FX, cutout ────────────────────────

function mapClip(project: Project, clipId: string, fn: (c: VideoClip) => VideoClip): Project {
  return { ...project, clips: project.clips.map((c) => (c.id === clipId ? fn(c) : c)) };
}

export function addMosaicRegion(project: Project, clipId: string, region: MosaicRegion): Project {
  return mapClip(project, clipId, (c) => ({ ...c, mosaic: [...(c.mosaic ?? []), region] }));
}

export function updateMosaicRegion(
  project: Project,
  clipId: string,
  regionId: string,
  patch: Partial<MosaicRegion>,
): Project {
  return mapClip(project, clipId, (c) => ({
    ...c,
    mosaic: (c.mosaic ?? []).map((r) => (r.id === regionId ? { ...r, ...patch } : r)),
  }));
}

export function removeMosaicRegion(project: Project, clipId: string, regionId: string): Project {
  return mapClip(project, clipId, (c) => ({
    ...c,
    mosaic: (c.mosaic ?? []).filter((r) => r.id !== regionId),
  }));
}

export function clearMosaic(project: Project, clipId: string): Project {
  return mapClip(project, clipId, (c) => ({ ...c, mosaic: null }));
}

export function addMotionFx(project: Project, clipId: string, fx: MotionFx): Project {
  return mapClip(project, clipId, (c) => ({ ...c, motionFx: [...(c.motionFx ?? []), fx] }));
}

export function updateMotionFx(project: Project, clipId: string, fxId: string, patch: Partial<MotionFx>): Project {
  return mapClip(project, clipId, (c) => ({
    ...c,
    motionFx: (c.motionFx ?? []).map((f) => (f.id === fxId ? { ...f, ...patch } : f)),
  }));
}

export function removeMotionFx(project: Project, clipId: string, fxId: string): Project {
  return mapClip(project, clipId, (c) => ({
    ...c,
    motionFx: (c.motionFx ?? []).filter((f) => f.id !== fxId),
  }));
}

export function clearMotionFx(project: Project, clipId: string): Project {
  return mapClip(project, clipId, (c) => ({ ...c, motionFx: null }));
}

export function setCutout(project: Project, clipId: string, cutout: CutoutSettings | null): Project {
  return mapClip(project, clipId, (c) => ({ ...c, cutout }));
}

export function updateCutout(project: Project, clipId: string, patch: Partial<CutoutSettings>): Project {
  return mapClip(project, clipId, (c) =>
    c.cutout ? { ...c, cutout: { ...c.cutout, ...patch } } : c,
  );
}

/** Attach (or clear) an imported .cube LUT on one clip. */
export function setClipLut(project: Project, clipId: string, lut: LutSetting | null): Project {
  return mapClip(project, clipId, (c) => ({ ...c, lut }));
}

export function updateClipLut(project: Project, clipId: string, patch: Partial<LutSetting>): Project {
  return mapClip(project, clipId, (c) => (c.lut ? { ...c, lut: { ...c.lut, ...patch } } : c));
}

export function setOverlayGlow(project: Project, overlayId: string, glow: StickerGlow | null): Project {
  return {
    ...project,
    overlays: project.overlays.map((o) => (o.id === overlayId ? { ...o, glow } : o)),
  };
}

/**
 * Join selected clips that sit back-to-back in time, share one source and one
 * speed, and continue forward in that source into a single clip. This is the
 * exact half of a "merge": nothing is re-encoded, the picture plays
 * identically, and undo restores the pieces. Anything that does not qualify
 * (a gap, a different file, a speed change, a reverse/freeze clip) is left
 * untouched and reported in `skipped`.
 *
 * The merge is position-neutral: the joined clip keeps the first piece's
 * timeline start and the first piece's span, so clips elsewhere do not move.
 */
export function joinContiguousClips(
  project: Project,
  clipIds: string[],
): { project: Project; joined: number; skipped: string[] } {
  const wanted = new Set(clipIds);
  const selected = project.clips
    .filter((c) => wanted.has(c.id))
    .sort((a, b) => a.timelineStart - b.timelineStart);
  if (selected.length < 2) return { project, joined: 0, skipped: clipIds.slice() };

  const canJoin = (a: VideoClip, b: VideoClip): boolean => {
    const rateA = a.speed ?? 1;
    const durA = clipDuration(a);
    const sameSource = (a.sourceUrl ?? '') === (b.sourceUrl ?? '');
    const sameSpeed = (a.speed ?? 1) === (b.speed ?? 1);
    const contiguous = Math.abs(a.timelineStart + durA - b.timelineStart) < 0.02;
    const forward = Math.abs(a.sourceStart + durA * rateA - b.sourceStart) < 0.05;
    const plain = !a.freezeAt && !a.reverse && !b.freezeAt && !b.reverse && !a.speedCurve && !b.speedCurve;
    return sameSource && sameSpeed && contiguous && forward && plain;
  };

  // Walk the selection in order, growing a run while the next piece still joins.
  const collapsed: VideoClip[] = []; // the surviving merged clips, by id of the first piece
  const removed = new Set<string>(); // ids folded into an earlier clip
  const keptIds = new Set<string>();
  const skipped: string[] = [];
  for (const clip of selected) {
    const prev = collapsed[collapsed.length - 1];
    if (prev && canJoin(prev, clip)) {
      // Grow the previous clip over this piece and drop this piece.
      const grown: VideoClip = { ...prev, sourceEnd: Math.max(prev.sourceEnd, clip.sourceEnd) };
      collapsed[collapsed.length - 1] = grown;
      removed.add(clip.id);
      keptIds.add(prev.id);
      continue;
    }
    if (prev) skipped.push(prev.id);
    collapsed.push({ ...clip });
    keptIds.add(clip.id);
  }
  if (removed.size === 0) return { project, joined: 0, skipped: [...new Set(skipped)] };

  const mergedById = new Map(collapsed.map((c) => [c.id, c]));
  const clips = project.clips
    .filter((c) => !removed.has(c.id))
    .map((c) => mergedById.get(c.id) ?? c);
  return {
    project: { ...project, clips, duration: projectDuration(clips) },
    joined: removed.size,
    skipped: [...new Set(skipped)],
  };
}
