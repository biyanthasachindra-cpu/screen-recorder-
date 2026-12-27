// Extended caption style catalogue — original designs for this studio.
//
// These are *designed here*: each entry is a visual recipe (type colour, stroke,
// shadow, backdrop, motion, highlight behaviour) authored for FrameCast. No
// third-party style set, name, parameter block or asset is reproduced, and no
// third-party plugin code is used. Anything resembling a common short-form
// caption look (big yellow serif, glow, karaoke fill) is a generic technique,
// not a protected design.

import type { CaptionStyle } from './styles';

const s = (v: CaptionStyle): CaptionStyle => v;

export const EXTENDED_STYLES: CaptionStyle[] = [
  // ── Impact & Motion — built in ./impactStyles.ts ─────────────────────────────

  // ── Cinematic (6) ───────────────────────────────────────────────────────────
  s({ id: 'cine-letterbox', name: 'Letterbox', category: 'Cinematic', fill: '#f7f7f5', colorCss: '#f7f7f5', animation: 'fade', fontWeight: 500, letterSpacing: 1.5, backdrop: 'fullbar', backdropColor: 'rgba(0,0,0,0.9)', backgroundCss: 'rgba(0,0,0,0.9)', textShadowCss: '0 1px 3px rgba(0,0,0,0.9)' }),
  s({ id: 'cine-grain-gold', name: 'Grain Gold', category: 'Cinematic', fill: '#e8cf9a', colorCss: '#e8cf9a', animation: 'fade', fontWeight: 400, letterSpacing: 2, textShadowCss: '0 2px 10px rgba(0,0,0,0.85), 0 0 24px rgba(232,207,154,0.25)' }),
  s({ id: 'cine-title-card', name: 'Title Card', category: 'Cinematic', fill: '#ffffff', colorCss: '#ffffff', animation: 'fade', fontWeight: 300, uppercase: true, letterSpacing: 6, backdrop: 'bar', backdropColor: 'rgba(0,0,0,0.55)', backgroundCss: 'rgba(0,0,0,0.55)' }),
  s({ id: 'cine-subtitle-pro', name: 'Subtitle Pro', category: 'Cinematic', fill: '#f2f2f2', colorCss: '#f2f2f2', stroke: 'rgba(0,0,0,0.85)', strokeWidth: 0.07, animation: 'none', fontWeight: 600, backdrop: 'box', backdropColor: 'rgba(0,0,0,0.72)', backgroundCss: 'rgba(0,0,0,0.72)' }),
  s({ id: 'cine-noir', name: 'Noir', category: 'Cinematic', fill: '#d9d9d9', colorCss: '#d9d9d9', animation: 'fade', fontWeight: 700, uppercase: true, letterSpacing: 3, shadowColor: '#000000', shadowBlur: 14, textShadowCss: '0 0 20px rgba(0,0,0,0.95), 0 2px 4px #000' }),
  s({ id: 'cine-credits', name: 'Credits', category: 'Cinematic', fill: '#c9c9c9', colorCss: '#c9c9c9', animation: 'slide-up', fontWeight: 400, letterSpacing: 1, textShadowCss: '0 1px 4px rgba(0,0,0,0.8)' }),

  // ── Lyrics (10) ─────────────────────────────────────────────────────────────
  s({ id: 'lyr-line-fade', name: 'Line Fade', category: 'Lyrics', fill: '#ffffff', colorCss: '#ffffff', animation: 'fade', fontWeight: 700, hlMode: 'active', hl: '#ffffff', unspokenDim: 0.35, textShadowCss: '0 2px 8px rgba(0,0,0,0.8)' }),
  s({ id: 'lyr-karaoke-fill', name: 'Karaoke Fill', category: 'Lyrics', fill: '#ffe14d', colorCss: '#ffe14d', animation: 'none', fontWeight: 800, hlMode: 'fill', hl: '#ffffff', unspokenDim: 0.4, stroke: '#000000', strokeWidth: 0.1, textShadowCss: '0 2px 6px rgba(0,0,0,0.85)' }),
  s({ id: 'lyr-word-rise', name: 'Word Rise', category: 'Lyrics', fill: '#ffffff', colorCss: '#ffffff', animation: 'slide-up', fontWeight: 700, hlMode: 'active', hl: '#8ef0ff', textShadowCss: '0 0 16px rgba(142,240,255,0.5), 0 2px 6px rgba(0,0,0,0.8)' }),
  s({ id: 'lyr-sing-along', name: 'Sing Along', category: 'Lyrics', fill: '#f0f0f0', colorCss: '#f0f0f0', animation: 'none', fontWeight: 800, hlMode: 'fill', hl: '#ffd000', unspokenDim: 0.28, backdrop: 'pill', backdropColor: 'rgba(8,8,12,0.62)', backgroundCss: 'rgba(8,8,12,0.62)' }),
  s({ id: 'lyr-soft-glow', name: 'Soft Glow', category: 'Lyrics', fill: '#ffffff', colorCss: '#ffffff', animation: 'fade', fontWeight: 500, shadowColor: '#7fb2ff', shadowBlur: 22, textShadowCss: '0 0 22px rgba(127,178,255,0.75), 0 2px 6px rgba(0,0,0,0.7)' }),
  s({ id: 'lyr-bounce-beat', name: 'Bounce Beat', category: 'Lyrics', fill: '#ffffff', colorCss: '#ffffff', animation: 'bounce', fontWeight: 900, hlMode: 'active', hl: '#ff5fa8', textShadowCss: '0 3px 10px rgba(0,0,0,0.8)' }),
  s({ id: 'lyr-handwritten', name: 'Handwritten', category: 'Lyrics', fill: '#f2e9d8', colorCss: '#f2e9d8', animation: 'typing', fontWeight: 400, italic: true, textShadowCss: '0 2px 6px rgba(0,0,0,0.7)' }),
  s({ id: 'lyr-neon-tube', name: 'Neon Tube', category: 'Lyrics', fill: '#ffd6f5', colorCss: '#ffd6f5', animation: 'flicker', fontWeight: 800, shadowColor: '#ff2bd6', shadowBlur: 26, textShadowCss: '0 0 8px #ff2bd6, 0 0 32px #ff2bd6, 0 0 64px rgba(255,43,214,0.45)' }),
  s({ id: 'lyr-duet', name: 'Duet', category: 'Lyrics', fill: '#ffffff', colorCss: '#ffffff', animation: 'none', fontWeight: 700, hlMode: 'active', hl: '#a6ff7a', backdrop: 'box', backdropColor: 'rgba(6,10,6,0.7)', backgroundCss: 'rgba(6,10,6,0.7)' }),
  s({ id: 'lyr-marquee', name: 'Marquee', category: 'Lyrics', fill: '#fff3b0', colorCss: '#fff3b0', animation: 'none', fontWeight: 900, uppercase: true, letterSpacing: 4, stroke: '#3a2a00', strokeWidth: 0.12, textShadowCss: '0 4px 0 #6b5200, 0 8px 18px rgba(0,0,0,0.7)' }),

  // ── Broadcast (6) ───────────────────────────────────────────────────────────
  s({ id: 'bc-lower-third-bar', name: 'Lower Third Bar', category: 'Broadcast', fill: '#ffffff', colorCss: '#ffffff', animation: 'slide-up', fontWeight: 700, backdrop: 'fullbar', backdropColor: 'rgba(12,24,52,0.92)', backgroundCss: 'rgba(12,24,52,0.92)' }),
  s({ id: 'bc-breaking', name: 'Breaking', category: 'Broadcast', fill: '#ffffff', colorCss: '#ffffff', animation: 'none', fontWeight: 800, uppercase: true, backdrop: 'fullbar', backdropColor: '#c81f2b', backgroundCss: '#c81f2b', letterSpacing: 1 }),
  s({ id: 'bc-lower-third-gold', name: 'Gold Lower Third', category: 'Broadcast', fill: '#ffffff', colorCss: '#ffffff', animation: 'slide-up', fontWeight: 700, backdrop: 'fullbar', backdropColor: 'linear-gradient(90deg,#c9a227,#c9a227 6px,rgba(8,10,16,0.9) 6px)', backgroundCss: 'linear-gradient(90deg,#c9a227,#c9a227 6px,rgba(8,10,16,0.9) 6px)' }),
  s({ id: 'bc-news-ticker', name: 'News Ticker', category: 'Broadcast', fill: '#0b0b0f', colorCss: '#ffef5a', animation: 'none', fontWeight: 800, backdrop: 'fullbar', backdropColor: 'rgba(255,239,90,0.95)', backgroundCss: 'rgba(255,239,90,0.95)' }),
  s({ id: 'bc-score-bug', name: 'Score Bug', category: 'Broadcast', fill: '#ffffff', colorCss: '#ffffff', animation: 'pop', fontWeight: 800, backdrop: 'pill', backdropColor: 'rgba(10,14,24,0.86)', backgroundCss: 'rgba(10,14,24,0.86)' }),
  s({ id: 'bc-interview', name: 'Interview', category: 'Broadcast', fill: '#ebebeb', colorCss: '#ebebeb', animation: 'fade', fontWeight: 500, italic: true, backdrop: 'bar', backdropColor: 'rgba(0,0,0,0.6)', backgroundCss: 'rgba(0,0,0,0.6)' }),

  // ── Casual (8) ──────────────────────────────────────────────────────────────
  s({ id: 'cas-vlog', name: 'Vlog', category: 'Casual', fill: '#ffffff', colorCss: '#ffffff', animation: 'pop', fontWeight: 800, backdrop: 'pill', backdropColor: 'rgba(255,255,255,0.16)', backgroundCss: 'rgba(255,255,255,0.16)', stroke: 'rgba(0,0,0,0.5)', strokeWidth: 0.07 }),
  s({ id: 'cas-meme-top', name: 'Meme Top', category: 'Casual', fill: '#ffffff', colorCss: '#ffffff', animation: 'none', fontWeight: 900, uppercase: true, stroke: '#000000', strokeWidth: 0.16, textShadowCss: '0 3px 0 #000, 0 6px 12px rgba(0,0,0,0.7)' }),
  s({ id: 'cas-sticker', name: 'Sticker', category: 'Casual', fill: '#1a1a1a', colorCss: '#1a1a1a', animation: 'pop', fontWeight: 900, backdrop: 'pill', backdropColor: '#ffe14d', backgroundCss: '#ffe14d', stroke: '#000000', strokeWidth: 0.05 }),
  s({ id: 'cas-caption-chip', name: 'Caption Chip', category: 'Casual', fill: '#ffffff', colorCss: '#ffffff', animation: 'pop', fontWeight: 700, backdrop: 'pill', backdropColor: '#2b2f3a', backgroundCss: '#2b2f3a' }),
  s({ id: 'cas-bubble-pop', name: 'Bubble Pop', category: 'Casual', fill: '#ffffff', colorCss: '#ffffff', animation: 'bounce', fontWeight: 800, backdrop: 'pill', backdropColor: '#ff8fc7', backgroundCss: '#ff8fc7', stroke: '#3a0a22', strokeWidth: 0.06 }),
  s({ id: 'cas-playful', name: 'Playful', category: 'Casual', fill: '#ffffff', colorCss: '#ffffff', animation: 'bounce', fontWeight: 800, hlMode: 'keywords', hl: '#63e6ff', textShadowCss: '0 3px 0 rgba(0,0,0,0.9), 0 6px 12px rgba(0,0,0,0.6)' }),
  s({ id: 'cas-day-in-life', name: 'Day In Life', category: 'Casual', fill: '#f4f4f4', colorCss: '#f4f4f4', animation: 'slide-up', fontWeight: 600, backdrop: 'box', backdropColor: 'rgba(255,255,255,0.14)', backgroundCss: 'rgba(255,255,255,0.14)' }),
  s({ id: 'cas-doodle', name: 'Doodle', category: 'Casual', fill: '#fff9e6', colorCss: '#fff9e6', animation: 'slide-up', fontWeight: 500, italic: true, textShadowCss: '0 2px 6px rgba(0,0,0,0.75)' }),

  // ── Corporate (6) ───────────────────────────────────────────────────────────
  s({ id: 'corp-clean-bar', name: 'Clean Bar', category: 'Corporate', fill: '#ffffff', colorCss: '#ffffff', animation: 'fade', fontWeight: 600, backdrop: 'bar', backdropColor: 'rgba(15,23,42,0.9)', backgroundCss: 'rgba(15,23,42,0.9)' }),
  s({ id: 'corp-brand-kit', name: 'Brand Kit', category: 'Corporate', fill: '#ffffff', colorCss: '#ffffff', animation: 'none', fontWeight: 700, backdrop: 'fullbar', backdropColor: 'rgba(245,197,24,0.95)', backgroundCss: 'rgba(245,197,24,0.95)' }),
  s({ id: 'corp-slide', name: 'Slide Deck', category: 'Corporate', fill: '#e8eaf0', colorCss: '#e8eaf0', animation: 'slide-up', fontWeight: 500, letterSpacing: 0.5, textShadowCss: '0 1px 4px rgba(0,0,0,0.7)' }),
  s({ id: 'corp-keynote', name: 'Keynote', category: 'Corporate', fill: '#ffffff', colorCss: '#ffffff', animation: 'fade', fontWeight: 300, letterSpacing: 2.5, uppercase: true, textShadowCss: '0 2px 8px rgba(0,0,0,0.8)' }),
  s({ id: 'corp-tutorial', name: 'Tutorial', category: 'Corporate', fill: '#dce7ff', colorCss: '#dce7ff', animation: 'none', fontWeight: 600, backdrop: 'box', backdropColor: 'rgba(10,16,32,0.82)', backgroundCss: 'rgba(10,16,32,0.82)' }),
  s({ id: 'corp-webinar', name: 'Webinar', category: 'Corporate', fill: '#f0f4ff', colorCss: '#f0f4ff', animation: 'fade', fontWeight: 600, backdrop: 'pill', backdropColor: 'rgba(30,64,175,0.85)', backgroundCss: 'rgba(30,64,175,0.85)' }),

  // ── Social (8) ──────────────────────────────────────────────────────────────
  s({ id: 'soc-shorts-pop', name: 'Shorts Pop', category: 'Social', fill: '#ffffff', colorCss: '#ffffff', animation: 'word-pop', fontWeight: 900, hlMode: 'active', hl: '#ff2d55', stroke: '#000000', strokeWidth: 0.11, textShadowCss: '0 3px 0 #000, 0 6px 14px rgba(0,0,0,0.7)' }),
  s({ id: 'soc-reels-hook', name: 'Reels Hook', category: 'Social', fill: '#ffffff', colorCss: '#ffffff', animation: 'slam', fontWeight: 900, uppercase: true, hlMode: 'keywords', hl: '#ffe14d', stroke: '#000000', strokeWidth: 0.13 }),
  s({ id: 'soc-tiktok-box', name: 'TikTok Box', category: 'Social', fill: '#ffffff', colorCss: '#ffffff', animation: 'none', fontWeight: 800, backdrop: 'pill', backdropColor: 'rgba(0,0,0,0.62)', backgroundCss: 'rgba(0,0,0,0.62)', hlMode: 'active', hl: '#25f4ee' }),
  s({ id: 'soc-story', name: 'Story', category: 'Social', fill: '#ffffff', colorCss: '#ffffff', animation: 'fade', fontWeight: 700, letterSpacing: 1, textShadowCss: '0 2px 10px rgba(0,0,0,0.85)' }),
  s({ id: 'soc-hashtag', name: 'Hashtag', category: 'Social', fill: '#7ae0ff', colorCss: '#7ae0ff', animation: 'pop', fontWeight: 700, shadowColor: '#0d8bd0', shadowBlur: 14, textShadowCss: '0 0 14px rgba(13,139,208,0.7), 0 2px 4px rgba(0,0,0,0.6)' }),
  s({ id: 'soc-engage', name: 'Engage', category: 'Social', fill: '#ffffff', colorCss: '#ffffff', animation: 'word-pop', fontWeight: 900, hlMode: 'keywords', hl: '#ffd000', backdrop: 'box', backdropColor: 'rgba(8,8,12,0.66)', backgroundCss: 'rgba(8,8,12,0.66)' }),
  s({ id: 'soc-duet-split', name: 'Split Vox', category: 'Social', fill: '#ffffff', colorCss: '#ffffff', animation: 'none', fontWeight: 700, hlMode: 'active', hl: '#9be15d', backdrop: 'pill', backdropColor: 'rgba(12,18,12,0.72)', backgroundCss: 'rgba(12,18,12,0.72)' }),
  s({ id: 'soc-cta', name: 'Call To Action', category: 'Social', fill: '#141414', colorCss: '#141414', animation: 'pop', fontWeight: 900, uppercase: true, backdrop: 'pill', backdropColor: '#ffd000', backgroundCss: '#ffd000' }),

  // ── Anime (4) ───────────────────────────────────────────────────────────────
  s({ id: 'anm-manga-burst', name: 'Manga Burst', category: 'Anime', fill: '#ffffff', colorCss: '#ffffff', animation: 'slam', fontWeight: 900, uppercase: true, stroke: '#000000', strokeWidth: 0.18, textShadowCss: '0 5px 0 #000, 0 9px 18px rgba(0,0,0,0.6)' }),
  s({ id: 'anm-speech', name: 'Speech Beat', category: 'Anime', fill: '#1b1b1b', colorCss: '#1b1b1b', animation: 'pop', fontWeight: 800, backdrop: 'pill', backdropColor: '#ffffff', backgroundCss: '#ffffff', stroke: '#000000', strokeWidth: 0.07 }),
  s({ id: 'anm-chibi', name: 'Chibi', category: 'Anime', fill: '#ffffff', colorCss: '#ffffff', animation: 'bounce', fontWeight: 800, backdrop: 'pill', backdropColor: '#ffb3d9', backgroundCss: '#ffb3d9', stroke: '#5c1233', strokeWidth: 0.05 }),
  s({ id: 'anm-aura', name: 'Aura', category: 'Anime', fill: '#f3e9ff', colorCss: '#f3e9ff', animation: 'flicker', fontWeight: 800, shadowColor: '#a855f7', shadowBlur: 28, textShadowCss: '0 0 10px #a855f7, 0 0 34px #a855f7, 0 0 66px rgba(168,85,247,0.45)' }),

  // ── Typography — one set per registered font face (see lib/captions/fonts.ts) ──
  s({ id: 'type-anton-impact', name: 'Anton Impact', category: 'Typography', fontId: 'anton', fill: '#ffffff', colorCss: '#ffffff', animation: 'word-pop', fontWeight: 400, uppercase: true, stroke: '#000000', strokeWidth: 0.14, hlMode: 'active', hl: '#ffd400', textShadowCss: '0 4px 0 #000, 0 8px 18px rgba(0,0,0,0.7)' }),
  s({ id: 'type-anton-outline', name: 'Anton Outline', category: 'Typography', fontId: 'anton', fill: 'transparent', colorCss: 'transparent', animation: 'none', fontWeight: 400, uppercase: true, stroke: '#ffffff', strokeWidth: 0.06, letterSpacing: 1, textShadowCss: 'none', gradientCss: undefined }),
  s({ id: 'type-bebas-caps', name: 'Bebas Caps', category: 'Typography', fontId: 'bebas-neue', fill: '#ffffff', colorCss: '#ffffff', animation: 'fade', fontWeight: 400, uppercase: true, letterSpacing: 3, textShadowCss: '0 2px 8px rgba(0,0,0,0.8)' }),
  s({ id: 'type-bebas-underline', name: 'Bebas Underline', category: 'Typography', fontId: 'bebas-neue', fill: '#ffffff', colorCss: '#ffffff', animation: 'none', fontWeight: 400, uppercase: true, letterSpacing: 2, backdrop: 'bar', backdropColor: 'rgba(0,0,0,0.7)', backgroundCss: 'rgba(0,0,0,0.7)' }),
  s({ id: 'type-archivo-block', name: 'Archivo Block', category: 'Typography', fontId: 'archivo-black', fill: '#ffffff', colorCss: '#ffffff', animation: 'pop', fontWeight: 400, uppercase: true, stroke: '#0a0a0a', strokeWidth: 0.1, textShadowCss: '0 3px 0 #0a0a0a, 0 7px 16px rgba(0,0,0,0.65)' }),
  s({ id: 'type-archivo-tag', name: 'Archivo Tag', category: 'Typography', fontId: 'archivo-black', fill: '#0b0b0f', colorCss: '#0b0b0f', animation: 'pop', fontWeight: 400, backdrop: 'pill', backdropColor: '#ffe14d', backgroundCss: '#ffe14d' }),
  s({ id: 'type-oswald-news', name: 'Oswald News', category: 'Typography', fontId: 'oswald', fill: '#ffffff', colorCss: '#ffffff', animation: 'slide-up', fontWeight: 500, uppercase: true, letterSpacing: 1, backdrop: 'fullbar', backdropColor: 'rgba(10,16,30,0.9)', backgroundCss: 'rgba(10,16,30,0.9)' }),
  s({ id: 'type-oswald-light', name: 'Oswald Light', category: 'Typography', fontId: 'oswald', fill: '#eceae4', colorCss: '#eceae4', animation: 'fade', fontWeight: 300, letterSpacing: 1.5, textShadowCss: '0 1px 6px rgba(0,0,0,0.75)' }),
  s({ id: 'type-montserrat-clean', name: 'Montserrat Clean', category: 'Typography', fontId: 'montserrat', fill: '#ffffff', colorCss: '#ffffff', animation: 'none', fontWeight: 700, textShadowCss: '0 2px 6px rgba(0,0,0,0.75)' }),
  s({ id: 'type-montserrat-black', name: 'Montserrat Black', category: 'Typography', fontId: 'montserrat', fill: '#ffffff', colorCss: '#ffffff', animation: 'word-pop', fontWeight: 900, uppercase: true, hlMode: 'keywords', hl: '#63e6ff', textShadowCss: '0 3px 0 rgba(0,0,0,0.9), 0 7px 14px rgba(0,0,0,0.6)' }),
  s({ id: 'type-inter-minimal', name: 'Inter Minimal', category: 'Typography', fontId: 'inter', fill: '#f2f2f2', colorCss: '#f2f2f2', animation: 'fade', fontWeight: 400, textShadowCss: '0 1px 4px rgba(0,0,0,0.8)' }),
  s({ id: 'type-inter-medium', name: 'Inter Medium', category: 'Typography', fontId: 'inter', fill: '#ffffff', colorCss: '#ffffff', animation: 'none', fontWeight: 600, backdrop: 'box', backdropColor: 'rgba(8,10,16,0.72)', backgroundCss: 'rgba(8,10,16,0.72)' }),
  s({ id: 'type-poppins-round', name: 'Poppins Round', category: 'Typography', fontId: 'poppins', fill: '#ffffff', colorCss: '#ffffff', animation: 'bounce', fontWeight: 700, backdrop: 'pill', backdropColor: 'rgba(255,255,255,0.18)', backgroundCss: 'rgba(255,255,255,0.18)' }),
  s({ id: 'type-poppins-bold', name: 'Poppins Bold', category: 'Typography', fontId: 'poppins', fill: '#ffffff', colorCss: '#ffffff', animation: 'pop', fontWeight: 800, hlMode: 'active', hl: '#ff8fc7', textShadowCss: '0 3px 10px rgba(0,0,0,0.7)' }),
  s({ id: 'type-playfair-editorial', name: 'Playfair Editorial', category: 'Typography', fontId: 'playfair-display', fill: '#f8f4ea', colorCss: '#f8f4ea', animation: 'fade', fontWeight: 500, italic: true, letterSpacing: 0.5, textShadowCss: '0 2px 10px rgba(0,0,0,0.8)' }),
  s({ id: 'type-playfair-quote', name: 'Playfair Quote', category: 'Typography', fontId: 'playfair-display', fill: '#fdf8ee', colorCss: '#fdf8ee', animation: 'fade', fontWeight: 400, italic: true, backdrop: 'bar', backdropColor: 'rgba(12,10,8,0.62)', backgroundCss: 'rgba(12,10,8,0.62)' }),
  s({ id: 'type-pacifico-script', name: 'Pacifico Script', category: 'Typography', fontId: 'pacifico', fill: '#ffeaa7', colorCss: '#ffeaa7', animation: 'fade', fontWeight: 400, shadowColor: '#ff9f43', shadowBlur: 20, textShadowCss: '0 0 18px rgba(255,159,67,0.6), 0 2px 6px rgba(0,0,0,0.7)' }),
  s({ id: 'type-pacifico-sign', name: 'Pacifico Sign', category: 'Typography', fontId: 'pacifico', fill: '#ffffff', colorCss: '#ffffff', animation: 'slide-up', fontWeight: 400, textShadowCss: '0 2px 8px rgba(0,0,0,0.75)' }),
  s({ id: 'type-caveat-note', name: 'Caveat Note', category: 'Typography', fontId: 'caveat', fill: '#fdf6e3', colorCss: '#fdf6e3', animation: 'typing', fontWeight: 500, textShadowCss: '0 1px 5px rgba(0,0,0,0.7)' }),
  s({ id: 'type-caveat-marker', name: 'Caveat Marker', category: 'Typography', fontId: 'caveat', fill: '#ffe14d', colorCss: '#ffe14d', animation: 'slide-up', fontWeight: 700, textShadowCss: '0 2px 7px rgba(0,0,0,0.8)' }),
  s({ id: 'type-sinhala-sans', name: 'Sinhala Sans', category: 'Typography', fontId: 'noto-sans-sinhala', fill: '#ffffff', colorCss: '#ffffff', animation: 'none', fontWeight: 600, textShadowCss: '0 2px 6px rgba(0,0,0,0.8)' }),
  s({ id: 'type-sinhala-bold', name: 'Sinhala Bold', category: 'Typography', fontId: 'noto-sans-sinhala', fill: '#ffffff', colorCss: '#ffffff', animation: 'pop', fontWeight: 800, stroke: '#000000', strokeWidth: 0.09, hlMode: 'active', hl: '#ffe14d', textShadowCss: '0 3px 0 rgba(0,0,0,0.9)' }),

  // ── Minimal (6) ─────────────────────────────────────────────────────────────
  s({ id: 'min-thin-line', name: 'Thin Line', category: 'Minimal', fill: '#ededed', colorCss: '#ededed', animation: 'fade', fontWeight: 300, letterSpacing: 2, textShadowCss: '0 1px 4px rgba(0,0,0,0.8)' }),
  s({ id: 'min-all-caps', name: 'All Caps', category: 'Minimal', fill: '#ffffff', colorCss: '#ffffff', animation: 'none', fontWeight: 600, uppercase: true, letterSpacing: 2.5, textShadowCss: '0 2px 6px rgba(0,0,0,0.75)' }),
  s({ id: 'min-ghost', name: 'Ghost', category: 'Minimal', fill: 'rgba(255,255,255,0.82)', colorCss: 'rgba(255,255,255,0.82)', animation: 'fade', fontWeight: 400, textShadowCss: '0 1px 6px rgba(0,0,0,0.6)' }),
  s({ id: 'min-hairline-box', name: 'Hairline Box', category: 'Minimal', fill: '#ffffff', colorCss: '#ffffff', animation: 'fade', fontWeight: 400, backdrop: 'box', backdropColor: 'rgba(0,0,0,0.3)', backgroundCss: 'rgba(0,0,0,0.3)' }),
  s({ id: 'min-mono-clean', name: 'Mono Clean', category: 'Minimal', fill: '#cfd6e4', colorCss: '#cfd6e4', animation: 'typing', fontWeight: 500, letterSpacing: 0.5, textShadowCss: '0 1px 4px rgba(0,0,0,0.8)' }),
  s({ id: 'min-breath', name: 'Breath', category: 'Minimal', fill: '#f7f7f7', colorCss: '#f7f7f7', animation: 'fade', fontWeight: 200, letterSpacing: 1, textShadowCss: '0 1px 8px rgba(0,0,0,0.7)' }),
];
