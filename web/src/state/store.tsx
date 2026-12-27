// Central studio store (React context + reducer).
// Owns the project, undo/redo history, settings and toast notifications.

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import type {
  AppSettings,
  CaptionSegment,
  ExportSettings,
  Project,
  StudioStep,
} from '../types';
import { emptyProject, splitClipAt, deleteClipRipple, trimClip, repackClips, projectDuration, clipDuration } from '../lib/timeline/project';
import { deleteClipByMode, trimClipByMode, moveClipByMode } from '../lib/timeline/mainTrack';
import { buildSurpriseEdit } from '../lib/timeline/surprise';
import { generateAutoZooms, generateClickZooms, type ZoomIntensity } from '../lib/fx/autoZoom';
import { uid } from '../lib/captions/srt';
import { clearAllMotionKnots, clearAudioProcessing } from '../lib/audio/runtime';
import { autosaveProject, restoreAutosave, autosaveInfo } from '../lib/timeline/autosave';
import { clearAllInterpolatedClips, clearFrameCache } from '../lib/fx/frameInterp';

export interface Toast {
  id: string;
  kind: 'info' | 'success' | 'warn' | 'error';
  message: string;
}

interface StudioState {
  step: StudioStep;
  project: Project;
  settings: AppSettings;
  exportSettings: ExportSettings;
  selectedClipId: string | null;
  past: Project[];
  future: Project[];
  toasts: Toast[];
  surpriseSeed: number;
  surpriseLabel: string | null;
  lastSurpriseNotes: string[];
  busy: string | null;
}

const defaultSettings: AppSettings = {
  fontFamily: 'abhaya',
  captionFontScale: 1,
  captionTiming: 'word' as const,
  blurBackground: true,
  webcam: true,
  hfToken: '',
  whisperModel: 'SinhaSpeech/whisper-small-sinhala-run12-best',
};

const defaultExport: ExportSettings = {
  resolution: '1080',
  fps: 30,
  container: 'auto',
  greenScreen: false,
  textBehindPerson: false,
  blurBackground: true,
  burnCaptions: true,
  secondaryLayer: true,
  includeSfx: true,
  music: 'none' as const,
  musicGain: 0.3,
  musicDucking: false,
  musicDuckLevel: 0.35,
  background: 'blur' as const,
  backgroundColor: '#1e293b',
  videoPadding: 0.05,
  cornerRadius: 0.032,
  shadow: 0.5,
  aspect: '16:9' as const,
  motionBlur: 0,
  sharpen: 0,
};

const initialState: StudioState = {
  step: 'record',
  project: emptyProject('Untitled Project'),
  settings: defaultSettings,
  exportSettings: defaultExport,
  selectedClipId: null,
  past: [],
  future: [],
  toasts: [],
  surpriseSeed: 7,
  surpriseLabel: null,
  lastSurpriseNotes: [],
  busy: null,
};

type Action =
  | { type: 'step'; step: StudioStep }
  | { type: 'loadSource'; name: string; url: string; duration: number; frames?: Project['assets']['frames']; cursorTrack?: Project['cursorTrack'] }
  | { type: 'mutate'; fn: (p: Project) => Project; recordHistory?: boolean }
  | { type: 'selectClip'; id: string | null }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'toast'; kind: Toast['kind']; message: string }
  | { type: 'dismissToast'; id: string }
  | { type: 'setSettings'; patch: Partial<AppSettings> }
  | { type: 'setExportSettings'; patch: Partial<ExportSettings> }
  | { type: 'setBusy'; busy: string | null }
  | { type: 'surprise'; project: Project; label: string; notes: string[]; seed: number }
  | { type: 'setSurpriseMeta'; label: string | null; notes: string[] }
  | { type: 'restore'; project: Project; exportSettings?: ExportSettings; url?: string; step?: StudioStep };

function pushHistory(state: StudioState, next: Project): StudioState {
  return {
    ...state,
    past: [...state.past.slice(-49), state.project],
    future: [],
    project: next,
  };
}

function reducer(state: StudioState, action: Action): StudioState {
  switch (action.type) {
    case 'step':
      return { ...state, step: action.step };
    case 'loadSource': {
      const sourceClip = {
        id: uid('clip'),
        name: action.name,
        sourceUrl: action.url,
        sourceStart: 0,
        sourceEnd: action.duration,
        timelineStart: 0,
      };
      const project: Project = {
        ...emptyProject(action.name.replace(/\.[^.]+$/, '') || 'Untitled Project'),
        sourceUrl: action.url,
        sourceName: action.name,
        sourceDuration: action.duration,
        duration: action.duration,
        clips: [sourceClip],
        assets: { frames: action.frames ?? [] },
        cursorTrack: action.cursorTrack,
      };
      // Runtime caches are keyed by clip id and by "program": ids from the
      // previous recording would otherwise leak into this one. In particular a
      // prepared audio buffer from the last video would be mixed into the next
      // export.
      clearAllMotionKnots();
      clearAudioProcessing();
      clearAllInterpolatedClips();
      clearFrameCache();
      return {
        ...state,
        project,
        past: [],
        future: [],
        selectedClipId: sourceClip.id,
        step: 'edit',
      };
    }
    case 'mutate': {
      const next = action.fn(state.project);
      if (next === state.project) return state;
      return action.recordHistory === false
        ? { ...state, project: next }
        : pushHistory(state, next);
    }
    case 'selectClip':
      return { ...state, selectedClipId: action.id };
    case 'undo': {
      const prev = state.past[state.past.length - 1];
      if (!prev) return state;
      return { ...state, past: state.past.slice(0, -1), future: [state.project, ...state.future], project: prev };
    }
    case 'redo': {
      const next = state.future[0];
      if (!next) return state;
      return { ...state, future: state.future.slice(1), past: [...state.past.slice(-49), state.project], project: next };
    }
    case 'toast':
      return {
        ...state,
        toasts: [...state.toasts.slice(-2), { id: uid('toast'), kind: action.kind, message: action.message }],
      };
    case 'dismissToast':
      return { ...state, toasts: state.toasts.filter((t) => t.id !== action.id) };
    case 'setSettings':
      return { ...state, settings: { ...state.settings, ...action.patch } };
    case 'setExportSettings':
      return { ...state, exportSettings: { ...state.exportSettings, ...action.patch } };
    case 'setBusy':
      return { ...state, busy: action.busy };
    case 'surprise':
      return {
        ...pushHistory(state, action.project),
        surpriseSeed: action.seed,
        surpriseLabel: action.label,
        lastSurpriseNotes: action.notes,
      };
    case 'setSurpriseMeta':
      return { ...state, surpriseLabel: action.label, lastSurpriseNotes: action.notes };
    case 'restore': {
      const project = action.url ? { ...action.project, sourceUrl: action.url } : action.project;
      return {
        ...state,
        project,
        exportSettings: action.exportSettings ? { ...state.exportSettings, ...action.exportSettings } : state.exportSettings,
        past: [],
        future: [],
        selectedClipId: project.clips[0]?.id ?? null,
        step: action.step ?? 'edit',
      };
    }
    default:
      return state;
  }
}

export interface StudioContextValue {
  state: StudioState;
  setStep: (s: StudioStep) => void;
  toast: (kind: Toast['kind'], message: string) => void;
  dismissToast: (id: string) => void;
  loadSource: (name: string, url: string, duration: number, frames?: Project['assets']['frames'], cursorTrack?: Project['cursorTrack']) => void;
  setProjectName: (name: string) => void;
  mutateProject: (fn: (p: Project) => Project, recordHistory?: boolean) => void;
  replaceProject: (p: Project, recordHistory?: boolean) => void;
  splitAtTime: (t: number) => void;
  deleteClip: (id: string) => void;
  trimClip: (id: string, edge: 'start' | 'end', deltaSec: number) => void;
  selectClip: (id: string | null) => void;
  undo: () => void;
  redo: () => void;
  setSettings: (patch: Partial<AppSettings>) => void;
  setExportSettings: (patch: Partial<ExportSettings>) => void;
  /** Reopen the last autosaved project (media included when it was stored). */
  restoreAutosaved: () => Promise<boolean>;
  /** Save now (autosave runs itself; this is the manual "Save" path). */
  saveNow: () => Promise<void>;
  /** Autosave timestamp, for the header's save state. */
  savedAt: number | null;
  setCaptions: (segments: CaptionSegment[]) => void;
  updateWord: (segmentId: string, wordId: string, patch: Partial<CaptionSegment['words'][number]>) => void;
  applyStyleToAll: (styleId: string, layer?: 'primary' | 'secondary') => void;
  applyStyleToSegment: (segmentId: string, styleId: string) => void;
  applyStyleToSegments: (segmentIds: string[], styleId: string) => void;
  buildSecondaryLayer: () => void;
  setLayerStyle: (layer: 'primary' | 'secondary', styleId: string) => void;
  removeSegment: (segmentId: string) => void;
  surpriseMe: (advance: boolean) => void;
  generateZooms: (intensity: ZoomIntensity) => void;
  clearAutoZooms: () => void;
  addClickZooms: () => void;
  importBlob: React.MutableRefObject<Blob | null>;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export function StudioProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const importBlob = useRef<Blob | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(() => autosaveInfo()?.at ?? null);

  const toast = useCallback((kind: Toast['kind'], message: string) => dispatch({ type: 'toast', kind, message }), []);
  const dismissToast = useCallback((id: string) => dispatch({ type: 'dismissToast', id }), []);
  const setStep = useCallback((step: StudioStep) => dispatch({ type: 'step', step }), []);
  // Autosave: write the project 1.2 s after the last edit. The media blob is
  // written too when it is small enough, so a reload can restore the source.
  useEffect(() => {
    if (!state.project.sourceUrl) return;
    const timer = window.setTimeout(() => {
      void autosaveProject(state.project, state.exportSettings, importBlob.current).then((meta) => {
        if (meta) setSavedAt(meta.at);
      });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [state.project, state.exportSettings]);

  const saveNow = useCallback(async () => {
    const meta = await autosaveProject(state.project, state.exportSettings, importBlob.current);
    if (meta) {
      setSavedAt(meta.at);
      toast('success', 'Project saved');
    } else {
      toast('warn', 'Could not save — browser storage is blocked or full');
    }
  }, [state.project, state.exportSettings, toast]);

  const restoreAutosaved = useCallback(async () => {
    const saved = await restoreAutosave();
    if (!saved) return false;
    let url: string | undefined;
    if (saved.media) {
      url = URL.createObjectURL(saved.media);
      importBlob.current = saved.media;
    }
    // Without stored media the saved blob: URL is stale, so keep the project
    // without a source rather than pointing at a dead URL.
    if (!url) return false;
    dispatch({ type: 'restore', project: saved.project, exportSettings: saved.exportSettings, url, step: 'edit' });
    return true;
  }, []);

  const loadSource = useCallback(
    (name: string, url: string, duration: number, frames?: Project['assets']['frames'], cursorTrack?: Project['cursorTrack']) =>
      dispatch({ type: 'loadSource', name, url, duration, frames, cursorTrack }),
    [],
  );
  const mutateProject = useCallback(
    (fn: (p: Project) => Project, recordHistory = true) => dispatch({ type: 'mutate', fn, recordHistory }),
    [],
  );
  const replaceProject = useCallback(
    (p: Project, recordHistory = true) => dispatch({ type: 'mutate', fn: () => p, recordHistory }),
    [],
  );
  const setProjectName = useCallback((name: string) => mutateProject((p) => ({ ...p, name }), false), [mutateProject]);

  const splitAtTime = useCallback(
    (t: number) => {
      mutateProject((p) => {
        const target = p.clips.find(
          (c) => t > c.timelineStart + 0.05 && t < c.timelineStart + (c.sourceEnd - c.sourceStart) - 0.05,
        );
        if (!target) {
          toast('warn', 'Move the playhead inside a clip to split');
          return p;
        }
        return splitClipAt(p, target.id, t);
      });
    },
    [mutateProject, toast],
  );

  // Routed through the main-track mode so Quick closes gaps and Pro honours
  // absolute timestamps. Both behaviours are real edits, not a UI toggle.
  const deleteClip = useCallback((id: string) => mutateProject((p) => deleteClipByMode(p, id)), [mutateProject]);
  const trimClipAction = useCallback(
    (id: string, edge: 'start' | 'end', deltaSec: number) =>
      mutateProject((p) =>
        trimClipByMode(p, id, edge, deltaSec, (v, lo, hi) => Math.min(hi, Math.max(lo, v))),
      ),
    [mutateProject],
  );
  const selectClip = useCallback((id: string | null) => dispatch({ type: 'selectClip', id }), []);
  const undo = useCallback(() => dispatch({ type: 'undo' }), []);
  const redo = useCallback(() => dispatch({ type: 'redo' }), []);
  const setSettings = useCallback((patch: Partial<AppSettings>) => dispatch({ type: 'setSettings', patch }), []);
  const setExportSettings = useCallback((patch: Partial<ExportSettings>) => dispatch({ type: 'setExportSettings', patch }), []);

  const setCaptions = useCallback(
    (segments: CaptionSegment[]) =>
      mutateProject((p) => ({ ...p, captions: segments })),
    [mutateProject],
  );

  const updateWord = useCallback(
    (segmentId: string, wordId: string, patch: Partial<CaptionSegment['words'][number]>) =>
      mutateProject((p) => ({
        ...p,
        captions: p.captions.map((seg) =>
          seg.id === segmentId
            ? { ...seg, words: seg.words.map((w) => (w.id === wordId ? { ...w, ...patch, corrected: true } : w)) }
            : seg,
        ),
      })),
    [mutateProject],
  );

  const applyStyleToAll = useCallback(
    (styleId: string, layer: 'primary' | 'secondary' = 'primary') =>
      mutateProject((p) => ({
        ...p,
        captions: p.captions.map((seg) => (seg.layer === layer ? { ...seg, styleId } : seg)),
      })),
    [mutateProject],
  );

  const applyStyleToSegment = useCallback(
    (segmentId: string, styleId: string) =>
      mutateProject((p) => ({
        ...p,
        captions: p.captions.map((seg) => (seg.id === segmentId ? { ...seg, styleId } : seg)),
      })),
    [mutateProject],
  );

  // Restyle a set of caption lines in one undo step (multi-select restyle).
  const applyStyleToSegments = useCallback(
    (segmentIds: string[], styleId: string) => {
      const ids = new Set(segmentIds);
      mutateProject((p) => ({
        ...p,
        captions: p.captions.map((seg) => (ids.has(seg.id) ? { ...seg, styleId } : seg)),
      }));
    },
    [mutateProject],
  );

  const setLayerStyle = useCallback(
    (layer: 'primary' | 'secondary', styleId: string) => applyStyleToAll(styleId, layer),
    [applyStyleToAll],
  );

  const removeSegment = useCallback(
    (segmentId: string) => mutateProject((p) => ({ ...p, captions: p.captions.filter((s) => s.id !== segmentId) })),
    [mutateProject],
  );

  const buildSecondaryLayer = useCallback(
    () =>
      mutateProject((p) => {
        const primary = p.captions.filter((s) => s.layer === 'primary');
        if (!primary.length) return p;
        const secondary: CaptionSegment[] = primary.map((seg) => ({
          ...seg,
          id: uid('seg') + '-en',
          layer: 'secondary' as const,
          lang: 'en' as const,
          styleId: 'bilingual-en-over-si',
          words: seg.words.map((w) => ({ ...w, id: uid('w'), text: w.text })),
        }));
        return { ...p, captions: [...p.captions.filter((s) => s.layer !== 'secondary'), ...secondary] };
      }),
    [mutateProject],
  );

  const surpriseMe = useCallback(
    (advance: boolean) => {
      const seed = advance ? state.surpriseSeed + 1 : state.surpriseSeed;
      const result = buildSurpriseEdit(state.project, seed);
      dispatch({ type: 'surprise', project: result.project, label: result.combo.name, notes: result.notes, seed });
      toast('success', advance ? `Try Another → “${result.combo.name}”` : `Surprise Me → “${result.combo.name}”`);
    },
    [state.project, state.surpriseSeed, toast],
  );

  const generateZooms = useCallback(
    (intensity: ZoomIntensity) =>
      mutateProject((p) => {
        const words = p.captions.filter((s) => s.layer === 'primary').flatMap((s) => s.words);
        const zooms = generateAutoZooms(words, p.duration, intensity);
        return { ...p, zooms };
      }),
    [mutateProject],
  );

  const clearAutoZooms = useCallback(() => mutateProject((p) => ({ ...p, zooms: [] })), [mutateProject]);

  const addClickZooms = useCallback(
    () =>
      mutateProject((p) => {
        if (!p.cursorTrack?.length) return p;
        const clickZooms = generateClickZooms(p.cursorTrack, p.duration);
        if (!clickZooms.length) return p;
        // Replace any previous click-zooms, keep speech zooms.
        const kept = p.zooms.filter((z) => !z.id.startsWith('clickzoom-'));
        return { ...p, zooms: [...kept, ...clickZooms].sort((a, b) => a.time - b.time) };
      }),
    [mutateProject],
  );

  const value = useMemo<StudioContextValue>(
    () => ({
      state,
      setStep,
      toast,
      dismissToast,
      restoreAutosaved,
      saveNow,
      savedAt,
      loadSource,
      setProjectName,
      mutateProject,
      replaceProject,
      splitAtTime,
      deleteClip,
      trimClip: trimClipAction,
      selectClip,
      undo,
      redo,
      setSettings,
      setExportSettings,
      setCaptions,
      updateWord,
      applyStyleToAll,
      applyStyleToSegment,
      applyStyleToSegments,
      buildSecondaryLayer,
      setLayerStyle,
      removeSegment,
      surpriseMe,
      generateZooms,
      clearAutoZooms,
      addClickZooms,
      importBlob,
    }),
    [state, setStep, toast, dismissToast, restoreAutosaved, saveNow, savedAt, loadSource, setProjectName, mutateProject, replaceProject, splitAtTime, deleteClip, trimClipAction, selectClip, undo, redo, setSettings, setExportSettings, setCaptions, updateWord, applyStyleToAll, applyStyleToSegment, applyStyleToSegments, buildSecondaryLayer, setLayerStyle, removeSegment, surpriseMe, generateZooms, clearAutoZooms],
  );

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
}

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used within StudioProvider');
  return ctx;
}

export function timelineDurationSafe(project: Project): number {
  return project.duration || project.clips.reduce((e, c) => Math.max(e, c.timelineStart + clipDuration(c)), 0);
}

export { repackClips, projectDuration, clipDuration };
