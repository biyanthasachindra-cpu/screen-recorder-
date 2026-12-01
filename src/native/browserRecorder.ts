import { fixWebmDuration } from "@fix-webm-duration/fix";
import type { CaptionSegment } from "@/lib/captioning/transcribe";
import { logDiagnostic } from "@/lib/diagnostics";
import { BrowserSpeechCaptions } from "./browserSpeechCaptions";

export interface BrowserRecordingPreferences {
	micEnabled: boolean;
	micDeviceId: string | null;
	camEnabled: boolean;
	camDeviceId: string | null;
	systemAudioEnabled: boolean;
	liveCaptionsEnabled?: boolean;
	captionLanguage?: string;
}

export interface BrowserRecordedTake {
	blob: Blob;
	fileName: string;
	durationMs: number;
	mimeType: string;
	transcript: CaptionSegment[];
	language: string;
	warning?: string;
}

export type BrowserRecordingPhase =
	| "idle"
	| "requesting"
	| "recording"
	| "paused"
	| "saving"
	| "error";

export interface BrowserRecordingSnapshot {
	phase: BrowserRecordingPhase;
	elapsedSec: number;
	interimCaption: string;
	lastCaption: string;
	captionLanguage: string;
	captionStatus: "off" | "starting" | "listening" | "unavailable" | "error";
	warning: string | null;
	error: string | null;
	canPause: boolean;
}

const IDLE: BrowserRecordingSnapshot = {
	phase: "idle",
	elapsedSec: 0,
	interimCaption: "",
	lastCaption: "",
	captionLanguage: "en-US",
	captionStatus: "off",
	warning: null,
	error: null,
	canPause: false,
};

export function supportedRecordingMimeType(): string {
	if (typeof MediaRecorder === "undefined") return "video/webm";
	const candidates = [
		"video/webm;codecs=vp9,opus",
		"video/webm;codecs=vp8,opus",
		"video/webm",
		"video/mp4;codecs=avc1.42E01E,mp4a.40.2",
		"video/mp4",
	];
	return candidates.find((candidate) => MediaRecorder.isTypeSupported(candidate)) ?? "";
}

function errorMessage(error: unknown): string {
	if (error instanceof DOMException) {
		if (error.name === "NotAllowedError") {
			return "Screen capture was cancelled or permission was denied. Choose a screen, window, or tab and allow sharing.";
		}
		if (error.name === "NotFoundError") return "No matching capture device was found.";
		if (error.name === "NotReadableError") return "The capture device is already in use or could not be read.";
	}
	return error instanceof Error ? error.message : String(error);
}

function stopTracks(stream: MediaStream | null): void {
	for (const track of stream?.getTracks() ?? []) track.stop();
}

async function videoForStream(stream: MediaStream): Promise<HTMLVideoElement> {
	const video = document.createElement("video");
	video.muted = true;
	video.playsInline = true;
	video.srcObject = stream;
	await new Promise<void>((resolve, reject) => {
		const timeout = window.setTimeout(() => reject(new Error("Timed out opening the camera preview.")), 15_000);
		video.onloadedmetadata = () => {
			window.clearTimeout(timeout);
			resolve();
		};
		video.onerror = () => {
			window.clearTimeout(timeout);
			reject(new Error("The selected camera stream could not be decoded."));
		};
	});
	await video.play();
	return video;
}

/** Real browser capture, kept outside React so the native Electron recorder is untouched. */
export class BrowserRecorder {
	private snapshot: BrowserRecordingSnapshot = { ...IDLE };
	private readonly listeners = new Set<() => void>();
	private recorder: MediaRecorder | null = null;
	private displayStream: MediaStream | null = null;
	private microphoneStream: MediaStream | null = null;
	private cameraStream: MediaStream | null = null;
	private outputStream: MediaStream | null = null;
	private audioContext: AudioContext | null = null;
	private canvasAnimation = 0;
	private timer = 0;
	private chunks: Blob[] = [];
	private startedAtMs = 0;
	private pausedTotalMs = 0;
	private pauseStartedAtMs: number | null = null;
	private discard = false;
	private liveCaptions: BrowserSpeechCaptions | null = null;
	private captionLanguage = "en-US";
	private warning: string | null = null;
	private completion: {
		promise: Promise<BrowserRecordedTake | null>;
		resolve: (take: BrowserRecordedTake | null) => void;
		reject: (error: unknown) => void;
	} | null = null;
	private onComplete: ((take: BrowserRecordedTake) => void) | null = null;

	getSnapshot = (): BrowserRecordingSnapshot => this.snapshot;
	getServerSnapshot = (): BrowserRecordingSnapshot => IDLE;
	subscribe = (listener: () => void): (() => void) => {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	};

	private emit(patch: Partial<BrowserRecordingSnapshot>): void {
		this.snapshot = { ...this.snapshot, ...patch };
		for (const listener of this.listeners) listener();
	}

	private elapsedMs(now = performance.now()): number {
		if (!this.startedAtMs) return 0;
		const paused = this.pausedTotalMs + (this.pauseStartedAtMs === null ? 0 : now - this.pauseStartedAtMs);
		return Math.max(0, now - this.startedAtMs - paused);
	}

	async start(
		prefs: BrowserRecordingPreferences,
		onComplete: (take: BrowserRecordedTake) => void,
	): Promise<{ success: true }> {
		if (this.snapshot.phase !== "idle" && this.snapshot.phase !== "error") {
			throw new Error("A browser recording is already in progress.");
		}
		if (!navigator.mediaDevices?.getDisplayMedia || typeof MediaRecorder === "undefined") {
			throw new Error("This browser does not support screen recording. Use the FrameCast desktop app.");
		}
		const mimeType = supportedRecordingMimeType();
		if (!mimeType) throw new Error("This browser has no supported MediaRecorder video format.");
		this.onComplete = onComplete;
		this.warning = null;
		this.captionLanguage = prefs.captionLanguage?.trim() || navigator.language || "en-US";
		this.emit({
			...IDLE,
			phase: "requesting",
			captionLanguage: this.captionLanguage,
			captionStatus: prefs.liveCaptionsEnabled && prefs.micEnabled ? "starting" : "off",
		});
		logDiagnostic("info", "recording", "Requesting browser screen capture", {
			microphone: prefs.micEnabled,
			camera: prefs.camEnabled,
			systemAudio: prefs.systemAudioEnabled,
			liveCaptions: Boolean(prefs.liveCaptionsEnabled && prefs.micEnabled),
			mimeType,
		});
		try {
			this.displayStream = await navigator.mediaDevices.getDisplayMedia({
				video: {
					frameRate: { ideal: 30, max: 60 },
					width: { ideal: 1920, max: 3840 },
					height: { ideal: 1080, max: 2160 },
					// Browser capture always bakes in its cursor. Do not also synthesize one.
					...({ cursor: "always" } as Record<string, unknown>),
				} as MediaTrackConstraints,
				audio: prefs.systemAudioEnabled,
			});
			if (prefs.micEnabled) {
				this.microphoneStream = await navigator.mediaDevices.getUserMedia({
					audio: prefs.micDeviceId
						? { deviceId: { exact: prefs.micDeviceId }, echoCancellation: true, noiseSuppression: true }
						: { echoCancellation: true, noiseSuppression: true },
					video: false,
				});
			}
			if (prefs.camEnabled) {
				this.cameraStream = await navigator.mediaDevices.getUserMedia({
					video: prefs.camDeviceId
						? { deviceId: { exact: prefs.camDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
						: { width: { ideal: 1280 }, height: { ideal: 720 } },
					audio: false,
				});
			}
			this.outputStream = await this.composeOutputStream(prefs);
			this.chunks = [];
			this.discard = false;
			this.recorder = new MediaRecorder(this.outputStream, {
				mimeType,
				videoBitsPerSecond: 12_000_000,
				audioBitsPerSecond: 160_000,
			});
			this.recorder.ondataavailable = (event) => {
				if (event.data.size > 0) this.chunks.push(event.data);
			};
			this.recorder.onstop = () => void this.finalize();
			this.recorder.onerror = (event) => {
				const detail = (event as Event & { error?: unknown }).error;
				logDiagnostic("error", "recording", "MediaRecorder error", detail);
				this.warning = `Recorder error: ${errorMessage(detail)}`;
				this.emit({ warning: this.warning, phase: "error", error: this.warning });
			};
			const displayTrack = this.displayStream.getVideoTracks()[0];
			if (!displayTrack) throw new Error("The selected source supplied no video track.");
			displayTrack.addEventListener("ended", () => {
				if (this.snapshot.phase === "recording" || this.snapshot.phase === "paused") void this.stop();
			});
			this.startedAtMs = performance.now();
			this.pausedTotalMs = 0;
			this.pauseStartedAtMs = null;
			let resolveCompletion!: (take: BrowserRecordedTake | null) => void;
			let rejectCompletion!: (error: unknown) => void;
			const promise = new Promise<BrowserRecordedTake | null>((resolve, reject) => {
				resolveCompletion = resolve;
				rejectCompletion = reject;
			});
			this.completion = { promise, resolve: resolveCompletion, reject: rejectCompletion };
			this.recorder.start(500);
			this.emit({ phase: "recording", canPause: true, error: null });
			this.timer = window.setInterval(() => this.emit({ elapsedSec: this.elapsedMs() / 1000 }), 250);
			if (prefs.liveCaptionsEnabled && prefs.micEnabled) this.startLiveCaptions();
			logDiagnostic("info", "recording", "Browser recording started", {
				video: `${displayTrack.getSettings().width ?? "?"}x${displayTrack.getSettings().height ?? "?"}`,
				audioTracks: this.outputStream.getAudioTracks().length,
				cameraComposited: Boolean(this.cameraStream),
			});
			return { success: true };
		} catch (error) {
			const message = errorMessage(error);
			logDiagnostic("error", "recording", "Browser recording could not start", error);
			this.cleanupStreams();
			this.completion?.reject(error);
			this.completion = null;
			this.emit({ phase: "error", error: message, warning: message, canPause: false });
			throw new Error(message);
		}
	}

	private async composeOutputStream(prefs: BrowserRecordingPreferences): Promise<MediaStream> {
		if (!this.displayStream) throw new Error("No display stream was acquired.");
		let videoTrack = this.displayStream.getVideoTracks()[0];
		if (this.cameraStream) {
			const [screenVideo, cameraVideo] = await Promise.all([
				videoForStream(this.displayStream),
				videoForStream(this.cameraStream),
			]);
			const canvas = document.createElement("canvas");
			canvas.width = Math.min(1920, screenVideo.videoWidth || 1920);
			canvas.height = Math.round(canvas.width * ((screenVideo.videoHeight || 1080) / (screenVideo.videoWidth || 1920)));
			const context = canvas.getContext("2d", { alpha: false });
			if (!context) throw new Error("Canvas compositing is unavailable in this browser.");
			const draw = () => {
				context.drawImage(screenVideo, 0, 0, canvas.width, canvas.height);
				const cameraWidth = Math.round(canvas.width * 0.22);
				const cameraHeight = Math.round(cameraWidth * ((cameraVideo.videoHeight || 720) / (cameraVideo.videoWidth || 1280)));
				const x = canvas.width - cameraWidth - Math.round(canvas.width * 0.025);
				const y = canvas.height - cameraHeight - Math.round(canvas.width * 0.025);
				context.save();
				context.beginPath();
				context.roundRect(x, y, cameraWidth, cameraHeight, Math.round(cameraWidth * 0.08));
				context.clip();
				context.drawImage(cameraVideo, x, y, cameraWidth, cameraHeight);
				context.restore();
				context.strokeStyle = "rgba(255,255,255,.9)";
				context.lineWidth = Math.max(2, canvas.width / 640);
				context.stroke();
				this.canvasAnimation = requestAnimationFrame(draw);
			};
			draw();
			const canvasStream = canvas.captureStream(30);
			videoTrack = canvasStream.getVideoTracks()[0];
		}
		const output = new MediaStream([videoTrack]);
		const audioTracks = [
			...(prefs.systemAudioEnabled ? this.displayStream.getAudioTracks() : []),
			...(this.microphoneStream?.getAudioTracks() ?? []),
		];
		if (audioTracks.length === 1) {
			output.addTrack(audioTracks[0]);
		} else if (audioTracks.length > 1) {
			this.audioContext = new AudioContext();
			const destination = this.audioContext.createMediaStreamDestination();
			for (const track of audioTracks) {
				this.audioContext.createMediaStreamSource(new MediaStream([track])).connect(destination);
			}
			for (const track of destination.stream.getAudioTracks()) output.addTrack(track);
			await this.audioContext.resume();
		}
		return output;
	}

	private startLiveCaptions(): void {
		this.liveCaptions = new BrowserSpeechCaptions(this.captionLanguage, {
			onInterim: (text) => this.emit({ interimCaption: text }),
			onFinal: (segment) => this.emit({ lastCaption: segment.text, interimCaption: "", captionStatus: "listening" }),
			onError: (message) => {
				this.warning = message;
				this.emit({ warning: message, captionStatus: "error" });
			},
		});
		if (!this.liveCaptions.start()) {
			this.liveCaptions = null;
			this.emit({ captionStatus: "unavailable" });
		} else {
			this.emit({ captionStatus: "listening" });
		}
	}

	dismissError(): void {
		if (this.snapshot.phase === "error") this.emit({ ...IDLE });
	}

	pause(): void {
		if (this.recorder?.state !== "recording") return;
		this.recorder.pause();
		this.pauseStartedAtMs = performance.now();
		this.emit({ phase: "paused" });
		logDiagnostic("info", "recording", "Browser recording paused");
	}

	resume(): void {
		if (this.recorder?.state !== "paused") return;
		if (this.pauseStartedAtMs !== null) this.pausedTotalMs += performance.now() - this.pauseStartedAtMs;
		this.pauseStartedAtMs = null;
		this.recorder.resume();
		this.emit({ phase: "recording" });
		logDiagnostic("info", "recording", "Browser recording resumed");
	}

	async stop(): Promise<BrowserRecordedTake | null> {
		if (!this.recorder || !this.completion) return null;
		if (this.snapshot.phase === "saving") return this.completion.promise;
		this.emit({ phase: "saving", canPause: false, elapsedSec: this.elapsedMs() / 1000 });
		window.clearInterval(this.timer);
		if (this.pauseStartedAtMs !== null) {
			this.pausedTotalMs += performance.now() - this.pauseStartedAtMs;
			this.pauseStartedAtMs = null;
		}
		if (this.recorder.state !== "inactive") this.recorder.stop();
		else void this.finalize();
		return this.completion.promise;
	}

	async cancel(): Promise<void> {
		this.discard = true;
		await this.stop();
	}

	private finalizing = false;
	private async finalize(): Promise<void> {
		if (this.finalizing || !this.completion) return;
		this.finalizing = true;
		const durationMs = this.elapsedMs();
		const transcript = this.liveCaptions?.stop() ?? [];
		this.liveCaptions = null;
		try {
			const type = this.recorder?.mimeType || supportedRecordingMimeType() || "video/webm";
			let blob = new Blob(this.chunks, { type });
			if (!this.discard && blob.size === 0) throw new Error("The browser produced an empty recording. Try another source or codec.");
			if (!this.discard && type.includes("webm")) blob = await fixWebmDuration(blob, durationMs);
			this.cleanupStreams();
			if (this.discard) {
				logDiagnostic("info", "recording", "Browser recording discarded", { chunks: this.chunks.length });
				this.completion.resolve(null);
				this.emit({ ...IDLE });
				return;
			}
			const extension = type.includes("mp4") ? "mp4" : "webm";
			const take: BrowserRecordedTake = {
				blob,
				fileName: `FrameCast-${new Date().toISOString().replace(/[:.]/g, "-")}.${extension}`,
				durationMs,
				mimeType: type,
				transcript,
				language: this.captionLanguage,
				warning: this.warning ?? undefined,
			};
			logDiagnostic("info", "recording", "Browser recording finalized", {
				bytes: blob.size,
				durationMs,
				captionPhrases: transcript.length,
			});
			this.onComplete?.(take);
			this.completion.resolve(take);
			this.emit({ ...IDLE });
		} catch (error) {
			const message = errorMessage(error);
			logDiagnostic("error", "recording", "Browser recording finalization failed", error);
			this.cleanupStreams();
			this.emit({ phase: "error", error: message, warning: message, canPause: false });
			this.completion.reject(error);
		} finally {
			this.finalizing = false;
			this.completion = null;
			this.recorder = null;
			this.chunks = [];
			this.onComplete = null;
		}
	}

	private cleanupStreams(): void {
		window.clearInterval(this.timer);
		cancelAnimationFrame(this.canvasAnimation);
		this.canvasAnimation = 0;
		for (const stream of [this.outputStream, this.displayStream, this.microphoneStream, this.cameraStream]) {
			stopTracks(stream);
		}
		this.outputStream = null;
		this.displayStream = null;
		this.microphoneStream = null;
		this.cameraStream = null;
		if (this.audioContext) void this.audioContext.close().catch(() => undefined);
		this.audioContext = null;
		this.liveCaptions?.stop();
		this.liveCaptions = null;
	}
}

export const browserRecorder = new BrowserRecorder();
