# Security policy

## Supported version

FrameCast Studio `0.1.0` is a source preview. Only the latest commit on the new project's `main` branch should be considered for security fixes. There is no signed release or long-term support branch yet.

## Report a vulnerability

After this checkout is pushed to its new repository, use that repository's private vulnerability reporting/Security Advisory feature where available. Do not open a public issue for an exploitable vulnerability. If private reporting is unavailable, ask the repository owner for a private contact before sending details.

Include the affected commit, OS/architecture, reproduction steps, impact, and a minimal safe proof of concept. Do not attach private recordings, transcripts, API keys, signing material, or real user projects.

High-priority areas include:

- Renderer-to-main IPC and arbitrary command/file access
- Native capture helpers and media parsers
- MCP/CLI permissions and checkpoint/undo behavior
- External URL opening and updater/release validation
- Project/media path handling and overwrite protections
- BYOK credentials and diagnostic bundles

## Security expectations for contributors

Never expose arbitrary shell execution through preload. Validate paths and external URLs in the main process. Keep source/destination no-overwrite guarantees, explicit MCP permissions, safe update validation, and user consent for network/provider calls. Do not add hidden analytics or restore upstream service credentials.

Security fixes should include a regression test when the affected boundary can be tested safely.
