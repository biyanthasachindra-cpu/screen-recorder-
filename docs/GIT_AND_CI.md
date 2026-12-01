# Git, GitHub, GitLab, and CI

## Repository layout

The checkout retains OpenScreen's Git history for provenance and has an `upstream` remote for fetching only. FrameCast changes are made on `main`. Your new project should be added as `origin`; do not push to `upstream`.

Check the current state:

```bash
cd /home/user/framecast-studio
git status
git branch --show-current
git remote -v
git log -1 --oneline
```

## Push to a new GitHub repository

Create an empty repository named `framecast-studio` in GitHub. For the simplest push, do not add a separate README, `.gitignore`, or license during creation.

```bash
cd /home/user/framecast-studio
git remote add origin https://github.com/<YOUR_ACCOUNT>/framecast-studio.git
git push -u origin main
```

Replace `<YOUR_ACCOUNT>` with the actual user or organization. If you already created `origin`, use:

```bash
git remote set-url origin https://github.com/<YOUR_ACCOUNT>/framecast-studio.git
git push -u origin main
```

SSH equivalent:

```bash
git remote set-url origin git@github.com:<YOUR_ACCOUNT>/framecast-studio.git
git push -u origin main
```

## Push to a new GitLab project

Create an empty GitLab project, then run:

```bash
cd /home/user/framecast-studio
git remote add origin https://gitlab.com/<YOUR_NAMESPACE>/framecast-studio.git
git push -u origin main
```

For a subgroup, include the full path, for example `my-group/video-tools/framecast-studio`. SSH equivalent:

```bash
git remote set-url origin git@gitlab.com:<YOUR_NAMESPACE>/framecast-studio.git
git push -u origin main
```

## GitHub Actions

`.github/workflows/ci.yml` has read-only repository permissions and no publishing jobs:

- Ubuntu: locale checks, Biome, documentation links, application/test TypeScript, and the production Vite build.
- Ubuntu, Windows, and macOS: the Vitest suite.
- Ubuntu: installs FFmpeg and enables the real Voice Polish integration test through `FRAMECAST_FFMPEG_TEST_PATH=/usr/bin/ffmpeg`.

It runs for pushes and pull requests targeting `main`, and can be started manually with **Run workflow**. No tokens beyond the normal read-only `GITHUB_TOKEN` are needed.

Recommended repository settings after the first successful run:

1. Protect `main`.
2. Require a pull request before merging.
3. Require the verify job and all three test jobs.
4. Require branches to be up to date before merging.

The workflow deliberately has no release, Homebrew, winget, Microsoft Store, Flathub, AUR, Nix, Discord, sponsorship, or upstream synchronization jobs.

## GitLab CI

`.gitlab-ci.yml` provides equivalent Linux source verification and test stages using Node `22.22.1`:

- `verify`: locales, lint, docs, both TypeScript projects, and the Vite build.
- `unit-and-integration-tests`: the standard test suite.
- `real-ffmpeg-test`: installs FFmpeg and runs the actual Voice Polish encode/decode test.

The npm cache is keyed by `package-lock.json`. GitLab's default Linux pipeline does not claim to certify Windows/macOS native capture. Add your own Windows/macOS runners and native packaging jobs only when you can maintain their toolchains and secrets.

## Safe upstream updates

Fetch and inspect rather than blindly pulling:

```bash
cd /home/user/framecast-studio
git fetch upstream
git log --oneline main..upstream/main
git diff --stat main..upstream/main
```

Cherry-pick a reviewed fix:

```bash
git cherry-pick <UPSTREAM_COMMIT>
```

Or merge deliberately after reviewing the diff and resolving FrameCast-specific files. After any upstream update, inspect at least:

- `LICENSE`, copyright, `package.json`, and `electron-builder.json5`
- updater/repository/analytics/store URLs
- app icons, product names, and locale strings
- `.openscreen`/`.framecast` compatibility and document migrations
- CI/release workflows and newly introduced secrets
- Quick Clean, Voice Polish, and document-write audit tests

Run the complete verification chain again before pushing.

## Release policy for this preview

There is no automated FrameCast publisher in this checkout. Build artifacts locally on each target OS, test the installed package, and upload them manually to your own repository's Releases if desired. Keep packages unsigned and clearly labeled as development builds until you configure your own signing/notarization.

Update checks are disabled by default. `FRAMECAST_GITHUB_REPOSITORY=owner/repository` enables the inherited checker for that repository, but enabling the menu is not sufficient evidence that packaged updates are safe: electron-builder metadata, code signing, install permissions, rollback, and the actual installer must also be tested.

Do not reintroduce upstream `.github` release workflows or analytics constants during a merge.
