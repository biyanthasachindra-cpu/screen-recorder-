// Timeline project model operations: splitting, ripple delete, trimming,
// clip insertion. All operations are pure functions over the project.

import type { ClipTransition, Project, VideoClip, ZoomKeyframe } from '../../types';
import { uid } from '../captions/srt';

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
  return Math.max(0.05, clip.sourceEnd - clip.sourceStart);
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

  const left: VideoClip = { ...clip, id: uid('clip'), sourceEnd: clip.sourceStart + local };
  const right: VideoClip = {
    ...clip,
    id: uid('clip'),
    sourceStart: clip.sourceStart + local,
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
    if (edge === 'start') {
      const nextStart = clamp(clip.sourceStart + deltaSec, 0, clip.sourceEnd - 0.05);
      return { ...clip, sourceStart: nextStart };
    }
    const nextEnd = clamp(clip.sourceEnd + deltaSec, clip.sourceStart + 0.05, project.sourceDuration || clip.sourceEnd + deltaSec);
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

export function sourceTimeForTimeline(clip: VideoClip, t: number): number {
  return clip.sourceStart + (t - clip.timelineStart);
}

export function transitionAt(transitions: ClipTransition[], boundaryClipId: string): ClipTransition | undefined {
  return transitions.find((tr) => tr.atBoundary === boundaryClipId);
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


