// Stories (VN) — plan a video in sections, then turn the plan into an edit.
//
// A Story is pure data: named sections, each with a list of beats (a beat is a
// clip, a still, or an idea with a description). Building a story produces a
// project skeleton:
//   • one clip per beat, laid end-to-end on the V1 clip list
//   • optional title clips at the head of every section (as timed captions)
//   • optional section markers on the ruler
//
// Nothing here touches the DOM, so the planner can be unit-tested and the same
// plan can be re-applied after an edit (`applyStory`).

import type { CaptionSegment, Project, VideoClip } from '../../types';
import { clipDuration, projectDuration, repackClips } from './project';
import { uid } from '../captions/srt';

export interface StoryBeat {
  id: string;
  label: string; // what the beat is (shown in the planner)
  description: string; // optional note — carried into the project as a caption
  duration: number; // seconds — used when the beat has no media yet
  /** Media, when the beat already points at a file. */
  media?: {
    name: string;
    url: string;
    duration: number;
  } | null;
}

export interface StorySection {
  id: string;
  title: string;
  beats: StoryBeat[];
}

export interface StoryPlan {
  presetId: string;
  title: string;
  sections: StorySection[];
  showSectionTitles: boolean;
}

export interface StoryPreset {
  id: string;
  label: string;
  hint: string;
  sections: { title: string; beats: string[] }[];
}

/** Presets are original structures — plain narrative shapes, no copied copy. */
export const STORY_PRESETS: StoryPreset[] = [
  {
    id: 'blank',
    label: 'Blank story',
    hint: 'Start with three empty sections',
    sections: [
      { title: 'Opening', beats: [] },
      { title: 'Middle', beats: [] },
      { title: 'Ending', beats: [] },
    ],
  },
  {
    id: 'vlog',
    label: 'Vlog day',
    hint: 'Hook · arrival · highlights · wrap',
    sections: [
      { title: 'Hook', beats: ['Say what today is about'] },
      { title: 'Arrival', beats: ['Wide shot of the place', 'First reaction'] },
      { title: 'Highlights', beats: ['Best moment', 'Detail shot', 'Reaction'] },
      { title: 'Wrap', beats: ['Closing thought', 'Call to subscribe'] },
    ],
  },
  {
    id: 'tutorial',
    label: 'Tutorial',
    hint: 'Intro · steps · result · recap',
    sections: [
      { title: 'Intro', beats: ['What you will build'] },
      { title: 'Step 1', beats: ['Set up the workspace'] },
      { title: 'Step 2', beats: ['Do the main action'] },
      { title: 'Step 3', beats: ['Refine the result'] },
      { title: 'Recap', beats: ['Final result', 'Next steps'] },
    ],
  },
  {
    id: 'product',
    label: 'Product reel',
    hint: 'Hook · problem · product · proof · CTA',
    sections: [
      { title: 'Hook', beats: ['Pattern interrupt'] },
      { title: 'Problem', beats: ['Show the pain point'] },
      { title: 'Product', beats: ['Hero shot', 'Feature close-up'] },
      { title: 'Proof', beats: ['Testimonial or demo'] },
      { title: 'CTA', beats: ['Where to buy'] },
    ],
  },
  {
    id: 'travel',
    label: 'Travel recap',
    hint: 'Departure · places · people · return',
    sections: [
      { title: 'Departure', beats: ['Packing', 'On the way'] },
      { title: 'Places', beats: ['Landmark', 'Hidden spot'] },
      { title: 'People', beats: ['Locals', 'Travel companions'] },
      { title: 'Return', beats: ['Last sunset', 'See you next time'] },
    ],
  },
];

export function storyFromPreset(presetId: string, title = 'Untitled story'): StoryPlan {
  const preset = STORY_PRESETS.find((p) => p.id === presetId) ?? STORY_PRESETS[0];
  return {
    presetId: preset.id,
    title,
    showSectionTitles: true,
    sections: preset.sections.map((s, si) => ({
      id: uid('sec'),
      title: s.title,
      beats: s.beats.map((b, bi) => ({
        id: uid('beat'),
        label: b,
        description: '',
        duration: si === 0 && bi === 0 ? 3 : 4,
        media: null,
      })),
    })),
  };
}

export function storyDuration(plan: StoryPlan): number {
  let total = 0;
  for (const sec of plan.sections) {
    if (plan.showSectionTitles && sec.title.trim()) total += TITLE_SECONDS;
    for (const beat of sec.beats) total += Math.max(0.5, beat.media?.duration ?? beat.duration);
  }
  return total;
}

export const TITLE_SECONDS = 2.2;

export interface StoryBuildResult {
  project: Project;
  /** Section marker positions (timeline seconds) for the ruler. */
  markers: number[];
  /** Beat count carried into the timeline. */
  beatsPlaced: number;
  /** Section-title captions created. */
  titlesPlaced: number;
  notes: string[];
}

/**
 * Convert a plan into the current project.
 *
 * Existing clips are kept *after* the story clips (nothing is destroyed), and
 * the story's media-bearing beats become real clips. Beats without media keep
 * their duration as a placeholder — the planner shows them so the user knows
 * which beats still need footage.
 */
export function buildStoryProject(project: Project, plan: StoryPlan): StoryBuildResult {
  const notes: string[] = [];
  const clips: VideoClip[] = [];
  const markers: number[] = [];
  const titles: CaptionSegment[] = [];
  let cursor = 0;
  let beatsPlaced = 0;
  let titlesPlaced = 0;

  for (const sec of plan.sections) {
    if (plan.showSectionTitles && sec.title.trim()) {
      titles.push({
        id: uid('cap'),
        layer: 'primary',
        styleId: 'essential-clean',
        lang: 'en',
        words: sec.title
          .trim()
          .split(/\s+/)
          .map((w, i, arr) => ({
            id: uid('w'),
            text: w,
            start: cursor + (i / arr.length) * TITLE_SECONDS,
            end: cursor + ((i + 1) / arr.length) * TITLE_SECONDS,
            confidence: 1,
          })),
      });
      titlesPlaced++;
      cursor += TITLE_SECONDS;
    }
    for (const beat of sec.beats) {
      const dur = Math.max(0.5, beat.media?.duration ?? beat.duration);
      if (beat.media && beat.media.url) {
        clips.push({
          id: uid('clip'),
          name: beat.media.name || beat.label,
          sourceUrl: beat.media.url,
          sourceStart: 0,
          sourceEnd: beat.media.duration || dur,
          timelineStart: cursor,
        });
      }
      beatsPlaced++;
      cursor += dur;
    }
    markers.push(cursor);
  }

  const withMedia = clips.length;
  const placeholders = clips.length
    ? []
    : [
        {
          id: uid('clip'),
          name: 'Story placeholder',
          sourceUrl: '',
          sourceStart: 0,
          sourceEnd: Math.max(1, cursor),
          timelineStart: 0,
        },
      ];
  const existing = project.clips.filter((c) => c.sourceUrl && c.sourceUrl !== '');
  const nextClips = repackClips(
    [...(withMedia ? clips : placeholders), ...existing.map((c) => ({ ...c, timelineStart: c.timelineStart + cursor }))],
  );
  const duration = projectDuration(nextClips) || projectDuration(project.clips);

  if (withMedia === 0) notes.push('No beats have media yet — the sections were laid out as placeholder time.');
  if (!plan.showSectionTitles) notes.push('Section titles were not inserted.');
  if (existing.length) notes.push(`${existing.length} existing clip${existing.length === 1 ? '' : 's'} kept after the story.`);

  return {
    project: {
      ...project,
      name: plan.title || project.name,
      clips: nextClips,
      duration,
      captions: [...project.captions, ...titles],
      markers: [...(project.markers ?? []), ...markers.slice(0, -1)],
    },
    markers,
    beatsPlaced,
    titlesPlaced,
    notes,
  };
}

/** Human summary used by the planner footer. */
export function storySummary(plan: StoryPlan): string {
  const sections = plan.sections.length;
  const beats = plan.sections.reduce((n, s) => n + s.beats.length, 0);
  const withMedia = plan.sections.reduce((n, s) => n + s.beats.filter((b) => b.media).length, 0);
  const dur = storyDuration(plan);
  const mm = Math.floor(dur / 60);
  const ss = Math.round(dur % 60);
  return `${sections} section${sections === 1 ? '' : 's'} · ${beats} beat${beats === 1 ? '' : 's'} · ${withMedia} with media · ~${mm}:${String(ss).padStart(2, '0')}`;
}

/** Recompute the timeline from a plan (used by “Apply story” after edits). */
export function applyStory(project: Project, plan: StoryPlan): Project {
  return buildStoryProject(project, plan).project;
}

export function clipDurations(clips: VideoClip[]): number[] {
  return clips.map((c) => clipDuration(c));
}
