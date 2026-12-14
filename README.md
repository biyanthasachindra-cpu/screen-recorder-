<p align="center">
  <img src="public/framecast.svg" alt="FrameCast Studio" width="112" />
</p>

# FrameCast Studio

**Local-first screen recording, polished demos, and key-free AI-assisted cleanup for Windows, macOS, and Linux.**

FrameCast Studio is a real Electron desktop application, not a mockup. Record a display or window with microphone/system audio and an optional webcam, then edit the result with automatic or manual zooms, cursor effects, captions, annotations, privacy masks, camera framing, and MP4/GIF export.

This repository is an MIT-licensed derivative of the community-maintained [OpenScreen](https://github.com/getopenscreen/openscreen), based on commit [`bc8d0a03c4e0b8e2f6fb7f1d310377c8722212f7`](https://github.com/getopenscreen/openscreen/commit/bc8d0a03c4e0b8e2f6fb7f1d310377c8722212f7). The original OpenScreen project was created by [Siddharth Vaddem](https://github.com/siddharthvaddem). See [Licensing and provenance](#licensing-and-provenance).

> **Project status:** source preview `0.1.0`. The recorder/editor and the new local cleanup tools are implemented. Signed installers, AI avatars, hosted sharing, and a one-click watermark preset are not release-ready. The exact capability boundary is in [Feature status](docs/FEATURE_STATUS.md); planned work is in [ROADMAP.md](ROADMAP.md).

## What is new in FrameCast Studio

### Local Quick Clean

Remove conservative spoken fillers (`um`, `uh`, `erm`, and similar) and pauses of at least 0.8 seconds using the transcript already produced on your machine.

- No API key, LLM, or network request.
- Creates ordinary non-destructive trim ranges in one undoable save.
- Protects user-corrected and synthesized words, existing cuts, ambiguous overlaps, and whole-clip removals.
- Repeating the command does not keep cutting the same regions.

In the editor, generate or confirm the transcript, then open **Auto enhance → Local Quick Clean**. Review the result and use **Undo** if a cut is not wanted.

### Voice Polish

Choose **FrameCast Studio → Voice Polish · local**, select an audio/video file, and choose a new destination. The Natural profile applies local FFmpeg denoising, filtering, dynamics processing, and loudness normalization.

- Writes 48 kHz AAC audio and stream-copies video without re-rendering it.
- Never overwrites the source or an existing destination.
- Studio and Podcast profiles are implemented and tested in the native processing layer; the current menu exposes Natural.
- Uses the packaged FFmpeg. In a source checkout you can set the inherited `OPENSCREEN_FFMPEG_PATH` environment variable to an executable such as `/usr/bin/ffmpeg`.

Voice Polish creates a new MP4; it does not silently replace media in an existing project.

## FrameCast Studio Web (browser edition) — new

An all-in-one, **browser-based** professional screen recorder, video editor and AI caption generator lives in [`web/`](web/) — with native
**Sinhala / English / mixed** caption support, 67 caption styles (53 built for this studio's feature set + 14 ported from Bunny's Caption
Plugin with the author's authorization), Whisper Sinhala ASR in-browser, Singlish→Sinhala transliteration, script↔audio
sync, bilingual caption layers, text-behind-person, auto background blur, green-screen export, up to 4K MP4 export,
Surprise Me one-click edits and an NSINA WER benchmark. See [`web/README.md`](web/README.md). Quick start:

```bash
cd web && npm install && npm run dev   # http://localhost:4173
```

The desktop app remains the primary native capture/export surface; the web edition is the zero-install companion.

## Recorder and editor capabilities

| Area | Available in this source tree |
| --- | --- |
| Capture | Native Windows Graphics Capture, macOS ScreenCaptureKit, Linux PipeWire/portal capture; browser-capture fallback on Linux |
| Audio/video | Display/window recording, microphone, system audio (OS-dependent), webcam file and picture-in-picture |
| Automatic polish | Cursor-driven automatic zoom, configurable manual zooms, cursor smoothing/size/click effects, motion blur |
| Timeline | Crop, trim, split/cut ranges, speed changes, snapping, waveform, audio tracks, voiceover |
| Visual design | Wallpapers, colors, gradients, image backgrounds, padding, aspect ratios, reusable style presets |
| Captions | On-device Whisper transcription, editable word-level transcript, caption styling and placement, translation support |
| Transcript editing | Delete or restore ranges through text, correct words, apply transcript-aware AI edits |
| Camera | Position, size, shape, mirroring, framing, and supported-device local background segmentation |
| Privacy and annotation | Blur/privacy regions, text, arrows, images, and animated text plates |
| AI assistant | BYOK chat editing through supported hosted providers or an OpenAI-compatible endpoint; nothing is enabled by default |
| Automation | Headless CLI and MCP tools for recording, project edits, frame inspection, and export |
| Export | GPU-composited MP4 (H.264) and GIF with CPU fallback, multiple resolutions/frame rates/aspect ratios |
| Projects | `.openscreen` remains canonical for compatibility; `.framecast` is accepted as an input alias |

The browser preview is only a renderer/UI preview. Native capture, native dialogs, FFmpeg, local transcription, and export require the Electron app.

## Run from source

### Prerequisites

- Git
- Node.js **22.22.1** and npm **10.9.4** (see `.nvmrc` and `package.json`)
- A graphical desktop session for the Electron app
- Platform permissions and native prerequisites described in [Development and packaging](docs/DEVELOPMENT.md)

```bash
# If you use nvm:
nvm install 22.22.1
nvm use 22.22.1

npm ci
npm run dev
```

`npm run dev` starts Vite and the Electron shell. Grant screen, microphone, and camera permissions when your OS asks.

For the browser-only renderer preview:

```bash
npm run dev:web
```

The development checkout prepared for this delivery is at `/home/user/framecast-studio`; on that machine, run:

```bash
cd /home/user/framecast-studio
npm run dev
```

A display is required. A headless SSH/container session cannot demonstrate native screen capture by itself.

## Verify

```bash
npm run i18n:check
npm run lint
npm run docs:check

# The test TypeScript project can need more than Node's default heap on small VMs.
NODE_OPTIONS=--max-old-space-size=4096 npx tsc --noEmit
NODE_OPTIONS=--max-old-space-size=4096 npx tsc -p tsconfig.test.json --noEmit

npm test
npm run build-vite
```

On Windows PowerShell, set the heap for one command like this:

```powershell
$env:NODE_OPTIONS="--max-old-space-size=4096"; npx tsc -p tsconfig.test.json --noEmit
```

To run the real Voice Polish media test with an installed FFmpeg:

```bash
# Linux example
FRAMECAST_FFMPEG_TEST_PATH=/usr/bin/ffmpeg \
  npx vitest --run electron/media/voicePolish.test.ts electron/media/voicePolish.integration.test.ts
```

The integration test generates a real H.264/AAC fixture, creates and fully decodes the polished MP4, and verifies that the source hash is unchanged. Without `FRAMECAST_FFMPEG_TEST_PATH`, that opt-in test is skipped.

## Build packages

Native packages must be built on their target OS with the native toolchain installed:

```bash
# On macOS
npm run build:mac

# On Windows
npm run build:win

# On Linux with PipeWire/Rust/native prerequisites
npm run build:linux
```

These are full native builds, not cross-compiled downloads. See [Development and packaging](docs/DEVELOPMENT.md) before running them. No signed FrameCast installers are included in this source delivery.

## Push this checkout to your new repository

The existing `upstream` remote is fetch-only for provenance. Create an **empty** GitHub or GitLab project first, then substitute your account/namespace below. Do not initialize it with a README, license, or `.gitignore` if you want a simple fast-forward push.

### GitHub

```bash
cd /home/user/framecast-studio
git remote add origin https://github.com/<YOUR_ACCOUNT>/framecast-studio.git
git push -u origin main
```

### GitLab

```bash
cd /home/user/framecast-studio
git remote add origin https://gitlab.com/<YOUR_NAMESPACE>/framecast-studio.git
git push -u origin main
```

If `origin` already exists, inspect it with `git remote -v` and use `git remote set-url origin <NEW_URL>` rather than adding a duplicate. CI and upstream-sync instructions are in [Git and CI](docs/GIT_AND_CI.md).

## Privacy and network behavior

- Recording, editing, Quick Clean, Voice Polish, transcription, and export run locally. Model downloads are network operations, but transcription itself does not upload your recording.
- BYOK AI editing sends the content required by the selected provider only after you configure and use that provider. Review provider settings before using confidential material.
- FrameCast does **not** ship the upstream PostHog token. Usage analytics are inert unless a distributor deliberately configures its own `FRAMECAST_POSTHOG_TOKEN`.
- Update checks are disabled unless `FRAMECAST_GITHUB_REPOSITORY` explicitly names a distributor-owned `owner/repository`; there is no inherited OpenScreen release feed.
- The export-time upstream star/store prompt is disabled. **Open OpenScreen upstream** is only a provenance link.
- There is no built-in cloud upload/sharing service.

See [Privacy](docs/PRIVACY.md).

## Licensing and provenance

FrameCast Studio is available under the [MIT License](LICENSE). The copyright notices for Siddharth Vaddem and OpenScreen contributors are retained, and FrameCast's notice is added rather than replacing them. `package.json` records the exact upstream repository and commit. Third-party notices are in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

Some internal identifiers, the `.openscreen` project schema, CLI/MCP names, native crate names, and compatibility environment variables intentionally retain OpenScreen terminology. That preserves document/tool compatibility; it does not make FrameCast builds official OpenScreen releases. Do not publish them under upstream store identities or release feeds.

## Documentation

- [Feature status](docs/FEATURE_STATUS.md)
- [Roadmap](ROADMAP.md)
- [Development and packaging](docs/DEVELOPMENT.md)
- [Git and CI](docs/GIT_AND_CI.md)
- [Privacy](docs/PRIVACY.md)
- [Contributing](CONTRIBUTING.md)
- [License](LICENSE)

`technical-documentation/` contains inherited engineering notes. They are useful for understanding the architecture, but product names, issue numbers, release processes, and historical results in those notes refer to upstream OpenScreen unless a page explicitly says otherwise.
