// Project autosave and restore.
//
// The editor keeps the whole project in memory and the source media is a blob
// URL, so a reload used to lose everything. This stores the project JSON in
// localStorage and — when the media is small enough — the source file itself
// in IndexedDB, so reopening the tab picks up where the edit stopped.
//
// The JSON is what matters most; the media is best-effort. A project that is
// too big, or a browser that refuses storage, must never block editing, so
// every write is wrapped and reports its outcome instead of throwing.

import type { Project, ExportSettings } from '../../types';

const AUTOSAVE_KEY = 'framecast.autosave.project';
const AUTOSAVE_AT_KEY = 'framecast.autosave.at';
const AUTOSAVE_META_KEY = 'framecast.autosave.meta';
const DB_NAME = 'framecast-autosave';
const STORE = 'media';
const DB_VERSION = 1;

/** Larger sources are not stored — the browser would refuse the quota and the
 *  JSON save would fail with them; the edit is still recoverable by re-import. */
export const MAX_AUTOSAVE_MEDIA_BYTES = 180 * 1024 * 1024;

export interface AutosaveMeta {
  /** Epoch ms of the last successful save. */
  at: number;
  /** Whether the source media was stored too. */
  hasMedia: boolean;
  /** Source name, for the restore notice. */
  sourceName: string;
  duration: number;
}

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      return resolve(null);
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

async function putMedia(blob: Blob): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(blob, 'source');
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = () => { db.close(); resolve(false); };
      tx.onabort = () => { db.close(); resolve(false); };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

async function getMedia(): Promise<Blob | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get('source');
      req.onsuccess = () => { db.close(); resolve((req.result as Blob | undefined) ?? null); };
      req.onerror = () => { db.close(); resolve(null); };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

/** Save the project JSON (+ media when small enough). Never throws. */
export async function autosaveProject(
  project: Project,
  exportSettings: ExportSettings,
  media?: Blob | null,
): Promise<AutosaveMeta | null> {
  try {
    const json = JSON.stringify({ project, exportSettings });
    localStorage.setItem(AUTOSAVE_KEY, json);
    localStorage.setItem(AUTOSAVE_AT_KEY, String(Date.now()));
    let hasMedia = false;
    if (media && media.size > 0) {
      if (media.size <= MAX_AUTOSAVE_MEDIA_BYTES) {
        hasMedia = await putMedia(media);
      }
    }
    // Blob URLs are not stable across reloads; the restore re-creates one from
    // the stored media, so the saved JSON only needs the marker blanked out.
    const meta: AutosaveMeta = {
      at: Date.now(),
      hasMedia,
      sourceName: project.sourceName,
      duration: project.duration,
    };
    localStorage.setItem(AUTOSAVE_META_KEY, JSON.stringify(meta));
    return meta;
  } catch {
    return null;
  }
}

/** What is available to restore, or null when there is no save. */
export function autosaveInfo(): AutosaveMeta | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_META_KEY);
    if (!raw) return null;
    const meta = JSON.parse(raw) as AutosaveMeta;
    if (!meta || typeof meta.at !== 'number') return null;
    return meta;
  } catch {
    return null;
  }
}

/** Load the saved project (and its media, when one was stored). */
export async function restoreAutosave(): Promise<{
  project: Project;
  exportSettings: ExportSettings;
  media: Blob | null;
} | null> {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { project: Project; exportSettings: ExportSettings };
    if (!parsed?.project) return null;
    const media = await getMedia();
    return { project: parsed.project, exportSettings: parsed.exportSettings, media };
  } catch {
    return null;
  }
}

/** Clear the saved project and its media. */
export async function clearAutosave(): Promise<void> {
  try {
    localStorage.removeItem(AUTOSAVE_KEY);
    localStorage.removeItem(AUTOSAVE_AT_KEY);
    localStorage.removeItem(AUTOSAVE_META_KEY);
  } catch {
    /* storage blocked — nothing to clear */
  }
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete('source');
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); resolve(); };
    } catch {
      db.close();
      resolve();
    }
  });
}

/** Time since the last save, in a form the header can show. */
export function savedAgoLabel(at: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 5) return 'saved just now';
  if (s < 60) return `saved ${s}s ago`;
  const m = Math.round(s / 60);
  return `saved ${m}m ago`;
}
