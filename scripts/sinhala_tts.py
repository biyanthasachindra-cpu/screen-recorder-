#!/usr/bin/env python3
"""
Sinhala TTS helper — synthesise Sinhala voiceovers with the two models requested for
this project, then import the resulting WAV into FrameCast Studio Web / Desktop.

Engines
  piper  intellisr/sinhala-tts-piper-v1   (fast, CPU-friendly, VITS-based)
  f5     tharindumihi/tts-si-F5-TTS      (flow-matching, highest quality; GPU recommended)

Install
  pip install huggingface_hub
  pip install piper-tts          # for --engine piper
  pip install f5-tts             # for --engine f5

Examples
  python scripts/sinhala_tts.py --engine piper \
      --text "අපි අද කතා කරන්නේ සිංහල කැප්ෂන් ගැන" \
      --out sinhala-voice.wav

  python scripts/sinhala_tts.py --engine f5 \
      --text "ඔයාගේ වීඩියෝවට සිංහල කටහඬ එකතු කරන්න" \
      --out sinhala-voice-f5.wav

The models are public on the Hugging Face hub; both are downloaded on first use and
cached under ~/.cache/huggingface. No local model files are required up front.
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

PIPER_REPO = "intellisr/sinhala-tts-piper-v1"
F5_REPO = "tharindumihi/tts-si-F5-TTS"


def fail(message: str) -> "NoReturn":  # type: ignore[name-defined]
    sys.stderr.write(f"error: {message}\n")
    sys.exit(1)


def ensure_hf_hub():
    try:
        import huggingface_hub  # noqa: F401
    except ImportError:
        fail("huggingface_hub is missing. Run: pip install huggingface_hub")


def run_piper(text: str, out: Path) -> None:
    ensure_hf_hub()
    from huggingface_hub import snapshot_download

    try:
        import piper  # noqa: F401
    except ImportError:
        fail("piper-tts is missing. Run: pip install piper-tts")

    print(f"Downloading Piper voice from {PIPER_REPO} …")
    model_dir = Path(snapshot_download(repo_id=PIPER_REPO))
    onnx_files = sorted(model_dir.rglob("*.onnx"))
    if not onnx_files:
        fail(f"No .onnx voice found in {PIPER_REPO} (looked in {model_dir})")
    model_path = onnx_files[0]

    out.parent.mkdir(parents=True, exist_ok=True)
    piper_bin = shutil.which("piper")
    if piper_bin:
        cmd = [piper_bin, "--model", str(model_path), "--output_file", str(out)]
        subprocess.run(cmd, input=text.encode("utf-8"), check=True)
    else:
        # Fallback to the Python API when the console script is not on PATH
        import piper

        voice = piper.PiperVoice.load(str(model_path))
        with out.open("wb") as fh:
            voice.synthesize(text, fh)
    print(f"Wrote {out.resolve()}")


def run_f5(text: str, out: Path, ref_audio: str | None, ref_text: str | None) -> None:
    ensure_hf_hub()
    from huggingface_hub import snapshot_download

    try:
        from f5_tts.api import F5TTS  # type: ignore
    except ImportError:
        fail("f5-tts is missing. Run: pip install f5-tts")

    print(f"Downloading F5-TTS checkpoint from {F5_REPO} …")
    model_dir = Path(snapshot_download(repo_id=F5_REPO))
    checkpoints = sorted(model_dir.rglob("*.pt")) + sorted(model_dir.rglob("*.safetensors"))
    if not checkpoints:
        fail(f"No checkpoint (.pt/.safetensors) found in {F5_REPO} (looked in {model_dir})")

    tts = F5TTS(model=str(checkpoints[0]))
    out.parent.mkdir(parents=True, exist_ok=True)
    wav, sample_rate, _ = tts.infer(
        ref_file=ref_audio or str(next(iter(model_dir.rglob("*.wav")), "")),
        ref_text=ref_text or "සාමාන්‍ය කථනයකි",
        gen_text=text,
    )
    import soundfile as sf  # f5-tts dependency

    sf.write(str(out), wav, sample_rate)
    print(f"Wrote {out.resolve()}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Sinhala TTS helper (Piper / F5-TTS)")
    parser.add_argument("--engine", choices=["piper", "f5"], required=True)
    parser.add_argument("--text", required=True, help="Sinhala text to synthesise")
    parser.add_argument("--out", default="sinhala-voice.wav")
    parser.add_argument("--ref-audio", default=None, help="(f5) reference speaker WAV")
    parser.add_argument("--ref-text", default=None, help="(f5) transcript of the reference WAV")
    args = parser.parse_args()

    out = Path(args.out)
    if args.engine == "piper":
        run_piper(args.text, out)
    else:
        run_f5(args.text, out, args.ref_audio, args.ref_text)


if __name__ == "__main__":
    main()
