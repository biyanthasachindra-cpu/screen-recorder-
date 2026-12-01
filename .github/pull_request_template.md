## What changed and why

<!-- Link the issue and describe the user-visible behavior. -->

## Verification

<!-- Paste exact commands and results. State what was not tested. -->

- [ ] `npm run i18n:check`
- [ ] `npm run lint`
- [ ] `npm run docs:check`
- [ ] Application and test TypeScript checks
- [ ] `npm test`
- [ ] `npm run build-vite`
- [ ] Real FFmpeg test for Voice Polish changes
- [ ] Installed-artifact/native-device testing for capture or compositor changes

## Impact and boundaries

- [ ] New document writes are declared in `documentWriteAudit.test.ts` and Undo behavior is correct.
- [ ] Source/destination overwrite, cancellation, missing-tool, and failure behavior is safe.
- [ ] Network/privacy/provider implications are documented.
- [ ] No credentials, private media, upstream analytics tokens, update feeds, or release identities were added.
- [ ] MIT attribution and third-party license notices are preserved.
- [ ] Feature status/roadmap accurately distinguish implemented and planned work.

## Screenshots or exported frames

<!-- Remove sensitive content. -->
