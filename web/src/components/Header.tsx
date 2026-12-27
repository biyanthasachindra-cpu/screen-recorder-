import type { JSX } from 'react';
import {
  Monitor,
  Scissors,
  Captions,
  FileDown,
  Boxes,
  Undo2,
  Redo2,
  Wand2,
  Clapperboard,
} from 'lucide-react';
import type { StudioStep } from '../types';
import { useStudio } from '../state/store';
import { useEffect, useState } from 'react';
import { Download, WifiOff, CloudDownload } from 'lucide-react';
import { subscribePwa, promptInstall, canPromptInstall, type PwaStatus } from '../lib/pwa/register';
import { savedAgoLabel } from '../lib/timeline/autosave';

const STEPS: { id: StudioStep; label: string; icon: JSX.Element; num: number }[] = [
  { id: 'record', label: 'Record', icon: <Monitor size={14} />, num: 1 },
  { id: 'edit', label: 'Edit', icon: <Scissors size={14} />, num: 2 },
  { id: 'captions', label: 'AI Captions', icon: <Captions size={14} />, num: 3 },
  { id: 'export', label: 'Export', icon: <FileDown size={14} />, num: 4 },
  { id: 'models', label: 'AI Models', icon: <Boxes size={14} />, num: 5 },
];

export default function Header() {
  const { state, setStep, undo, redo, setProjectName, surpriseMe, saveNow, savedAt, restoreAutosaved } = useStudio();
  const { project, past, future, step, busy } = state;
  const hasSource = Boolean(project.sourceUrl);
  // On a fresh tab with no media loaded, offer the autosaved project back.
  const [canRestore, setCanRestore] = useState(false);
  useEffect(() => {
    if (hasSource) { setCanRestore(false); return; }
    let alive = true;
    void import('../lib/timeline/autosave').then((m) => {
      const meta = m.autosaveInfo();
      if (alive) setCanRestore(Boolean(meta?.hasMedia));
    });
    return () => { alive = false; };
  }, [hasSource]);

  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-badge" aria-hidden>
          <Clapperboard size={18} strokeWidth={2.2} />
        </div>
        <div>
          <div className="brand-name">FrameCast <span>Studio</span></div>
          <div className="brand-sub">Record · Edit · AI Captions</div>
        </div>
      </div>

      <nav className="step-nav" aria-label="Workflow steps">
        {STEPS.map((s) => {
          const disabled = !hasSource && s.id !== 'record' && s.id !== 'models';
          return (
            <button
              key={s.id}
              className={`step-btn ${step === s.id ? 'active' : ''}`}
              onClick={() => setStep(s.id)}
              disabled={disabled}
              title={disabled ? 'Record or import media first' : `${s.label} (${s.num})`}
            >
              {s.icon}
              <span>{s.label}</span>
              <span className="step-num">{s.num}</span>
            </button>
          );
        })}
      </nav>

      <div className="topbar-right">
        <input
          className="project-name"
          value={project.name}
          onChange={(e) => setProjectName(e.target.value)}
          aria-label="Project name"
          spellCheck={false}
        />
        <button className="icon-toggle" onClick={undo} disabled={!past.length || !!busy} title="Undo (Ctrl/Cmd+Z)" aria-label="Undo">
          <Undo2 size={17} />
        </button>
        <button className="icon-toggle" onClick={redo} disabled={!future.length || !!busy} title="Redo (Ctrl/Cmd+Shift+Z)" aria-label="Redo">
          <Redo2 size={17} />
        </button>
        {hasSource && savedAt && (
          <span className="faint" data-testid="save-state" title={`Autosaved at ${new Date(savedAt).toLocaleTimeString()}`} style={{ fontSize: 10, marginRight: 6 }}>
            {savedAgoLabel(savedAt)}
          </span>
        )}
        {hasSource && (
          <button className="btn btn-sm btn-ghost" data-testid="save-now" onClick={() => void saveNow()} title="Save the project now (it also autosaves)">Save</button>
        )}
        {canRestore && !hasSource && (
          <button
            className="btn btn-sm btn-gold"
            data-testid="restore-autosave"
            onClick={() => { void restoreAutosaved().then((ok) => { if (ok) setStep('edit'); }); }}
            title="Reopen the project autosaved in this browser"
          >Restore last project</button>
        )}
        <InstallControl />

        <button
          className="surprise-top-btn"
          onClick={() => surpriseMe(false)}
          disabled={!hasSource || !!busy}
          title={hasSource ? 'One-click automatic edit — style, zooms, transitions, SFX' : 'Record or import first'}
        >
          <Wand2 size={15} strokeWidth={2.4} />
          Surprise Me
        </button>
      </div>
    </header>
  );
}

/**
 * Install / offline indicator.
 *
 * Only rendered when there is something true to say: either the browser is
 * offering an install prompt, or offline caching failed. A "works offline"
 * badge that appears before the worker has activated would be a lie, so the
 * ready state is shown quietly as a title on the installed case only.
 */
function InstallControl() {
  const [pwa, setPwa] = useState<PwaStatus | null>(null);
  useEffect(() => subscribePwa(setPwa), []);

  if (!pwa) return null;

  if (pwa.installable && !pwa.installed) {
    return (
      <button
        className="btn btn-sm"
        style={{ marginRight: 6 }}
        onClick={() => void promptInstall()}
        title="Install FrameCast as an app — it then runs offline"
        data-testid="pwa-install"
      >
        <Download size={13} /> Install
      </button>
    );
  }

  if (pwa.offline === 'failed') {
    return (
      <span
        className="dim"
        style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10.5, marginRight: 8 }}
        title={pwa.reason ?? 'Offline caching is unavailable'}
        data-testid="pwa-offline-failed"
      >
        <CloudDownload size={13} /> not cached
      </span>
    );
  }

  if (pwa.installed) {
    return (
      <span
        className="dim"
        style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10.5, marginRight: 8 }}
        title={pwa.offline === 'ready' ? 'Installed — available offline' : 'Installed'}
        data-testid="pwa-installed"
      >
        {pwa.offline === 'ready' ? <CloudDownload size={13} /> : <WifiOff size={13} />}
      </span>
    );
  }

  return null;
}
