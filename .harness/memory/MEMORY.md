# FrameCast Studio — shared engineering memory

Add only durable facts that remain true for this derivative, with a date. Historical OpenScreen release procedures are not current FrameCast instructions.

## Product and provenance (2026-11-06)

FrameCast Studio derives from OpenScreen commit `bc8d0a03c4e0b8e2f6fb7f1d310377c8722212f7`. Preserve MIT notices and the recorded upstream commit. `.openscreen` remains canonical for compatibility; `.framecast` is an input alias. `docs/FEATURE_STATUS.md` is the authority on shipped vs roadmap features.

## Verification (2026-11-06)

The suite contains thousands of tests across renderer, main process, native bridge, scripts, and real opt-in media integration. Run focused tests while iterating and both TypeScript projects plus the full suite before delivery. Test typechecking can require `NODE_OPTIONS=--max-old-space-size=4096` on a small VM.

## Services (2026-11-06)

No upstream release publisher, analytics token, star/store prompt, or signing identity belongs in FrameCast. Update checks need `FRAMECAST_GITHUB_REPOSITORY`; analytics need `FRAMECAST_POSTHOG_TOKEN`. Both are disabled without explicit distributor configuration.

## Native builds (2026-11-06)

`npm run build-vite` does not build native helpers or an installer. Use target-OS platform builds with their SDKs and test installed artifacts on physical machines. Browser preview success is not native capture/export evidence.

## Code boundaries (2026-11-06)

Biome owns lint/format. Keep automatic edits non-destructive and undoable, and declare document writes in `documentWriteAudit.test.ts`. Quick Clean is transcript-gated and conservative. Voice Polish uses native dialogs and FFmpeg, stream-copies video, writes AAC audio, and never overwrites source/existing destinations.
