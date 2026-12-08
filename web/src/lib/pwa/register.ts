// Service worker registration and install-prompt plumbing.
//
// Offline support is only honest if we can tell the user what state they are
// in. So this module exposes three things the UI shows:
//   - whether the app is ready to work offline (worker active + precache done)
//   - whether the browser is offering an install prompt
//   - whether the app is currently running from an installed window
//
// Registration is deliberately skipped in dev: a worker caching a Vite dev
// server serves stale modules and is a classic source of ghost bugs.

export type OfflineState = 'unsupported' | 'registering' | 'ready' | 'failed';

export interface PwaStatus {
  offline: OfflineState;
  installable: boolean;
  installed: boolean;
  /** Why offline is unavailable, when it is. */
  reason: string | null;
}

type Listener = (status: PwaStatus) => void;

let status: PwaStatus = {
  offline: 'unsupported',
  installable: false,
  installed: false,
  reason: null,
};

const listeners = new Set<Listener>();

function setStatus(patch: Partial<PwaStatus>) {
  status = { ...status, ...patch };
  for (const fn of listeners) fn(status);
}

export function getPwaStatus(): PwaStatus {
  return status;
}

export function subscribePwa(fn: Listener): () => void {
  listeners.add(fn);
  fn(status);
  return () => listeners.delete(fn);
}

// The install prompt event is not in the DOM typings.
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export async function initPwa(): Promise<void> {
  if (typeof window === 'undefined') return;

  setStatus({ installed: isStandalone() });

  if (isStandalone()) {
    // An installed window may still benefit from the worker, but the install
    // button is pointless there.
    setStatus({ installable: false });
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    setStatus({ installable: true });
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    setStatus({ installable: false, installed: true });
  });

  if (!('serviceWorker' in navigator)) {
    setStatus({
      offline: 'unsupported',
      reason: 'This browser does not support service workers, so the app cannot be cached.',
    });
    return;
  }

  // Never register in dev: caching the dev server serves stale modules.
  // Read the flag defensively — `import.meta` is empty when this module is
  // bundled for CommonJS (the smoke suite), and touching `.env` would throw.
  const isDev = typeof import.meta !== 'undefined' && Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV);
  if (isDev) {
    setStatus({
      offline: 'unsupported',
      reason: 'Offline caching is disabled in development so code changes always show up.',
    });
    return;
  }

  setStatus({ offline: 'registering' });
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    // Wait until the worker actually controls the page before claiming the app
    // works offline; an installed-but-unactivated worker caches nothing yet.
    if (navigator.serviceWorker.controller) {
      setStatus({ offline: 'ready' });
    } else {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('The service worker did not activate in time.')), 15000);
        navigator.serviceWorker.addEventListener(
          'controllerchange',
          () => {
            clearTimeout(timer);
            resolve();
          },
          { once: true },
        );
      });
      setStatus({ offline: 'ready' });
    }
    // A worker waiting in the background means a newer build exists.
    reg.addEventListener?.('updatefound', () => {
      /* new version installing — the next load picks it up */
    });
  } catch (err) {
    setStatus({
      offline: 'failed',
      reason: `Offline caching could not start: ${err instanceof Error ? err.message : String(err)}`,
    });
  }
}

/** Show the browser's install dialog. Resolves to whether the user accepted. */
export async function promptInstall(): Promise<boolean> {
  if (!deferredPrompt) return false;
  await deferredPrompt.prompt();
  const choice = await deferredPrompt.userChoice;
  if (choice.outcome === 'accepted') {
    deferredPrompt = null;
    setStatus({ installable: false, installed: true });
    return true;
  }
  return false;
}

export function canPromptInstall(): boolean {
  return deferredPrompt !== null;
}
