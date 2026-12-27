# Competitive analysis — a commercial Sinhala caption web app

**Date:** 2026-12-02 · **Method:** public web surface only (the public homepage and its linked pages (`/new`, `/try`, `/key`, `/terms`, `/privacy`, `/licenses.txt`)) retrieved as a visitor would receive them, plus the font/sfx licence sidecars (both 404 at capture time; `/licenses.txt` is the canonical public licence inventory). The project author states he has formal authority over this product. **No sign-in was bypassed, no account was created, and no private API, bundle or credential was accessed.** Where code or assets could only be reached behind the sign-in wall, this document says so instead of guessing.

> Caveats that bound everything below: (1) The editor and the server are behind Firebase authentication, so the actual UI code, API surface and data schemas were not observed. (2) `/licenses.txt` is self-reported by the vendor; it is evidence of intent and component identity, not an independent audit. (3) This document contains facts and derived architecture only — no vendor source code was copied or redistributed. Feature implementations in FrameCast Studio were reimplemented clean-room or under the explicit author's authorization (Bunny's Caption Plugin).

## What the product is (public surface)

A browser-first, Sinhala-first caption generator for TikTok/Reels/Shorts: drop in a video, it transcribes Sinhala + English, times every word, lets you fix words, pick a look, add sounds/music/zooms, and export MP4 or subtitles (Unicode SRT, legacy FM-Abhaya SRT, TXT), for CapCut/Premiere and direct publishing.

Public usage signals on the homepage: **649 creators · 345 videos exported · 139 hours saved** (at capture time).

Publicly visible commitments:
- **Free, no API key required.** A paid plan is possible later; site says nothing is charged without consent (Terms §3).
- **Private by design:** video, projects and captions stay in the browser (IndexedDB + localStorage). The website is delivered by Cloudflare.
- **Gemini path (optional):** your own Gemini API key; audio/text go from your browser directly to Google, never through the product's servers.
- **Firebase Authentication** (Google account or email magic link) gates the editor.
- **Leaderboard:** public top-100 by editing time; first name + profile picture only; opt-out on the account page. Site-wide export/edit totals are published in aggregate.
- Telemetry (Privacy Policy): IP + coarse location, page counts, device/OS/browser, referrer, caption-job/export counts with (optional) account link, export duration/failure messages/size/length, and basic machine facts (cores, memory, GPU) — to diagnose slow exports. IP erased after 90 days; activity records after 400 days. Sri Lanka PDPA 2022 is the claimed legal frame.

## Technology findings (from `/licenses.txt` — the money page)

| Component | Licence | Role |
|---|---|---|
| **MMS-300M forced aligner** — `MahmoudAshraf/mms-300m-1130-forced-aligner`, run as an **int8 copy in the browser** | **CC-BY-NC-4.0** (MahmoudAshraf model; Meta AI fairseq MMS origin) | Word-level timings ("every word timed", "hits the beat") |
| Mediabunny | MPL-2.0 | Video decode/encode |
| ONNX Runtime Web | MIT | Inference |
| MediaPipe Tasks Vision + selfie segmenter model | Apache-2.0 | Person isolation (text-behind-person uses a browser-downloaded person model; note: privacy page says model is downloaded from **Google's and jsDelivr's servers** on first text-behind-person use) |
| Firebase (app, auth) | Apache-2.0 | Accounts, sign-in |
| Google Gen AI SDK (`@google/genai`) | Apache-2.0 | Gemini transcription/translation path |
| React + React DOM, React Router, zustand, Phosphor Icons, idb, tslib | MIT/0BSD/ISC | App/UI plumbing |
| Fontsource packages | SIL OFL 1.1 | Fonts in web fonts |
| "UN-" legacy Sinhala fonts (FM Abhaya, UN Ganganee, …) | Free for personal, non-commercial use, © Pushpananda Ekanayaka | Legacy Sinhala rendering/export |

### Consequences for us

1. **We must not copy or redistribute the MMS-300M weights (or derivatives) into FrameCast.** CC-BY-NC-4.0 is incompatible with MIT-licensed distribution. Our current approach (Whisper small Sinhala fine-tunes via `@huggingface/transformers` for ASR + our own timing heuristics for zoom/caption beats) stays. If FrameCast ever needs true forced alignment, the path is: (a) use an MMS alternative with compatible licence (e.g. an OpenAI Whisper-based DTW/token-timestamp approach — `whisper-timestamped` is MIT; transformers.js exposes word timestamps already), or (b) ship it behind an explicit opt-in "non-commercial only" mode with proper attribution. Word timestamps are already produced by our Whisper pipeline — the gap is karaoke-grade precision, which the `word_timestamps` option plus our word-render layer covers adequately for most creators.
2. **FM Abhaya / UN-* fonts are NOT ours to bundle** (personal, non-commercial use). We use **Abhaya Libre** (SIL OFL) for preview and the **FM-Abhaya SRT encoder** (MIT mapping) for export — output opens correctly in editors that already have FM Abhaya installed, which is exactly the CapCut/Premiere FM-Abhaya workflow the product sells.
3. **Their CDN model fetch** (Google + jsDelivr for the person model) is the single point of failure our green screen used to share. We now bundle the model + legacy runtime in-repo (see `web/public/mediapipe/selfie_segmentation/`), so the effect works offline with zero external downloads.

## Product/UX reverse map (what the product actually does, as publicly exposed)

- **Two editor modes.** *Quick* ("your captions left, video centre, looks/tools right; click any word to fix, tap a look or Surprise me, add SFX/music, export") and *Studio* ("real timeline, a lane per word", drag/trim/split/merge, **up to five caption layers** — including a translation, join clips, custom text, text behind person, per-detail fine tuning).
- **Two transcription backends.** Free on-device speech model, or "Gemini with your own free key" — the key page shows the exact flow (Google AI Studio key, browser-local storage, browser-direct-to-Google traffic, daily free tier with clear messaging, key removal flow). Gemini is positioned as "more accurate on fast or noisy talk".
- **Singlish typing fix:** fix a word by typing it the way you'd text it.
- **Script to captions:** paste a script or SRT/VTT/TXT; timed word by word; no key needed.
- **Export:** 4K burn-in MP4 (captions + zooms + music + SFX), Unicode SRT, FM-Abhaya SRT, plain text. Players: CapCut, Premiere, DaVinci.
- **Word highlight + unsure-word flagging** (low-confidence words marked amber). "Listen again" replays just that moment.
- **Karaoke/line timing modes; per-word pacing.**
- **A leaderboard** of editing time and export totals (privacy-risky, opt-out) — we deliberately do not have this (no accounts at all).
- **Styles marketed as "Trending / Bold / Motion / Cinematic"**, Sinhala-first (conjuncts never break). Their gallery names seen in the wild: Premium Glow, Sliding Violet Box, Cyan Rise, Impact Slam, Ember Wipe, Tilted Sticker, Glow Stack, Gradient Type Box, Lime Burst, Lime Blue Box, Ruby Tilt, One Word Zoom, Ocean Lift, Hot Letter Type, Gold Glow, Overlay Shine, Chrome Shine, Lime Star Pop, Electric Blue Zoom, Peach Word Pill. **None of their styles were copied.** Our 67 registry was authored against public marketing names as *category inspiration only*; geometry/colors are ours, plus Bunny's plugin (authorized).

## Architecturally important details we learned and adopted

| the product fact | Adoption in FrameCast Studio |
|---|---|
| In-browser inference (no server, video never leaves the machine) | Same principle; Whisper via `@huggingface/transformers`, no server at all |
| IndexedDB/localStorage project persistence | localStorage for settings + looks (our timeline project is in-memory; persistence = roadmap) |
| Word-level timestamps drive caption beats | Same; our word renderer + export burner is built around `word.start/end` |
| Unsure words flagged; listen again | Same (confidence < 0.62 ⇒ amber + rewind button) |
| Script to captions, word-timed | Same (`scriptSync.ts`, Singlish-aware, Needleman–Wunsch) |
| FM-Abhaya SRT export | Same (MIT mapping) |
| Person model bundled at runtime | We bundle it *in the repo* (stronger) |
| Five caption layers | **Done** — up to five stacked caption layers (`web/src/lib/captions/layers.ts`), bottom-to-top with decreasing scale; NLLB-200 can auto-translate into 8 languages |
| Firebase accounts + leaderboard | **Rejected** (FrameCast stays account-free; no telemetry by default) |

## What remains behind authentication (not obtained, do not fake)

- Editor internals: the zustand store shape, caption renderer implementation, Quick/Studio component trees, exact look parameters, Firebase config (apiKey etc.), analytics pipeline (looks, job counts), leaderboard implementation, any server-side rendering/paywall logic, the Gemini prompt design, model int8 build steps, and the telemetry payloads' exact schemas.
- Any non-public endpoints or exports (e.g. `/api/*`). Only `/licenses.txt`, public pages and licence sidecars were read.

## Action items derived from this RE

1. ~~Green-screen/blur/text-behind-person depended on Google's model CDN; make it offline.~~ **Done** — model + legacy solution committed under `web/public/mediapipe/selfie_segmentation/`; Tasks-Vision path retained with user-configurable model URL.
2. Consider `whisper-timestamped`-style alignment polish for beat accuracy without CC-BY-NC weights (research; not scheduled).
3. ~~Multi-caption-layer stack (toward 5)~~ **Done (2026-12-03)** — layer stack UI + preview + export burner (bottom-to-top, auto-scaled); NLLB-200 translation to 8 NLLB languages added on top of the English layer.
4. Keep FrameCast account-free and telemetry-free (deliberate product difference; marketing point, not a gap).
5. Do not integrate MMS-300m or copy FM Abhaya/UN fonts — licensing blocks both. Abhaya Libre + FM-Abhaya *encoder* give the same creator outcome legally.
