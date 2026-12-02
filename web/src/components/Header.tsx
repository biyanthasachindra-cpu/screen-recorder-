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

const STEPS: { id: StudioStep; label: string; icon: JSX.Element; num: number }[] = [
  { id: 'record', label: 'Record', icon: <Monitor size={14} />, num: 1 },
  { id: 'edit', label: 'Edit', icon: <Scissors size={14} />, num: 2 },
  { id: 'captions', label: 'AI Captions', icon: <Captions size={14} />, num: 3 },
  { id: 'export', label: 'Export', icon: <FileDown size={14} />, num: 4 },
  { id: 'models', label: 'AI Models', icon: <Boxes size={14} />, num: 5 },
];

export default function Header() {
  const { state, setStep, undo, redo, setProjectName, surpriseMe } = useStudio();
  const { project, past, future, step, busy } = state;
  const hasSource = Boolean(project.sourceUrl);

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
