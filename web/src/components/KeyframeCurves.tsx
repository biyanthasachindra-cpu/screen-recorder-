// Keyframe dopesheet + curve editor.
//
// The dopesheet is a grid of rows (one per keyed property) against time; every
// key is a draggable diamond. The curve panel shows the value over time for
// the selected property and exposes the outgoing key's easing as a cubic
// Bézier whose two control points can be dragged — that is the "Custom" ease
// every animation app eventually grows.
//
// Everything reads and writes the same `PropertyKeyframe` shape the sliders
// use (`lib/timeline/keyframes.ts`), so preview and export see the change.

import { useMemo, useRef, useState } from 'react';
import { Diamond, Pause, Play, Trash2, Spline } from 'lucide-react';
import type { KeyframeCurve, KeyframeEase, PropertyKeyframe } from '../types';
import { cubicBezierY } from '../lib/timeline/keyframes';

export interface KeyframeEdit {
  /** Move a key in time (seconds, already clamped to the clip by the caller). */
  onRetime: (kfId: string, at: number) => void;
  onRemove: (kfId: string) => void;
  onClear: (property: string) => void;
  onEase: (kfId: string, ease: KeyframeEase) => void;
  onCurve: (kfId: string, curve: KeyframeCurve | undefined) => void;
  /** Add a key for `property` at the playhead (value = the current value). */
  onAddAtPlayhead?: (property: string) => void;
}

interface Props {
  keyframes: PropertyKeyframe[] | undefined;
  playhead: number;
  /** Length of the clip the keys belong to; keys drag within [0, span]. */
  span: number;
  onSeek: (t: number) => void;
  edits: KeyframeEdit;
}

const EASES: { id: KeyframeEase; label: string }[] = [
  { id: 'linear', label: 'Linear' },
  { id: 'easeIn', label: 'Ease in' },
  { id: 'easeOut', label: 'Ease out' },
  { id: 'easeInOut', label: 'Ease in and out' },
  { id: 'hold', label: 'Hold' },
];

const W = 260; // SVG width for the curve
const H = 110;
const PAD = 10;

const toX = (t: number, span: number) => PAD + (Math.max(0, t) / Math.max(0.001, span)) * (W - 2 * PAD);
const toY = (v: number, lo: number, hi: number) => H - PAD - ((v - lo) / Math.max(1e-6, hi - lo)) * (H - 2 * PAD);

export default function KeyframeCurves({ keyframes, playhead, span, onSeek, edits }: Props) {
  const list = useMemo(
    () => [...(keyframes ?? [])].sort((a, b) => (a.property === b.property ? a.at - b.at : a.property < b.property ? -1 : 1)),
    [keyframes],
  );
  const properties = useMemo(() => [...new Set(list.map((k) => k.property))], [list]);
  const [property, setProperty] = useState<string | null>(null);
  const activeProp = property && properties.includes(property) ? property : properties[0] ?? null;
  const rowKeys = useMemo(() => list.filter((k) => k.property === activeProp), [list, activeProp]);
  const [selected, setSelected] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  if (list.length === 0) {
    return (
      <p className="faint" style={{ fontSize: 8.5, marginTop: 6, lineHeight: 1.4 }}>
        Select a clip to edit its keyframes — tap the diamond next to any slider to capture the current value at the playhead.
      </p>
    );
  }

  const sel = rowKeys.find((k) => k.id === selected) ?? rowKeys[0] ?? null;
  const idx = sel ? rowKeys.findIndex((k) => k.id === sel.id) : -1;
  const next = idx >= 0 ? rowKeys[idx + 1] ?? null : null;

  // Value range for the curve, with a little headroom so a flat line is visible.
  const values = rowKeys.map((k) => k.value);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = hi === lo ? Math.max(1, Math.abs(hi) * 0.2) : (hi - lo) * 0.18;
  const yLo = lo - pad;
  const yHi = hi + pad;

  const curveOf = (k: PropertyKeyframe | null): KeyframeCurve =>
    k?.curve ??
    (k?.ease === 'easeIn' ? { x1: 0.42, y1: 0, x2: 1, y2: 1 }
      : k?.ease === 'easeOut' ? { x1: 0, y1: 0, x2: 0.58, y2: 1 }
        : k?.ease === 'ease' || k?.ease === 'easeInOut' ? { x1: 0.42, y1: 0, x2: 0.58, y2: 1 }
          : { x1: 0.33, y1: 0.33, x2: 0.67, y2: 0.67 });

  // Segment path for the selected key → the next key (or a short probe when
  // there is no next key, so the ease still has something to show).
  const curve = sel ? curveOf(sel) : { x1: 0.33, y1: 0.33, x2: 0.67, y2: 0.67 };
  const segFrom = sel?.at ?? 0;
  const segTo = next?.at ?? segFrom + Math.max(0.25, span * 0.25);
  // With no second key yet, preview the ease across the value range so both
  // handles still have something to shape (the key is held after a lone key).
  const segV0 = sel?.value ?? 0;
  const segV1 = next ? next.value : yLo + (yHi - yLo) * 0.85;
  const sample = (u: number) => segV0 + (segV1 - segV0) * cubicBezierY(u, curve);
  const path = (() => {
    let d = '';
    for (let i = 0; i <= 40; i++) {
      const u = i / 40;
      const t = segFrom + (segTo - segFrom) * u;
      const v = sample(u);
      d += `${i === 0 ? 'M' : 'L'} ${toX(t, span).toFixed(2)} ${toY(v, yLo, yHi).toFixed(2)}`;
    }
    return d;
  })();

  // Measure the svg element itself (not the event target) so the handles can
  // be dragged from a child <circle> with the same mapping.
  const pointerToCurve = (e: { clientX: number; clientY: number }) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const py = ((e.clientY - rect.top) / rect.height) * H;
    const x = Math.max(0, Math.min(1, (px - PAD) / (W - 2 * PAD)));
    const y = Math.max(0, Math.min(1, (H - PAD - py) / (H - 2 * PAD)));
    return { x, y };
  };

  const dragHandle = (which: 'p1' | 'p2') => (e: React.PointerEvent) => {
    if (!sel) return;
    const c = pointerToCurve(e);
    // Bézier handles are x1/y1 (out of the first key) and x2/y2 (into the
    // second); keep x1 ≤ x2 and both inside 0..1 so the curve stays a function.
    if (which === 'p1') {
      const x1 = Math.min(c.x, curve.x2);
      edits.onCurve(sel.id, { x1, y1: c.y, x2: curve.x2, y2: curve.y2 });
    } else {
      const x2 = Math.max(c.x, curve.x1);
      edits.onCurve(sel.id, { x1: curve.x1, y1: curve.y1, x2, y2: c.y });
    }
  };

  const retimeFromSheet = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const u = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    edits.onRetime(dragging, Math.round(u * span * 1000) / 1000);
  };

  const hx1 = toX(segFrom + (segTo - segFrom) * curve.x1, span);
  const hy1 = toY(segV0 + (segV1 - segV0) * curve.y1, yLo, yHi);
  const hx2 = toX(segFrom + (segTo - segFrom) * curve.x2, span);
  const hy2 = toY(segV0 + (segV1 - segV0) * curve.y2, yLo, yHi);

  return (
    <div style={{ marginTop: 8, borderTop: '1px solid var(--border-strong)', paddingTop: 6 }} data-testid="keyframe-curves">
      {/* Dopesheet */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
        <Diamond size={10} color="var(--gold)" fill="var(--gold)" />
        <span style={{ fontSize: 9.5, fontWeight: 700 }}>Keyframes ({list.length})</span>
        <div style={{ display: 'flex', gap: 3, marginLeft: 'auto', flexWrap: 'wrap' }}>
          {properties.map((prop) => (
            <button
              key={prop}
              className={`btn btn-sm ${prop === activeProp ? 'btn-gold' : 'btn-ghost'}`}
              style={{ fontSize: 8.5, padding: '1px 6px', textTransform: 'capitalize' }}
              onClick={() => { setProperty(prop); setSelected(null); }}
              title={`Show ${prop} keys`}
            >{prop}</button>
          ))}
        </div>
      </div>
      <div
        ref={sheetRef}
        data-testid="keyframe-dopesheet"
        style={{ position: 'relative', height: 22, background: 'rgba(255,255,255,0.03)', borderRadius: 4, marginBottom: 5, cursor: 'ew-resize' }}
        onPointerMove={retimeFromSheet}
        onPointerUp={() => setDragging(null)}
        onPointerLeave={() => setDragging(null)}
        title="Drag a diamond to retime it"
      >
        <div style={{ position: 'absolute', top: 0, bottom: 0, left: `${(playhead / Math.max(0.001, span)) * 100}%`, width: 1, background: 'var(--gold)', opacity: 0.7 }} />
        {rowKeys.map((k) => (
          <button
            key={k.id}
            data-testid="keyframe-diamond"
            aria-label={`Keyframe at ${k.at.toFixed(2)}s`}
            onPointerDown={(e) => { e.stopPropagation(); setDragging(k.id); setSelected(k.id); }}
            style={{
              position: 'absolute', left: `${Math.min(100, (k.at / Math.max(0.001, span)) * 100)}%`, top: '50%',
              transform: 'translate(-50%, -50%) rotate(45deg)', width: 9, height: 9, borderRadius: 2,
              background: k.id === sel?.id ? 'var(--gold)' : 'rgba(245,197,24,0.5)', border: '1px solid #141414', cursor: 'grab',
            }}
          />
        ))}
      </div>

      {/* Curve editor for the selected key's outgoing ease */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 3 }}>
        <Spline size={10} color="#7cc4ff" />
        <span className="faint" style={{ fontSize: 8.5 }}>
          Curve · {activeProp}{sel ? ` @ ${sel.at.toFixed(2)}s` : ''}
        </span>
        <div style={{ display: 'flex', gap: 3, marginLeft: 'auto' }}>
          <button className="icon-toggle" style={{ width: 18, height: 18 }} title="Previous key" onClick={() => {
            if (idx > 0) { setSelected(rowKeys[idx - 1].id); onSeek(rowKeys[idx - 1].at); }
          }} disabled={idx <= 0}><Play size={9} style={{ transform: 'rotate(180deg)' }} /></button>
          {edits.onAddAtPlayhead && activeProp && (
            <button className="icon-toggle" style={{ width: 18, height: 18 }} title="Add a key for this property at the playhead" onClick={() => edits.onAddAtPlayhead?.(activeProp)}><Diamond size={10} /></button>
          )}
          <button className="icon-toggle" style={{ width: 18, height: 18 }} title="Next key" onClick={() => {
            if (idx >= 0 && idx < rowKeys.length - 1) { setSelected(rowKeys[idx + 1].id); onSeek(rowKeys[idx + 1].at); }
          }} disabled={idx < 0 || idx >= rowKeys.length - 1}><Play size={9} /></button>
          {activeProp && (
            <button className="icon-toggle" style={{ width: 18, height: 18 }} title={`Clear all ${activeProp} keys`} onClick={() => edits.onClear(activeProp)}><Trash2 size={9} /></button>
          )}
        </div>
      </div>
      <svg
        ref={svgRef}
        data-testid="keyframe-curve-svg"
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: 84, background: 'rgba(255,255,255,0.03)', borderRadius: 4, touchAction: 'none' }}
      >
        {/* grid */}
        {[0.25, 0.5, 0.75].map((u) => (
          <line key={u} x1={toX(u * span, span)} x2={toX(u * span, span)} y1={PAD} y2={H - PAD} stroke="rgba(255,255,255,0.06)" />
        ))}
        {[0.25, 0.5, 0.75].map((u) => (
          <line key={u} x1={PAD} x2={W - PAD} y1={toY(yLo + (yHi - yLo) * u, yLo, yHi)} y2={toY(yLo + (yHi - yLo) * u, yLo, yHi)} stroke="rgba(255,255,255,0.06)" />
        ))}
        <path d={path} fill="none" stroke="#f5c518" strokeWidth={1.6} />
        {/* the two Bézier handles */}
        {sel && (
          <>
            <line x1={toX(segFrom, span)} y1={toY(segV0, yLo, yHi)} x2={hx1} y2={hy1} stroke="rgba(124,196,255,0.6)" strokeWidth={1} />
            <line x1={toX(segTo, span)} y1={toY(segV1, yLo, yHi)} x2={hx2} y2={hy2} stroke="rgba(124,196,255,0.6)" strokeWidth={1} />
            <circle
              data-testid="curve-handle-1"
              cx={hx1} cy={hy1} r={4} fill="#7cc4ff" stroke="#141414"
              style={{ cursor: 'grab' }}
              onPointerDown={(e) => { e.stopPropagation(); (e.target as Element).setPointerCapture(e.pointerId); }}
              onPointerMove={(e) => { if (e.buttons === 1) dragHandle('p1')(e); }}
            />
            <circle
              data-testid="curve-handle-2"
              cx={hx2} cy={hy2} r={4} fill="#7cc4ff" stroke="#141414"
              style={{ cursor: 'grab' }}
              onPointerDown={(e) => { e.stopPropagation(); (e.target as Element).setPointerCapture(e.pointerId); }}
              onPointerMove={(e) => { if (e.buttons === 1) dragHandle('p2')(e); }}
            />
          </>
        )}
        {/* the keys themselves */}
        {rowKeys.map((k) => (
          <circle
            key={k.id}
            cx={toX(k.at, span)} cy={toY(k.value, yLo, yHi)} r={3.4}
            fill={k.id === sel?.id ? '#f5c518' : 'rgba(245,197,24,0.55)'} stroke="#141414"
            style={{ cursor: 'pointer' }}
            onClick={() => { setSelected(k.id); onSeek(k.at); }}
          />
        ))}
      </svg>

      {sel && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, marginTop: 4, alignItems: 'center' }}>
          {EASES.map((e) => (
            <button
              key={e.id}
              className={`btn btn-sm ${!sel.curve && (sel.ease ?? 'linear') === e.id ? 'btn-gold' : 'btn-ghost'}`}
              style={{ fontSize: 8, padding: '1px 5px' }}
              onClick={() => edits.onEase(sel.id, e.id)}
            >{e.label}</button>
          ))}
          <button
            className={`btn btn-sm ${sel.curve ? 'btn-gold' : 'btn-ghost'}`}
            style={{ fontSize: 8, padding: '1px 5px' }}
            title="Custom Bézier — drag the two handles"
            onClick={() => edits.onCurve(sel.id, sel.curve ?? { x1: 0.42, y1: 0, x2: 0.58, y2: 1 })}
          >Custom</button>
          {sel.curve && (
            <button className="btn btn-sm btn-ghost" style={{ fontSize: 8, padding: '1px 5px' }} onClick={() => edits.onCurve(sel.id, undefined)}>
              Reset
            </button>
          )}
          {dragging === null && (
            <button className="btn btn-sm btn-ghost" style={{ fontSize: 8, padding: '1px 5px' }} onClick={() => edits.onRemove(sel.id)}>
              Delete key
            </button>
          )}
        </div>
      )}
    </div>
  );
}
