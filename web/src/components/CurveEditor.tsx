// Tonal curve editor — SVG, draggable control points.
// Master + R/G/B channels; monotonic cubic interpolation is baked to LUTs in
// lib/fx/colorGrade.ts (shared with the exporter, so preview == export).

import { useRef, useState } from 'react';
import type { ClipCurves, CurvePoint } from '../types';
import { CURVE_PRESETS, buildCurveLut, identityCurve } from '../lib/fx/colorGrade';

type ChannelKey = keyof ClipCurves;

const CHANNELS: { key: ChannelKey; label: string; color: string }[] = [
  { key: 'master', label: 'All', color: '#f5c518' },
  { key: 'r', label: 'R', color: '#ff6b6b' },
  { key: 'g', label: 'G', color: '#51cf66' },
  { key: 'b', label: 'B', color: '#6fa8ff' },
];

const S = 156; // viewBox square
const P = 12; // padding
const toX = (x: number) => P + x * (S - 2 * P);
const toY = (y: number) => S - P - y * (S - 2 * P);
const fromX = (x: number) => Math.min(1, Math.max(0, (x - P) / (S - 2 * P)));
const fromY = (y: number) => Math.min(1, Math.max(0, (S - P - y) / (S - 2 * P)));

interface Props {
  curves: ClipCurves | null | undefined;
  onChange: (channel: ChannelKey, points: CurvePoint[]) => void;
  onReset: (channel: ChannelKey) => void;
}

export default function CurveEditor({ curves, onChange, onReset }: Props) {
  const [channel, setChannel] = useState<ChannelKey>('master');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const points: CurvePoint[] = curves?.[channel] ?? identityCurve();
  const active = CHANNELS.find((c) => c.key === channel)!;

  const pathFromLut = (() => {
    const lut = buildCurveLut(points);
    let d = '';
    for (let i = 0; i <= 48; i++) {
      const x = i / 48;
      const y = lut[Math.round(x * 255)] / 255;
      d += (i === 0 ? 'M' : 'L') + `${toX(x).toFixed(2)} ${toY(y).toFixed(2)}`;
    }
    return d;
  })();

  const svgPoint = (e: React.PointerEvent) => {
    const svg = svgRef.current!;
    const rect = svg.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * S,
      y: ((e.clientY - rect.top) / rect.height) * S,
    };
  };

  const movePoint = (e: React.PointerEvent, index: number) => {
    const p = svgPoint(e);
    const next = points.map((pt) => ({ ...pt }));
    // Endpoints stay pinned to the edges horizontally (CapCut behaviour)
    let nx = fromX(p.x);
    if (index === 0) nx = 0;
    else if (index === next.length - 1) nx = 1;
    else {
      const lo = next[index - 1].x + 0.004;
      const hi = next[index + 1].x - 0.004;
      nx = Math.min(hi, Math.max(lo, nx));
    }
    next[index] = { x: nx, y: fromY(p.y) };
    onChange(channel, next);
  };

  const onBackgroundDown = (e: React.PointerEvent) => {
    if (e.target !== svgRef.current && !(e.target as Element).classList.contains('curve-hit')) return;
    const p = svgPoint(e);
    const nx = fromX(p.x);
    const ny = fromY(p.y);
    // Insert sorted by x
    let insertAt = points.findIndex((pt) => pt.x > nx);
    if (insertAt === -1) insertAt = points.length;
    const next = [...points.slice(0, insertAt), { x: nx, y: ny }, ...points.slice(insertAt)];
    setDragIndex(insertAt);
    (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
    onChange(channel, next);
  };

  const onPointDown = (e: React.PointerEvent, index: number) => {
    e.stopPropagation();
    setDragIndex(index);
    (svgRef.current as SVGSVGElement).setPointerCapture(e.pointerId);
  };

  const onMove = (e: React.PointerEvent) => {
    if (dragIndex == null) return;
    // The dragged index is stable because we never reorder mid-drag
    const idx = Math.min(dragIndex, points.length - 1);
    movePoint(e, idx);
  };

  const onPointDoubleClick = (index: number) => {
    if (points.length <= 2) return; // keep at least the two endpoints
    const next = points.filter((_, i) => i !== index);
    onChange(channel, next);
    setDragIndex(null);
  };

  return (
    <div>
      {/* Channel tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
        {CHANNELS.map((c) => (
          <button
            key={c.key}
            className="btn btn-sm"
            style={{
              flex: 1,
              padding: '3px 0',
              fontSize: 10,
              fontWeight: 800,
              color: channel === c.key ? '#0d0d0d' : c.color,
              background: channel === c.key ? c.color : 'transparent',
              border: `1px solid ${c.color}55`,
              borderRadius: 6,
            }}
            onClick={() => setChannel(c.key)}
            aria-label={`${c.label} curve channel`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Curve field */}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${S} ${S}`}
        style={{ width: '100%', aspectRatio: '1', background: '#111', borderRadius: 8, border: '1px solid var(--border-strong)', touchAction: 'none', cursor: 'crosshair' }}
        onPointerDown={onBackgroundDown}
        onPointerMove={onMove}
        onPointerUp={() => setDragIndex(null)}
        onPointerCancel={() => setDragIndex(null)}
        role="application"
        aria-label="Tonal curve editor"
      >
        {/* Grid */}
        {[0.25, 0.5, 0.75].map((g) => (
          <g key={g}>
            <line x1={toX(g)} y1={P} x2={toX(g)} y2={S - P} stroke="#ffffff14" strokeWidth={1} />
            <line x1={P} y1={toY(g)} x2={S - P} y2={toY(g)} stroke="#ffffff14" strokeWidth={1} />
          </g>
        ))}
        <line x1={P} y1={S - P} x2={S - P} y2={P} stroke="#ffffff1f" strokeDasharray="3 3" strokeWidth={1} />
        <rect className="curve-hit" x={P} y={P} width={S - 2 * P} height={S - 2 * P} fill="transparent" />
        {/* Curve */}
        <path className="curve-hit" d={pathFromLut} fill="none" stroke={active.color} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
        {/* Control points */}
        {points.map((p, i) => (
          <circle
            key={i}
            cx={toX(p.x)}
            cy={toY(p.y)}
            r={dragIndex === i ? 5 : 4}
            fill={dragIndex === i ? active.color : '#0d0d0d'}
            stroke={active.color}
            strokeWidth={1.8}
            style={{ cursor: 'grab' }}
            onPointerDown={(e) => onPointDown(e, i)}
            onDoubleClick={() => onPointDoubleClick(i)}
          />
        ))}
      </svg>
      <p className="faint" style={{ fontSize: 8.5, marginTop: 4, lineHeight: 1.35 }}>Click the field to add a point · drag to reshape · double-click a point to remove it.</p>

      {/* Presets + reset */}
      <div style={{ display: 'flex', gap: 4, marginTop: 6, flexWrap: 'wrap' }}>
        {CURVE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            className="btn btn-sm btn-ghost"
            style={{ fontSize: 9.5, padding: '2px 7px' }}
            onClick={() => onChange(channel, preset.points.map((p) => ({ ...p })))}
          >
            {preset.label}
          </button>
        ))}
        <button className="btn btn-sm btn-ghost" style={{ fontSize: 9.5, padding: '2px 7px', marginLeft: 'auto' }} onClick={() => onReset(channel)}>
          Reset channel
        </button>
      </div>
    </div>
  );
}
