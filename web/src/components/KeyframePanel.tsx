// Keyframe list for the selected overlay/PiP clip — shared panel used by both.
// Adding/removing happens through the diamond buttons on the slider rows; this
// panel lists, seeks and clears what exists.

import { useState } from 'react';
import { X, Diamond, Spline } from 'lucide-react';
import type { KeyframeCurve, KeyframeEase, PropertyKeyframe } from '../types';

interface Props {
  keyframes: PropertyKeyframe[] | undefined;
  playhead: number;
  onSeek: (t: number) => void;
  onRemove: (kfId: string) => void;
  onClearProperty: (property: string) => void;
  onSetEase?: (kfId: string, ease: KeyframeEase) => void;
  onSetCurve?: (kfId: string, curve: KeyframeCurve | undefined) => void;
}

const EASES: { id: KeyframeEase; label: string }[] = [
  { id: 'linear', label: 'Linear' },
  { id: 'ease', label: 'Ease' },
  { id: 'easeIn', label: 'In' },
  { id: 'easeOut', label: 'Out' },
  { id: 'easeInOut', label: 'In-out' },
  { id: 'hold', label: 'Hold' },
];

const CURVE_PRESETS: { label: string; curve: KeyframeCurve }[] = [
  { label: 'Smooth', curve: { x1: 0.42, y1: 0, x2: 0.58, y2: 1 } },
  { label: 'Snappy', curve: { x1: 0.68, y1: 0, x2: 0.32, y2: 1 } },
  { label: 'Slow start', curve: { x1: 0.9, y1: 0, x2: 1, y2: 1 } },
  { label: 'Slow end', curve: { x1: 0, y1: 0, x2: 0.1, y2: 1 } },
  { label: 'Overshoot', curve: { x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 } },
  { label: 'Snap in', curve: { x1: 0.1, y1: 0.9, x2: 0.2, y2: 1 } },
];

export default function KeyframePanel({ keyframes, playhead, onSeek, onRemove, onClearProperty, onSetEase, onSetCurve }: Props) {
  const [openCurve, setOpenCurve] = useState<string | null>(null);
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
              style={{ display: 'grid', gridTemplateColumns: '52px 44px 1fr auto', gap: 6, alignItems: 'center', fontSize: 9, padding: '1px 4px', borderRadius: 4, background: near ? 'rgba(245,197,24,0.12)' : 'transparent' }}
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
              <div style={{ display: 'flex', gap: 2 }}>
                {onSetEase && (
                  <button
                    className="icon-toggle"
                    style={{ width: 18, height: 18, color: openCurve === kf.id ? 'var(--gold)' : undefined }}
                    onClick={() => setOpenCurve(openCurve === kf.id ? null : kf.id)}
                    title="Timing curve for this keyframe"
                    aria-label="Timing curve"
                  >
                    <Spline size={11} />
                  </button>
                )}
                <button className="icon-toggle" style={{ width: 18, height: 18 }} onClick={() => onRemove(kf.id)} title="Remove keyframe" aria-label="Remove keyframe">
                  <X size={11} />
                </button>
              </div>
              {openCurve === kf.id && (
                <div style={{ gridColumn: '1 / -1', padding: '4px 0 6px', display: 'flex', flexWrap: 'wrap', gap: 3, alignItems: 'center' }}>
                  {EASES.map((e) => (
                    <button
                      key={e.id}
                      className={`btn btn-sm ${(kf.curve ? 'custom' : kf.ease ?? 'linear') === e.id ? 'btn-gold' : 'btn-ghost'}`}
                      style={{ fontSize: 8, padding: '1px 5px' }}
                      onClick={() => onSetEase?.(kf.id, e.id)}
                    >
                      {e.label}
                    </button>
                  ))}
                  {onSetCurve && (
                    <>
                      <span className="faint" style={{ fontSize: 8, margin: '0 2px' }}>curve:</span>
                      {CURVE_PRESETS.map((c) => (
                        <button
                          key={c.label}
                          className="btn btn-sm btn-ghost"
                          style={{ fontSize: 8, padding: '1px 5px' }}
                          title={`bezier(${c.curve.x1}, ${c.curve.y1}, ${c.curve.x2}, ${c.curve.y2})`}
                          onClick={() => onSetCurve(kf.id, c.curve)}
                        >
                          {c.label}
                        </button>
                      ))}
                      {kf.curve && (
                        <button className="btn btn-sm btn-ghost" style={{ fontSize: 8, padding: '1px 5px' }} onClick={() => onSetCurve(kf.id, undefined)}>
                          Reset curve
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
