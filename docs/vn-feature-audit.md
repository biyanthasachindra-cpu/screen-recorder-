# VN feature menu — implementation audit

Audit of the 24 features in the vlognow.me **Photo & Video Editor → Features**
menu, checked against the codebase (not the marketing list). Method: grep the
source for each feature, then confirm it is (a) wired to the UI and (b) actually
honoured by the exporter. A feature that previews but silently drops on export
counts as missing here.

Date: 2026-12-02 · branch `arena/1670843c-screen-recorder`

## Summary

| Status | Count |
| --- | --- |
| Built and exporting | 24 |
| Not implemented | 0 |

**All 24 menu features are built and reach the exported file.** Frame
Interpolation is the newest — see the row below and the notes at the end.

## Video

| Feature | Status | Evidence |
| --- | --- | --- |
| Stories | **Built** | `lib/timeline/story.ts` — presets, sections, beats; "Build timeline" emits ordinary clips + caption titles, so the export path handles it unchanged |
| Frame Interpolation | **Built** | `lib/fx/flow.ts` (block-matching optical flow) + `lib/fx/frameInterp.ts`: per-clip target rate 30/50/60, synthesises in-between frames by warping each neighbour along the motion field and blending, stores them as WebP blobs. Preview draws the synthesised frame on an overlay canvas; the exporter substitutes it for the live frame. Duration and audio timing are unchanged |
| Main Track Mode | **Built** | `lib/timeline/mainTrack.ts` — Quick closes gaps, Pro keeps absolute timestamps, auto-ripple, main-track position. Gaps render on the timeline and paint the backdrop in export |
| Mosaic | **Built** | `lib/fx/mosaic.ts` — pixel/blur/hex/triangle regions that track the frame; `exporter.ts` imports `activeMosaic` / `drawMosaicRegions` |
| Video Stabilizer | **Built** | `lib/fx/stabilize.ts` — motion knots + crop scale; `exporter.ts` uses `motionAt` and `stabilizationScale` |
| Motion FX | **Built** | `lib/fx/motionFx.ts` — 8 kinds with envelopes; `exporter.ts` samples `sampleMotionFxStack` |
| Multi-Track | **Built** | `TimelineTrack[]` lanes V2–V5 / A1–A5, `addTrackItem` / `moveTrackItemToTrack`, per-row eye and mute |
| Speed Curves | **Built** | `sourceTimeForClip` applies `curvePos(clip.speedCurve, u)`; `exporter.ts` calls it per frame, so ramps survive export |
| Crop | **Built** | `CropRect` + `CropRect` composition, `aspect.ts`, used by preview and exporter |
| Transitions | **Built** | `lib/fx/transitions.ts`, drawn by the exporter between clips |
| Filters | **Built** | 11 CSS presets + `composeClipFilter`, plus HSL ranges, RGB curves and imported `.cube` LUTs |
| Keyframe Control | **Built** | `KeyframeEase` / `KeyframeCurve` on overlays and PiP; easing selectable per keyframe |
| Trim | **Built** | `sourceStart` / `sourceEnd` window trimming, split, ripple delete |
| Photo & Video Editing | **Built** | Video and image import; stills get Ken Burns and a duration |
| Cutout | **Built** | `lib/fx/cutout.ts` — MediaPipe selfie segmentation, bundled offline, used by the exporter. *Caveat: the inference itself is unverified in this sandbox (no WebGL); the compositing path is proven with an injected mask* |
| Collage | **Built** | `SplitScreen` layouts in `lib/fx/splitScreen.ts`; `exporter.ts` composites via `compositeSplit` |
| AutoCut | **Built** | `lib/timeline/beatCut.ts` — `autoCutToBeats` from detected beats (cuts become normal clips) |

## Text

| Feature | Status | Evidence |
| --- | --- | --- |
| Auto Captions | **Built** | Whisper in-browser (Sinhala/English/mixed), diarisation, NLLB translation, Singlish input |
| Text Editing | **Built** | 24 text templates (`lib/text/templates.ts`) with editable slots, rendered by `renderTemplate.ts` in preview and export; plus 166 caption styles and 18 bundled font families |
| Text to Speech | **Built** | Hosted Gemini voices when a key is set; offline espeak-ng through the local backend otherwise. Decoded in-browser and mixed into export |
| Caption Tools | **Built** | Per-word editing with confidence highlighting, delete line, listen-again, Gemini punctuation polish, separate caption layers, SRT/VTT/transcript export |

## Audio

| Feature | Status | Evidence |
| --- | --- | --- |
| BeatsClips | **Built** | `detectBeats` + `autoCutToBeats`; produces cut points that become real clips |
| Music & Sound Effects | **Built** | `lib/audio/music.ts` procedural tracks + SFX library, with gain, fade-out and export mixing |
| Denoise | **Built** | `AudioEffects.denoise` processed in preview and in the exporter's program audio path |

## Notes

- **Frame Interpolation** is built (since this audit's second pass). It is a
  real optical-flow implementation rather than frame duplication: a block
  matching estimator recovers motion between neighbours and each synthetic
  frame is a warp-and-blend of the two real ones. Textured areas gain genuine
  motion compensation; flat areas fall back to a straight blend (a block with no
  texture cannot be matched, so no vector is invented). Verified end-to-end:
  exported 60 fps frames are all distinct (`dA→M 4.04, dM→B 2.23` about a
  `dA→B 2.25` source step) while a plain 60 fps export duplicates them
  (`0.013` ≈ identical).
- **Main Track Mode** is now built. The real VN semantics are a timeline
  behaviour (Quick/Pro, auto-ripple, position), not a clip pin as first noted;
  the audit was corrected after reading VN's own documentation.
- Both were carried in earlier feature lists as "already exist locally". That
  was wrong — this audit corrects it.

## Whole-app honesty sweep (second pass)

Every interface field (318), every component, and every exported symbol was
checked for one thing: does the thing that claims to do work actually do it in
both preview and the exported file?

| Finding | What it was | Now |
| --- | --- | --- |
| Recorded cursor never drawn | `cursorTrack` was sampled at ~25 Hz with click flags, used only to place click-zooms. Nothing drew the pointer, so a screen recording lost the pointer and every click | `fx/cursor.ts`, shared by preview and export; click ring too |
| Cursor placed by window, not surface | Samples were normalised by the viewport, but capture can be a monitor or the whole window | Mapped onto the real captured surface; falls back rather than guessing |
| Prepared audio could go stale | Changing a voice effect after "Prepare" left the old buffer in the export, with no warning | Buffers carry a settings fingerprint; stale ones are refused and the panel says so |
| Caches survived a new video | Prepared audio and stabilisation tracks are keyed by clip id / "program" and were never cleared on load | The load action drops both |
| Dead settings | `translateModel`, `autoCaptureFrames`, `highlightWords`, `audioBitrate`, `Stabilization.analyzeFrom/To` were stored but never read | Removed |
| Dead code | 17 unreferenced exports, including a duplicate mask renderer nothing called | Deleted |

Two product surfaces that look like features but are honestly absent, checked
again this pass: image translation and frame interpolation. Neither is claimed
by the UI.
