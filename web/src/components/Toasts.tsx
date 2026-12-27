import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';
import { useStudio } from '../state/store';

const ICONS = {
  success: <CheckCircle2 size={16} color="#3ddc84" />,
  warn: <AlertTriangle size={16} color="#f5c518" />,
  error: <XCircle size={16} color="#ff5a5a" />,
  info: <Info size={16} color="#4aa3ff" />,
};

export default function Toasts() {
  const { state, dismissToast } = useStudio();
  return (
    <div className="toast-stack">
      {state.toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`} role="status">
          <span style={{ flexShrink: 0, marginTop: 1 }}>{ICONS[t.kind]}</span>
          <span style={{ flex: 1, lineHeight: 1.45 }}>{t.message}</span>
          <button className="icon-toggle" style={{ width: 24, height: 24 }} onClick={() => dismissToast(t.id)} aria-label="Dismiss">
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}
