# Concat video editor — feature analysis and what we took from it

Source material
- The Concat product site, `https://concat.standalones.org/`, studied as a visitor:
  the home page and the public guides (`cut-on-the-timeline`, `export`,
  `keyframes`, `mask`, `remove-a-background`, `text-to-speech`, `auto-captions`,
  `library`, `the-window`). Everything below is a **behaviour specification**
  written from what the product does in its own words.
- The GitHub repo at `jub0t/Concat` was **not read**. Its `LICENSE` is AGPL-3.0,
  and the craft-anything rules forbid reading GPL/AGPL source (rule 23). That
  clone was deleted unopened.

Method: the craft-anything project (`storytold/craft-anything`) was cloned and
its own `AGENTS.md` and `docs/STATUS.md` were read for its clean-room method:
study from the public site and pictures only, write a behaviour spec, then
implement in our own architecture. That is how this pass was done.

---

## 1. What Concat is

A desktop (Tauri/Rust) editor: four panes — Library, Preview, Inspector,
Timeline — on a multi-track timeline, with captions, voices, effects/keyframes
and a 4K export.

## 2. Feature inventory (from the public guides)

### Library
- Nine pages: **Media** (All/Video/Audio/Images, Generated: Speech, Processed),
  **Audio**, **Text** (titles + Styles + Languages), **Stickers** (shapes),
  **Transitions**, **Effects** (video and audio, with search + favourites),
  **Filters** (colour looks), **Adjustments** (adjustment layer + LUTs, with
  Import LUT), **Templates**.
- Click semantics differ per page:
  - Filters: single click **auditions**; double-click/plus lays it down as a
    layer at the playhead.
  - Adjustments: click lays the adjustment layer (or puts a LUT on the selected
    clip).
  - Effects: click adds to the selected clip (audio effects need a clip with
    sound).
  - Transitions: click puts the transition on the cut between two **meeting**
    clips on the same track.

### Timeline
- Split (`⌘B`, or a razor tool `B`); **Delete left** (`Q`) and **Delete
  right** (`W`).
- **Merge selected clips** — render two or more video clips on the same track
  into one new clip (a real render, undoable).
- Trim, move, **Snap to edges** (`N`), **Trim follow**, **Magnetic timeline**
  (off by default: a delete leaves a gap; on: gaps close).
- Freeze, Reverse, Mirror, Rotate.
- Speed (**Rate**) with **Change pitch with speed** (off by default).
- Sound on a clip: volume line, **Detach audio** / **Reattach audio**,
  **Save Audio As…** to WAV, mute (`M`).
- **VU / level meters** at the right edge of the timeline; left and right, green
  → yellow past −18 dB → red past −6 dB, remembered on/off.
- Tracks: add to top/bottom, row height, **lock**, eye (hide), mute, delete
  (asks, says how many clips go with it, undoable).
- **Several timelines per project**, each with its own frame/rate/colour; the
  Export sheet exports the active one.
- Copy / paste / duplicate (across timelines); a paste lands at the playhead.

### Preview
- Transport: timecode, duration, start/prev/play/next/end; frame picker;
  quality picker (Full/Half/Quarter); Fit.
- Scrub the ruler; click to seek; type a timecode.
- Drag a clip's picture to move; grips to scale; stem to rotate; `Shift` snaps.
- **Save video frame as** PNG (drops into the bin).
- A **"Source" chip** when a Library file is auditioned instead of the timeline.

### Inspector
- Per-clip tabs: Video (Basic, Enhance, Adjust) · Audio (Basic, Audio effects)
  · Effects; Image; Audio; **Text**; Filter/Adjustment (Layer, Adjust, Effects);
  Shape.
- Every animatable knob has a **diamond**; double-click a label resets it.

### Keyframes
- **Dopesheet** (a row per keyed property, drag keys in time) and **Curves**
  (value over time; per-key ease: Linear, Ease in, Ease out, Ease in & out,
  **Custom Bézier handles**).
- Toolbar: previous key, add/remove key at playhead, next key, clear keys.

### Mask
- Shapes: None, **Linear**, **Mirror** (a band, Thickness), **Circle**,
  **Rectangle** (Roundness), **Heart**, **Star**.
- **Invert**, **Feather**, then Position X/Y, Width, Height, Rotation.
- Every number is keyframable; the monitor outlines the mask with grips.

### Remove background
- **Auto removal** (Subject: Auto/Person/Object) with Feather; **Custom
  removal** with smart brush/eraser and plain brush/eraser; **Chroma key**
  (Color, Similarity, Softness, Spill suppression); "what goes behind" is the
  lane below.

### Captions
- Auto-captions: one button, a model picker, placement (Bottom/Centre/Top) and
  size (Small/Medium/Large); a progress bar with stage and time left;
  **Cancel** stops without failure; a title per phrase on the first lane with
  room; a toast with the count.
- **Caption from a script** (one title per sentence, held for reading time).
- A **floating Captions panel** that does not freeze the editor; the captioned
  clip follows the selection.
- **Import SRT** / **Export SRT** (the lane of the selected title, or the lane
  with the most titles).
- **Restyle every caption at once** (multi-select, one undo step); "Use for new
  titles" keeps that style for the next ones.

### Text to speech
- Script box (with a length estimate), model + voice pickers, **Generate
  speech**, stage bar with time left; the read lands as a clip on the first
  free lane at the playhead; a toast.
- **Voices**: built-in speakers; **clone a voice** from ~10 s of a sample
  (refuses with "Pick a sample with a voice in it" when the sample is silent).
- **Expression** tags (`[laugh]`, `[chuckle]`, `[sigh]`).

### Export
- Summary: `1920 × 1080 · 30 fps · H.264`, duration, clip/title counts; the
  encoding reads "· hardware" when a hardware encoder is used.
- Resolution and frame rate follow the timeline; **Codec**: H.264 / HEVC / AV1
  (an encoder the machine lacks reads "Not on this device"); **10-bit colour**;
  **Color** (only on HDR); **Bitrate** auto from the YouTube guidance
  (5 Mbps at 720p, 8 at 1080p, 16 at 1440p, 40 at 4K, half again above 30 fps;
  less for HEVC/AV1, a quarter more at 10-bit) and draggable.
- Destination: Name, Browse, full path; `.mp4`; asks before replacing.
- Run: stage ("Rendering video", "Mixing audio", "Finalising file"), a
  percentage, time left, **Cancel export**; when done **Show in folder** and
  **Export again**.
- **Save Audio As…** renders a clip's sound to WAV.

### Window / app
- **Autosave** ~1.5 s after every change, with a save state in the title strip.
- Menus: File / Edit / View.
- Settings (General, Appearance, Shortcuts, Transcriber, Speech, Automation,
  Version, About).
- **Tray** buttons with shortcut keys (`Q`, `W`, `B`, `N`, `H`, `S`, `M`,
  `⌘C/V/D`, `⌘A`, `⌘Z`, `⇧⌘Z`, `Space`, `←/→`, `Shift+←/→`, `Home/End`).

## 3. What we already had

Converted from the VN/Capify passes already in `web/`: multi-track V2–V5 /
A1–A5, trim/split/ripple, speed + speed curves, reverse, freeze, keyframes on
overlays/PiP, filters/LUT/adjust/curves/HSL, chroma key, cutout, mosaic,
motion FX, stabilisation, split-screen, text templates, captions (styles,
layers, SRT/VTT, Whisper, NLLB, Singlish), TTS (espeak + hosted voices),
voice effects, denoise, music/SFX, beats, auto-zoom, main-track mode, frame
interpolation, cursor overlay, PWA, local media backend.

## 4. Gaps this pass targets

Ranked by how much of Concat's own feature list they are and how concrete they
are in our architecture:

| # | Concat behaviour | Status this pass |
| --- | --- | --- |
| 1 | **Timeline level meters** (VU, −18 dB / −6 dB, L+R) | **Built.** Decoded-PCM envelope (`levelEnvelope`), read at the playhead and drawn as L/R bars with green→yellow→red; the tray toggles it. |
| 2 | **Clip volume + mute + Detach/Reattach audio** | **Built.** Clip level slider + mute button; Detach makes a real A-lane track item pointing at the same source and mutes the clip (so the export's A-lane mixer plays it, unaltered); Reattach removes the item and unmutes. Export honours `clip.muted`/`clip.volume` through the program gain. |
| 3 | **Delete left / right** (`Q` / `W`) | **Built.** Cuts the clip at the playhead by moving the source in-point (speed-aware); Quick mode repacks, Pro mode keeps the gap. Tray buttons + keys. |
| 4 | **Razor tool** (`B`) | **Built.** Tray toggle, col-resize cursor, click a clip to split at that frame; picks the topmost item under the pointer. |
| 5 | **Snap to edges** | **Built.** Drags snap the clip head *and* tail to the playhead, markers and other clips; trims snap their edge. Tray toggle + `N`; a badge says what it caught. |
| 6 | **Keyframe dopesheet + curve editor** | **Built** (`KeyframeCurves.tsx`). A row per keyed property with draggable diamonds (retime), a value-over-time SVG curve for the selected property, per-key ease buttons and **Custom** cubic-Bézier handles dragged in the SVG. Replaces the old flat list for overlays and PiP. |
| 7 | **Multi-select captions → restyle all** | **Built.** A checkbox per caption line; tick lines and the style grid restyles exactly those in one undo step (`applyStyleToSegments`); with nothing ticked it still restyles the whole layer. Browser-verified: ticking lines 2–3 leaves line 1's style unchanged. |
| 8 | **Auto bitrate from resolution/fps** | **Built.** `autoBitrate` follows 5/8/16/40 Mbps at 720/1080/1440/4K, ×1.5 above 30 fps, ×0.7 HEVC, ×0.55 AV1, ×1.25 at 10-bit; a typed bitrate wins; the sheet shows and lets you move it. |
| 9 | **Track lock** | **Built.** Lock icon on V1 and every extra lane; a locked V1 refuses drags and cuts with a notice. |
| 10 | **Save video frame as PNG/JPG** | **Already existed.** Frame lane → click to download (`captureFrameNow`, `captureFrameAt`). |
| 11 | **Merge selected clips** | **Built (both halves).** Shift-click clips, then **Join**: contiguous pieces that share one file collapse client-side with no re-encode; pieces from **different source files** are uploaded with a trim plan and rendered by the backend's ffmpeg job into ONE new clip — the selection is swapped for the result and the button shows “Merging…”. **Import Clip** (timeline tray) adds a second file as a real timeline clip; the preview swaps sources at the boundary. Plain forward segments only (speed/freeze/reverse refuse with a notice until baked). Browser-verified: pattern clip + red clip → Join → one 5.00 s clip whose export shows pattern at 1 s and red at 4 s. |
| 12 | **Mask shapes** | **Built.** Added **Linear** and **Mirror** (a band with Thickness), **Invert**, and **Rotation** to the existing Circle/Ellipse/Rectangle/Triangle/Hexagon/Star/Heart; the shared path model is used by preview and export. |
| 13 | **Autosave** | **Built.** The project autosaves 1.2 s after each edit (localStorage) and the source media is stored in IndexedDB when it is ≤ 180 MB; the header shows “saved 12s ago”, a manual **Save** button, and on a fresh tab a **Restore last project** button that reopens the project with its media. Browser-verified: split → autosave → reload → Restore → 2 clips back and editable. |
| 14 | **Keyboard shortcuts** | **Built.** `B` razor, `Q`/`W` cut left/right, `N` snap, `M` clip mute, `Space` play/pause, `←/→` one frame, `Home/End`. |
| 15 | **Export summary** | **Built.** `exportSummary` renders `1920 × 1080 · 30 fps · H.264` (with `10-bit` when asked); codec cards read "Not on this device" when the browser cannot encode them. |
| 16 | **Codec choice: H.264 / HEVC / AV1, 10-bit** | **Built as far as the browser allows.** Real `MediaRecorder` mime candidates per codec (`codecCandidates`); an unavailable encoder is shown disabled and the export **throws** rather than substituting another codec. 10-bit is a request, not guaranteed — the 10-bit checkbox says so. |
| 17 | **Voice cloning** / larger TTS | **Built, honestly scoped.** The Voice tab takes a spoken sample, estimates its pitch (autocorrelation F0 over voiced frames) and speaking rate (envelope syllable nuclei), calibrates espeak-ng per voice onto that Hz, and speaks the script at the sample's pitch & pace — the result line reports both measurements. Timbre is **not** cloned: the engine's formant voice is used, and the message says so (“formant voice — pitch & pace transferred, timbre is the engine's own”). Silent or too-short samples are refused with an explanation. |
| 18 | **Several timelines per project** | **Built.** Timeline chips (add / switch / rename / delete) park the whole project state per timeline — clips, captions, edits — and restore it on switch; the active timeline is labelled and cannot be deleted; autosave persists every parked state. Browser-verified: add a timeline, edit it, switch back — the first timeline comes back verbatim. |
| 19 | **Smart brush** background removal | **Built.** Paint mode on the preview: strokes map through the crop / rotate / flip / stabilise layout into source space; each stroke samples *this frame's* colours under it (the mean plus any colour cluster covering ≥ 35% of the stroke) and the export's pixel pass removes only matching pixels inside the stroke — a minority subject colour survives, a two-colour background goes completely. Removed pixels reveal the export's scene backdrop in preview and output alike. Browser-verified: a stroke across two colour bars turns the painted pixels into the black backdrop on the preview *and* in the exported file, while the corners keep the picture. |
| 20 | **Chroma key Spill** (Concat's four knobs) | **Built.** Added the missing **Spill** slider (0..1) to the existing keyer; strength/feather/shadow already existed. Spill scales the despill on kept edge pixels (0 leaves a light despill, 1 clamps almost completely). |

## 5. Honest limits of this pass

- **Codec/10-bit are MediaRecorder-bound.** HEVC and AV1 read "Not on this
  device" unless the browser exposes those encoders (Chromium in this sandbox
  does not encode HEVC). The export raises a clear error instead of silently
  writing H.264. 10-bit is a request; MediaRecorder may still write 8-bit.
- **The four late additions ship with stated limits.** Voice cloning
  transfers pitch & pace, not timbre (formant engine — the result says so).
  Cross-file merge renders plain forward segments only (bake speed/freeze/
  reverse first) and its output lives in the backend's job store (6 h TTL —
  re-merge or re-export after that). Smart brush removal is colour-constrained:
  a subject colour that fills ≥ 35% of a stroke is treated as background too.
  Media above the 180 MB autosave cap saves the project JSON but not the file
  (the button hides when there is no stored media, so it never promises a
  restore it cannot do).
- **Panel-layout / tab-level UI was not rebuilt**; this pass adds the timeline
  vocabulary, the keyframe curve editor, mask shapes, the meter, codec and
  bitrate handling, and audio detach — inside the existing panel layout.

## 6. Verification added

- `scripts/smoke.ts` §20 (snap, cut left/right, razor, meter, bitrate,
  envelope), §21 (mask path: linear, mirror band width, rotation) and §22
  (join: contiguous, gapped, mixed source, speed, reverse, three-in-a-row) and
  §23 (autosave guards + the saved-ago label) and §24 (chroma spill scales
  despill, far pixels untouched), §25 (several timelines: add / switch / edit /
  rename / delete round-trips), §26 (smart brush: rasterisation, colour-
  constrained removal including a two-bar background, paint-mapping
  round-trips through flip / rotation / stabilisation) and §27 (cross-file
  merge: plan building, gap / speed / freeze refusals, the fold to one new
  clip).
- **546 smoke asserts pass.**
- Browser proofs (headless Chromium): razor click splits a clip; `Q` cuts;
  lock refuses drags; snap toggle; detach makes an A-lane item and Reattach
  removes it; meter fill 14.9 % on a 440 Hz tone; keyframe curve editor renders
  a dopesheet + SVG and both a curve handle and a diamond retime by drag;
  export sheet shows summary + codec availability and follows bitrate guidance
  to 4K (40 Mbps); an export with detached audio completes "Export ready";
  several timelines (add → edit → switch-back round-trip); smart brush (paint
  → preview pixels become the backdrop → the exported file matches);
  cross-file merge (import a second file, playback swaps sources at the
  boundary, Join renders one 5.00 s clip whose export contains both segments);
  voice cloning (sample upload → “Matched sample: … Hz pitch … wpm pace” with
  a rendered preview).
