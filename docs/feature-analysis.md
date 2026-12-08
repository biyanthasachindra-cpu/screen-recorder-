# VN / Capify feature analysis → FrameCast gaps

Source material: the vlognow.me feature set (Video / Text / Audio / AI groups)
and the Capify changelog for 1.0.2 → 1.1.2. This records what each product does,
what FrameCast already had, and what this pass built.

A note on tooling: `storytold/craft-anything` was cloned and read as requested.
It is a Rust "clone any app" agent (crates for `ai`, `engine`, `analysis`,
`ui-egui`), not a video editor — no codec stack (no ffmpeg/gstreamer/x264/
symphonia/mp4 anywhere in the workspace) and its own UI says *"The builder gets
videos as files, not as pictures of their frames."* There was no editor
architecture in it to extract, and it needs API keys plus a desktop runtime, so
the analysis below was done directly against the two products and their
documented behaviour.

## Status at the start of this pass

| Area | Already present |
| --- | --- |
| Timeline | Multi-track V2–V5 / A1–A5, trim, split, ripple delete, speed + speed curves, reverse, freeze frame |
| Transform | Keyframes on overlays and PiP (x/y/scale/rotation/opacity) with ease curves |
| Colour | 11 CSS filter presets, HSL ranges, RGB curves, adjust (brightness/contrast/saturation/temperature/tint) |
| Privacy | Mosaic (pixel/blur/hex/triangle), chroma key, cutout, masking |
| Motion | 8 motion FX kinds with envelope, Ken Burns on photos, auto-zoom, stabilisation |
| Layers | Stickers/GIFs, shapes, PiP, adjustment layers, split-screen, text templates |
| Audio | Music, SFX library, voice effects, denoise, speed/pitch |
| Captions | 166 styles / 18 categories, 5 layers, word/line timing, SRT/VTT handling |

## VN feature-menu audit (2026-12-02)

Every feature in the vlognow.me Features menu was re-checked against the code,
not the earlier notes. 22 of 24 are built and reach the exported file.

| Not implemented | Why |
| --- | --- |
| Frame Interpolation | Needs motion estimation between frames; `captureStream(fps)` only captures more often, it does not synthesise frames |
| Main Track Mode | A pin that stops overlays displacing a clip — genuinely absent, not just unlabelled |

Full evidence table: [vn-feature-audit.md](vn-feature-audit.md).

Two earlier claims were wrong and are corrected there: both were carried as
"already exist locally" when neither did.

## Gaps this pass closed

### 1. Caption placement and layering (Capify 1.1.1)

Capify: *"Any layer can go over the captions: in its Adjust box, Captions > Over them"*,
plus a caption position control.

Built:
- `Project.captionSettings { y, overLayers }`
- Export paints captions in one of two places: before PiP/overlays (default,
  the historical order) or after everything when `overLayers` is on
- Preview mirrors it by swapping z-index between the caption layer and the
  overlay canvas
- `drawCaptionSegment` gained an `anchor` option, and the caption block is
  clamped inside the frame so it cannot run off the top or bottom

### 2. Blend modes (Capify 1.1.0: "Opacity and blend mode … and 13 more")

Built `lib/fx/blend.ts` with all 16 modes and a `blendOperation()` mapping onto
`globalCompositeOperation`, so preview and export share one table. `normal` maps
to `source-over` deliberately — `normal` is a newer spec value that older
browsers reject, and `source-over` is the identical result. Wired into overlays
and PiP with a picker in the layer inspector.

### 3. End fades (Capify 1.1.0)

- `Project.fadeToBlack` — applied last in the export frame, so it darkens
  captions and overlays too, with a matching preview veil
- `Project.audioFadeOut` — scheduled on the export master gain, so it survives
  the whole take

### 4. `.cube` LUT import

- `lib/fx/lut.ts` — parser (TITLE / LUT_3D_SIZE / DOMAIN_MIN / DOMAIN_MAX, with
  specific errors for 1D LUTs, wrong row counts and bad rows) and trilinear
  sampling in the LUT's own grid, clamping outside the domain rather than
  extrapolating
- `lib/fx/lutCache.ts` — parsed tables stay in a module registry; the clip only
  carries `{ id, name, strength }`, so project JSON stays small
- `applyColorGrade` applies the LUT last, after curves and HSL; `hasColorGrade`
  returns true for a LUT so the grade pass actually runs
- Export needed no change — it already gates on `hasColorGrade`

Measured on real footage: a 17³ teal-orange LUT changed **96.1%** of sampled
pixels (mean diff 44/765); strength ramps linearly (0→50 = 22.06,
50→100 = 21.74); strength 0 is byte-identical to no LUT. The export pixel path
was confirmed on dark/mid/bright samples: `[20,20,20] → [0,22,68]`,
`[240,235,230] → [255,237,181]`.

### 5. Bug fixed while verifying

Adding a sticker or shape never selected it, so its inspector never opened and
the new blend picker was unreachable. The layer id is now minted by the caller
and passed to `addOverlay`; reading it back from the reducer's return value
races the render's stale `project`.

## Still open, and why

| Capify / VN feature | Status | Reason |
| --- | --- | --- |
| Colour grade: look tiles showing *your own* video | **Built** | `components/LookTiles.tsx` — 11 presets, live thumbnails from the current frame, hover-preview on the real video |
| `.cube` LUT import | **Built** | `lib/fx/lut.ts` + `lutCache.ts`; see below |
| 22 in/out layer animations | **Built** | `lib/fx/layerAnim.ts` — all 22 presets with adjustable duration; exits retrace entrances |
| Image layers (PNG/JPG/WebP logo) | **Built** | `PipClip.media = 'image'`, own image cache in preview + export; inherits blend/keyframes |
| Gradient layers | **Built** | `TimedOverlay.kind = 'gradient'`, linear at any angle or radial, per-stop alpha, full-frame switch |
| Subtitle export as WebVTT | **Already existed** | `buildVttFromSegments` + `exportVtt` ship WEBVTT with dot-millisecond stamps; my earlier row was wrong. Covered by smoke. |
| Per-row eye + mute | **Built** | Eye/mute on the Video row **and** the V2–V5/A1–A5 lanes |
| "AI models download once / keep on device" | Out of scope | Concerns Capify's hosted model cache, not a local editor |
| IDM-safe sound loading, export retry on network loss | Out of scope | Workarounds for their server-hosted media model |
| Local media backend: upscaling + offline TTS | **Built** | `web/server/` — bundled ffmpeg and espeak-ng; see [local-backend.md](local-backend.md) |
| Neural super-resolution / colourisation / avatars | Blocked | Weights live on hosts this machine cannot reach; reported unavailable rather than faked |
| PWA offline install | **Built** | `public/sw.js` + manifest; 187 files / 7.0 MB precached, verified with the network cut |

## Verification for this pass

- `npx tsc --noEmit` clean
- `npm run smoke` — all pass, including 7 new assertions
- `npm run build` ✓, `npm run verify` 7/7
- Browser (real Chromium, real webcam footage):
  - caption position / over-layers / both fade controls present, no page errors
  - fade-to-black measured at playhead 9.8 s of 10 s with a 3 s fade:
    veil opacity **0.933**, matching `1 − (10 − 9.8)/3`; screenshot near-black
  - blend picker: **16 options**, selecting `screen` sticks
  - screenshots: `cap_end.png` (fade), `cap_blend_vis.png` (star layer + blend)
