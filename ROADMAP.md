# FrameCast Studio roadmap

The priority is **Record → Clean → Review → Export**, with local processing and reversible edits wherever practical. Items below are proposals, not claims that a feature already works. No fixed release dates are assigned.

## 0.1.x — make the source preview dependable

- Run native capture, webcam, microphone/system audio, transcription, and export checklists on physical Windows, macOS, and Linux machines.
- Produce unsigned development packages first; then add distributor-owned signing/notarization.
- Add renderer smoke tests for Quick Clean and Voice Polish menu failures, cancellation, and missing-FFmpeg guidance.
- Add a native UI choice for Voice Polish Natural, Studio, and Podcast profiles, with a processing summary.
- Let Voice Polish optionally import the polished result into the active project without overwriting the original.
- Translate the new Quick Clean, Voice Polish, and upstream-provenance strings rather than relying on English fallback copy.
- Replace inherited store/signing metadata with real distributor-owned values only when those channels are ready.

## 0.2 — faster cleanup and branding

- Add per-track silence detection for separate microphone/system recordings.
- Add a review queue for proposed filler/silence cuts, adjustable pause thresholds, and configurable filler dictionaries.
- Preserve breath room and avoid cutting meaningful words across more languages and transcript qualities.
- Add saved watermark presets: image/text, opacity, size, position, safe margins, and aspect-ratio-aware placement.
- Add batch application of a watermark/style preset to multiple projects.
- Add optional SRT/VTT import and export without inventing word timings.
- Improve long-project export memory use and resumability.

## 0.3 — broader local AI suite

- Evaluate bundled Whisper models and whisper.cpp builds for easier offline installation and hardware acceleration.
- Add local speaker labels where model quality justifies the workflow.
- Extend camera background controls with clearer model download, privacy, and fallback states.
- Add an offline command palette for common edits: remove a pause, tighten a section, caption, blur, reframe, and export.
- Keep AI suggestions visible and undoable; never silently replace the source recording.

## Later — hosted or generative capabilities

These require explicit product, privacy, cost, and safety design before implementation:

- **AI avatars:** opt-in avatar creation/presentation, clear consent for uploaded likenesses, provenance labels, and local/self-hosted options where feasible.
- **Voice synthesis/digital double:** consent records, abuse safeguards, and a clear distinction between cleaned speech and synthesized speech.
- **Sharing:** a self-hostable library with authentication, access control, retention/deletion, and no required third-party cloud.
- **Review collaboration:** comments and approvals that do not expose source recordings by default.
- **Agent workflows:** stronger MCP previews, checkpoints, token/cost reporting, and frame-by-frame export verification.

## Distribution and updating

- Keep all release workflows distributor-neutral; never publish to OpenScreen's feeds, stores, sponsorship accounts, or analytics projects.
- Add update checks only after `FRAMECAST_GITHUB_REPOSITORY` and packaged update metadata point to the new project's own releases and the install/rollback path has been tested.
- Keep analytics off unless a distributor intentionally configures its own endpoint and documents the payload and opt-out.
- Maintain the exact upstream commit in `package.json` and preserve MIT notices while selectively reviewing upstream fixes.

## Explicit non-goals for the current preview

- Claiming an AI avatar, cloud library, voice clone, or one-click watermark workflow exists when it does not.
- Uploading recordings or transcripts by default.
- Requiring a paid API key for Quick Clean, Voice Polish, transcription, recording, editing, or export.
- Treating a browser preview or a green CI run as proof of native capture on every OS/GPU.
