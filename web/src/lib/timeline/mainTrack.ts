// Main Track Mode — how editing operations treat time.
//
// VN's model, which this implements:
//
//   Quick (default)  Clips stay connected. Deleting or trimming closes the gap
//                    and later clips slide left. Fast, forgiving, and what this
//                    editor did unconditionally before.
//
//   Pro              Absolute timestamps. Editing leaves a real gap where the
//                    removed material was, and later clips keep their original
//                    positions. Used when timing matters.
//
//   Auto-ripple      Pro only. When on, edits still pull later clips closed;
//                    when off, the gap stays. Defaults to on, matching VN.
//
//   Position         Where the main track sits in the track stack — top or
//                    bottom. Affects the timeline layout only, never the
//                    rendered picture.
//
// The point of this module is that the mode changes what an edit *does*, not
// just what the controls look like. A mode toggle that only renamed itself
// would be decoration; the tests below assert real timeline outcomes.

import type { Project, VideoClip, MainTrackSettings } from '../../types';
import { clipDuration, projectDuration } from './project';

export const DEFAULT_MAIN_TRACK: MainTrackSettings = {
  mode: 'quick',
  autoRipple: true,
  position: 'bottom',
};

export function mainTrackOf(project: Pick<Project, 'mainTrack'>): MainTrackSettings {
  return { ...DEFAULT_MAIN_TRACK, ...(project.mainTrack ?? {}) };
}

/**
 * Whether the next edit should pull subsequent clips closed.
 *
 * Quick always ripples. Pro ripples only when auto-ripple is on.
 */
export function editsRipple(project: Pick<Project, 'mainTrack'>): boolean {
  const settings = mainTrackOf(project);
  if (settings.mode === 'quick') return true;
  return settings.autoRipple;
}

/** Clips sorted by their position on the timeline. */
function sorted(clips: VideoClip[]): VideoClip[] {
  return [...clips].sort((a, b) => a.timelineStart - b.timelineStart);
}

/**
 * Re-lay clips back-to-back from zero. Used when an edit ripples.
 */
export function closeGaps(clips: VideoClip[]): VideoClip[] {
  let t = 0;
  return sorted(clips).map((clip) => {
    const next = { ...clip, timelineStart: t };
    t += clipDuration(clip);
    return next;
  });
}

/**
 * Nudge every clip that starts at or after `at` by `delta` seconds.
 * Used in Pro mode so material after an edit keeps its relationships.
 */
export function shiftClipsFrom(clips: VideoClip[], at: number, delta: number): VideoClip[] {
  return clips.map((clip) => {
    if (clip.timelineStart < at - 1e-6) return clip;
    return { ...clip, timelineStart: Math.max(0, clip.timelineStart + delta) };
  });
}

/**
 * Delete a clip, honouring the current mode.
 *
 * - rippling: close the gap, later clips slide left
 * - not rippling: leave a hole where the clip was, later clips untouched
 */
export function deleteClipByMode(project: Project, clipId: string): Project {
  const remaining = project.clips.filter((c) => c.id !== clipId);
  const clips = editsRipple(project) ? closeGaps(remaining) : sorted(remaining);
  const surviving = new Set(clips.map((c) => c.id));
  return {
    ...project,
    clips,
    transitions: project.transitions.filter((tr) => surviving.has(tr.atBoundary)),
    duration: projectDuration(clips),
  };
}

/**
 * Trim a clip's in or out point, honouring the current mode.
 *
 * Rippling mode repacks so neighbours close the gap. Pro mode leaves the clip's
 * own timelineStart alone and leaves later clips where they are, so shortening
 * a clip opens a real gap after it — which is exactly the VN behaviour.
 */
export function trimClipByMode(
  project: Project,
  clipId: string,
  edge: 'start' | 'end',
  deltaSec: number,
  clamp: (v: number, lo: number, hi: number) => number,
): Project {
  const original = project.clips.find((c) => c.id === clipId);
  const clipped = project.clips.map((clip) => {
    if (clip.id !== clipId) return clip;
    const deltaSrc = deltaSec * (clip.speed ?? 1);
    if (edge === 'start') {
      const nextStart = clamp(clip.sourceStart + deltaSrc, 0, clip.sourceEnd - 0.05);
      return { ...clip, sourceStart: nextStart };
    }
    const nextEnd = clamp(
      clip.sourceEnd + deltaSrc,
      clip.sourceStart + 0.05,
      project.sourceDuration || clip.sourceEnd + deltaSrc,
    );
    return { ...clip, sourceEnd: nextEnd };
  });

  let clips: VideoClip[];
  if (editsRipple(project)) {
    clips = closeGaps(clipped);
  } else {
    // Absolute mode. Trimming the in-point of a clip moves its start later in
    // source but must not drag the clip on the timeline; trimming the out-point
    // simply shortens it, leaving a gap before the next clip.
    clips = sorted(clipped);
  }
  // When not rippling, trimming from the head would leave the clip's own
  // timelineStart stale by the trimmed amount, which would silently change its
  // absolute position. Keep the anchor unless the caller asked to ripple.
  if (!editsRipple(project) && edge === 'start' && original) {
    clips = clips.map((c) => (c.id === clipId ? { ...c, timelineStart: original.timelineStart } : c));
  }
  return { ...project, clips, duration: projectDuration(clips) };
}

/**
 * Move a clip to a new start time, honouring the current mode.
 *
 * Quick mode keeps the sequence connected, so the moved clip is re-inserted at
 * the nearest slot and everything repacks. Pro mode places the clip at the exact
 * requested time and leaves the rest where they are, so overlaps and gaps are
 * both possible — the user asked for absolute control.
 */
export function moveClipByMode(project: Project, clipId: string, newTimelineStart: number): Project {
  const target = project.clips.find((c) => c.id === clipId);
  if (!target) return project;
  const dur = clipDuration(target);

  if (!editsRipple(project)) {
    // Absolute placement: honour the requested time as closely as possible.
    // Only the left edge is clamped; pushing a clip later legitimately extends
    // the project, which is the whole point of absolute positioning.
    const at = Math.max(0, newTimelineStart);
    const clips = project.clips.map((c) => (c.id === clipId ? { ...c, timelineStart: at } : c));
    return { ...project, clips: sorted(clips), duration: projectDuration(clips) };
  }

  // Quick: re-insert at the nearest boundary and close gaps, preserving order.
  const others = sorted(project.clips.filter((c) => c.id !== clipId));
  const bounds = [0, ...others.flatMap((c) => [c.timelineStart, c.timelineStart + clipDuration(c)])];
  let insertAt = Math.max(0, Math.min(newTimelineStart, projectDuration(project.clips)));
  for (const p of bounds) {
    if (Math.abs(p - insertAt) < 0.18) {
      insertAt = p;
      break;
    }
  }
  const before = others.filter((c) => c.timelineStart + clipDuration(c) / 2 < insertAt);
  const after = others.filter((c) => c.timelineStart + clipDuration(c) / 2 >= insertAt);
  const clips = closeGaps([...before, { ...target }, ...after]);
  return { ...project, clips, duration: projectDuration(clips) };
}

/**
 * Gaps in the main track, as [start, end) pairs.
 *
 * In Pro mode these are real, editable spans of the timeline; in Quick mode the
 * list is normally empty. The timeline draws them and the exporter paints the
 * backdrop through them.
 */
export function trackGaps(project: Pick<Project, 'clips'>): { start: number; end: number }[] {
  const clips = sorted(project.clips);
  const gaps: { start: number; end: number }[] = [];
  let cursor = 0;
  for (const clip of clips) {
    if (clip.timelineStart > cursor + 1e-3) {
      gaps.push({ start: cursor, end: clip.timelineStart });
    }
    cursor = Math.max(cursor, clip.timelineStart + clipDuration(clip));
  }
  return gaps;
}

/** True when `t` falls inside a gap rather than inside a clip. */
export function isInGap(project: Pick<Project, 'clips'>, t: number): boolean {
  return trackGaps(project).some((g) => t >= g.start && t < g.end);
}

/** Only one clip may occupy a given instant; report overlaps for the UI. */
export function overlaps(project: Pick<Project, 'clips'>): { at: number; ids: string[] }[] {
  const clips = sorted(project.clips);
  const out: { at: number; ids: string[] }[] = [];
  for (let i = 0; i < clips.length - 1; i++) {
    const a = clips[i];
    const b = clips[i + 1];
    const aEnd = a.timelineStart + clipDuration(a);
    if (b.timelineStart < aEnd - 1e-3) {
      out.push({ at: b.timelineStart, ids: [a.id, b.id] });
    }
  }
  return out;
}
