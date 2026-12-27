// Several timelines per project (Concat: "multiple timelines in one project").
//
// Design: the ACTIVE timeline lives in the project's top-level fields — every
// existing consumer (preview, exporter, captions, autosave) keeps working with
// no knowledge of variants. Inactive timelines are stored as full snapshots in
// `project.timelines`; switching serialises the current fields into the active
// slot and deserialises the target slot back into the fields.
//
// Everything here is pure: given a project, return the next project. The editor
// routes these through mutateProject, so one undo restores the whole switch.

import type {
  Project,
  VideoClip,
  TimelineState,
  TimelineVariant,
} from '../../types';
import { uid } from '../captions/srt';


const TIMELINE_KEYS: (keyof TimelineState)[] = [
  'clips', 'tracks', 'zooms', 'transitions', 'sfx', 'captions', 'overlays',
  'pip', 'adjustments', 'markers', 'duration', 'fadeToBlack', 'audioFadeOut',
  'voiceover', 'audioClip', 'textTemplate', 'split', 'captionSettings', 'mainTrack',
];

/** Capture the timeline-scoped fields of a project. */
export function snapshotTimeline(p: Project): TimelineState {
  const state = {} as TimelineState;
  for (const key of TIMELINE_KEYS) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (state as any)[key] = (p as any)[key];
  }
  return state;
}

/** Write a snapshot back into a project's top-level fields. */
export function applyTimeline(p: Project, state: TimelineState): Project {
  const next = { ...p };
  for (const key of TIMELINE_KEYS) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (next as any)[key] = (state as any)[key];
  }
  return next;
}

/** The variant id that owns the current top-level state. */
export function activeTimelineId(p: Project): string {
  return p.activeTimelineId ?? 'tl-1';
}

export function activeTimelineName(p: Project): string {
  const v = p.timelines?.find((t) => t.id === activeTimelineId(p));
  return v?.name ?? 'Timeline 1';
}

/** All timelines: inactive snapshots plus the live one, in display order. */
export function listTimelines(p: Project): { id: string; name: string; active: boolean }[] {
  const activeId = activeTimelineId(p);
  const inactive = (p.timelines ?? []).filter((t) => t.id !== activeId);
  const activeEntry = { id: activeId, name: activeTimelineName(p), active: true };
  // Active first only if it has no stored position; otherwise keep file order.
  const ordered = inactive.length && (p.timelines ?? []).some((t) => t.id === activeId)
    ? (p.timelines ?? []).map((t) =>
        t.id === activeId ? activeEntry : { id: t.id, name: t.name, active: false })
    : [activeEntry, ...inactive.map((t) => ({ id: t.id, name: t.name, active: false }))];
  return ordered;
}

/** A fresh timeline for the same source: one full-length clip, no edits. */
function freshState(p: Project): TimelineState {
  const clip: VideoClip | null = p.sourceUrl
    ? {
        id: uid('clip'),
        name: p.sourceName || 'Recording',
        sourceUrl: p.sourceUrl,
        sourceStart: 0,
        sourceEnd: p.sourceDuration || 0,
        timelineStart: 0,
      }
    : null;
  return {
    clips: clip ? [clip] : [],
    tracks: undefined,
    zooms: [],
    transitions: [],
    sfx: [],
    captions: [],
    overlays: [],
    pip: [],
    adjustments: undefined,
    markers: [],
    duration: clip ? (p.sourceDuration || 0) : 0,
    fadeToBlack: 0,
    audioFadeOut: 0,
    voiceover: null,
    audioClip: null,
    textTemplate: null,
    split: null,
    captionSettings: undefined,
    mainTrack: undefined,
  };
}

/** Park the live state under its variant id (no-op when nothing changed shape). */
function parkActive(p: Project): Project {
  const id = activeTimelineId(p);
  const entry: TimelineVariant = { id, name: activeTimelineName(p), state: snapshotTimeline(p) };
  const others = (p.timelines ?? []).filter((t) => t.id !== id);
  return { ...p, timelines: [...others, entry], activeTimelineId: id };
}

/**
 * Add a new timeline. The current one is parked first; the new one starts as a
 * clean take on the same source (one full-length clip, empty edit state).
 */
export function addTimeline(p: Project, name?: string): Project {
  const parked = parkActive(p);
  const existing = new Set((parked.timelines ?? []).map((t) => t.name));
  let label = name?.trim() || `Timeline ${(parked.timelines?.length ?? 0) + 1}`;
  for (let i = 2; existing.has(label); i++) label = `${name?.trim() || 'Timeline'} ${i}`;
  const id = uid('tl');
  const variant: TimelineVariant = { id, name: label, state: freshState(p) };
  return applyTimeline(
    { ...parked, timelines: [...(parked.timelines ?? []), variant], activeTimelineId: id },
    variant.state,
  );
}

/** Switch to another timeline. One undo step restores the previous one. */
export function switchTimeline(p: Project, id: string): Project {
  if (id === activeTimelineId(p)) return p;
  const target = (p.timelines ?? []).find((t) => t.id === id);
  if (!target) return p;
  const parked = parkActive(p);
  return applyTimeline({ ...parked, activeTimelineId: id }, target.state);
}

export function renameTimeline(p: Project, id: string, name: string): Project {
  const label = name.trim();
  if (!label) return p;
  if (id === activeTimelineId(p)) {
    // The active entry lives in `timelines` too (name only) — update in place.
    const has = (p.timelines ?? []).some((t) => t.id === id);
    return has
      ? { ...p, timelines: (p.timelines ?? []).map((t) => (t.id === id ? { ...t, name: label } : t)) }
      : { ...p, timelines: [...(p.timelines ?? []), { id, name: label, state: snapshotTimeline(p) }] };
  }
  return { ...p, timelines: (p.timelines ?? []).map((t) => (t.id === id ? { ...t, name: label } : t)) };
}

/**
 * Delete an INACTIVE timeline. The active one cannot be deleted here — the
 * user switches first, which keeps "you always have a timeline" true.
 */
export function deleteTimeline(p: Project, id: string): Project {
  if (id === activeTimelineId(p)) return p;
  const next = (p.timelines ?? []).filter((t) => t.id !== id);
  if (next.length === (p.timelines ?? []).length) return p;
  return { ...p, timelines: next };
}
