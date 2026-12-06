// Caption style registry. Every style here is an original design for this
// studio — no third-party style set is reproduced. (History: an earlier
// revision carried 14 styles described as ports of a third-party plugin; that
// claim could not be substantiated and those styles were replaced with the
// original designs in the "Studio Signature" category below.)
// Each style ships with (a) CSS-class tokens used by the live HTML preview
// (see styles.css `cap-*`) and (b) canvas paint parameters used by the export renderer.

import { EXTENDED_STYLES } from './stylesExtended';
import { IMPACT_STYLES } from './impactStyles';

export type StyleCategory =
  | 'Essential'
  | '3D & Depth'
  | 'Neon & Glow'
  | 'Metal & Chrome'
  | 'Highlight'
  | 'Typing & Motion'
  | 'Sinhala Special'
  | 'Bilingual'
  | 'Studio Signature'
  | 'Cinematic'
  | 'Lyrics'
  | 'Broadcast'
  | 'Casual'
  | 'Corporate'
  | 'Social'
  | 'Anime'
  | 'Minimal'
  | 'Typography'
  | 'Impact & Motion';

/** Line-level effect parameters shared by the canvas burner and the preview. */
export interface CaptionFx {
  maxWordsPerLine?: number; // force a words-per-line count (stacked looks)
  maxCharsPerLine?: number;
  lineColors?: string[]; // per-line palette, cycled
  lineFonts?: string[]; // per-line font ids, cycled (see fonts.ts)
  lineItalics?: boolean[];
  lineGap?: number; // line height in em, default 1.12
  tilt?: number; // degrees per line
  tiltAlternate?: boolean;
  ghosts?: number; // echo copies drawn behind the text
  ghostGap?: number; // offset per copy, in em
  ghostDirection?: 'right' | 'up' | 'down' | 'stack';
  ghostOpacity?: number;
  ghostBlur?: number;
  ghostBlurStep?: number;
  ghostActiveOnly?: boolean; // only echo the currently spoken word
  sweepSpeed?: number; // light-sweep cycles per second (0 = off)
  sweepWidth?: number; // band width in em
  sweepColor?: string;
  strike?: boolean; // strike-through on the active line
  strikeColor?: string;
  underlineScript?: boolean; // flowing underline under the word
  underlineColor?: string;
}

export interface CaptionStyle {
  id: string;
  name: string;
  category: StyleCategory;
  // Canvas paint parameters
  fill: string; // css gradient or color, used by canvas renderer
  fillGradient?: [string, string];
  stroke?: string;
  strokeWidth?: number; // scaled by font size
  shadowColor?: string;
  shadowBlur?: number;
  backdrop?: 'none' | 'pill' | 'box' | 'bar' | 'fullbar'; // caption backdrop shape
  backdropColor?: string;
  backdropBlur?: number;
  uppercase?: boolean;
  italic?: boolean;
  letterSpacing?: number;
  textShadowCss?: string; // used in CSS preview
  backgroundCss?: string; // pill background for CSS preview
  colorCss: string; // text color for CSS preview
  animation: 'none' | 'typing' | 'pop' | 'fade' | 'slide-up' | 'word-pop' | 'flicker' | 'bounce' | 'slam';
  fontWeight: number;
  fontId?: string; // see lib/captions/fonts.ts — falls back to weight-based default
  fontItalic?: boolean;
  tracking?: number; // extra letter spacing in em
  glow?: { color: string; blur: number }; // outer glow drawn behind the glyphs
  fx?: CaptionFx; // line-effects block (see lib/captions/fx.ts)
  gradientCss?: string; // gradient text for CSS preview (background-clip:text)
  secondaryHint?: boolean; // designed for bilingual second layer
  // Word-highlight modes
  hlMode?: 'off' | 'active' | 'keywords' | 'fill';
  hl?: string; // accent colour for highlighted words (default #FFD400)
  unspokenDim?: number; // alpha applied to not-yet-spoken words
}

const css = (s: CaptionStyle) => s;


export const CAPTION_STYLES: CaptionStyle[] = [
  // ── Essential (8) ──────────────────────────────────────────────────────────
  css({ id: 'classic-white', name: 'Classic White', category: 'Essential', fill: '#ffffff', colorCss: '#ffffff', stroke: 'rgba(0,0,0,0.75)', strokeWidth: 0.09, animation: 'none', fontWeight: 800, backdrop: 'none', textShadowCss: '0 2px 6px rgba(0,0,0,0.7)' }),
  css({ id: 'yellow-pop', name: 'Yellow Pop', category: 'Essential', fill: '#ffe234', colorCss: '#ffe234', stroke: '#111111', strokeWidth: 0.12, animation: 'word-pop', fontWeight: 900, backdrop: 'none', textShadowCss: '0 3px 0 #111, 0 6px 14px rgba(0,0,0,0.55)' }),
  css({ id: 'boxed-clean', name: 'Boxed Clean', category: 'Essential', fill: '#ffffff', colorCss: '#ffffff', animation: 'none', fontWeight: 700, backdrop: 'box', backdropColor: 'rgba(10,10,12,0.72)', backgroundCss: 'rgba(10,10,12,0.72)' }),
  css({ id: 'pill-black', name: 'Pill Black', category: 'Essential', fill: '#ffffff', colorCss: '#ffffff', animation: 'pop', fontWeight: 700, backdrop: 'pill', backdropColor: 'rgba(0,0,0,0.78)', backgroundCss: 'rgba(0,0,0,0.78)' }),
  css({ id: 'lower-third', name: 'Lower Third Bar', category: 'Essential', fill: '#ffffff', colorCss: '#ffffff', animation: 'slide-up', fontWeight: 600, backdrop: 'fullbar', backdropColor: 'linear-gradient(90deg,#f5c518,#f5c518 6px,rgba(10,10,14,0.82) 6px)', backgroundCss: 'linear-gradient(90deg,#f5c518,#f5c518 6px,rgba(10,10,14,0.82) 6px)' }),
  css({ id: 'subtitle-tv', name: 'Broadcast Subtitle', category: 'Essential', fill: '#f4f4f4', colorCss: '#f4f4f4', animation: 'none', fontWeight: 600, backdrop: 'box', backdropColor: 'rgba(0,0,0,0.85)', backgroundCss: 'rgba(0,0,0,0.85)' }),
  css({ id: 'soft-serif', name: 'Soft Serif', category: 'Essential', fill: '#fdf6e3', colorCss: '#fdf6e3', stroke: 'rgba(0,0,0,0.6)', strokeWidth: 0.06, animation: 'fade', fontWeight: 600, backdrop: 'none', textShadowCss: '0 1px 4px rgba(0,0,0,0.6)' }),
  css({ id: 'minimal-mono', name: 'Minimal Mono', category: 'Essential', fill: '#d7f9ff', colorCss: '#d7f9ff', animation: 'typing', fontWeight: 500, backdrop: 'none', textShadowCss: '0 0 12px rgba(60,220,255,0.35)' }),

  // ── 3D & Depth (7) ─────────────────────────────────────────────────────────
  css({ id: '3d-gold', name: '3D Gold', category: '3D & Depth', fill: '#ffd700', fillGradient: ['#fff6a0', '#ffb800'], gradientCss: 'linear-gradient(180deg,#fff6a0 0%,#ffd700 38%,#b8860b 62%,#ffe066 100%)', colorCss: '#ffd700', stroke: '#4a2c00', strokeWidth: 0.14, shadowColor: 'rgba(0,0,0,0.8)', shadowBlur: 6, animation: 'pop', fontWeight: 900, uppercase: true, letterSpacing: 1, textShadowCss: '0 -1px 0 #fff8c0, 0 3px 0 #b8860b, 0 6px 0 #6b4a00, 0 10px 18px rgba(0,0,0,0.7)' }),
  css({ id: '3d-chrome', name: '3D Chrome', category: '3D & Depth', fill: '#e8edf2', fillGradient: ['#ffffff', '#8d99a6'], gradientCss: 'linear-gradient(180deg,#ffffff,#cdd6e0 30%,#5f6b78 50%,#cdd6e0 70%,#ffffff)', colorCss: '#e8edf2', stroke: '#10151c', strokeWidth: 0.14, shadowColor: 'rgba(0,0,0,0.8)', shadowBlur: 6, animation: 'none', fontWeight: 900, uppercase: true, textShadowCss: '0 2px 0 #5f6b78, 0 4px 0 #2a313a, 0 8px 16px rgba(0,0,0,0.75)' }),
  css({ id: '3d-blue', name: 'Deep Blue 3D', category: '3D & Depth', fill: '#4aa3ff', fillGradient: ['#a8d4ff', '#0b5bd3'], gradientCss: 'linear-gradient(180deg,#a8d4ff,#2f8bff 45%,#0b3d8f)', colorCss: '#4aa3ff', stroke: '#041d3d', strokeWidth: 0.13, animation: 'pop', fontWeight: 900, textShadowCss: '0 2px 0 #0b5bd3, 0 5px 0 #062b5e, 0 9px 16px rgba(0,0,0,0.7)' }),
  css({ id: '3d-red', name: 'Impact Red 3D', category: '3D & Depth', fill: '#ff3b30', fillGradient: ['#ff9d8a', '#c81e14'], gradientCss: 'linear-gradient(180deg,#ff9d8a,#ff3b30 45%,#8f1008)', colorCss: '#ff3b30', stroke: '#2b0503', strokeWidth: 0.13, animation: 'pop', fontWeight: 900, uppercase: true, textShadowCss: '0 2px 0 #c81e14, 0 5px 0 #6e0d06, 0 9px 16px rgba(0,0,0,0.7)' }),
  css({ id: '3d-lime', name: 'Lime Extrude', category: '3D & Depth', fill: '#a6ff4d', fillGradient: ['#e0ffb0', '#2fbf0e'], gradientCss: 'linear-gradient(180deg,#e0ffb0,#a6ff4d 45%,#1d7a05)', colorCss: '#a6ff4d', stroke: '#062d00', strokeWidth: 0.13, animation: 'pop', fontWeight: 900, textShadowCss: '0 2px 0 #2fbf0e, 0 5px 0 #14490a, 0 9px 14px rgba(0,0,0,0.65)' }),
  css({ id: '3d-purple', name: 'Royal Violet 3D', category: '3D & Depth', fill: '#c07bff', fillGradient: ['#ecc8ff', '#6d1fd1'], gradientCss: 'linear-gradient(180deg,#ecc8ff,#b15cff 45%,#3f0a75)', colorCss: '#c07bff', stroke: '#1e0535', strokeWidth: 0.13, animation: 'pop', fontWeight: 900, textShadowCss: '0 2px 0 #6d1fd1, 0 5px 0 #33084f, 0 9px 14px rgba(0,0,0,0.65)' }),
  css({ id: '3d-ice', name: 'Glacier 3D', category: '3D & Depth', fill: '#bfefff', fillGradient: ['#ffffff', '#4fc3e8'], gradientCss: 'linear-gradient(180deg,#ffffff,#bfefff 40%,#2d8fb5)', colorCss: '#bfefff', stroke: '#062a3a', strokeWidth: 0.13, animation: 'none', fontWeight: 900, textShadowCss: '0 2px 0 #4fc3e8, 0 5px 0 #155e7d, 0 9px 14px rgba(0,0,0,0.6)' }),

  // ── Neon & Glow (8) ────────────────────────────────────────────────────────
  css({ id: 'neon-pink', name: 'Neon Pink', category: 'Neon & Glow', fill: '#ff4fd8', colorCss: '#ff8ae6', shadowColor: '#ff2bd0', shadowBlur: 22, animation: 'flicker', fontWeight: 800, backdrop: 'none', textShadowCss: '0 0 6px #ff2bd0, 0 0 22px #ff2bd0, 0 0 46px #ff2bd0' }),
  css({ id: 'neon-cyan', name: 'Neon Cyan', category: 'Neon & Glow', fill: '#22e0ff', colorCss: '#a5f3ff', shadowColor: '#00d5ff', shadowBlur: 22, animation: 'flicker', fontWeight: 800, textShadowCss: '0 0 6px #00d5ff, 0 0 22px #00d5ff, 0 0 46px #00d5ff' }),
  css({ id: 'neon-green', name: 'Neon Matrix', category: 'Neon & Glow', fill: '#39ff6a', colorCss: '#b0ffc4', shadowColor: '#00ff41', shadowBlur: 20, animation: 'flicker', fontWeight: 700, textShadowCss: '0 0 6px #00ff41, 0 0 20px #00ff41, 0 0 40px #00ff41' }),
  css({ id: 'neon-orange', name: 'Neon Sunset', category: 'Neon & Glow', fill: '#ffa02e', colorCss: '#ffd0a0', shadowColor: '#ff7300', shadowBlur: 22, animation: 'flicker', fontWeight: 800, textShadowCss: '0 0 6px #ff7300, 0 0 22px #ff7300, 0 0 44px #ff7300' }),
  css({ id: 'glow-soft-white', name: 'Glow White', category: 'Neon & Glow', fill: '#ffffff', colorCss: '#ffffff', shadowColor: '#ffffff', shadowBlur: 26, animation: 'fade', fontWeight: 700, textShadowCss: '0 0 18px rgba(255,255,255,0.9), 0 0 60px rgba(255,255,255,0.5)' }),
  css({ id: 'glow-gold', name: 'Golden Glow', category: 'Neon & Glow', fill: '#ffdf6b', colorCss: '#ffdf6b', shadowColor: '#ffb300', shadowBlur: 26, animation: 'fade', fontWeight: 800, textShadowCss: '0 0 8px #ffca28, 0 0 34px #ffb300, 0 0 80px rgba(255,179,0,0.6)' }),
  css({ id: 'neon-purple', name: 'Neon Ultraviolet', category: 'Neon & Glow', fill: '#b455ff', colorCss: '#ddb2ff', shadowColor: '#8a2be2', shadowBlur: 24, animation: 'flicker', fontWeight: 800, textShadowCss: '0 0 6px #a020f0, 0 0 24px #8a2be2, 0 0 52px #8a2be2' }),
  css({ id: 'laser-red', name: 'Laser Red', category: 'Neon & Glow', fill: '#ff2e2e', colorCss: '#ffb3b3', shadowColor: '#ff0000', shadowBlur: 22, animation: 'flicker', fontWeight: 800, uppercase: true, textShadowCss: '0 0 6px #ff0000, 0 0 24px #ff0000, 0 0 48px #ff0000' }),

  // ── Metal & Chrome (6) ─────────────────────────────────────────────────────
  css({ id: 'chrome', name: 'Chrome', category: 'Metal & Chrome', fill: '#dfe6ee', fillGradient: ['#ffffff', '#5a6673'], gradientCss: 'linear-gradient(180deg,#ffffff 0%,#c9d4e0 22%,#39424e 48%,#9fb0c2 52%,#eef3f9 78%,#7b8896 100%)', colorCss: '#dfe6ee', stroke: '#05080c', strokeWidth: 0.12, animation: 'none', fontWeight: 900, uppercase: true, textShadowCss: '0 1px 0 #ffffff, 0 -1px 0 #39424e, 0 3px 8px rgba(0,0,0,0.8)' }),
  css({ id: 'silver', name: 'Brushed Silver', category: 'Metal & Chrome', fill: '#c8ccd4', fillGradient: ['#f2f4f8', '#6e747e'], gradientCss: 'linear-gradient(180deg,#f2f4f8,#aab0ba 40%,#4e545e 55%,#aab0ba 70%,#f2f4f8)', colorCss: '#c8ccd4', stroke: '#14171c', strokeWidth: 0.1, animation: 'none', fontWeight: 800, textShadowCss: '0 1px 0 #fff, 0 2px 6px rgba(0,0,0,0.7)' }),
  css({ id: 'rose-gold', name: 'Rose Gold', category: 'Metal & Chrome', fill: '#f0b8a6', fillGradient: ['#ffe3d6', '#b0654f'], gradientCss: 'linear-gradient(180deg,#ffe3d6,#f0b8a6 35%,#7e4030 55%,#f0b8a6 80%,#ffe3d6)', colorCss: '#f0b8a6', stroke: '#30130a', strokeWidth: 0.1, animation: 'none', fontWeight: 800, textShadowCss: '0 2px 6px rgba(0,0,0,0.65), 0 0 18px rgba(240,184,166,0.4)' }),
  css({ id: 'bronze', name: 'Bronze Medal', category: 'Metal & Chrome', fill: '#d59a4e', fillGradient: ['#ffd98f', '#6e4218'], gradientCss: 'linear-gradient(180deg,#ffd98f,#d59a4e 40%,#4a2a0d 60%,#d59a4e)', colorCss: '#d59a4e', stroke: '#241102', strokeWidth: 0.11, animation: 'none', fontWeight: 900, textShadowCss: '0 2px 0 #6e4218, 0 5px 10px rgba(0,0,0,0.7)' }),
  css({ id: 'platinum', name: 'Platinum Ice', category: 'Metal & Chrome', fill: '#eef2f6', fillGradient: ['#ffffff', '#a9b8c9'], gradientCss: 'linear-gradient(160deg,#ffffff,#dfe7ee 35%,#93a7bb 55%,#e9edf2 75%,#b9c6d4)', colorCss: '#eef2f6', stroke: '#1c232c', strokeWidth: 0.1, animation: 'none', fontWeight: 800, textShadowCss: '0 0 14px rgba(255,255,255,0.45), 0 3px 8px rgba(0,0,0,0.75)' }),

  // ── Highlight (7) ──────────────────────────────────────────────────────────
  css({ id: 'highlight-yellow', name: 'Highlighter Yellow', category: 'Highlight', fill: '#141410', colorCss: '#141410', backdrop: 'pill', backdropColor: '#ffe234', backgroundCss: '#ffe234', animation: 'word-pop', fontWeight: 800 }),
  css({ id: 'highlight-green', name: 'Highlighter Green', category: 'Highlight', fill: '#0c1a10', colorCss: '#0c1a10', backdrop: 'pill', backdropColor: '#5dff8f', backgroundCss: '#5dff8f', animation: 'word-pop', fontWeight: 800 }),
  css({ id: 'highlight-pink', name: 'Highlighter Pink', category: 'Highlight', fill: '#1c0a14', colorCss: '#1c0a14', backdrop: 'pill', backdropColor: '#ff6fd8', backgroundCss: '#ff6fd8', animation: 'word-pop', fontWeight: 800 }),
  css({ id: 'marker-white', name: 'Marker White', category: 'Highlight', fill: '#111111', colorCss: '#111111', backdrop: 'box', backdropColor: '#ffffff', backgroundCss: '#ffffff', animation: 'pop', fontWeight: 800 }),
  css({ id: 'strike-red', name: 'Strike Focus', category: 'Highlight', fill: '#ffffff', colorCss: '#ffffff', stroke: 'rgba(0,0,0,0.7)', strokeWidth: 0.08, shadowColor: '#ff2e2e', shadowBlur: 10, animation: 'word-pop', fontWeight: 800, textShadowCss: '0 0 10px #ff2e2e' }),
  css({ id: 'karaoke-fill', name: 'Karaoke Fill', category: 'Highlight', fill: '#ffffff', colorCss: '#ffffff', stroke: 'rgba(0,0,0,0.8)', strokeWidth: 0.1, animation: 'word-pop', fontWeight: 900, hlMode: 'fill', hl: '#ffe234', unspokenDim: 0.85, textShadowCss: '0 2px 4px rgba(0,0,0,0.8)' }),
  css({ id: 'underline-sweep', name: 'Underline Sweep', category: 'Highlight', fill: '#ffffff', colorCss: '#ffffff', stroke: 'rgba(0,0,0,0.65)', strokeWidth: 0.08, animation: 'slide-up', fontWeight: 800, textShadowCss: '0 2px 5px rgba(0,0,0,0.7)' }),

  // ── Typing & Motion (6) ────────────────────────────────────────────────────
  css({ id: 'typing-terminal', name: 'Typing · Terminal', category: 'Typing & Motion', fill: '#3dff8f', colorCss: '#3dff8f', animation: 'typing', fontWeight: 500, backdrop: 'box', backdropColor: 'rgba(2,18,6,0.78)', backgroundCss: 'rgba(2,18,6,0.78)', textShadowCss: '0 0 10px rgba(61,255,143,0.6)' }),
  css({ id: 'typing-typewriter', name: 'Typing · Typewriter', category: 'Typing & Motion', fill: '#f5ecd7', colorCss: '#f5ecd7', animation: 'typing', fontWeight: 600, backdrop: 'box', backdropColor: 'rgba(43,30,18,0.82)', backgroundCss: 'rgba(43,30,18,0.82)' }),
  css({ id: 'typing-notes', name: 'Typing · Notepad', category: 'Typing & Motion', fill: '#2b2b34', colorCss: '#2b2b34', animation: 'typing', fontWeight: 600, backdrop: 'box', backdropColor: '#fdf6d0', backgroundCss: '#fdf6d0' }),
  css({ id: 'bounce-in', name: 'Bounce In', category: 'Typing & Motion', fill: '#ffd23f', colorCss: '#ffd23f', stroke: '#141414', strokeWidth: 0.11, animation: 'bounce', fontWeight: 900, textShadowCss: '0 3px 0 #141414, 0 6px 12px rgba(0,0,0,0.6)' }),
  css({ id: 'slide-clean', name: 'Slide Clean', category: 'Typing & Motion', fill: '#ffffff', colorCss: '#ffffff', stroke: 'rgba(0,0,0,0.7)', strokeWidth: 0.08, animation: 'slide-up', fontWeight: 700, textShadowCss: '0 2px 6px rgba(0,0,0,0.7)' }),

  // ── Sinhala Special (8) ────────────────────────────────────────────────────
  css({ id: 'sinhala-abhaya-gold', name: 'Abhaya Gold (FM-Abhaya)', category: 'Sinhala Special', fill: '#ffd700', fillGradient: ['#fff6a0', '#d4a017'], gradientCss: 'linear-gradient(180deg,#fff6a0,#ffd700 45%,#8f6b00)', colorCss: '#ffd700', stroke: '#241600', strokeWidth: 0.13, animation: 'pop', fontWeight: 700, textShadowCss: '0 2px 0 #8f6b00, 0 5px 12px rgba(0,0,0,0.7)' }),
  css({ id: 'sinhala-abhaya-maroon', name: 'Abhaya Maroon', category: 'Sinhala Special', fill: '#f3d9a4', colorCss: '#f3d9a4', stroke: '#3a0a0a', strokeWidth: 0.12, animation: 'none', fontWeight: 700, backdrop: 'box', backdropColor: 'rgba(64,12,14,0.82)', backgroundCss: 'rgba(64,12,14,0.82)' }),
  css({ id: 'sinhala-lotus', name: 'Nelum Pink', category: 'Sinhala Special', fill: '#ff9ecf', fillGradient: ['#ffd3e8', '#e8549d'], gradientCss: 'linear-gradient(180deg,#ffd3e8,#ff9ecf 45%,#a1205e)', colorCss: '#ff9ecf', stroke: '#33001c', strokeWidth: 0.12, animation: 'word-pop', fontWeight: 700, textShadowCss: '0 2px 0 #a1205e, 0 5px 10px rgba(0,0,0,0.6)' }),
  css({ id: 'sinhala-monsoon', name: 'Monsoon Teal', category: 'Sinhala Special', fill: '#5fe3d0', colorCss: '#5fe3d0', stroke: '#02231f', strokeWidth: 0.11, animation: 'none', fontWeight: 700, textShadowCss: '0 0 16px rgba(95,227,208,0.45), 0 2px 5px rgba(0,0,0,0.6)' }),
  css({ id: 'sinhala-saffron', name: 'Saffron Vihara', category: 'Sinhala Special', fill: '#ff9f1c', fillGradient: ['#ffd28a', '#c25e00'], gradientCss: 'linear-gradient(180deg,#ffd28a,#ff9f1c 45%,#6e3300)', colorCss: '#ff9f1c', stroke: '#2e1500', strokeWidth: 0.12, animation: 'pop', fontWeight: 800, textShadowCss: '0 2px 0 #c25e00, 0 5px 10px rgba(0,0,0,0.65)' }),
  css({ id: 'sinhala-coconut', name: 'Coconut Grove', category: 'Sinhala Special', fill: '#e8f0e4', colorCss: '#e8f0e4', stroke: '#0b2e12', strokeWidth: 0.12, animation: 'none', fontWeight: 700, backdrop: 'pill', backdropColor: 'rgba(8,42,16,0.8)', backgroundCss: 'rgba(8,42,16,0.8)' }),
  css({ id: 'sinhala-ocean', name: 'Indian Ocean', category: 'Sinhala Special', fill: '#7cc4ff', fillGradient: ['#cdeaff', '#005fa8'], gradientCss: 'linear-gradient(180deg,#cdeaff,#4aa3ff 45%,#003256)', colorCss: '#7cc4ff', stroke: '#021a2e', strokeWidth: 0.12, animation: 'none', fontWeight: 800, textShadowCss: '0 2px 0 #005fa8, 0 5px 12px rgba(0,0,0,0.65)' }),

  // ── Bilingual (6) ──────────────────────────────────────────────────────────
  css({ id: 'bilingual-si-over-en', name: 'Sinhala over English', category: 'Bilingual', fill: '#ffffff', colorCss: '#ffffff', stroke: 'rgba(0,0,0,0.75)', strokeWidth: 0.09, animation: 'none', fontWeight: 800, secondaryHint: true, textShadowCss: '0 2px 6px rgba(0,0,0,0.75)' }),
  css({ id: 'bilingual-en-over-si', name: 'English over Sinhala', category: 'Bilingual', fill: '#ffe234', colorCss: '#ffe234', stroke: 'rgba(0,0,0,0.8)', strokeWidth: 0.09, animation: 'none', fontWeight: 700, secondaryHint: true, textShadowCss: '0 2px 6px rgba(0,0,0,0.75)' }),
  css({ id: 'bilingual-pill-duo', name: 'Duo Pill', category: 'Bilingual', fill: '#ffffff', colorCss: '#ffffff', animation: 'pop', fontWeight: 700, backdrop: 'pill', backdropColor: 'rgba(12,12,16,0.8)', backgroundCss: 'rgba(12,12,16,0.8)', secondaryHint: true }),
  css({ id: 'bilingual-split', name: 'Split Ink', category: 'Bilingual', fill: '#f2f2f2', colorCss: '#f2f2f2', stroke: 'rgba(0,0,0,0.7)', strokeWidth: 0.08, animation: 'slide-up', fontWeight: 700, secondaryHint: true, textShadowCss: '0 2px 6px rgba(0,0,0,0.7)' }),
  css({ id: 'bilingual-news', name: 'Island News', category: 'Bilingual', fill: '#ffffff', colorCss: '#ffffff', animation: 'slide-up', fontWeight: 600, backdrop: 'fullbar', backdropColor: 'rgba(5,5,8,0.85)', backgroundCss: 'rgba(5,5,8,0.85)', secondaryHint: true }),
  css({ id: 'bilingual-minimal', name: 'Duo Minimal', category: 'Bilingual', fill: '#e8e9ee', colorCss: '#e8e9ee', animation: 'fade', fontWeight: 500, secondaryHint: true, textShadowCss: '0 1px 4px rgba(0,0,0,0.7)' }),
  css({ id: 'goldsun-glow', name: 'Goldsun Glow', category: 'Studio Signature', fill: '#ffffff', colorCss: '#ffffff', stroke: '#0b0b10', strokeWidth: 0.12, shadowColor: '#7a3cff', shadowBlur: 18, animation: 'word-pop', fontWeight: 800, hlMode: 'active', hl: '#ffa53d', textShadowCss: '0 0 18px #7a3cff, 0 2px 4px rgba(0,0,0,0.8)' }),
  css({ id: 'blockcap-bold', name: 'Blockcap Bold', category: 'Studio Signature', fill: '#ffe94d', colorCss: '#ffe94d', stroke: '#000000', strokeWidth: 0.17, animation: 'word-pop', fontWeight: 900, uppercase: true, hlMode: 'off', textShadowCss: '0 4px 0 #000, 0 8px 16px rgba(0,0,0,0.6)' }),
  css({ id: 'jade-plate', name: 'Jade Plate', category: 'Studio Signature', fill: '#ffffff', colorCss: '#ffffff', animation: 'word-pop', fontWeight: 700, backdrop: 'pill', backdropColor: '#1fa86a', backgroundCss: '#1fa86a', hlMode: 'active', hl: '#ffffff' }),
  css({ id: 'emberline', name: 'Emberline', category: 'Studio Signature', fill: '#ffffff', colorCss: '#ffffff', animation: 'fade', fontWeight: 800, shadowColor: '#ff4d2e', shadowBlur: 24, hlMode: 'off', textShadowCss: '0 0 26px #ff4d2e, 0 0 58px rgba(255,77,46,0.5)' }),
  css({ id: 'brasslight-3d', name: 'Brasslight 3D', category: 'Studio Signature', fill: '#f0b84d', fillGradient: ['#fff7cf', '#d09a2c'], gradientCss: 'linear-gradient(180deg,#fff7cf,#ffd873 42%,#b8860b 66%,#ffe9a8)', colorCss: '#f0b84d', stroke: '#2e1c04', strokeWidth: 0.14, animation: 'word-pop', fontWeight: 900, italic: true, hlMode: 'off', textShadowCss: '0 2px 0 #b8860b, 0 5px 0 #6b4408, 0 9px 16px rgba(0,0,0,0.72)' }),
  css({ id: 'rose-keyword', name: 'Rose Keyword', category: 'Studio Signature', fill: '#ffffff', colorCss: '#ffffff', animation: 'bounce', fontWeight: 500, hlMode: 'keywords', hl: '#ff4585', textShadowCss: '0 3px 8px rgba(0,0,0,0.75)' }),
  css({ id: 'coinpop', name: 'Coinpop', category: 'Studio Signature', fill: '#ffffff', colorCss: '#ffffff', animation: 'word-pop', fontWeight: 800, hlMode: 'keywords', hl: '#ffc94a', shadowColor: '#e0a300', shadowBlur: 12, textShadowCss: '0 0 14px rgba(224,163,0,0.5), 0 2px 5px rgba(0,0,0,0.8)' }),
  css({ id: 'fieldnote-green', name: 'Fieldnote Green', category: 'Studio Signature', fill: '#ffffff', colorCss: '#ffffff', animation: 'slide-up', fontWeight: 700, hlMode: 'keywords', hl: '#5bcf7a', textShadowCss: '0 2px 6px rgba(0,0,0,0.8)' }),
  css({ id: 'word-ladder', name: 'Word Ladder', category: 'Studio Signature', fill: '#ffffff', colorCss: '#ffffff', stroke: 'rgba(0,0,0,0.8)', strokeWidth: 0.13, animation: 'word-pop', fontWeight: 800, hlMode: 'active', hl: '#ffffff', unspokenDim: 0.2, textShadowCss: '0 2px 6px rgba(0,0,0,0.85)' }),
  css({ id: 'brick-plate', name: 'Brick Plate', category: 'Studio Signature', fill: '#ffffff', colorCss: '#ffffff', animation: 'word-pop', fontWeight: 800, backdrop: 'pill', backdropColor: '#d9333f', backgroundCss: '#d9333f', hlMode: 'off' }),
  css({ id: 'ink-pill', name: 'Ink Pill', category: 'Studio Signature', fill: '#ffffff', colorCss: '#ffffff', animation: 'word-pop', fontWeight: 800, backdrop: 'pill', backdropColor: '#4a3dd4', backgroundCss: '#4a3dd4', hlMode: 'off' }),
  css({ id: 'heavy-drop', name: 'Heavy Drop', category: 'Studio Signature', fill: '#ffffff', colorCss: '#ffffff', animation: 'slam', fontWeight: 900, uppercase: true, hlMode: 'keywords', hl: '#ff2f2f', shadowColor: '#000000', shadowBlur: 8, textShadowCss: '0 4px 0 rgba(0,0,0,0.9), 0 8px 18px rgba(0,0,0,0.7)' }),
  css({ id: 'molten-gold-3d', name: 'Molten Gold 3D', category: 'Studio Signature', fill: '#e9a63c', fillGradient: ['#fff6c2', '#c68a1e'], gradientCss: 'linear-gradient(180deg,#fff6c2,#ffd964 40%,#c68a1e 65%,#ffedad)', colorCss: '#e9a63c', stroke: '#3b2406', strokeWidth: 0.13, animation: 'word-pop', fontWeight: 800, hlMode: 'keywords', hl: '#ffffff', shadowColor: 'rgba(0,0,0,0.85)', shadowBlur: 8, textShadowCss: '0 2px 0 #c68a1e, 0 5px 0 #6e4a08, 0 9px 16px rgba(0,0,0,0.75)' }),
  css({ id: 'arctic-glow', name: 'Arctic Glow', category: 'Studio Signature', fill: '#eafcff', fillGradient: ['#eafcff', '#4d8bff'], gradientCss: 'linear-gradient(180deg,#eafcff,#9ad9ff 45%,#4d8bff)', colorCss: '#eafcff', animation: 'fade', fontWeight: 800, shadowColor: '#22e6ff', shadowBlur: 26, hlMode: 'active', hl: '#ffffff', textShadowCss: '0 0 8px #22e6ff, 0 0 30px #22e6ff, 0 0 60px rgba(34,230,255,0.5)' }),
];

export const ALL_CAPTION_STYLES: CaptionStyle[] = [...CAPTION_STYLES, ...EXTENDED_STYLES, ...IMPACT_STYLES];

export const CAPTION_STYLE_MAP: Record<string, CaptionStyle> = Object.fromEntries(
  ALL_CAPTION_STYLES.map((s) => [s.id, s]),
);

export const STYLE_CATEGORIES: StyleCategory[] = [
  'Essential',
  '3D & Depth',
  'Neon & Glow',
  'Metal & Chrome',
  'Highlight',
  'Typing & Motion',
  'Sinhala Special',
  'Bilingual',
  'Studio Signature',
  'Cinematic',
  'Lyrics',
  'Broadcast',
  'Casual',
  'Corporate',
  'Social',
  'Anime',
  'Minimal',
  'Typography',
  'Impact & Motion',
];

if (CAPTION_STYLES.length < 67) {
  // Keep the promised count honest; fail loudly in dev rather than silently shipping fewer.
  console.warn(`[caption-styles] expected at least 67 styles, registry holds ${CAPTION_STYLES.length}`);
}

export const STYLE_COUNT = ALL_CAPTION_STYLES.length;
