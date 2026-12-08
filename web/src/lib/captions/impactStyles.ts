// Impact & Motion set — 22 multi-line / lyric-style looks.
//
// Built from scratch on the effect primitives in ./fx.ts: forced words-per-line
// stacks, per-line colour and font palettes, ghost echoes, light sweeps, line
// tilts, strike-throughs and flowing script underlines. These are generic
// motion-graphics techniques; no third-party style file, template or parameter
// block was used as a source.

import type { CaptionStyle } from './styles';

const S = (v: CaptionStyle): CaptionStyle => v;

export const IMPACT_STYLES: CaptionStyle[] = [
  // ── Light sweep + shimmer ───────────────────────────────────────────────────
  S({
    id: 'imp-cyan-sweep', name: 'Cyan Light Sweep', category: 'Impact & Motion',
    fontId: 'anton', fontWeight: 400, uppercase: true, fill: '#ffffff', colorCss: '#ffffff',
    animation: 'none', hlMode: 'off', stroke: '#04070a', strokeWidth: 0.05,
    fx: { maxWordsPerLine: 1, lineGap: 0.98, lineColors: ['#ffffff', '#22d3ee', '#ffffff'], sweepSpeed: 0.55, sweepWidth: 0.5, sweepColor: 'rgba(190,250,255,0.9)' },
    textShadowCss: '0 0 18px rgba(34,211,238,0.45)',
  }),
  S({
    id: 'imp-white-sheen', name: 'White Sheen', category: 'Impact & Motion',
    fontId: 'montserrat', fontWeight: 900, uppercase: true, fill: '#f4f4f4', colorCss: '#f4f4f4',
    animation: 'none', fx: { maxWordsPerLine: 2, sweepSpeed: 0.4, sweepWidth: 0.4, sweepColor: 'rgba(255,255,255,0.85)' },
  }),
  S({
    id: 'imp-silver-streak', name: 'Silver Streak', category: 'Impact & Motion',
    fontId: 'oswald', fontWeight: 700, uppercase: true, fill: '#e8edf2', colorCss: '#e8edf2',
    animation: 'none', letterSpacing: 2,
    fx: { maxWordsPerLine: 2, sweepSpeed: 0.75, sweepWidth: 0.35, sweepColor: 'rgba(255,255,255,0.95)' },
  }),

  // ── Ghost / echo stacks ─────────────────────────────────────────────────────
  S({
    id: 'imp-ghost-echo', name: 'Ghost Echo', category: 'Impact & Motion',
    fontId: 'archivo-black', fontWeight: 400, uppercase: true, fill: '#ffffff', colorCss: '#ffffff',
    animation: 'none', fx: { maxWordsPerLine: 1, ghosts: 4, ghostGap: 0.055, ghostDirection: 'right', ghostOpacity: 0.22, ghostBlur: 3, ghostBlurStep: 2 },
  }),
  S({
    id: 'imp-ghost-stack-up', name: 'Ghost Stack Up', category: 'Impact & Motion',
    fontId: 'bebas-neue', fontWeight: 400, uppercase: true, fill: '#ffffff', colorCss: '#ffffff',
    animation: 'none', fx: { maxWordsPerLine: 2, ghosts: 5, ghostGap: 0.05, ghostDirection: 'up', ghostOpacity: 0.18, ghostBlur: 2 },
  }),
  S({
    id: 'imp-ghost-trail-down', name: 'Ghost Trail Down', category: 'Impact & Motion',
    fontId: 'anton', fontWeight: 400, uppercase: true, fill: '#dff6ff', colorCss: '#dff6ff',
    animation: 'none', fx: { maxWordsPerLine: 1, ghosts: 5, ghostGap: 0.06, ghostDirection: 'down', ghostOpacity: 0.2, ghostBlur: 4, ghostBlurStep: 2 },
  }),
  S({
    id: 'imp-ghost-active-word', name: 'Ghost Active Word', category: 'Impact & Motion',
    fontId: 'archivo-black', fontWeight: 400, uppercase: true, fill: '#ffffff', colorCss: '#ffffff',
    animation: 'word-pop', hlMode: 'active', hl: '#7dd3fc',
    fx: { maxWordsPerLine: 2, ghosts: 3, ghostGap: 0.07, ghostDirection: 'right', ghostOpacity: 0.25, ghostActiveOnly: true },
  }),

  // ── Multi-colour stacks ─────────────────────────────────────────────────────
  S({
    id: 'imp-multicolor-stack', name: 'Multicolour Stack', category: 'Impact & Motion',
    fontId: 'anton', fontWeight: 400, uppercase: true, fill: '#ffffff', colorCss: '#ffffff',
    animation: 'none', fx: { maxWordsPerLine: 1, lineGap: 1.0, lineColors: ['#ffffff', '#f97316', '#ffffff'] },
  }),
  S({
    id: 'imp-neon-blue-stack', name: 'Neon Blue Stack', category: 'Impact & Motion',
    fontId: 'anton', fontWeight: 400, uppercase: true, fill: '#ffffff', colorCss: '#ffffff',
    animation: 'none', shadowColor: '#3b82f6', shadowBlur: 16,
    fx: { maxWordsPerLine: 1, lineGap: 1.0, lineColors: ['#ffffff', '#3b82f6', '#c7d2fe'] },
  }),
  S({
    id: 'imp-green-stack', name: 'Green Stack', category: 'Impact & Motion',
    fontId: 'archivo-black', fontWeight: 400, uppercase: true, fill: '#ffffff', colorCss: '#ffffff',
    animation: 'none', fx: { maxWordsPerLine: 1, lineGap: 1.0, lineColors: ['#ffffff', '#22c55e', '#ffffff'] },
  }),
  S({
    id: 'imp-yellow-red', name: 'Yellow To Red', category: 'Impact & Motion',
    fontId: 'anton', fontWeight: 400, uppercase: true, fill: '#ffe14d', colorCss: '#ffe14d',
    animation: 'none', stroke: '#000000', strokeWidth: 0.06,
    fx: { maxWordsPerLine: 1, lineGap: 1.0, lineColors: ['#ffe14d', '#ef4444'] },
  }),
  S({
    id: 'imp-magenta-stack', name: 'Magenta Stack', category: 'Impact & Motion',
    fontId: 'montserrat', fontWeight: 900, uppercase: true, fill: '#e879f9', colorCss: '#e879f9',
    animation: 'none', shadowColor: '#a21caf', shadowBlur: 18,
    fx: { maxWordsPerLine: 1, lineGap: 1.0, lineColors: ['#e879f9', '#e879f9', '#f5d0fe'] },
  }),
  S({
    id: 'imp-red-white-stack', name: 'Red On White Stack', category: 'Impact & Motion',
    fontId: 'archivo-black', fontWeight: 400, uppercase: true, fill: '#ffffff', colorCss: '#ffffff',
    animation: 'none', fx: { maxWordsPerLine: 1, lineGap: 1.0, lineColors: ['#ffffff', '#dc2626', '#ffffff'] },
  }),

  // ── Tilted / italic stacks ──────────────────────────────────────────────────
  S({
    id: 'imp-red-tilt', name: 'Red Tilt', category: 'Impact & Motion',
    fontId: 'montserrat', fontWeight: 900, uppercase: true, fill: '#dc2626', colorCss: '#dc2626',
    animation: 'word-pop', fontItalic: true,
    fx: { maxWordsPerLine: 1, tilt: 6, tiltAlternate: true, lineGap: 1.05 },
  }),
  S({
    id: 'imp-blue-italic-pop', name: 'Blue Italic Pop', category: 'Impact & Motion',
    fontId: 'poppins', fontWeight: 800, uppercase: true, fill: '#3b82f6', colorCss: '#3b82f6',
    animation: 'word-pop', fontItalic: true, hlMode: 'active', hl: '#ffffff',
    fx: { maxWordsPerLine: 1, tilt: 4, tiltAlternate: true },
  }),
  S({
    id: 'imp-green-tilt-glow', name: 'Green Tilt Glow', category: 'Impact & Motion',
    fontId: 'archivo-black', fontWeight: 400, uppercase: true, fill: '#ffffff', colorCss: '#ffffff',
    animation: 'none', shadowColor: '#22c55e', shadowBlur: 22,
    fx: { maxWordsPerLine: 1, tilt: 5, tiltAlternate: true, lineColors: ['#ffffff', '#4ade80', '#ffffff'] },
  }),

  // ── Script / serif mixes ────────────────────────────────────────────────────
  S({
    id: 'imp-script-under', name: 'Script Under', category: 'Impact & Motion',
    fontId: 'anton', fontWeight: 400, uppercase: true, fill: '#ffffff', colorCss: '#ffffff',
    animation: 'none', fx: { maxWordsPerLine: 1, underlineScript: true, underlineColor: '#f5f5f5' },
  }),
  S({
    id: 'imp-red-script-under', name: 'Red Script Under', category: 'Impact & Motion',
    fontId: 'bebas-neue', fontWeight: 400, uppercase: true, fill: '#ef4444', colorCss: '#ef4444',
    animation: 'none', fx: { maxWordsPerLine: 1, underlineScript: true, underlineColor: '#ef4444' },
  }),
  S({
    id: 'imp-script-duo', name: 'Script Duo', category: 'Impact & Motion',
    fontId: 'montserrat', fontWeight: 900, uppercase: true, fill: '#ffffff', colorCss: '#ffffff',
    animation: 'none',
    fx: { maxWordsPerLine: 1, lineFonts: ['anton', 'pacifico', 'anton'], lineColors: ['#ffffff', '#38bdf8', '#ffffff'], lineItalics: [false, false, false] },
  }),
  S({
    id: 'imp-serif-red-script', name: 'Serif Red Script', category: 'Impact & Motion',
    fontId: 'playfair-display', fontWeight: 700, uppercase: false, fill: '#ffffff', colorCss: '#ffffff',
    animation: 'none',
    fx: { maxWordsPerLine: 1, lineFonts: ['playfair-display', 'pacifico', 'playfair-display'], lineColors: ['#ffffff', '#ef4444', '#ffffff'] },
  }),
  S({
    id: 'imp-orange-script', name: 'Orange Script', category: 'Impact & Motion',
    fontId: 'anton', fontWeight: 400, uppercase: true, fill: '#f59e0b', colorCss: '#f59e0b',
    animation: 'none', stroke: '#2a1600', strokeWidth: 0.05,
    fx: { maxWordsPerLine: 1, lineFonts: ['anton', 'pacifico'], lineColors: ['#f59e0b', '#fbbf24'] },
  }),
  S({
    id: 'imp-neon-script-glow', name: 'Neon Script Glow', category: 'Impact & Motion',
    fontId: 'pacifico', fontWeight: 400, uppercase: false, fill: '#f0abfc', colorCss: '#f0abfc',
    animation: 'none', shadowColor: '#c026d3', shadowBlur: 26,
    fx: { maxWordsPerLine: 2, lineColors: ['#f0abfc', '#e879f9'] },
  }),

  // ── Strike / cut looks ──────────────────────────────────────────────────────
  S({
    id: 'imp-red-strike', name: 'Red Strike', category: 'Impact & Motion',
    fontId: 'bebas-neue', fontWeight: 400, uppercase: true, fill: '#b91c1c', colorCss: '#b91c1c',
    animation: 'none', fx: { maxWordsPerLine: 2, strike: true, strikeColor: '#ffffff' },
  }),
];
