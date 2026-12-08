// Live caption rendering for the preview surfaces (Edit + Captions).
//
// Extracted from CaptionsView so a single renderer serves both: the Edit page
// shows captions over the video while you work, and the Captions page shows
// the same thing while you pick styles. Whatever appears here is what the
// canvas burner draws on export.

import type { CSSProperties } from 'react';
import type { CaptionSegment, CaptionWord } from '../types';
import { CAPTION_STYLE_MAP } from '../lib/captions/styles';
import { captionLayerIndex, captionLayerScale } from '../lib/captions/layers';
import { cssFontStack } from '../lib/captions/fonts';
import { groupLines, lineColor, lineFont, lineItalic, lineTilt, sweepPhase, ghostCopies } from '../lib/captions/fx';

export type FontChoice = 'abhaya' | 'noto-sinhala' | 'system';

export function captionFontFamily(fontFamily: FontChoice): string {
  return fontFamily === 'abhaya'
    ? '"Abhaya Libre","Noto Serif Sinhala",serif'
    : fontFamily === 'noto-sinhala'
      ? '"Noto Serif Sinhala",serif'
      : 'Inter,system-ui,sans-serif';
}

/** Animated, word-highlighted caption line. `t` is timeline seconds. */
export function CaptionLine({
  seg,
  t,
  fontScale,
  fontFamily,
  timing = 'word',
  sizeVw,
}: {
  seg: CaptionSegment;
  t: number;
  fontScale: number;
  fontFamily: FontChoice;
  timing?: 'word' | 'line';
  /** Override the font size in vw units (used when the stage is not the window). */
  sizeVw?: number;
}) {
  const style = CAPTION_STYLE_MAP[seg.styleId] ?? CAPTION_STYLE_MAP['classic-white'];
  const segStart = seg.words[0]?.start ?? 0;
  const segEnd = seg.words[seg.words.length - 1]?.end ?? segStart + 1;
  const cps = Math.max(18, seg.words.reduce((n, w) => n + w.text.length + 1, 0) / Math.max(0.8, segEnd - segStart));
  const typedBudget = style.animation === 'typing' ? Math.floor((t - segStart) * cps) : Number.POSITIVE_INFINITY;

  let charBudget = typedBudget;
  // A style may pin its own face (Typography set); otherwise use the user's font setting.
  const font = style.fontId ? cssFontStack(style.fontId) : captionFontFamily(fontFamily);

  const wordsToShow: { word: CaptionWord; display: string; active: boolean }[] = [];
  for (const w of seg.words) {
    if (style.animation === 'typing') {
      if (charBudget <= 0) break;
      const take = Math.min(w.text.length, charBudget);
      if (take <= 0) break;
      wordsToShow.push({ word: w, display: w.text.slice(0, take), active: take >= w.text.length });
      charBudget -= w.text.length + 1;
    } else if (timing === 'line') {
      wordsToShow.push({ word: w, display: w.text, active: true });
    } else {
      const visible = t >= w.start - 0.06;
      if (!visible) continue;
      const active = t >= w.start - 0.04 && t <= w.end + 0.12;
      wordsToShow.push({ word: w, display: w.text, active });
    }
  }

  const containerStyle: CSSProperties = {
    fontFamily: font,
    fontWeight: style.fontWeight,
    fontStyle: style.italic || style.fontItalic ? 'italic' : 'normal',
    letterSpacing: style.tracking ? `${style.tracking}em` : style.letterSpacing ? `${style.letterSpacing}px` : undefined,
    fontSize: `${sizeVw ?? Math.round(2.6 * fontScale * (fontFamily === 'system' ? 1 : 1.06))}vw`,
    textTransform: style.uppercase ? 'uppercase' : 'none',
    background: style.backdrop && style.backdrop !== 'none' ? (style.backgroundCss ?? 'rgba(0,0,0,0.75)') : undefined,
    padding: style.backdrop && style.backdrop !== 'none' ? '0.12em 0.55em' : undefined,
    borderRadius: style.backdrop === 'pill' ? 999 : style.backdrop && style.backdrop !== 'none' ? 12 : undefined,
  };

  // ── Impact & Motion: the preview mirrors the canvas burner's line model.
  if (style.fx) {
    const fx = style.fx;
    const lines = groupLines(seg.words, fx);
    return (
      <div className="cap-line sinhala" style={{ ...containerStyle, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: `${((fx.lineGap ?? 1.12) - 1) * 1.2}em`, lineHeight: fx.lineGap ?? 1.12 }}>
        {lines.map((lineWords, li) => {
          const tilt = lineTilt(fx, li);
          const colour = lineColor(fx, li, style.colorCss || '#ffffff');
          const fid = lineFont(fx, li, style.fontId);
          const italic = lineItalic(fx, li, Boolean(style.italic || style.fontItalic));
          const ghosts = ghostCopies(fx);
          const sweep = fx.sweepSpeed ? sweepPhase(fx, t, li) : -1;
          return (
            <div
              key={li}
              style={{
                transform: tilt ? `rotate(${tilt}deg)` : undefined,
                fontFamily: cssFontStack(fid),
                fontStyle: italic ? 'italic' : 'normal',
                color: colour,
                WebkitTextFillColor: colour,
                textShadow: style.glow ? `0 0 18px ${style.glow.color}` : style.textShadowCss,
                position: 'relative',
                whiteSpace: 'nowrap',
              }}
            >
              {/* ghost echoes behind the line */}
              {ghosts.map((g, gi) => (
                <span
                  key={gi}
                  aria-hidden
                  style={{
                    position: 'absolute', left: 0, top: 0, opacity: g.alpha, color: colour,
                    WebkitTextFillColor: colour, transform: `translate(${g.dx}em, ${g.dy}em)`,
                    filter: g.blur ? `blur(${g.blur * 0.5}px)` : undefined, pointerEvents: 'none',
                  }}
                >
                  {lineWords.map((w) => w.text).join(' ')}
                </span>
              ))}
              {/* light sweep band clipped to the text */}
              {sweep >= 0 && (
                <span
                  aria-hidden
                  style={{
                    position: 'absolute', inset: 0, pointerEvents: 'none',
                    background: `linear-gradient(90deg, transparent ${Math.max(0, sweep * 120 - 22)}%, ${fx.sweepColor ?? 'rgba(255,255,255,0.8)'} ${Math.min(100, sweep * 120)}%, transparent ${Math.min(100, sweep * 120 + 22)}%)`,
                    WebkitBackgroundClip: 'text', backgroundClip: 'text',
                    WebkitTextFillColor: 'transparent', color: 'transparent',
                  }}
                >
                  {lineWords.map((w) => w.text).join(' ')}
                </span>
              )}
              <span style={{ position: 'relative' }}>
                {lineWords.map((w, wi) => (
                  <span
                    key={w.id ?? wi}
                    style={{
                      display: 'inline-block', marginRight: '0.24em',
                      textDecoration: fx.strike ? 'line-through' : undefined,
                      textDecorationColor: fx.strikeColor,
                      borderBottom: fx.underlineScript ? `0.055em solid ${fx.underlineColor ?? colour}` : undefined,
                    }}
                  >
                    {w.text}
                  </span>
                ))}
              </span>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="cap-line sinhala" style={containerStyle}>
      {wordsToShow.map(({ word, display, active }, wordIndex) => {
        const hlMode = style.hlMode;
        const hlColor = style.hl ?? '#ffe234';
        const isKeyword = /\d/.test(word.text) || word.text.length >= 6 || /^[A-Z0-9]{3,}$/.test(word.text);
        const baseSolid = { color: style.colorCss, textShadow: style.textShadowCss } as CSSProperties;
        const wordStyle: CSSProperties = style.gradientCss
          ? {
              backgroundImage: style.gradientCss,
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              color: 'transparent',
            }
          : { ...baseSolid };

        // Keyword emphasis (Bunny's "keywords" highlight mode)
        if (hlMode === 'keywords' && isKeyword) {
          wordStyle.color = hlColor;
          delete wordStyle.backgroundImage;
          delete (wordStyle as Record<string, unknown>).WebkitTextFillColor;
          wordStyle.textShadow = style.textShadowCss ?? `0 0 14px ${hlColor}55`;
        }
        // Active-word / fill modes (Bunny's karaoke modes)
        if (hlMode === 'active' || hlMode === 'fill') {
          delete wordStyle.backgroundImage;
          delete (wordStyle as Record<string, unknown>).WebkitTextFillColor;
          if (active) {
            wordStyle.color = hlColor;
            wordStyle.textShadow = style.textShadowCss ?? '0 2px 4px rgba(0,0,0,0.8)';
          } else {
            wordStyle.color = style.id === 'word-reveal' ? 'rgba(255,255,255,0.28)' : style.colorCss;
          }
        }
        if (style.unspokenDim !== undefined && !active && hlMode !== 'keywords') {
          wordStyle.opacity = style.unspokenDim;
        }
        // Motion accents
        if ((style.animation === 'word-pop' || style.animation === 'bounce') && active) {
          wordStyle.transform = 'scale(1.22)';
          wordStyle.filter = 'brightness(1.25)';
        } else if (style.animation === 'slam') {
          const local = Math.min(1, Math.max(0, (t - word.start) / 0.3));
          const eased = 1 - Math.pow(1 - local, 3);
          wordStyle.transform = `scale(${2.25 - 1.25 * eased})`;
          wordStyle.filter = `brightness(${1.6 - 0.6 * eased})`;
        } else if (style.animation === 'fade') {
          const local = Math.min(1, Math.max(0, (t - word.start + 0.08) / 0.3));
          wordStyle.opacity = local;
        } else if (style.animation === 'slide-up') {
          const local = Math.min(1, Math.max(0, (t - word.start + 0.08) / 0.3));
          wordStyle.transform = `translateY(${(1 - local) * 0.55}em)`;
          wordStyle.opacity = local;
        } else if (style.animation === 'flicker') {
          // Neon flicker — deterministic dips, mirrors the export renderer
          const h = Math.sin(Math.floor(t * 14) * 12.9898 + word.start * 78.233 + wordIndex * 37.719) * 43758.5453;
          const r = h - Math.floor(h);
          wordStyle.opacity = r > 0.22 ? 1 : 0.3;
        }
        wordStyle.display = 'inline-block';
        wordStyle.transition = 'transform 0.12s ease, opacity 0.18s ease';
        return (
          <span key={word.id} className="cap-word" style={wordStyle}>
            {display}
          </span>
        );
      })}
    </div>
  );
}

/**
 * All visible caption layers at timeline time `t`, positioned like the exporter
 * stacks them (primary at the bottom, extra layers stacked above).
 */
export function CaptionStack({
  captions,
  t,
  fontFamily,
  timing,
  fontScale = 1,
  sizeVw,
  anchor,
}: {
  captions: CaptionSegment[];
  t: number;
  fontFamily: FontChoice;
  timing: 'word' | 'line';
  fontScale?: number;
  sizeVw?: number;
  /** 0..1 vertical anchor (0 = top). Undefined keeps the historical bottom stack. */
  anchor?: number;
}) {
  const visible = captions.filter((s) => {
    const start = s.words[0]?.start ?? 0;
    const end = s.words[s.words.length - 1]?.end ?? 0;
    return t >= start - 0.1 && t <= end + 0.15;
  });
  const primary = visible.find((s) => s.layer === 'primary');
  const extras = visible.filter((s) => s.layer !== 'primary');

  return (
    <>
      {extras.map((seg) => (
        <div
          key={seg.id}
          className="caption-overlay secondary"
          style={{
            bottom: `${17 + captionLayerIndex(seg.layer) * 13}%`,
            ...(anchor != null ? { bottom: 'auto', top: `${anchor * 100 - 8 - captionLayerIndex(seg.layer) * 13}%` } : null),
          }}
        >
          <CaptionLine
            seg={seg}
            t={t}
            fontScale={captionLayerScale(seg.layer)}
            fontFamily={fontFamily}
            timing={timing}
            sizeVw={sizeVw ? sizeVw * captionLayerScale(seg.layer) : undefined}
          />
        </div>
      ))}
      {primary && (
        <div
          className="caption-overlay primary"
          style={anchor != null ? { bottom: 'auto', top: `${anchor * 100 - 8}%` } : undefined}
        >
          <CaptionLine
            seg={primary}
            t={t}
            fontScale={fontScale}
            fontFamily={fontFamily}
            timing={timing}
            sizeVw={sizeVw}
          />
        </div>
      )}
    </>
  );
}

