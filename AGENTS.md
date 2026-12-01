# AGENTS.md

FrameCast Studio is an MIT-licensed Electron + React + TypeScript screen recorder/editor derived from maintained OpenScreen, with native capture helpers and a Rust compositor. This file is the canonical guide for coding agents in this derivative.

## Read first

- `README.md`: setup, capabilities, and new-remote commands
- `docs/FEATURE_STATUS.md`: implemented vs partial vs roadmap
- `docs/DEVELOPMENT.md`: native build requirements
- `docs/PRIVACY.md`: network and analytics boundaries
- `ROADMAP.md`: unimplemented AI/avatar/sharing/watermark work

Do not present a roadmap feature as shipped. Do not treat inherited documentation or historical test results as evidence about a FrameCast package.

## Setup and checks

Use npm, Node `22.22.1`, and npm `10.9.4`; the lockfile and native rebuilds depend on npm's tree.

- Install: `npm ci`
- Desktop development: `npm run dev` (requires a graphical session)
- Browser-only UI: `npm run dev:web` (no native capture/FFmpeg/export validation)
- Targeted tests: `npx vitest --run <path>`
- Full tests: `npm test`
- App types: `npx tsc --noEmit`
- Test types: `npx tsc -p tsconfig.test.json --noEmit`
- Lint/format: `npm run lint` / `npm run lint:fix`
- Locales: `npm run i18n:check`
- Documentation links: `npm run docs:check`
- Web/Electron bundles without an installer: `npm run build-vite`

The test TypeScript project can need `NODE_OPTIONS=--max-old-space-size=4096` on small machines. Run both TypeScript projects: test files are excluded from the root config.

## Code style

- Strict TypeScript; avoid new `any` and match surrounding idioms.
- React function components and top-level hooks.
- Biome owns lint and format: tabs, double quotes, 100-column width.
- Use the typed preload bridge; never expose arbitrary shell execution to renderer code.
- Keep changes focused and tested in the same package. Do not refactor unrelated inherited code.

## Non-negotiable product boundaries

- Preserve Siddharth Vaddem/OpenScreen MIT notices and the upstream commit in `package.json`.
- `.openscreen` remains the canonical compatibility format; `.framecast` is an accepted alias.
- Internal OpenScreen/Axcut identifiers may remain for compatibility, but visible branding is FrameCast Studio.
- Never restore upstream update feeds, PostHog tokens, star/store prompts, sponsor links, signing identities, or release workflows.
- Updates require an explicit distributor `FRAMECAST_GITHUB_REPOSITORY`; analytics require an explicit distributor `FRAMECAST_POSTHOG_TOKEN`.
- Quick Clean and Voice Polish stay local and key-free.
- Never overwrite a source recording or an existing Voice Polish destination.
- New AI/automatic document edits must be reviewable and undoable.

## Document edits and Undo

Every write reached through `saveDocument`, `setDocument`, or direct project-store state replacement must be declared in `src/lib/ai-edition/store/documentWriteAudit.test.ts`.

Choose the trigger honestly: explicit user gesture, automatic/background write, forwarded caller decision, or unrecorded restore. A background probe or automatic import must not become the user's next Undo. Run the audit after changing a writer.

Quick Clean protects user-corrected/synthesized words, existing cuts, ambiguous partial overlaps, and whole-clip removals. Preserve those constraints.

## Native media work

Voice Polish argument mocks are not enough for a media-processing change. Run:

```bash
FRAMECAST_FFMPEG_TEST_PATH=/path/to/ffmpeg \
  npx vitest --run electron/media/voicePolish.test.ts electron/media/voicePolish.integration.test.ts
```

The integration test generates and decodes real media and verifies the source hash is unchanged.

Native capture/compositor changes require testing on the affected physical OS/hardware and, for packaging changes, the installed artifact. `npm run build-vite` does not build native helpers or create an installer. Use `build:win`, `build:mac`, or `build:linux` only on the appropriate host with its native toolchain.

If a computer-use/desktop tool is not available, state that native interactive testing was not run. Never mark it passed based on a browser preview or injected Playwright click.

## Tests

Run focused tests while iterating and the full suite once before delivery. Add regression tests for every new behavior, especially path safety, cancellation, missing tools, existing destinations, undo/history, and platform conditionals.

A DOM test opts into jsdom with `// @vitest-environment jsdom`. Platform-conditional behavior must pin the platform rather than relying on the CI host.

Synchronize Radix dismissal-layer effects in tooltip tests instead of deleting Escape/accessibility assertions.

## Git and CI

Branch from `main`, use short imperative commits, and keep upstream fetching separate from the new `origin`. Do not push to `upstream`.

GitHub CI verifies Ubuntu and tests Ubuntu/Windows/macOS. GitLab CI verifies/tests Linux and includes real FFmpeg coverage. Neither publishes releases. Native packages remain a deliberate target-OS build and QA step.

See `docs/GIT_AND_CI.md` before changing remotes, workflows, updates, or release metadata.
