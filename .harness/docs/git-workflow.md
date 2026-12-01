# Git workflow for FrameCast Studio

## Branches and commits

- Default branch: `main`; use focused `feat/<short-name>` or `fix/<short-name>` branches.
- Keep upstream OpenScreen as a fetch-only `upstream` remote and the new project as `origin`.
- Use short imperative commit summaries and do not bypass hooks to hide a failing check.
- One pull request should address one concern without unrelated inherited-code refactors.

## Verification

Run focused tests while working, then the full source chain before merge:

- locale, Biome, and documentation checks
- application and test TypeScript projects
- full Vitest suite
- `npm run build-vite`
- real FFmpeg integration for Voice Polish changes
- physical native-device testing for capture/compositor changes

GitHub Actions runs on pushes/PRs to `main` with Ubuntu verification and an Ubuntu/Windows/macOS test matrix. GitLab CI provides Linux verification and tests. Neither publishes releases.

## Pull requests

Use `.github/pull_request_template.md`. State exact commands/results, untested surfaces, native OS/hardware, privacy/network effects, and document/Undo implications. Preserve MIT attribution and never add upstream service credentials.

## Releases

There is no automated RC/stable promotion flow. Build and test packages on their target OS, then upload deliberately to the new project's own Releases. Update and analytics integrations are disabled by default. See [release and secrets](../../technical-documentation/engineering/release-and-secrets.md) and [Git and CI](../../docs/GIT_AND_CI.md).
