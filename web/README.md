# FrameCast Studio Web — browser studio for Sinhala creators

An **all-in-one professional browser-based screen recorder, video editor, and AI caption generator** — no install, nothing leaves your machine. Built for Sinhala content creators, with first-class support for **Sinhala, English and mixed Sinhala–English** media.

> Lives in [`web/`](.) of the [biyanthasachindra-cpu/screen-recorder-](https://github.com/biyanthasachindra-cpu/screen-recorder-) repository — an MIT-licensed derivative of OpenScreen/FrameCast Studio. All work is tracked in that repository; the running instance is only a preview.

## Run it

```bash
cd web
npm install          # Node 22, npm 10
npm run dev          # http://localhost:4173 (bound to 0.0.0.0)
npm run build        # type-check + production bundle
npm run smoke        # pure-logic smoke tests (styles, SRT, Sinhala, zooms, Surprise Me, script sync)
npm run verify       # starts `vite preview` and asserts the built app + bundled model are served
npm run test:e2e     # Playwright — needs `npx playwright install --with-deps chromium` and network
```

## Verification

- `tsc --noEmit` clean · `vite build` clean
- `npm run smoke` — 50+ pure-logic assertions pass
- `npm run verify` — 7/7 checks pass (app shell, icon, offline person-segmentation model + wasm)
- `npm run test:e2e` — Playwright suite in `e2e/` (app shell, caption import, style browser, models page, export guard). First-run Whisper download is opt-in: `FRAMECAST_E2E_WHISPER=1 npm run test:e2e -- --grep @whisper` (downloads 150–500 MB).
- Person segmentation ships **in the repo**: `@mediapipe/selfie_segmentation` (Apache-2.0) model + runtime under `public/mediapipe/selfie_segmentation/` — green screen / blur / text-behind-person work with zero network. Bundled engine is the fallback when the Tasks-Vision remote model can't load; force either with `localStorage['framecast.segmenterBackend'] = 'tasks' | 'legacy'`.


## Feature map

### 🔴 Record — professional capture
- Record **screen / window / browser tab** with system audio + microphone + circular **webcam bubble** (gold ring), composited live on a canvas.
- **Auto frame capture** — activity-driven sampling saves key frames automatically while you record (also manual “Capture frame now”).
- **On-screen annotations while recording** — pen, highlighter, arrow, rectangle and eraser with five colors and three stroke sizes; strokes composite into the recording itself (floating toolbar, click-through when off).
- Screen-reader–friendly start/stop, live input-level meter, works entirely in-browser (`getDisplayMedia` + `MediaRecorder`), recordings never leave your machine.

### ✂️ Edit — pro timeline
- Multi-clip timeline on one sequence: **ripple cuts, drag to move, edge-trim, split at playhead, ripple delete**, snap, 50-step **undo/redo**.
- **CapCut-style clip tools** — **Reverse** (video backwards, pitch/audio off), **Freeze frame** (hold the playhead frame as a 2s still — timeline length is preserved so captions/zooms stay aligned), **Rotate** (90°/180°/270°), **Flip** H/V, **Crop** with live X/Y/Width/Height sliders (reframes the picture, not just a mask), **markers** on the ruler for navigation, **split at exact timecode** (`mm:ss` / `h:mm:ss` / seconds), **delete content before/after the playhead** (ripple), all rendered in **both preview and MP4 export** (frame-accurate canvas region pipeline with rounded-corner clipping and cover-fit cropping).
- **Speed** — per-clip **0.1×–16×** normal speed with `preservesPitch` (pitch kept where the browser supports it), plus six **ramp curves** (Flash in/out, Hero, Montage, Jump, Bullet — implemented as monotone timeline→source warps, frame-stepped with audio muted), applied in preview and export alike; timeline durations/splits/trims are rate-aware.
- **Filters & Adjust** — eleven **colour filter presets** (Mono, Retro, Vintage, Fade, Cinema, Vivid, Warm, Cool, Foodie, Night) with an **intensity slider**, plus basic correction sliders (**Brightness / Contrast / Saturation / Temperature / Tint**, double-click to reset any). Preview applies the composed CSS filter live; export bakes the same chain through `ctx.filter`, and the person-isolation green-screen pass draws with the same filter so foreground/background stay consistent. Temperature/tint are directional CSS approximations (HSL/curves are not modelled).
- **AI Voiceover** — type a script, pick a prebuilt Gemini voice (Kore, Aoede, Leda, Puck, Fenrir, Orus, Zephyr, Charon), and get a 24 kHz AI voice cue placed at the playhead (`lib/audio/tts.ts`). Plays with the transport in preview and is **mixed straight into the MP4 export** (raw PCM decoded in-browser; your Gemini key; nothing proxied). Sinhala script included — rendered as well as Gemini handles it.
- **Chroma key** — per-pixel keyer for green/blue screen footage (RGB distance + despill + feathered edge + shadow retention) applied at export — preview shows settings on the clip; Transcoding/keying happens in the canvas pipeline, backdrop blur is de-keyed too.
- **Imported audio** — drop in an mp3/wav/m4a (decoded locally), cue it at the playhead, ride the gain, and it plays with the transport and mixes into the MP4 at that position — separate from the backing-track generator, mixed alongside it.
- **Speech-following auto zoom** — zoom keyframes land on the words that matter (numbers, brands, ALLCAPS, longest/emphasized words), eased in/out, three intensities (1.18× / 1.32× / 1.5×). Follows Whisper word timestamps, so zooms *flow with speech*.
- **VN gap list, stated plainly** — VN's cloud template library (150+ templates), its hosted AI image models (Upscale Image, Colorize Image, Image Editing, “AI” cutout, auto-segmentation that needs a server) and its 1000+ licensed music/SFX catalogue cannot be reproduced locally: they need licensed assets and hosted inference. Everything that is *editor logic* — masks, motion, cutout with an on-device model, planning, photos, detail enhancement, beat cuts, a 20-strong synthesized SFX palette and ten composed music beds — is implemented in the browser.
- **30 clip transitions in five groups** — Classic (fade, cross-dissolve, flash, blur), Slide & push, Wipes (incl. venetian, blinds, checker, iris), Motion (zoom, spin, whip) and Optical (glitch, shimmer, light leak, film burn, neon pulse, mosaic). One declarative spec table (`lib/fx/transitions.ts`) drives both the grouped picker, the live preview (CSS clip-path/filter) and the canvas burn-in, so picker → preview → MP4 agree.
- **Multi-track timeline (5 video + 5 audio lanes)** — V2–V5 composite above the main recording and below PiP/overlays (bottom-to-top lane order); A1–A5 are decoded and mixed into the export audio bed alongside the music, voiceover and SFX. Each lane has mute/hide toggles, an inline “+ V2 / + A1” importer that drops media at the playhead, drag-and-drop between lanes of the same kind, and per-item remove; lane clips are split-aware (`splitTrackItem` keeps source in-points correct under speed).
- **Per-property keyframe curves** — every overlay and PiP keyframe now carries its own easing: linear, ease-in/out, cubic in-out, **hold** (step), or a custom **cubic-bezier** you can edit inline (six presets plus reset). Sampling uses the same Newton/bisection bezier solver as CSS, so preview and export interpolate identically.
- **Adjustment layers** — a stackable layer with brightness, contrast, saturation, temperature, blur and glow that grades everything drawn beneath it between two times, leaving stickers/captions untouched. Preview uses the same filter/tint/glow maths as the export's `ctx.filter` pass, so the two match.
- **Split screen & collage** — 2-up (side/stacked), big-left, big-top, 4/6/9-grid and full+corner layouts, with per-cell source selection (main recording or any V2–V5 clip), zoom/reframe, corner radius and gap. The export composes cells on canvas; the preview mirrors them live.
- **Content libraries, AI generation models and cloud collaboration are deliberately out of scope** — those need licensed asset libraries, hosted models and a backend, none of which can be cloned into a local browser app. Everything that is editor logic (the list above) is implemented client-side.
- **Click zooms** — the recorder tracks your pointer and clicks (~25 Hz, negligible overhead); one button turns every click into an eased 1.55× hold zoom. Screen-Studio-style, but in the browser.
- **Composition engine** — optional padding, rounded corners, drop shadow and studio backdrops (Sunset, Ocean, Studio, Paper, Black) plus a **custom brand colour backdrop** (colour picker) baked into export — the launch-video look, no compositor app needed.
- **Caption animations everywhere** — typing, word-pop, pop, slam, bounce, fade, slide-up, and deterministic **neon flicker** — preview and canvas export render the same motion (six Flicker styles now animate in burn-ins too).
- **Sound effects** — 12 synthesized broadcast SFX (whoosh, pop, shutter, ding, riser, sub-drop, keyboard burst…) mixed into exports via Web Audio, no asset downloads.
- **De-silence** — one click cuts dead air using the Whisper word timings (0.5/0.7/1.0 s thresholds): clips are decomposed around the gaps, captions word-shift with the cuts, zooms/SFX/markers/voiceover/audio cues re-time, and transitions survive (in-point clip pieces keep their ids). Undoable like any edit.
- **166 caption styles** — thirteen categories: Essential, 3D & Depth, Neon & Glow, Metal & Chrome, Highlight, Typing & Motion, Sinhala Special, Bilingual, Studio Signature, Cinematic, Lyrics, Broadcast, Casual, Corporate, Social, Anime, Minimal, Typography and Impact & Motion. Every style is an original design authored for this studio (see `THIRD-PARTY-NOTICES.md`); each renders identically in the live preview and the canvas burn-in.
- **Impact & Motion set (23 looks)** — multi-line lyric compositions built from scratch on a shared effect engine (`lib/captions/fx.ts`): forced words-per-line stacks, per-line colour and font palettes, ghost/echo trails, sliding light sweeps, per-line tilts, strike-throughs and flowing script underlines. Preview and canvas burn-in compute the same numbers, so what you see renders identically in the export.
- **11 self-hosted fonts (OFL-1.1)** — Anton, Bebas Neue, Archivo Black, Oswald, Montserrat, Inter, Poppins, Playfair Display, Pacifico, Caveat and Noto Sans Sinhala, bundled with the app (no CDN). A Typography category pins each face to purpose-built styles; the font picker previews every style card in any face, and the exporter waits for `document.fonts.ready` so burned captions never fall back to a serif.
- **Captions visible while you edit** — the Edit preview now renders your caption layers live (same renderer as the Captions page and the burn-in), inside the output aspect box, with an inline caption-style browser in the side panel so you can restyle without switching pages.
- **Three-column captions workspace** — preview + live captions | style browser | transcript/controls, matching the reference layout. All three panes stay visible at every width: under 1180 px the style browser moves beneath the preview instead of disappearing.
- **Aspect ratio + auto reframe** — 16:9, 9:16, 1:1, 4:5, 4:3 and 21:9 output. Switching to a narrower ratio crops the frame, and **auto reframe** follows your subject (MediaPipe mask per clip) so a 16:9 recording survives a 9:16 cut without losing your head. Manual nudge/centre too. Preview shows the exact output box.
- **Shape masks** — circle, ellipse, rounded, triangle, hexagon, star and heart, with size, feather and position. Same path in preview and export.
- **Stabilisation** — block-matching motion estimate over the clip, smoothed and countered with a small auto-zoom so borders never show. Best on shake; deliberate pans are preserved.
- **Noise reduction** — one-pole high-pass plus a soft noise gate (low-cut Hz and gate dB exposed). Runs offline; the processed buffer is what preview and export play.
- **Voice effects** — Deep, Chipmunk, Robot, Echo, Phone, Radio, Whisper, Villain and Cave, built from resampling, ring modulation, band-limiting, saturation and reverb taps.
- **Cut to the beat** — onset detection split into kick/snare/hat bands, adaptive peak picking, then "every N beats" cutting that splits the timeline at the detected points (BPM read-out included).
- **Motion blur** — shutter-style smear on fast motion, 0–100%, applied only to genuinely moving frames.
- **Text templates** — six typeset cards (Bold Hook, Lower Third, Quote Card, Countdown, End CTA, Before/After), each with per-slot text, timing and style; drawn by the caption style engine so preview and export match.
- **PiP — picture-in-picture** — import a second video (webcam, slides, b-roll) as a rounded, shadowed PiP above your recording. Position/size/rotation/opacity are slider- and drag-controlled in the preview; export seeks it frame-accurately and matches the preview exactly. A PiP & Elements lane in the timeline shows both.
- **General keyframes** — any overlay or PiP property (X/Y/scale/rotation/opacity) can be keyframed: tap the diamond to capture the value at the playhead, scrub, set another — values interpolate linearly or with smoothstep easing. Keyed sliders write keyframes at the playhead instead of the static value (CapCut semantics). Keyframes render identically in preview and export.
- **Elements — stickers, GIFs & shapes** — Giphy sticker/GIF search with your own free API key (kept in localStorage, like the Gemini key; nothing proxied), tapped results become timed overlays at the playhead. Plus a fully-offline vector shape library (arrows/star/bolt/heart/bubble/…) drawn natively. Overlays are drag-positioned in the preview, have X/Y/scale/rotation/start/end controls, and render in the exporter frame-accurately — GIFs are decoded with omggif and stepped by their own delay table, so export matches preview (above the video, below captions).
- **HSL + Curves** — CapCut-style colour grading beyond CSS filters: six 60° HSL ranges (red/yellow/green/cyan/blue/magenta + master) with smooth overlap for hue/saturation/luminance per range, and a tonal curve editor (master + R/G/B, click-to-add points, drag, double-click to remove) with monotonic cubic (Fritsch–Carlson) interpolation baked to 256-entry LUTs. Both are per-pixel passes shared by the live preview (canvas overlay) and the exporter — parity by construction. Double-click any slider to reset; presets: Linear/Contrast/Brighten/Darken/Fade.
- **Speaker diarisation (offline)** — each Whisper-transcribed line gets a heuristic speaker label (autocorrelation pitch + RMS + zero-crossing features, farthest-point-initialised 2-means) shown as S1/S2 badges in the Transcript view and optionally prefixed (`Speaker 1:` / `Speaker 2:`) in SRT/VTT/TXT exports via a checkbox on the export panel. No models, no network; collapses to a single speaker when the voice is indistinguishable or the span is too short. Approximate, not true diarisation.
- **Scene detection** — samples the source at 2 fps and flags cuts (8×8 luma grid), auto-captures frames at every cut.
- **Surprise Me** — one-click complete auto edit: beat cuts, caption style, speech-synced zooms, transitions, SFX — plus **“Try Another”** to cycle eight curated combos (Gold Rush, Island Premiere, Neon Night Drive, Clean Broadcast, Chrome Impact, Karaoke King, Monsoon Minimal, Duet Split).
- **VN-style editor set** — every editor-side feature from VN (vlognow.me) is implemented client-side:
  - **Mosaic / privacy patches** — blur, pixel, hexagonal and triangular patches with size, rotation, feather and strength; the patch blurs the actual pixels, and the same region geometry draws in the preview and the export.
  - **Motion FX** — timed zoom, shake, spin, pulse, swing, wobble, bounce and slide windows with amount, speed and fade; sampled as a pure function of time so preview and burn-in match frame-for-frame.
  - **Cutout** — person isolation with the on-device segmenter, then replace the background with a solid colour, a two-stop gradient or a blurred version of the original (the mask is also used for the live preview; the export falls back to the raw frame if no mask is available).
  - **Stories** — a planning workspace with five original narrative presets (plus a blank one): sections, beats, per-beat durations and notes; “Build timeline” lays the clips end-to-end, adds section-title caption clips and section markers.
  - **Photo support with Ken Burns** — stills import onto any video lane as 4-second holds with a gentle zoom drift (`isImage` + `kenBurns`).
  - **Detail / upscale pass** — an unsharp mask on the export settings, for crisp edges when a 720p capture is exported at 1440p or 4K.
  - **BeatsClips** — already present: beat detection from the audio bed, then automatic cuts locked to the 1/2/4-beat grid.
  - **Body FX** — stickers and GIFs can carry a soft, breathing glow halo drawn behind the element.
- **Background music** — ten procedural backing tracks (two lo-fi chill tracks, island skank, EDM, chillhop, synthwave, cinematic piano, trap, house and ambient), synthesized offline at export time and mixed under your voice — no audio downloads, ever. Twenty synthesized SFX one-shots are available as well.
- **Saved looks** — one-click preset library: stores caption font/timing/size + export resolution, backdrop, padding, corners, shadow, SFX and music per named look, applied instantly (Capptivo-style presets).

### 💬 AI Captions — Sinhala-first
- **Bunny's auto-caption engine (ported)** — speech is cut at pauses into short pieces (loudness-gated, 4 s/12 s profile for non-English) that Whisper transcribes independently with offset word times, plus loop/hallucination cleanup (time-slot bursts, character loops, duplicate words, repeated 3–8 word phrases) — dramatically more reliable on fast Sinhala + music.
- **Phrase-aware automatic captions** — captions break on sentence ends (incl. Sinhala danda), natural word pauses (≥700 ms), acoustic silences (≥1.5 s, RMS-detected in-browser) and a 12 s cap; tiny phrases auto-merge and spans never overlap. Ported from Capptivo's MIT auto-caption engine (`lib/captions/autoSegment.ts`).
- **Word-by-word captions** with millisecond timings, powered locally in your browser by **Whisper** (WebGPU → WASM fallback, quantized):
  - `SinhaSpeech/whisper-small-sinhala-run12-best` *(default)*
  - `Lingalingeswaran/whisper-small-sinhala`
  - automatic fallback to `Xenova/whisper-small` / `whisper-base` when a hub repo lacks ONNX exports
- **67 caption styles** (53 built for this studio's feature set across Essential / 3D & Depth / Neon & Glow / Metal & Chrome / Highlight / Typing & Motion / Sinhala Special / Bilingual, **plus 14 ported from Bunny’s Caption Plugin** — see NOTICE) — including **3D Gold, Neon, Glow, Chrome, Typing effects, Karaoke Fill, Letter Slam, Word Reveal, Hormozi Yellow, Money Gold, Gold Luxe 3D**.
- **Singlish → Sinhala** transliteration (rule-based + 60-word dictionary) — type captions without a Sinhala keyboard.
- **Script sync** — paste your clip script (Singlish or native Sinhala); words are aligned to speech with Needleman–Wunsch global alignment (Dice/Levenshtein scoring) and get exact timings. Singlish input is auto-converted before aligning.
- **Smart Word Correction** — low-confidence words are flagged amber; **“Listen Again”** replays the exact moment for that word; correct it inline (Enter to save).
- **Bilingual + multi-layer captions** — one click builds a synchronized English second layer; **NLLB-200-distilled-600M** auto-translation runs in-browser (8 languages), fully editable afterwards.
- **Layer stack** — up to five caption layers (primary → English → three more), bottom-to-top with auto-shrinking scale, in preview and burned-in export.
- **Gemini polish (your own key)** — optional transcript cleanup for punctuation/spelling/ASR slips via your own Google AI Studio key; requests go browser → Google, the key never leaves your localStorage.
- **SRT / VTT / TXT import** (plain scripts distributed evenly; subtitle files timed per cue) and **SRT / VTT / TXT export / clipboard**, plus **legacy FM-Abhaya SRT export** (Unicode→FM-Abhaya, built from akuruAI/Pandukabhaya's MIT mapping) for CapCut/Premiere setups with the classic Sinhala font.
- **Line timing mode** — whole sentence appears at once instead of word-by-word karaoke.
- **FM-Abhaya-metric typography** via **Abhaya Libre** (OFL) + Noto Serif Sinhala + FM Abhaya if installed locally.
- **Script & SRT sync**, per-line styling, per-layer language detection (si / en / mixed).

### 📤 Export — broadcast grade
- **MP4 (H.264)** when the browser supports it, else WebM VP9 — automatic probe.
- **Up to 4K UHD (3840×2160)**, 1440p QHD, 1080p, 720p, or source resolution; 30/60 fps; 45 Mbps at 4K.
- **Green-screen export (#00FF00)** — person isolated via MediaPipe selfie segmentation, background keyed out.
- **Text behind person** — trending big-type hook effect, person layered over the text.
- **Auto background blur** — speaker stays sharp, background melts.
- Burned-in word-by-word captions (primary + bilingual layer), transitions, SFX mixed in, timeline-accurate cuts.
- **Ten procedural backing tracks** (Colombo Nights, Monsoon Lo-fi and Soft Focus ambient · Tropical Drift island · Kandy Drift chillhop · Rising Waves EDM · Neon Market synthwave · Night Drive house · Bass Court trap · Dawn Piano cinematic) — synthesized offline, no downloads, mixed under your voice with a mix-level slider.
- **SRT export** (Unicode and legacy FM-Abhaya) for Premiere / DaVinci / CapCut / YouTube, and one-click SRT copy.

### 🤖 AI Models — transparent hub page
- Live hub probes for all five requested models, honest status per model (in-browser vs local recipe vs evaluation), WebGPU/WASM/CPU capability chips, optional Hugging Face token.
- **NSINA benchmark** — streams reference audio from `Sinhala-NLP/NSINA` (datasets-server), transcribes with your caption model, reports per-sample and mean **Word Error Rate**.
- **Sinhala TTS** — `intellisr/sinhala-tts-piper-v1` (Piper) and `tharindumihi/tts-si-F5-TTS` (F5-TTS) ship as local recipes via [`scripts/sinhala_tts.py`](../scripts/sinhala_tts.py); in-browser rough si-LK preview via SpeechSynthesis.

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| `1`–`5` | Record / Edit / Captions / Export / Models |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Shift + Z` | Redo |
| `Ctrl/Cmd + S` | Jump to Export |

## Privacy

- Recording, editing, captioning and exporting run **locally**. Mic/webcam frames never leave the tab.
- Network calls: Google Fonts (preview), Hugging Face hub (model weights, cached by your browser), datasets-server (NSINA only when you press “Run WER benchmark”).
- The HF token (optional) is stored in `localStorage` and sent only to `huggingface.co`.

## Notes & honest limits

- In-browser Whisper downloads ~150–500 MB of weights on first use; both Sinhala fine-tunes are public. If the SinhaSpeech/Lingalingeswaran repos lack ONNX exports, the app falls back to `Xenova/whisper-small` automatically and says so.
- F5-TTS and Piper are **native** runtimes — they cannot run inside a browser tab; use the bundled recipe, then import the WAV.
- MP4 recording support varies by browser (best in Chrome/Safari); fallback is VP9 WebM.
- Green-screen and text-behind-person require the MediaPipe selfie segmentation model (downloaded from storage.googleapis.com on first use) — if it can’t load, those toggles fail with a clear message instead of silently faking.
