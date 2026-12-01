# Development and packaging

## Architecture at a glance

FrameCast Studio uses the inherited OpenScreen architecture:

- **Electron main process (`electron/`)**: windows, OS permissions, native capture sessions, dialogs, local files, FFmpeg, transcription processes, MCP/CLI, and export orchestration.
- **Typed preload bridge (`electron/preload.ts`, `electron/electron-env.d.ts`)**: the renderer's explicit native API surface.
- **React/TypeScript renderer (`src/`)**: recorder UI, project editor, timeline, captions, settings, and AI-assisted editing.
- **Document store (`src/lib/ai-edition/`)**: versioned project schema, transcripts, undo/redo, trim mapping, and document-write auditing.
- **Native helpers (`electron/native/`)**: ScreenCaptureKit, Windows Graphics Capture, PipeWire, cursor and audio support.
- **Rust compositor (`crates/`)**: platform rendering/export backends and native addon.

Quick Clean is a pure document operation before its single undoable save. Voice Polish is deliberately outside the project document: it takes an input file and creates a separate output file through native dialogs.

## Local setup

Use the exact versions declared by the repository where possible:

```bash
nvm install 22.22.1
nvm use 22.22.1
node --version
npm --version
npm ci
```

The package declares npm `10.9.4`. Newer Node/npm installations may work, but native packaging should use the declared versions so results match CI.

Start the desktop shell:

```bash
npm run dev
```

Start only the browser renderer:

```bash
npm run dev:web
```

The browser mode cannot supply Electron native APIs. It is useful for layout and UI inspection, not for validating screen capture, native dialogs, transcription, FFmpeg, or export.

## Useful source checks

```bash
npm run i18n:check
npm run lint
npm run docs:check
NODE_OPTIONS=--max-old-space-size=4096 npx tsc --noEmit
NODE_OPTIONS=--max-old-space-size=4096 npx tsc -p tsconfig.test.json --noEmit
npm test
npm run build-vite
```

`build-vite` creates `dist/` and `dist-electron/`; it does not create an installer or manufacture missing native binaries. On a small VM, TypeScript can exceed Node's default heap. The `NODE_OPTIONS` value above is a build-memory setting, not an application requirement.

Run focused tests while iterating:

```bash
npx vitest --run src/lib/ai-edition/timeline/quick-clean.test.ts
npx vitest --run electron/media/voicePolish.test.ts
npx vitest --run src/lib/ai-edition/store/documentWriteAudit.test.ts
```

A new document write must be declared in `documentWriteAudit.test.ts` with its actual trigger (`gesture`, `automatic`, `forwarded`, or `unrecorded`). This is intentional protection against background writes polluting Undo.

## Real Voice Polish verification

Install FFmpeg through your platform package manager, or use another trusted executable, then run:

```bash
FRAMECAST_FFMPEG_TEST_PATH=/path/to/ffmpeg \
  npx vitest --run electron/media/voicePolish.test.ts electron/media/voicePolish.integration.test.ts
```

The test generates a temporary H.264/AAC source, runs the actual processor, fully decodes the output, checks that it is non-trivial in size, and compares SHA-256 hashes of the source before and after. It does not use a fixture in your project or overwrite an existing destination.

For the development UI, the existing resolver also accepts:

```bash
OPENSCREEN_FFMPEG_PATH=/path/to/ffmpeg npm run dev
```

The variable name is retained for native-pipeline compatibility.

## Native prerequisites by platform

### Windows

Build on Windows, in a Developer PowerShell/environment with:

- Visual Studio C++ Build Tools and a Windows SDK
- CMake and Ninja
- Rust MSVC toolchain and LLVM/libclang
- The FFmpeg/native downloads performed by the build scripts

```powershell
npm run build:win
```

For ARM64, use an ARM64 host and `npm run build:win:arm64`; the native downloads provision for the host architecture. `npm run build:win:store` additionally needs real Partner Center identity and signing configuration. The placeholder AppX identity in this derivative is not a publishable Store identity.

Do not substitute generic `npm run build` after editing the compositor: the platform command rebuilds and checks native artifacts that the generic command does not proactively rebuild.

### macOS

Build on macOS with full Xcode, Swift/SwiftPM, Rust, and the native libraries fetched/built by the scripts:

```bash
npm run build:mac
```

Screen recording, system audio, microphone, camera, and accessibility permissions must be tested through macOS privacy settings. Signing and notarization require your own Apple Developer credentials; no upstream credentials belong in this repository.

### Linux

Install the host compiler/Rust/native dependencies, PipeWire and `xdg-desktop-portal` with the backend appropriate to your desktop, plus packaging tools required by electron-builder. Then run:

```bash
npm run build:linux
```

The build produces AppImage/deb/pacman/rpm targets. Actual capture requires a running graphical session and portal permission. Wayland click capture may require additional input-device permission. Test both your desktop's native portal path and any browser fallback you intend to support.

For deeper inherited native-build rationale, see `technical-documentation/engineering/build-and-packaging.md`. Its historical release/update examples refer to OpenScreen and are not FrameCast release instructions.

## Native test scripts

The repository retains platform-specific scripts for real devices, including Windows WGC audio/webcam/cursor checks, macOS Swift/audio tests, and Linux PipeWire audio tests. List them with:

```bash
node -e "console.log(require('./package.json').scripts)"
```

Run only the scripts appropriate to the host OS and attached hardware. These tests can access real screens, microphones, cameras, or input devices; read the script header first.

## Packaging and distribution rules

1. Build each platform on that platform and test the actual installed artifact.
2. Do not point `publish`, update metadata, AppX identity, package managers, or download links at OpenScreen.
3. Do not enable update checks until `FRAMECAST_GITHUB_REPOSITORY` identifies your own repository and the generated update metadata has been inspected.
4. Do not reuse upstream signing identities, Apple notary profiles, Store product IDs, analytics tokens, sponsor accounts, or Discord release bots.
5. Keep `LICENSE` and third-party notices in every distributed package.
6. Inspect bundled FFmpeg/license artifacts generated by the native build; do not casually replace an LGPL build with a GPL build.
7. Verify native helper/compositor freshness and packaged dynamic-library loading on a clean machine.

There are no signed FrameCast installers or official release feeds in this checkout.
