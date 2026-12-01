import path from "node:path";
import { describe, expect, it } from "vitest";
import { polishVoiceFile, voicePolishArgs, voicePolishFilter } from "./voicePolish";

const base = {
	ffmpegPath: "/opt/framecast/ffmpeg",
	inputPath: "/recordings/take.mp4",
	outputPath: "/exports/take-polished.mp4",
};

describe("Voice Polish", () => {
	it("copies picture and filters only audio", () => {
		const args = voicePolishArgs(base);
		expect(args).toContain("-c:v");
		expect(args[args.indexOf("-c:v") + 1]).toBe("copy");
		expect(args[args.indexOf("-af") + 1]).toContain("afftdn");
		expect(args[args.indexOf("-af") + 1]).toContain("loudnorm=I=-16:TP=-1.5:LRA=11");
		expect(args[args.length - 1]).toBe(base.outputPath);
		expect(args).not.toContain("-y");
	});

	it("offers stronger studio denoise and podcast dynamics without changing loudness target", () => {
		expect(voicePolishFilter("studio")).toContain("nr=12");
		expect(voicePolishFilter("podcast")).toContain("ratio=3");
		expect(voicePolishFilter("natural")).toContain("ratio=2");
		for (const profile of ["natural", "studio", "podcast"] as const) {
			expect(voicePolishFilter(profile)).toContain("I=-16");
		}
	});

	it("rejects overwriting the input before starting FFmpeg", async () => {
		await expect(polishVoiceFile({ ...base, outputPath: base.inputPath })).rejects.toThrow(
			"never overwritten",
		);
	});

	it("rejects non-MP4 and relative destinations", async () => {
		await expect(polishVoiceFile({ ...base, outputPath: "/exports/out.webm" })).rejects.toThrow(
			"MP4",
		);
		await expect(
			polishVoiceFile({ ...base, outputPath: path.relative("/", base.outputPath) }),
		).rejects.toThrow("absolute");
	});
});
