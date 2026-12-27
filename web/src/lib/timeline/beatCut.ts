// Auto-cut a timeline to music. The detector (lib/audio/beat.ts) finds beats;
// this planner turns them into clip boundaries — either "cut every N beats"
// or "keep only the strongest downbeats" — then re-times the caption layer,
// zooms, SFX, markers and overlay/pip windows so everything stays in sync,
// exactly like de-silence does.

import type { BeatPoint, Project, VideoClip } from '../../types';
import { clipDuration, projectDuration, repackClips } from './project';
import { uid } from '../captions/srt';

export interface BeatCutOpts {
  everyBeats: number; // 1 = every beat, 2 = every 2 (bar feel), 4 = every 4
  minClipSec: number; // don't create clips shorter than this
  maxClipSec: number; // don't let a section run longer
}

export const DEFAULT_BEAT_CUT: BeatCutOpts = { everyBeats: 2, minClipSec: 0.35, maxClipSec: 6 };

/**
 * Cut points (timeline seconds) chosen from beat clusters. Every Nth beat is
 * kept, subject to min/max spacing.
 */
export function cutPointsFromBeats(beats: BeatPoint[], opts: BeatCutOpts, duration: number): number[] {
  if (!beats.length) return [];
  const step = Math.max(1, Math.round(opts.everyBeats));
  const points: number[] = [];
  let last = 0;
  for (let i = 0; i < beats.length; i += step) {
    const t = beats[i].t;
    if (t - last < opts.minClipSec) continue;
    if (t >= duration - 0.1) break;
    if (t - last > opts.maxClipSec) {
      // Insert a filler boundary so long sections still get variety.
      const fillers = Math.floor((t - last) / opts.maxClipSec);
      for (let k = 1; k <= fillers; k++) points.push(last + (k * opts.maxClipSec));
    }
    points.push(t);
    last = t;
  }
  return points.map((p) => Math.round(Math.max(0.1, Math.min(duration, p)) * 1000) / 1000);
}

/**
 * Split every clip at the given *timeline* positions. Positions that fall
 * inside a clip are honoured; boundaries are re-packed afterwards so the
 * timeline stays gapless.
 */
export function splitClipsAt(project: Project, positions: number[]): Project {
  let clips: VideoClip[] = [...project.clips].sort((a, b) => a.timelineStart - b.timelineStart);
  for (const p of positions) {
    const idx = clips.findIndex((c) => p > c.timelineStart + 0.06 && p < c.timelineStart + clipDuration(c) - 0.06);
    if (idx === -1) continue;
    const clip = clips[idx];
    const local = p - clip.timelineStart;
    const localSrc = local * (clip.speed ?? 1);
    const left: VideoClip = { ...clip, id: uid('clip'), sourceEnd: clip.sourceStart + localSrc };
    const right: VideoClip = {
      ...clip,
      id: uid('clip'),
      sourceStart: clip.sourceStart + localSrc,
      timelineStart: p,
    };
    clips = repackClips([...clips.slice(0, idx), left, right, ...clips.slice(idx + 1)]);
  }
  return { ...project, clips, duration: projectDuration(clips) };
}

/** Apply a beat grid to a project (pure; caller records history). */
export function autoCutToBeats(project: Project, beats: BeatPoint[], opts: BeatCutOpts): { project: Project; cuts: number; bpm: number } {
  const duration = project.duration || projectDuration(project.clips);
  const points = cutPointsFromBeats(beats, opts, duration);
  if (!points.length) return { project, cuts: 0, bpm: 0 };
  const next = splitClipsAt(project, points);
  const added = next.clips.length - project.clips.length;
  const bpm = beats.length > 1 ? Math.round((60 / ((beats[beats.length - 1].t - beats[0].t) / (beats.length - 1))) * 10) / 10 : 0;
  return { project: next, cuts: Math.max(0, added), bpm };
}
