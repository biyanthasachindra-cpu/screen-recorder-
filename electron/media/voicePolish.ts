import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { constants as fsConstants } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";

export const VOICE_POLISH_PROFILES = ["natural", "studio", "podcast"] as const;
export type VoicePolishProfile = (typeof VOICE_POLISH_PROFILES)[number];

export interface VoicePolishOptions {
	ffmpegPath: string;
	inputPath: string;
	outputPath: string;
	profile?: VoicePolishProfile;
	timeoutMs?: number;
}

/**
 * Conservative speech cleanup, entirely local. The video stream is copied, not
 * re-encoded, so polishing audio does not reduce picture quality.
 *
 * highpass/lowpass remove rumble and harsh out-of-band noise; afftdn performs
 * spectral denoising; a gentle compressor evens syllables; loudnorm targets
 * spoken-word listening levels. No model download or cloud request is needed.
 */
export function voicePolishFilter(profile: VoicePolishProfile = "natural"): string {
	const denoise = profile === "studio" ? "afftdn=nr=12:nf=-38" : "afftdn=nr=8:nf=-35";
	const compressor =
		profile === "podcast"
			? "acompressor=threshold=-21dB:ratio=3:attack=10:release=150:makeup=2"
			: "acompressor=threshold=-20dB:ratio=2:attack=12:release=180:makeup=1.5";
	return [
		"highpass=f=70",
		"lowpass=f=16000",
		denoise,
		compressor,
		"loudnorm=I=-16:TP=-1.5:LRA=11",
		"aresample=48000",
	].join(",");
}

export function voicePolishArgs(options: VoicePolishOptions): string[] {
	return [
		"-hide_banner",
		"-nostdin",
		"-n",
		"-loglevel",
		"error",
		"-i",
		options.inputPath,
		"-map",
		"0:v:0?",
		"-map",
		"0:a:0",
		"-c:v",
		"copy",
		"-af",
		voicePolishFilter(options.profile),
		"-c:a",
		"aac",
		"-b:a",
		"192k",
		"-movflags",
		"+faststart",
		options.outputPath,
	];
}

function validatePaths(inputPath: string, outputPath: string): void {
	if (!path.isAbsolute(inputPath) || !path.isAbsolute(outputPath)) {
		throw new Error("Voice Polish needs absolute input and output paths.");
	}
	if (path.normalize(inputPath) === path.normalize(outputPath)) {
		throw new Error("Choose a new output file; the original recording is never overwritten.");
	}
	if (path.extname(outputPath).toLocaleLowerCase() !== ".mp4") {
		throw new Error("Voice Polish writes MP4 output.");
	}
}

/**
 * Run Voice Polish into a unique sibling temporary file, then publish with
 * COPYFILE_EXCL. Existing destination files are never replaced and the input
 * is only ever opened for reading.
 */
export async function polishVoiceFile(options: VoicePolishOptions): Promise<string> {
	validatePaths(options.inputPath, options.outputPath);
	const profile = options.profile ?? "natural";
	if (!VOICE_POLISH_PROFILES.includes(profile)) throw new Error("Unknown Voice Polish profile.");
	const inputInfo = await fs.stat(options.inputPath);
	if (!inputInfo.isFile()) throw new Error("The selected recording is not a readable file.");
	await fs.mkdir(path.dirname(options.outputPath), { recursive: true });

	const temporaryPath = path.join(
		path.dirname(options.outputPath),
		`.framecast-voice-${randomUUID()}.mp4`,
	);
	const args = voicePolishArgs({ ...options, outputPath: temporaryPath, profile });
	const timeoutMs = options.timeoutMs ?? 30 * 60 * 1000;

	try {
		await new Promise<void>((resolve, reject) => {
			const child = spawn(options.ffmpegPath, args, {
				windowsHide: true,
				stdio: ["ignore", "ignore", "pipe"],
			});
			let stderr = "";
			let settled = false;
			const finish = (error?: Error) => {
				if (settled) return;
				settled = true;
				clearTimeout(timer);
				if (error) reject(error);
				else resolve();
			};
			const timer = setTimeout(() => {
				child.kill("SIGKILL");
				finish(new Error("Voice Polish timed out. Try a shorter recording."));
			}, timeoutMs);
			child.stderr.on("data", (chunk: Buffer) => {
				stderr = `${stderr}${chunk.toString()}`.slice(-12_000);
			});
			child.once("error", (error) => finish(error));
			child.once("close", (code) => {
				if (code === 0) finish();
				else {
					const detail = stderr.trim();
					finish(
						new Error(
							`FFmpeg could not polish this recording${detail ? `: ${detail}` : ` (exit ${code})`}`,
						),
					);
				}
			});
		});
		await fs.copyFile(temporaryPath, options.outputPath, fsConstants.COPYFILE_EXCL);
		return options.outputPath;
	} finally {
		await fs.rm(temporaryPath, { force: true }).catch(() => undefined);
	}
}
