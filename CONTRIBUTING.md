# Contributing to FrameCast Studio

Thank you for improving FrameCast Studio. Contributions must preserve the MIT notices, local-first behavior, and reversible editing model.

## Before you start

- Read [Feature status](docs/FEATURE_STATUS.md) and [ROADMAP.md](ROADMAP.md) so planned work is not described as shipped.
- Use Node `22.22.1` and npm `10.9.4` where possible.
- For substantial capture/compositor changes, open an issue/design note first and identify the physical OS/GPU/device combinations you can test.
- Do not commit credentials, API keys, signing certificates, private recordings, transcripts, or user projects.

## Development workflow

```bash
git checkout main
git pull --ff-only origin main
git checkout -b feat/short-description
npm ci
npm run dev
```

Make focused changes. Add or update tests for behavior, including cancellation, missing dependencies, existing files, and destructive-action boundaries where relevant.

Required checks before a pull request:

```bash
npm run i18n:check
npm run lint
npm run docs:check
NODE_OPTIONS=--max-old-space-size=4096 npx tsc --noEmit
NODE_OPTIONS=--max-old-space-size=4096 npx tsc -p tsconfig.test.json --noEmit
npm test
npm run build-vite
```

If you change Voice Polish, also run the real FFmpeg integration test. If you change native capture/export, test the installed artifact on the affected OS; a browser preview is not enough.

## Feature requirements

### Document edits

- Keep automatic edits non-destructive and undoable.
- Declare every new document writer in `src/lib/ai-edition/store/documentWriteAudit.test.ts`.
- Background probes/imports must not create a user Undo step.
- Protect user-corrected text and ambiguous regions instead of guessing.

### Local media processing

- Never overwrite the source or an existing destination without an explicit, tested user decision.
- Use typed preload/IPC boundaries rather than exposing arbitrary shell execution to the renderer.
- Return actionable errors for missing executables, invalid media, cancellation, and failed writes.
- Verify real media when possible, not only mocked process arguments.

### Product and distribution

- Do not restore upstream update feeds, analytics tokens, Store identities, sponsor links, or release workflows.
- Keep FrameCast visible branding separate from compatibility identifiers such as `.openscreen` and `openscreen mcp`.
- Preserve Siddharth Vaddem/OpenScreen copyright and attribution notices.
- Review license compatibility before copying code or models from another project. In particular, do not mix copyleft code into this MIT tree without an explicit licensing decision.
- Mark unimplemented AI/avatar/sharing/watermark work as roadmap, not completed UI.

## Pull requests

Include:

1. The user-visible change and why it is needed.
2. The exact tests run and their results.
3. OS/hardware tested for native changes, and what remains untested.
4. Screenshots or exported frames for visual changes, with sensitive content removed.
5. Any network, privacy, project-format, or migration impact.

Rebase or resolve conflicts before merge. Keep the CI jobs green. By contributing, you agree that your contribution is licensed under the repository's MIT License.
