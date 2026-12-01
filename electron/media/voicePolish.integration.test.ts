import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { polishVoiceFile } from "./voicePolish";

// Opt-in real-media smoke test. CI can use the packaged FFmpeg; a developer can
// install ffmpeg-static outside the repo and point FRAMECAST_FFMPEG_TEST_PATH at it.
const ffmpegPath = process.env.FRAMECAST_FFMPEG_TEST_PATH;

describe.runIf(Boolean(ffmpegPath))("Voice Polish real FFmpeg", () => {
	it("writes a playable MP4 copy and leaves the source byte-identical", async () => {
		const directory = await fs.mkdtemp(path.join(os.tmpdir(), "framecast-voice-test-"));
		const inputPath = path.join(directory, "input.mp4");
		const outputPath = path.join(directory, "output.mp4");
		try {
			const made = spawnSync(
				ffmpegPath!,
				[
					"-hide_banner",
					"-loglevel",
					"error",
					"-f",
					"lavfi",
					"-i",
					"color=c=0x334466:s=320x240:d=0.6:r=30",
					"-f",
					"lavfi",
					"-i",
					"sine=frequency=440:duration=0.6",
					"-c:v",
					"libx264",
					"-pix_fmt",
					"yuv420p",
					"-c:a",
					"aac",
					"-shortest",
					inputPath,
				],
				{ timeout: 30_000 },
			);
			expect(made.status, made.stderr?.toString()).toBe(0);
			const before = createHash("sha256")
				.update(await fs.readFile(inputPath))
				.digest("hex");
			await polishVoiceFile({ ffmpegPath: ffmpegPath!, inputPath, outputPath, timeoutMs: 30_000 });
			const after = createHash("sha256")
				.update(await fs.readFile(inputPath))
				.digest("hex");
			expect(after).toBe(before);
			expect((await fs.stat(outputPath)).size).toBeGreaterThan(1_000);
			const probed = spawnSync(ffmpegPath!, ["-v", "error", "-i", outputPath, "-f", "null", "-"], {
				timeout: 30_000,
			});
			expect(probed.status, probed.stderr?.toString()).toBe(0);
		} finally {
			await fs.rm(directory, { recursive: true, force: true });
		}
	}, 45_000);
});
