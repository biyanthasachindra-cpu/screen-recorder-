# Local media backend

A small Node service (`web/server/`) that gives the editor the two capabilities
a browser tab genuinely cannot provide on its own:

| Capability | Engine | Works offline | Status here |
| --- | --- | --- | --- |
| Video/image upscaling | bundled ffmpeg 9.x | yes | **available** |
| Text-to-speech | espeak-ng compiled to WASM | yes | **available** |
| Neural super-resolution | Real-ESRGAN ONNX | needs weights | **unavailable** |
| Colourisation | DeOldify | needs weights | **unavailable** |
| Talking head | Wav2Lip | needs weights | **unavailable** |

## Running it

```bash
cd web
npm run media        # the backend, on 0.0.0.0:5174
npm run dev          # the editor, on 0.0.0.0:4173
```

The editor reaches the backend through Vite's `/media/api` proxy, so every
browser request is same-origin and relative. The proxy is deliberately anchored
to `/media/api` — a bare `/media` prefix also matches `/mediapipe/*`, which would
route the segmentation model through the backend and break cutout.

Check it, doing real work rather than just a health ping:

```bash
npm run media:check
```

## Why some features are unavailable

This machine cannot reach `huggingface.co`, `raw.githubusercontent.com` or
GitHub release assets — only `github.com` metadata, `api.github.com`, npm and
PyPI respond. Neural weights are distributed through exactly the blocked hosts.

Rather than ship an "AI upscale" that is really a bicubic resize, the backend
measures what it has and reports it. `GET /media/api/capabilities` returns
`available: false` plus a reason for each missing capability, and the Models tab
shows the exact filename, size and licence needed to enable it.

### Enabling a neural feature

1. Obtain the weights named in `web/server/models.js`.
2. Place the file in `web/.media-data/models/`.
3. Reload the editor.

`/api/capabilities` flips the capability on and the job handlers use it. No code
change is required, and no capability is ever enabled by a claim alone.

## Upscaling: what it actually does

The chain is `hqdn3d` (denoise) → `scale` with lanczos → `cas`
(contrast-adaptive sharpen) → light `unsharp`.

It genuinely increases resolution and edge definition. Measured on the sample
clip at 640×360 → 1280×720, mean gradient magnitude rises **13.6%** over a plain
lanczos resize. It cannot invent detail that was not in the source — that is
what the neural path is for, and it is not available.

Audio is copied through untouched (`-c:a copy`) so an upscale never silently
re-mixes sound the user already balanced.

## Text-to-speech

espeak-ng is a formant synthesiser: clear, intelligible, robotic. It runs
entirely in-process with no network and no key. The UI labels it as synthetic
rather than implying a neural voice.

Supported voices: English (US/UK), Sinhala, Hindi, Tamil, Spanish, French,
German, Italian, Portuguese, Russian, Japanese, Korean, Mandarin.

Generated WAVs are decoded in the browser and enter the same voiceover path as
the hosted engine, so they play in the preview and are mixed into exports.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | liveness |
| GET | `/api/capabilities` | measured capability report |
| POST | `/api/jobs` | multipart upload, returns a job |
| GET | `/api/jobs/:id` | poll state and progress |
| GET | `/api/jobs/:id/output` | download the finished file |

Jobs run out of band: a long transcode never holds a connection open. Results
are swept after six hours, and uploads are capped at 512 MB.

## Safety

Everything stays on this machine. There are no outbound calls, no telemetry and
no API keys. Uploaded files are written under `web/.media-data/jobs/<id>/` and
deleted on expiry; that directory is gitignored.
