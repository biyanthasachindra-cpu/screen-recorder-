// Keyframe list for the selected overlay/PiP clip — shared panel used by both.
// Adding/removing happens through the diamond buttons on the slider rows; this
// panel lists, seeks and clears what exists.

import { X, Diamond } from 'lucide-react';
import type { PropertyKeyframe } from '../types';

interface Props {
  keyframes: PropertyKeyframe[] | undefined;
  playhead: number;
  onSeek: (t: number) => void;
  onRemove: (kfId: string) => void;
  onClearProperty: (property: string) => void;
}

export default function KeyframePanel({ keyframes, playhead, onSeek, onRemove, onClearProperty }: Props) {
  const list = [...(keyframes ?? [])].sort((a, b) => (a.property === b.property ? a.at - b.at : a.property < b.property ? -1 : 1));
  if (list.length === 0) {
    return (
      <p className="faint" style={{ fontSize: 8.5, marginTop: 6, lineHeight: 1.4 }}>
        No keyframes yet — tap the diamond on any slider to capture the current value at the playhead, then move the playhead and set a new one.
      </p>
    );
  }
  const properties = [...new Set(list.map((k) => k.property))];
  return (
    <div style={{ marginTop: 8, borderTop: '1px solid var(--border-strong)', paddingTop: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
        <Diamond size={10} color="var(--gold)" fill="var(--gold)" />
        <span style={{ fontSize: 9.5, fontWeight: 700 }}>Keyframes ({list.length})</span>
        <div style={{ display: 'flex', gap: 4, marginLeft: 'auto', flexWrap: 'wrap' }}>
          {properties.map((prop) => (
            <button
              key={prop}
              className="btn btn-sm btn-ghost"
              style={{ fontSize: 8.5, padding: '1px 6px', textTransform: 'capitalize' }}
              title={`Remove all ${prop} keyframes`}
              onClick={() => onClearProperty(prop)}
            >
              Clear {prop}
            </button>
          ))}
        </div>
      </div>
      <div style={{ maxHeight: 90, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
        {list.map((kf) => {
          const near = Math.abs(kf.at - playhead) < 0.05;
          return (
            <div
              key={kf.id}
              style={{ display: 'grid', gridTemplateColumns: '52px 44px 1fr 20px', gap: 6, alignItems: 'center', fontSize: 9, padding: '1px 4px', borderRadius: 4, background: near ? 'rgba(245,197,24,0.12)' : 'transparent' }}
            >
              <span style={{ textTransform: 'capitalize', color: 'var(--text-dim)' }}>{kf.property}</span>
              <button
                className="seg-time"
                style={{ fontSize: 9 }}
                title="Jump to this keyframe"
                onClick={() => onSeek(kf.at)}
              >
                {kf.at.toFixed(2)}s
              </button>
              <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text-dim)' }}>{kf.value.toFixed(3)}</span>
              <button className="icon-toggle" style={{ width: 18, height: 18 }} onClick={() => onRemove(kf.id)} title="Remove keyframe" aria-label="Remove keyframe">
                <X size={11} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
