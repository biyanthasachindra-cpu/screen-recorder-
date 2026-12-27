// Remove silences — auto-cut dead air and re-time everything on the timeline.
// Word-level caption timings are the speech map (the Whisper pass times them).
// Pure functions: bake cuts into clip windows, then shift captions / zooms /
// SFX / markers / voiceover / imported audio by the cumulative removed time.
// Clip pieces that keep the clip's in-point keep its id, so transitions survive.

import type { Project, VideoClip, CaptionSegment } from '../../types';
import { uid } from '../captions/srt';
import { clipDuration, repackClips, projectDuration } from './project';

export interface SilenceCutResult {
  project: Project;
  removedSeconds: number;
  removedRanges: Array<[number, number]>;
  cuts: number;
}

/** Speech intervals from word timings, merged with padding. */
export function speechIntervals(
  words: Array<{ start: number; end: number }>,
  pad: number,
): Array<[number, number]> {
  const sorted = [...words].sort((a, b) => a.start - b.start);
  const out: Array<[number, number]> = [];
  for (const w of sorted) {
    const s = Math.max(0, w.start - pad);
    const e = w.end + pad;
    const last = out[out.length - 1];
    if (last && s <= last[1] + 0.02) {
      last[1] = Math.max(last[1], e);
    } else {
      out.push([s, e]);
    }
  }
  return out;
}

/** Ranges of dead air (gaps ≥ minSilence, plus lead-in/lead-out) between speech intervals. */
export function silenceRanges(
  intervals: Array<[number, number]>,
  totalDuration: number,
  minSilence: number,
): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  if (totalDuration <= 0) return ranges;
  if (intervals.length === 0) return [[0, totalDuration]];
  const [firstS] = intervals[0];
  if (firstS >= minSilence) ranges.push([0, firstS]);
  for (let i = 1; i < intervals.length; i++) {
    const gapStart = intervals[i - 1][1];
    const gapEnd = intervals[i][0];
    if (gapEnd - gapStart >= minSilence) ranges.push([gapStart, gapEnd]);
  }
  const lastE = intervals[intervals.length - 1][1];
  if (totalDuration - lastE >= minSilence) ranges.push([lastE, totalDuration]);
  return ranges;
}

/** Map an absolute timeline position through the removed ranges. Points inside a cut collapse to its start. */
export function mapTimeThroughCuts(t: number, ranges: Array<[number, number]>): number {
  let shift = 0;
  for (const [a, b] of ranges) {
    if (t >= b) shift += b - a;
    else if (t > a) return a - shift;
    else break;
  }
  return t - shift;
}

function subtractRanges(p: [number, number], ranges: Array<[number, number]>): Array<[number, number]> {
  let pieces: Array<[number, number]> = [p];
  for (const [a, b] of ranges) {
    pieces = pieces.flatMap(([s, e]) => {
      if (b <= s || a >= e) return [[s, e] as [number, number]];
      const out: Array<[number, number]> = [];
      if (s < a - 1e-6) out.push([s, Math.min(e, a)]);
      if (e > b + 1e-6) out.push([Math.max(s, b), e]);
      return out;
    });
  }
  return pieces;
}

function remapPoint(t: number, ranges: Array<[number, number]>): number {
  return mapTimeThroughCuts(t, ranges);
}

/**
 * Apply a set of timeline-absolute removal ranges to a project: clips are cut
 * into kept pieces, and captions / zooms / SFX / markers / voiceover / audio
 * cues are re-timed through the cumulative removed time. Words that fall
 * inside a range are dropped first (callers pre-filter them).
 */
export function applyTimelineCuts(project: Project, ranges: Array<[number, number]>): Project {
  if (ranges.length === 0) return project;

  // ── Clips: decompose into kept pieces (in-point piece keeps the id) ──────
  const kept: VideoClip[] = [];
  for (const clip of project.clips) {
    const clipEnd = clip.timelineStart + clipDuration(clip);
    const pieces = subtractRanges([clip.timelineStart, clipEnd], ranges);
    pieces.forEach(([s, e], i) => {
      if (e - s < 0.05) return;
      kept.push({
        ...clip,
        id: i === 0 ? clip.id : uid('clip'),
        sourceStart: clip.sourceStart + (s - clip.timelineStart) * (clip.speed ?? 1),
        sourceEnd: clip.sourceStart + (e - clip.timelineStart) * (clip.speed ?? 1),
        timelineStart: s,
      });
    });
  }
  const clips = repackClips(kept);

  // ── Timeline-absolute content: captions, zooms, sfx, markers, cues ───────
  const captions: CaptionSegment[] = project.captions.map((seg) => ({
    ...seg,
    words: seg.words.map((w) => ({ ...w, start: remapPoint(w.start, ranges), end: remapPoint(w.end, ranges) })),
  }));
  const zooms = project.zooms.map((z) => ({ ...z, time: remapPoint(z.time, ranges) }));
  const sfx = project.sfx.map((evt) => ({ ...evt, at: remapPoint(evt.at, ranges) }));
  const markers = (project.markers ?? []).map((m) => remapPoint(m, ranges));
  const voiceover = project.voiceover ? { ...project.voiceover, at: remapPoint(project.voiceover.at, ranges) } : project.voiceover;
  const audioClip = project.audioClip ? { ...project.audioClip, at: remapPoint(project.audioClip.at, ranges) } : project.audioClip;

  // Transitions survive via id-preserving first pieces (repackClips is applied above)
  const surviving = new Set(clips.map((c) => c.id));
  const transitions = project.transitions.filter((tr) => surviving.has(tr.atBoundary));

  const next: Project = {
    ...project,
    clips,
    captions,
    zooms,
    sfx,
    markers,
    voiceover,
    audioClip,
    transitions,
    duration: projectDuration(clips),
  };
  return next;
}

export function removeSilences(
  project: Project,
  opts: { minSilence?: number; pad?: number } = {},
): SilenceCutResult {
  const minSilence = opts.minSilence ?? 0.7;
  const pad = opts.pad ?? 0.15;
  const total = Math.max(project.duration, ...project.clips.map((c) => c.timelineStart + clipDuration(c)), 0);
  const words = project.captions.filter((s) => s.layer === 'primary').flatMap((s) => s.words);
  if (words.length < 2 || total <= 0) {
    return { project, removedSeconds: 0, removedRanges: [], cuts: 0 };
  }
  const intervals = speechIntervals(words, pad);
  const ranges = silenceRanges(intervals, total, minSilence);
  if (ranges.length === 0) {
    return { project, removedSeconds: 0, removedRanges: [], cuts: 0 };
  }
  const removedSeconds = ranges.reduce((n, [a, b]) => n + (b - a), 0);
  const next = applyTimelineCuts(project, ranges);
  return { project: next, removedSeconds, removedRanges: ranges, cuts: ranges.length };
}
