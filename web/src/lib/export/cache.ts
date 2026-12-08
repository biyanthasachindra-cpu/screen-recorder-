// Export cache.
//
// Capify 1.1.x fixed two export failures that are worth copying:
//   "export retry from a cached copy at 0% network error"
//   "model kept after a failed start"
// The shared cause is that a long render is expensive and its result lives only
// in a blob URL, which is lost on reload or a failed download. Re-exporting a
// ten-minute timeline because a download connection dropped is a bad trade.
//
// So a finished export is written to IndexedDB and can be re-downloaded later
// from the Export screen without re-rendering. This is separate from the
// project save: the video can be large, and quota failures must never break a
// good export.

const DB_NAME = 'framecast-exports';
const DB_VERSION = 1;
const STORE = 'exports';

export interface CachedExport {
  id: string;
  /** Human name used for the download attribute. */
  name: string;
  extension: string;
  size: number;
  width: number;
  height: number;
  /** Milliseconds since epoch. */
  createdAt: number;
  blob: Blob;
}

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      resolve(null);
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

/**
 * Store an export. Never throws: storage may be unavailable (private mode) or
 * full, and neither should turn a successful export into a failure.
 * Returns true when the copy is safely stored.
 */
export async function cacheExport(entry: Omit<CachedExport, 'id' | 'createdAt'>): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  try {
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      const record: CachedExport = { ...entry, id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, createdAt: Date.now() };
      tx.objectStore(STORE).put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    });
  } catch {
    return false;
  }
}

/** Newest first. Resolves to [] when storage is unavailable. */
export async function listCachedExports(): Promise<CachedExport[]> {
  const db = await openDb();
  if (!db) return [];
  try {
    return await new Promise<CachedExport[]>((resolve) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => {
        const rows = (req.result ?? []) as CachedExport[];
        resolve(rows.sort((a, b) => b.createdAt - a.createdAt));
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function deleteCachedExport(id: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    /* ignore */
  }
}

/**
 * Keep the cache bounded. Exports are large, so we retain only the most recent
 * few and drop the oldest first.
 */
export async function pruneExports(keep = 6): Promise<void> {
  const rows = await listCachedExports();
  for (const row of rows.slice(keep)) {
    await deleteCachedExport(row.id);
  }
}
