// "Surprise Me" one-click auto edit — seeded, reproducible, and cyclable via "Try Another".

import type { CaptionSegment, Project, TransitionKind } from '../../types';
import type { SfxName } from '../audio/sfx';
import { CAPTION_STYLE_MAP } from '../captions/styles';
import { generateAutoZooms, type ZoomIntensity } from '../fx/autoZoom';
import { mulberry32, splitIntoBeats } from './project';

export interface SurpriseCombo {
  name: string;
  description: string;
  styleId: string;
  intensity: ZoomIntensity;
  transition: TransitionKind;
  sfx: SfxName;
  beatMin: number;
  beatMax: number;
  transitionEvery: number; // apply transition every Nth beat boundary
  secondaryLayerStyle?: string; // if set, enable bilingual layer with this style
}

export const SURPRISE_COMBOS: SurpriseCombo[] = [
  { name: 'Gold Rush', description: '3D Gold captions, punchy dynamic zooms, whoosh cuts', styleId: '3d-gold', intensity: 'dynamic', transition: 'zoom', sfx: 'whoosh', beatMin: 4.0, beatMax: 6.0, transitionEvery: 1 },
  { name: 'Island Premiere', description: 'Abhaya Gold (FM-Abhaya) Sinhala styling with cinematic fades', styleId: 'sinhala-abhaya-gold', intensity: 'dynamic', transition: 'fade', sfx: 'swoosh-transition', beatMin: 5.0, beatMax: 7.5, transitionEvery: 1 },
  { name: 'Neon Night Drive', description: 'Neon flicker captions and fast beats for energetic creators', styleId: 'neon-pink', intensity: 'bold', transition: 'flash', sfx: 'pop', beatMin: 3.2, beatMax: 5.0, transitionEvery: 1 },
  { name: 'Clean Broadcast', description: 'Broadcast subtitle look — professional, calm, minimal zooms', styleId: 'subtitle-tv', intensity: 'subtle', transition: 'fade', sfx: 'ding', beatMin: 6.0, beatMax: 8.5, transitionEvery: 2 },
  { name: 'Chrome Impact', description: 'Chrome metal captions, hard zoom punches and sharp cuts', styleId: 'chrome', intensity: 'bold', transition: 'zoom', sfx: 'sub-drop', beatMin: 3.5, beatMax: 5.5, transitionEvery: 1 },
  { name: 'Karaoke King', description: 'Karaoke word-fill captions with keyboard bursts on every cut', styleId: 'karaoke-fill', intensity: 'dynamic', transition: 'wipe', sfx: 'keyboard', beatMin: 4.0, beatMax: 6.0, transitionEvery: 1 },
  { name: 'Monsoon Minimal', description: 'Elegant Sinhala teal glow, gentle zooms, soft dissolves', styleId: 'sinhala-monsoon', intensity: 'subtle', transition: 'blur', sfx: 'swoosh-transition', beatMin: 5.5, beatMax: 8.0, transitionEvery: 2 },
  { name: 'Duet Split', description: 'Bilingual Sinhala + English layers with slide transitions', styleId: 'bilingual-si-over-en', intensity: 'dynamic', transition: 'slide', sfx: 'whoosh', beatMin: 4.5, beatMax: 6.5, transitionEvery: 1, secondaryLayerStyle: 'bilingual-en-over-si' },
];

export interface SurpriseResult {
  project: Project;
  combo: SurpriseCombo;
  notes: string[];
}

export function buildSurpriseEdit(project: Project, seed: number): SurpriseResult {
  const rng = mulberry32(seed);
  const combo = SURPRISE_COMBOS[Math.floor(rng() * SURPRISE_COMBOS.length)];
  const notes: string[] = [];

  // 1) Rhythmic re-beat of the timeline (source timing preserved)
  let next = splitIntoBeats(project, combo.beatMin, combo.beatMax);
  notes.push(`Cut the timeline into ${next.clips.length} rhythmic beats`);

  // 2) Caption styling pass (primary layer)
  const captions = next.captions.map((seg) =>
    seg.layer === 'primary' ? { ...seg, styleId: combo.styleId } : seg,
  );
  notes.push(`Applied “${CAPTION_STYLE_MAP[combo.styleId]?.name ?? combo.styleId}” to ${captions.filter((c) => c.layer === 'primary').length} caption lines`);

  // 3) Bilingual pass when the combo wants a duet layer
  let secondaryEnabled = false;
  const finalCaptions: CaptionSegment[] = [...captions];
  if (combo.secondaryLayerStyle) {
    const primary = captions.filter((c) => c.layer === 'primary');
    const existingSecondary = captions.filter((c) => c.layer === 'secondary');
    if (!existingSecondary.length && primary.length) {
      for (const seg of primary) {
        finalCaptions.push({
          ...seg,
          id: seg.id + '-en',
          layer: 'secondary',
          lang: 'en',
          styleId: combo.secondaryLayerStyle!,
          words: seg.words.map((w) => ({ ...w, id: w.id + '-en' })),
        });
      }
      secondaryEnabled = true;
      notes.push('Added a second English caption layer (editable — fill with your translation)');
    } else if (existingSecondary.length) {
      notes.push('Kept your existing bilingual second layer');
    }
  }

  // 4) Transitions on beat boundaries
  const transitions = next.clips.slice(1).map((clip, i) => ({
    id: `tr-${clip.id}`,
    kind: (i + 1) % combo.transitionEvery === 0 ? combo.transition : ('fade' as TransitionKind),
    duration: combo.transition === 'fade' ? 0.45 : 0.6,
    atBoundary: clip.id,
  }));
  notes.push(`Added ${transitions.length} “${combo.transition}” transitions`);

  // 5) Sound effects on beat boundaries
  const sfx = next.clips.slice(1).map((clip, i) => ({
    id: `sfx-${clip.id}-${i}`,
    at: Math.max(0, clip.timelineStart - 0.05),
    sfx: combo.sfx,
    gain: 0.8,
  }));
  notes.push(`Placed ${sfx.length} “${combo.sfx}” sound effects`);

  // 6) Speech-aware auto zooms
  const allWords = finalCaptions.filter((c) => c.layer === 'primary').flatMap((c) => c.words);
  const zooms = generateAutoZooms(allWords, next.duration, combo.intensity);
  if (zooms.length) notes.push(`Generated ${Math.round(zooms.length / 4)} speech-following zoom moves`);

  return {
    project: {
      ...next,
      captions: finalCaptions,
      transitions,
      sfx,
      zooms,
    },
    combo,
    notes,
  };
}
