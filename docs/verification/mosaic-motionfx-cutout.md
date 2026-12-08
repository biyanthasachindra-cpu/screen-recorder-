# Browser verification — Mosaic, Motion FX, Cutout

Run in a real headless Chromium (Playwright) against the dev server at
`http://127.0.0.1:4173/`, on two real video files:

- `website/static/video/webcam.mp4` — 640×360, 10 s, natural footage with a person
- `tests/fixtures/sample.webm` — 640×480, 2 s SMPTE colour bars

Screenshots are in this folder. Commit: `7edfc38`.

## Mosaic — proven

| Check | Result |
| --- | --- |
| "+ Pixel" creates a patch | `[data-testid=mosaic-patch][data-mosaic-style=pixel]`, count 0 → 1 |
| Patch canvas is patch-sized | 174×98 (was 580×326 — the bug) |
| Content matches the pixels underneath | mean abs diff **14.19 / 255** vs a reference `drawImage` of the same source rect, across 17 052 px |
| Strength slider | `data-mosaic-strength` 0.5 → 0.05 → 0.95, cells visibly coarse → fine |
| Remove | "Remove mosaic patch" → patch count 0, frame back to baseline |

`mosaic-1-pixel-default.png` → `mosaic-2-pixel-strength-005.png` (large blocks)
→ `mosaic-3-pixel-strength-095.png` (fine grid) → `mosaic-4-removed.png`.

Three real bugs were found and fixed: the patch canvas was sized to the whole
frame (~6× too coarse), the patch sampled the whole frame instead of its own
rect, and a 10 px border radius clipped the canvas so the preview never matched
the rectangular export.

## Motion FX — proven

| Check | Result |
| --- | --- |
| "+ Zoom" creates an effect | window `00:00.0 → 00:01.5`, card appears |
| Preview transform | `data-motion-fx="scale(1.1750)"` at the window midpoint |
| Screenshot | subject visibly punched in vs baseline |

`motionfx-0-baseline.png` vs `motionfx-1-zoom-scale-1.175.png`.

All eight effect types were also sampled through the real `motionFx` module in
the browser: zoom `scale(1.3119)`, shake `translate(-1.035%, 1.199%) rotate(-0.397deg)`,
spin `rotate(252deg) scale(1.08)`, pulse `scale(1.1270)`, wobble
`translate(-1.176%, -0.045%) rotate(2.989deg) scale(1.05)`, slide
`translate(-9%, 0) scale(1.02)`, bounce `translate(0, -1.854%) scale(1.009)`,
and the fade envelope is exactly `0 → 1 → 0` across the window.

Two real bugs fixed: the effect window was clamped to zero length when added
near the clip end (effects were stored but never sampled), and there was no
way to reach the window — added start/end fields and a **Preview** button that
seeks into it.

## Cutout — pipeline proven, engine blocked by the sandbox

| Check | Result |
| --- | --- |
| Overlay activates | `[data-testid=cutout-canvas][data-cutout-ready=true]` |
| Canvas | 580×326 |
| Backdrop | gradient navy `rgb(26,41,73)` at the corner (no person) |
| Person | real webcam pixels `rgb(131,82,73)` at centre (inside mask) |
| Screenshot | person over navy gradient, mask-shaped |

`cutout-1-gradient-backdrop.png`.

**Caveat, stated plainly:** the segmentation *engine* could not run in this
container. There is no WebGL at all here — ANGLE/SwiftShader fails with
`Internal Vulkan error (-3)`, and WebGL is unavailable under every flag
combination. Since no mask can be produced without a GPU, the
`getPersonMask` seam was driven with a deterministic elliptical mask so the
compositing path that consumes it is exercised for real. That proves the
preview compositing and blend, not the model inference.

Two real bugs were found and fixed anyway:

1. `public/mediapipe/selfie_segmentation/` was missing
   `selfie_segmentation_landscape.tflite`, the exact file `modelSelection: 1`
   requests, so the bundled offline engine could never initialise.
2. The Tasks-Vision segmenter hard-coded `delegate: 'GPU'`; it now falls back to
   the CPU delegate on machines without WebGL instead of failing.

To confirm the engine on a WebGL-capable machine, open the editor with a person
on screen and press **Enable cutout** — the console should *not* print
`[segmenter] unavailable`.

## Gate

- `npx tsc --noEmit` — clean
- `npm run smoke` — all tests pass
- `npm run build` — ✓ built
- `npm run verify` — 7/7, including both bundled segmentation wasm files (5.7 MB / 5.6 MB) and the model
