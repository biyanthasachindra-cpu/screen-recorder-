# Privacy and network behavior

FrameCast Studio is local-first, but “local-first” does not mean “never makes a network request.” This page separates local processing from optional downloads, provider calls, and distributor services.

## Local by default

These operations run on your computer:

- Screen/window, microphone, system-audio, and webcam capture
- Timeline editing, zooms, cursor effects, annotations, privacy masks, and compositing
- Quick Clean planning and trim creation
- Voice Polish FFmpeg processing
- Whisper transcription after the required runtime/model is installed
- Supported camera segmentation after its runtime/model is installed
- MP4/GIF export

Quick Clean and Voice Polish require no AI service or API key. Voice Polish reads the file you choose and writes a new destination; it does not upload or overwrite the source.

## Network requests you may intentionally trigger

| Action | What can leave the machine |
| --- | --- |
| Download/update a transcription, segmentation, aligner, FFmpeg, or ONNX runtime/model | A request to the relevant model/binary host. This is a download, not an upload of your recording. |
| Configure and use BYOK AI editing | Prompts and relevant transcript/project/edit context are sent to the selected provider or OpenAI-compatible endpoint. Provider retention and charges are governed by that provider. |
| Subtitle translation through a configured provider | The text/context required for that translation is sent to the configured provider. |
| Connect an MCP client | A local or configured client can invoke recording, document-edit, frame-inspection, and export tools according to the app's permission settings. |
| Explicitly open a repository/release web link | Your browser/OS makes the web request. |

Do not use hosted AI editing on confidential recordings until you understand the selected endpoint's data policy. Local transcription does not make a later hosted AI chat request local.

## Analytics

The upstream OpenScreen PostHog token is not shipped in FrameCast Studio. The usage-ping planner returns no event unless a distributor explicitly supplies `FRAMECAST_POSTHOG_TOKEN`; development, CI, `DO_NOT_TRACK`, and the local opt-out also suppress it.

The prepared FrameCast configuration supplies no such token, so the application and MCP startup do not send usage analytics. The anonymous-usage tray toggle is hidden when no distributor token is configured.

## Updates and repository links

Update checks are disabled unless `FRAMECAST_GITHUB_REPOSITORY` contains a valid distributor-owned `owner/repository`. This prevents a derivative build from interpreting an OpenScreen release as a FrameCast update.

The **Open OpenScreen upstream** menu item is a provenance link, not an update or support promise. The inherited export-time star prompt and Microsoft Store review route are disabled because their product identities belong to OpenScreen.

## Files and diagnostics

- Projects, recordings, transcripts, settings, and caches remain in local application/recording directories unless you export or copy them.
- `.openscreen`/`.framecast` project data can contain titles, transcript text, media paths, and editing decisions. Treat it as sensitive even when the media itself is stored separately.
- Exported MP4/GIF files can include anything visible or audible in the source, including notifications, cursor movement, names, and private background content. Review privacy masks and captions in the exported frames.
- Diagnostic bundles can contain logs, paths, OS/runtime details, and—in some error paths—project state. Inspect a bundle before attaching it to a public issue.
- Deleting a project file does not necessarily delete every recording, model, cache, exported file, or backup.

## Not included

There is no FrameCast cloud library, hosted sharing, collaboration backend, AI avatar upload service, voice-cloning service, or official telemetry/update endpoint in this preview.
