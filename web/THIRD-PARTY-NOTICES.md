# Third-party notices

This file records every third-party work that FrameCast Studio Web actually
includes or links against, and the licence it is used under. If it is not listed
here, it is not used.

Provenance rules for this repository:

1. Code and assets are only added if their licence permits it **and** the licence
   is recorded here.
2. "Available on GitHub", "publicly downloadable" or "convertible with a free
   tool" is **not** a licence. A converted copy of an unlicensed work is still an
   unlicensed derivative.
3. Named visual style sets, template packs (`.mogrt`, `.aep`, `.prproj`) and
   branded preset collections are treated as third-party creative works. They are
   never ported, converted or re-implemented from their source files.

---

## Included

| Work | Used for | Licence | Notes |
|---|---|---|---|
| [@huggingface/transformers](https://github.com/huggingface/transformers.js) | In-browser Whisper / NLLB inference | Apache-2.0 | npm dependency |
| [@mediapipe/tasks-vision](https://github.com/google-ai-edge/mediapipe) | Selfie image segmentation (background blur, green screen, auto reframe) | Apache-2.0 | npm dependency |
| [@mediapipe/selfie_segmentation](https://github.com/google-ai-edge/mediapipe) | Offline fallback segmentation engine | Apache-2.0 | Bundled under `public/mediapipe/` |
| [omggif](https://github.com/deanm/omggif) | GIF overlay decoding | MIT | npm dependency |
| [lucide-react](https://github.com/lucide-icons/lucide) | Icon set | ISC | npm dependency |
| [React](https://github.com/facebook/react) | UI runtime | MIT | npm dependency |
| [Vite](https://github.com/vitejs/vite) | Build tooling | MIT | dev dependency |
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp) | Speech recognition engine | MIT | Referenced by upstream model docs; not vendored |
| [Silero VAD](https://github.com/snakers4/silero-vad) | Voice activity detection | MIT | Concept only; replaced by an in-house loudness gate |
| [OpenAI Whisper](https://github.com/openai/whisper) | Speech models | MIT | Model weights fetched at runtime |

### Fonts

All caption fonts are self-hosted through `@fontsource/*` (Google Fonts
distribution), each under the **SIL Open Font License 1.1**. They are bundled
with the build — no font CDN is contacted at runtime.

| Family | Package | Weights | Category |
|---|---|---|---|
| Anton | `@fontsource/anton` | 400 | Impact |
| Bebas Neue | `@fontsource/bebas-neue` | 400 | Impact |
| Archivo Black | `@fontsource/archivo-black` | 400 | Impact |
| Oswald | `@fontsource/oswald` | 300 / 500 / 700 | Impact |
| Montserrat | `@fontsource/montserrat` | 400 / 700 / 900 | Sans |
| Inter | `@fontsource/inter` | 400 / 600 | Sans |
| Poppins | `@fontsource/poppins` | 700 / 800 | Sans |
| Playfair Display | `@fontsource/playfair-display` | 400 / 500 | Serif |
| Pacifico | `@fontsource/pacifico` | 400 | Script |
| Caveat | `@fontsource/caveat` | 500 / 700 | Script |
| Noto Sans Sinhala | `@fontsource/noto-sans-sinhala` | 400 / 700 | Sinhala |

**Abhaya Libre** (OFL-1.1) and **Noto Serif Sinhala** (OFL-1.1) remain the
defaults for Sinhala script and FM-Abhaya SRT compatibility. No fonts from
third-party style packs are bundled, and no font is loaded from a CDN.

---

## Deliberately not included

**Bunnys Caption** (`uday629/Bunnys-Caption-Plugin`). That project carries no
licence file and states "© Bunnys Framelab. All rights reserved." It was
therefore **not** ported, converted, or reproduced in this repository.

An earlier revision of `web/src/lib/captions/styles.ts` contained 14 styles
described as "Bunny's Caption Plugin originals, authorized by the author", and
this file was missing entirely. No such authorization could be verified, so in
commit `<provenance-fix>` those styles were replaced with original designs
(category `Studio Signature`) and the claim was removed. Any remaining visual
similarity is generic caption convention — large type, outlines, glows, boxed
words, karaoke fill — which is a technique, not a copied design.

`.mogrt` files are Adobe After Effects template containers. Their format is
proprietary, and their *content* is separately copyrighted, so neither
conversion nor re-implementation from those files is performed here.

---

## Caption style catalogue

The `Impact & Motion` category (23 looks) uses a small effect engine
(`web/src/lib/captions/fx.ts`) implementing generic motion-graphics techniques —
ghost/echo stacking, light sweeps, per-line colour palettes, tilts,
strike-throughs and script underlines. These are conventional techniques,
implemented from scratch for this project.


All 121 styles in `web/src/lib/captions/styles.ts` and
`web/src/lib/captions/stylesExtended.ts` are original designs authored for this
studio. They are described by visual parameters (colour, stroke width, shadow
blur, backdrop shape, motion, highlight behaviour) rather than copied from any
other product.
