# FrameCast Studio feature status

This page distinguishes inherited functionality, FrameCast changes, partial implementations, and roadmap items. “Implemented” means the code path exists in this repository; it does not mean every OS/GPU/device combination has been certified.

## Implemented — FrameCast additions

| Feature | Status and boundary | Main code |
| --- | --- | --- |
| Local Quick Clean | Implemented in the timeline Auto enhance menu. Uses an existing local transcript to add conservative, non-destructive trims for fillers and pauses ≥0.8 s. One click is one undoable save. | `src/lib/ai-edition/timeline/quick-clean.ts`, `src/components/ai-edition/v4/V4Timeline.tsx` |
| Voice Polish — Natural | Implemented end to end: app menu → typed preload API → native dialogs → FFmpeg → new MP4. Local denoise/filter/compression/loudness processing, copied video, 48 kHz AAC audio. | `electron/media/voicePolish.ts`, `electron/ipc/handlers.ts`, `electron/preload.ts` |
| Voice Polish — Studio/Podcast | Native profiles and argument tests exist. The current UI chooses Natural; profile selection is a follow-up. | `electron/media/voicePolish.ts` |
| FrameCast identity | Package/app ID, visible wordmark, About/copyright, locale-visible names, favicon, native icons, and AppX artwork updated. | `package.json`, `electron-builder.json5`, `public/`, `icons/`, `build/appx/` |
| Project-file alias | `.framecast` is accepted when opening/dropping a project. `.openscreen` remains canonical for compatibility. | `electron/ipc/handlers.ts`, `src/components/ai-edition/EditorEmptyState.tsx` |
| Derivative-safe services | Upstream release automation removed; update feed disabled without explicit distributor configuration; upstream analytics token removed; inherited export star/store prompt disabled. | `electron/update-checker.ts`, `electron/usage-ping.ts`, `electron/main.ts` |
| Distributor-neutral CI | GitHub Actions and GitLab CI run source checks/tests; Ubuntu CI can run the real FFmpeg test. No publishing secrets are required. | `.github/workflows/ci.yml`, `.gitlab-ci.yml` |

## Implemented — inherited and retained

| Area | Capability | Important limits |
| --- | --- | --- |
| Screen recording | Window/display capture on Windows, macOS, and Linux | OS permissions and native helpers are required; Linux fallback has fewer capabilities |
| Audio | Microphone and OS-dependent system audio | Linux system audio expects PipeWire; device/portal behavior varies |
| Webcam | Separate webcam capture and picture-in-picture | Device permission and format support vary |
| Zoom | Automatic cursor/click-driven zoom plus editable manual regions | Automatic suggestions should still be reviewed |
| Cursor | Size, smoothing, shape, click effects, and post-record path smoothing | Linux click capture may need input-device permissions |
| Editing | Crop, trim ranges, splits/cuts, speed, audio tracks, voiceover, waveform, snapping | Long-project memory use remains a roadmap concern |
| Captions | Local Whisper transcription, word editing, caption layout/styling, translation support | First use may download models; accuracy depends on audio/language |
| Transcript cuts | Text-driven removal/restoration and word correction | Quick Clean additionally requires usable word timings |
| AI editor | Chat-driven document edits with supported BYOK providers and OpenAI-compatible endpoints | Network/provider charges apply only when configured and used |
| MCP/CLI | Programmatic record/edit/inspect/export workflows | Compatibility identifiers still use `openscreen`; MCP permissions should stay deliberate |
| Camera segmentation | Local subject segmentation/background handling on supported configurations | Requires the appropriate ONNX runtime/model and hardware support; not a universal green-screen guarantee |
| Privacy | Blur/privacy masks in the compositor | Always inspect exported frames before sharing sensitive content |
| Annotations | Text, arrows, images, and animation presets | A manually placed image/text can act as a watermark, but there is no dedicated watermark preset manager |
| Visual presets | Backgrounds, gradients, wallpapers, padding, layout, aspect ratio, reusable style presets | Preset compatibility follows the inherited document schema |
| Export | MP4/H.264 and GIF, GPU compositor with CPU fallback | Codec/GPU support and speed vary by machine |
| Localization | 15 inherited locales plus FrameCast-visible product names and new English fallback strings | New feature copy is not professionally translated in every locale |

## Partial or compatibility-only

| Item | Current state |
| --- | --- |
| Watermarking | Possible manually with image/text annotations. Saved watermark presets, one-click placement, and batch application are not implemented. |
| Voice cleanup in a project | Voice Polish exports a new file. It does not yet replace/relink the active clip or process only a selected timeline range. |
| Filler languages | The built-in conservative filler list is English-oriented. Pause detection is language-independent; custom planner filler lists are testable in code but not yet exposed in settings. |
| `.framecast` files | Accepted as an alias on input. Save/export defaults remain `.openscreen` so existing tools continue to work. |
| Microsoft Store/AppX | FrameCast artwork and placeholder identity fields exist, but a distributor must supply real Partner Center identity/signing values. No Store package is published. |
| Auto-update | Implementation is retained, but disabled by default to prevent upgrading to upstream OpenScreen. A distributor must configure and test its own feed before offering it. |
| Nix/AppStream/store metadata | Inherited distribution metadata is not a signed or validated FrameCast release channel. |

## Not implemented — roadmap, not hidden claims

- AI avatar generation or avatar-driven presentation.
- Text-to-speech digital double/voice cloning.
- Hosted sharing, self-hosted cloud library, comments, or collaborative review.
- A dedicated watermark preset and batch-branding workflow.
- A one-click, fully automatic “publish polished video” pipeline with quality review.
- Signed/notarized FrameCast binaries and an official download site.
- Guaranteed support for every Linux compositor, GPU, webcam, and audio device.

See [ROADMAP.md](../ROADMAP.md) for the proposed delivery order.

## Verification included in the source

- Unit tests for Quick Clean planning, idempotence, protection rules, and trim generation.
- Unit tests for Voice Polish profiles, argument construction, path safety, and failure handling.
- Opt-in real FFmpeg integration that produces and decodes an MP4 and compares the source SHA-256 before/after.
- Thousands of inherited renderer/main/native-bridge tests, including document-write/undo auditing.
- Renderer and test TypeScript projects, locale-key validation, Biome checks, documentation-link checks, and a Vite production build.
- GitHub Actions test matrix for Ubuntu, Windows, and macOS; GitLab Linux jobs.

Native screen/webcam/microphone capture and packaged-app behavior still need manual testing on physical installations of each target OS. A green web build is not evidence that OS capture permissions or GPU encoding work on every machine.
