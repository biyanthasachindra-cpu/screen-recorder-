// Colour-look tiles that show the user's OWN video in each look.
//
// Capify 1.1.0: "Each tile shows your own video in that look, and hovering one
// shows it on the video." We already had preset buttons but they were plain
// text, so choosing a look meant applying it to find out what it did.
//
// Implementation: one <canvas> grab of the current frame is reused as the image
// inside every tile. Each tile is a <div> with the filter preset applied as a
// CSS filter, which is exactly how the preview filters the video — so a tile
// cannot misrepresent the look. If the source cannot be sampled (no video yet,
// or a cross-origin frame), the tiles fall back to a neutral swatch instead of
// showing a broken image.

import { useEffect, useRef, useState } from 'react';
import type { FilterPreset } from '../lib/fx/color';

export default function LookTiles({
  presets,
  getSource,
  hasSource,
  activeId,
  fallbackIntensity = 0.85,
  onPick,
  onHover,
}: {
  presets: FilterPreset[];
  /**
   * Resolve the element to sample. A getter rather than the element itself: the
   * <video> ref is null on the render that mounts it, and nothing re-renders the
   * panel afterwards, so passing the value would freeze it at null forever.
   */
  getSource: () => HTMLVideoElement | HTMLCanvasElement | null;
  /** Whether an element exists at all (enables/disables the tiles). */
  hasSource: boolean;
  activeId: string | null | undefined;
  fallbackIntensity?: number;
  onPick: (id: string) => void;
  /** Hover preview: id while hovering, null when the pointer leaves. */
  onHover?: (id: string | null) => void;
}) {
  const [thumb, setThumb] = useState<string | null>(null);
  const grabRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    let lastAt = -1;

    const grab = () => {
      if (cancelled) return;
      raf = requestAnimationFrame(grab);
      const el = getSource();
      if (!el) return;
      const vw = el instanceof HTMLVideoElement ? el.videoWidth : el.width;
      const vh = el instanceof HTMLVideoElement ? el.videoHeight : el.height;
      if (!vw || !vh) return;
      // Re-grab only when the picture actually changed (paused = one grab).
      const at = el instanceof HTMLVideoElement ? el.currentTime : 0;
      if (at === lastAt) return;
      if (el instanceof HTMLVideoElement && el.readyState < 2) return;
      const canvas = grabRef.current ?? (grabRef.current = document.createElement('canvas'));
      const w = 128;
      const h = Math.max(1, Math.round((w * vh) / vw));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      try {
        ctx.drawImage(el, 0, 0, w, h);
        setThumb(canvas.toDataURL('image/jpeg', 0.72));
        lastAt = at;
      } catch {
        /* cross-origin or not decodable — keep the previous thumb */
      }
    };
    raf = requestAnimationFrame(grab);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [getSource]);

  return (
    <div className="look-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
      {presets.map((preset) => {
        const active = preset.id === activeId || (preset.id === 'none' && (!activeId || activeId === 'none'));
        const css = preset.id === 'none' ? 'none' : preset.css(fallbackIntensity);
        return (
          <button
            key={preset.id}
            className={`look-tile${active ? ' active' : ''}`}
            data-testid={`look-tile-${preset.id}`}
            disabled={!hasSource}
            onClick={() => onPick(preset.id)}
            onMouseEnter={() => onHover?.(preset.id)}
            onMouseLeave={() => onHover?.(null)}
            onFocus={() => onHover?.(preset.id)}
            onBlur={() => onHover?.(null)}
            title={preset.id === 'none' ? 'Clear the colour filter' : `Apply the ${preset.label} look`}
            style={{
              position: 'relative',
              padding: 0,
              border: `1px solid ${active ? 'var(--gold)' : 'var(--border-strong)'}`,
              borderRadius: 7,
              overflow: 'hidden',
              cursor: hasSource ? 'pointer' : 'not-allowed',
              background: 'var(--panel-2)',
              aspectRatio: '4 / 3',
              display: 'block',
            }}
          >
            {thumb ? (
              <img
                src={thumb}
                alt=""
                aria-hidden
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  filter: css === 'none' ? undefined : css,
                }}
              />
            ) : (
              <div
                aria-hidden
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: 'linear-gradient(135deg,#4a4a52,#242430)',
                  filter: css === 'none' ? undefined : css,
                }}
              />
            )}
            <span
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                padding: '2px 3px',
                fontSize: 8.5,
                fontWeight: 600,
                textAlign: 'center',
                color: '#fff',
                background: 'linear-gradient(transparent, rgba(0,0,0,0.72))',
                textShadow: '0 1px 2px rgba(0,0,0,0.9)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {preset.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
