// Multi-track timeline model — 5 video tracks + 5 audio tracks, CapCut-style.
//
// Design notes
//  • A `TimelineTrack` holds *items*; the existing single-source `clips` array
//    remains the V1 track so nothing that already works has to be rewritten.
//    New tracks (V2..V5, A1..A5) hold independent clips that can be dragged
//    between lanes.
//  • Track items reference a media source by URL. Video track items composite
//    above V1 in lane order; audio track items mix into the program audio.
//  • All operations are pure functions returning a new Project.

import type { Project, TrackItem, TimelineTrack, TrackKind } from '../../types';
import { uid } from '../captions/srt';

export const TRACK_IDS = ['V1', 'V2', 'V3', 'V4', 'V5', 'A1', 'A2', 'A3', 'A4', 'A5'] as const;

export function trackKind(trackId: string): TrackKind {
  return trackId.startsWith('A') ? 'audio' : 'video';
}

export function defaultTracks(): TimelineTrack[] {
  return TRACK_IDS.map((id) => ({
    id,
    kind: trackKind(id),
    name: id,
    muted: false,
    hidden: false,
    locked: false,
    items: [],
  }));
}

export function ensureTracks(project: Project): TimelineTrack[] {
  if (project.tracks && project.tracks.length) return project.tracks;
  return defaultTracks();
}

const clampNonNeg = (v: number) => (Number.isFinite(v) && v > 0 ? v : 0);

/** Add an item to a track. Timeline positions are absolute seconds. */
export function addTrackItem(
  project: Project,
  trackId: string,
  item: Omit<TrackItem, 'id'> & { id?: string },
): Project {
  const tracks = ensureTracks(project);
  const start = clampNonNeg(item.start);
  const end = Math.max(start + 0.1, clampNonNeg(item.end));
  const next: TrackItem = {
    id: item.id ?? uid('item'),
    name: item.name ?? 'Clip',
    sourceUrl: item.sourceUrl ?? '',
    start,
    end,
    sourceStart: Math.max(0, item.sourceStart ?? 0),
    speed: Math.min(16, Math.max(0.1, item.speed ?? 1)),
    volume: Math.min(2, Math.max(0, item.volume ?? 1)),
    gain: Math.min(2, Math.max(0, item.gain ?? 1)),
    offsetX: item.offsetX ?? 0,
    offsetY: item.offsetY ?? 0,
    opacity: Math.min(1, Math.max(0, item.opacity ?? 1)),
    muted: item.muted ?? false,
    isImage: item.isImage ?? false,
    kenBurns: Math.min(0.8, Math.max(0, item.kenBurns ?? 0)),
  };
  return {
    ...project,
    tracks: tracks.map((t) => (t.id === trackId ? { ...t, items: [...t.items, next] } : t)),
  };
}

export function updateTrackItem(
  project: Project,
  itemId: string,
  patch: Partial<TrackItem>,
): Project {
  const tracks = ensureTracks(project);
  return {
    ...project,
    tracks: tracks.map((t) => ({
      ...t,
      items: t.items.map((it) => {
        if (it.id !== itemId) return it;
        const merged = { ...it, ...patch };
        return {
          ...merged,
          start: clampNonNeg(merged.start),
          end: Math.max(clampNonNeg(merged.start) + 0.1, clampNonNeg(merged.end)),
          speed: Math.min(16, Math.max(0.1, merged.speed ?? 1)),
          volume: Math.min(2, Math.max(0, merged.volume ?? 1)),
          gain: Math.min(2, Math.max(0, merged.gain ?? 1)),
          opacity: Math.min(1, Math.max(0, merged.opacity ?? 1)),
        };
      }),
    })),
  };
}

export function removeTrackItem(project: Project, itemId: string): Project {
  const tracks = ensureTracks(project);
  return {
    ...project,
    tracks: tracks.map((t) => ({ ...t, items: t.items.filter((i) => i.id !== itemId) })),
  };
}

/** Move an item to another track (lane) keeping its time. */
export function moveTrackItemToTrack(project: Project, itemId: string, targetTrackId: string): Project {
  const tracks = ensureTracks(project);
  let moving: TrackItem | null = null;
  let sourceKind: TrackKind | null = null;
  const stripped = tracks.map((t) => {
    const found = t.items.find((i) => i.id === itemId);
    if (found) {
      moving = found;
      sourceKind = t.kind;
    }
    return found ? { ...t, items: t.items.filter((i) => i.id !== itemId) } : t;
  });
  if (!moving || !sourceKind) return project;
  const item: TrackItem = moving;
  const target = stripped.find((t) => t.id === targetTrackId);
  if (!target) return project;
  if (sourceKind !== target.kind) return project;
  return {
    ...project,
    tracks: stripped.map((t) => (t.id === targetTrackId ? { ...t, items: [...t.items, item] } : t)),
  };
}

export function setTrackFlag(
  project: Project,
  trackId: string,
  flag: 'muted' | 'hidden' | 'locked',
  value: boolean,
): Project {
  const tracks = ensureTracks(project);
  return { ...project, tracks: tracks.map((t) => (t.id === trackId ? { ...t, [flag]: value } : t)) };
}

/** Items on a track that overlap `t` (timeline seconds). */
export function itemsAt(track: TimelineTrack, t: number): TrackItem[] {
  return track.items.filter((i) => t >= i.start && t <= i.end);
}

/** Video tracks in bottom-to-top compositing order (V5 on top). */
export function videoTracksTopDown(project: Project): TimelineTrack[] {
  return ensureTracks(project)
    .filter((t) => t.kind === 'video' && !t.hidden)
    .sort((a, b) => b.id.localeCompare(a.id));
}

export function audioTracks(project: Project): TimelineTrack[] {
  return ensureTracks(project).filter((t) => t.kind === 'audio');
}

/** Total timeline length including track items. */
export function tracksDuration(project: Project): number {
  let end = project.duration || 0;
  for (const t of ensureTracks(project)) {
    for (const i of t.items) end = Math.max(end, i.end);
  }
  return end;
}

/** Split a track item at an absolute timeline position. */
export function splitTrackItem(project: Project, itemId: string, at: number): Project {
  const tracks = ensureTracks(project);
  let out = project;
  for (const t of tracks) {
    const item = t.items.find((i) => i.id === itemId);
    if (!item) continue;
    if (at <= item.start + 0.05 || at >= item.end - 0.05) return project;
    const rate = item.speed ?? 1;
    const leftDur = (at - item.start) * rate;
    const left: TrackItem = { ...item, id: uid('item'), end: at };
    const right: TrackItem = {
      ...item,
      id: uid('item'),
      start: at,
      sourceStart: item.sourceStart + leftDur,
    };
    out = {
      ...project,
      tracks: tracks.map((tr) =>
        tr.id === t.id ? { ...tr, items: tr.items.flatMap((i) => (i.id === itemId ? [left, right] : [i])) } : tr,
      ),
    };
    break;
  }
  return out;
}
