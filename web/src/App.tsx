import { useEffect } from 'react';
import Header from './components/Header';
import RecorderView from './components/RecorderView';
import EditorView from './components/EditorView';
import CaptionsView from './components/CaptionsView';
import ExportView from './components/ExportView';
import ModelsView from './components/ModelsView';
import Toasts from './components/Toasts';
import { useStudio } from './state/store';

export default function App() {
  const { state, undo, redo, setStep } = useStudio();

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const target = e.target as HTMLElement;
      const inField = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (mod && e.key.toLowerCase() === 'z' && !inField) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        setStep('export');
      } else if (!inField && ['1', '2', '3', '4', '5'].includes(e.key)) {
        const steps = ['record', 'edit', 'captions', 'export', 'models'] as const;
        setStep(steps[Number(e.key) - 1]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, setStep]);

  return (
    <div className="app-shell">
      <Header />
      <main className="main-area">
        {state.step === 'record' && <RecorderView />}
        {state.step === 'edit' && <EditorView />}
        {state.step === 'captions' && <CaptionsView />}
        {state.step === 'export' && <ExportView />}
        {state.step === 'models' && <ModelsView />}
      </main>
      <Toasts />
    </div>
  );
}
