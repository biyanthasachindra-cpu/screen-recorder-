// Named look presets — save/apply a complete "look" (captions + export style) with one click.
// Persisted to localStorage; nothing leaves the browser.

import type { AppSettings, ExportSettings } from '../../types';

export interface LookPreset {
  id: string;
  name: string;
  savedAt: number;
  settings: Pick<
    AppSettings,
    'fontFamily' | 'captionFontScale' | 'captionTiming'
  >;
  exportSettings: Pick<
    ExportSettings,
    | 'resolution'
    | 'fps'
    | 'background'
    | 'videoPadding'
    | 'cornerRadius'
    | 'shadow'
    | 'blurBackground'
    | 'textBehindPerson'
    | 'greenScreen'
    | 'music'
    | 'musicGain'
    | 'musicDucking'
    | 'musicDuckLevel'
    | 'burnCaptions'
  >;
}

const STORAGE_KEY = 'framecast.lookPresets';

export function listLookPresets(): LookPreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LookPreset[];
    return Array.isArray(parsed) ? parsed.filter((p) => p && typeof p.name === 'string') : [];
  } catch {
    return [];
  }
}

export function saveLookPreset(
  name: string,
  settings: AppSettings,
  exportSettings: ExportSettings,
): LookPreset {
  const preset: LookPreset = {
    id: `look-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim().slice(0, 48) || 'Untitled look',
    savedAt: Date.now(),
    settings: {
      fontFamily: settings.fontFamily,
      captionFontScale: settings.captionFontScale,
      captionTiming: settings.captionTiming,
    },
    exportSettings: {
      resolution: exportSettings.resolution,
      fps: exportSettings.fps,
      background: exportSettings.background,
      videoPadding: exportSettings.videoPadding,
      cornerRadius: exportSettings.cornerRadius,
      shadow: exportSettings.shadow,
      blurBackground: exportSettings.blurBackground,
      textBehindPerson: exportSettings.textBehindPerson,
      greenScreen: exportSettings.greenScreen,
      music: exportSettings.music,
      musicGain: exportSettings.musicGain,
      musicDucking: exportSettings.musicDucking,
      musicDuckLevel: exportSettings.musicDuckLevel,
      burnCaptions: exportSettings.burnCaptions,
    },
  };
  const all = [...listLookPresets().filter((p) => p.name !== preset.name), preset];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all.slice(-24)));
  return preset;
}

export function deleteLookPreset(id: string): void {
  const remaining = listLookPresets().filter((p) => p.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(remaining));
}
