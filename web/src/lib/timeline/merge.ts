// Cross-file merge plan — pure logic, no I/O.
//
// The Join button falls back to this when the picked clips cannot collapse
// client-side (they come from different source files). The plan describes,
// per timeline segment, which uploaded file and which in/out window of it
// belongs at that position; the server job trims and concats them into one
// new clip, and the client swaps the selection for that clip.

import type { Project, VideoClip } from '../../types';
import { clipDuration, projectDuration } from './project';

export interface MergeSegment {
  /** Index into `sources` (one upload per segment — duplicates allowed). */
  file: number;
  /** In-point inside that source, seconds. */
  start: number;
  /** Segment length on the timeline, seconds. */
  duration: number;
}

export interface MergePlan {
  /** Source URL per segment index, in timeline order. */
  sources: string[];
  segments: MergeSegment[];
  totalDuration: number;
  clipIds: string[];
}

export interface MergePlanResult {
  plan: MergePlan | null;
  /** Why the selection cannot merge — shown verbatim to the user. */
  reason: string | null;
}

/**
 * Build a merge plan for the picked clips, or explain why they cannot merge.
 * Requirements mirror the client-side Join: clips must sit back-to-back and be
 * plain forward playback (speed 1, no freeze/reverse/speed curve) — anything
 * else would need baking before a server render could represent it.
 */
export function buildMergePlan(project: Project, clipIds: string[]): MergePlanResult {
  const wanted = new Set(clipIds);
  const selected = project.clips
    .filter((c) => wanted.has(c.id))
    .sort((a, b) => a.timelineStart - b.timelineStart);
  if (selected.length < 2) return { plan: null, reason: 'Pick two or more clips to merge' };

  for (let i = 1; i < selected.length; i++) {
    const prev = selected[i - 1];
    const gap = selected[i].timelineStart - (prev.timelineStart + clipDuration(prev));
    if (Math.abs(gap) >= 0.02) {
      return { plan: null, reason: 'Clips must sit back-to-back to merge — close the gap first' };
    }
  }
  for (const clip of selected) {
    if (clip.freezeAt != null || clip.reverse || clip.speedCurve || (clip.speed ?? 1) !== 1) {
      return {
        plan: null,
        reason: 'Only plain forward clips can merge across files — bake speed, freeze or reverse first',
      };
    }
    if (!clip.sourceUrl && !project.sourceUrl) {
      return { plan: null, reason: 'A selected clip has no source file' };
    }
  }

  const sources = selected.map((c) => c.sourceUrl || project.sourceUrl || '');
  const segments: MergeSegment[] = selected.map((c, i) => ({
    file: i,
    start: Math.max(0, c.sourceStart),
    duration: clipDuration(c),
  }));
  return {
    plan: {
      sources,
      segments,
      totalDuration: segments.reduce((acc, s) => acc + s.duration, 0),
      clipIds: selected.map((c) => c.id),
    },
    reason: null,
  };
}

/**
 * Fold a finished merge into the project: the picked clips are replaced by
 * ONE new clip at the first clip's position, playing the rendered file from
 * the top. Every other clip (and the rest of the project) is untouched.
 */
export function applyMergedClip(
  project: Project,
  plan: MergePlan,
  outputUrl: string,
  newId: string,
): Project {
  const picked = new Set(plan.clipIds);
  const first = project.clips.find((c) => c.id === plan.clipIds[0]);
  if (!first) return project;
  const merged: VideoClip = {
    ...first,
    id: newId,
    name: 'Merged clip',
    sourceUrl: outputUrl,
    sourceStart: 0,
    sourceEnd: plan.totalDuration,
    timelineStart: first.timelineStart,
    // The render baked the segment order; strip playback state that would
    // now point at the wrong region of the new file. Colour/mask/cutout state
    // is applied on top at preview and export time, so it survives as-is.
    freezeAt: undefined,
    reverse: undefined,
    speed: 1,
    speedCurve: undefined,
  };
  const rest = project.clips.filter((c) => !picked.has(c.id));
  const clips = [...rest, merged].sort((a, b) => a.timelineStart - b.timelineStart);
  return { ...project, clips, duration: projectDuration(clips) };
}
