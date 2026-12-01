import type { CaptionSegment } from "@/lib/captioning/transcribe";
import { logDiagnostic } from "@/lib/diagnostics";

interface SpeechRecognitionAlternativeLike {
	transcript: string;
	confidence: number;
}
interface SpeechRecognitionResultLike {
	readonly isFinal: boolean;
	readonly length: number;
	item(index: number): SpeechRecognitionAlternativeLike;
	[index: number]: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
	readonly resultIndex: number;
	readonly results: {
		readonly length: number;
		item(index: number): SpeechRecognitionResultLike;
		[index: number]: SpeechRecognitionResultLike;
	};
}
interface SpeechRecognitionErrorEventLike {
	readonly error: string;
	readonly message?: string;
}
interface SpeechRecognitionLike {
	lang: string;
	continuous: boolean;
	interimResults: boolean;
	maxAlternatives: number;
	start(): void;
	stop(): void;
	abort(): void;
	onresult: ((event: SpeechRecognitionEventLike) => void) | null;
	onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
	onend: (() => void) | null;
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export function browserSpeechRecognition(): SpeechRecognitionConstructor | null {
	if (typeof window === "undefined") return null;
	const candidate = window as typeof window & {
		SpeechRecognition?: SpeechRecognitionConstructor;
		webkitSpeechRecognition?: SpeechRecognitionConstructor;
	};
	return candidate.SpeechRecognition ?? candidate.webkitSpeechRecognition ?? null;
}

export interface LiveCaptionCallbacks {
	onInterim: (text: string) => void;
	onFinal: (segment: CaptionSegment) => void;
	onError: (message: string) => void;
}

/**
 * Browser SpeechRecognition adapter. This is speech-timed captioning, not facial
 * tracking: final phrases receive real wall-clock bounds and their words are
 * distributed by text weight. Availability/language support is browser-owned,
 * and Chromium implementations may use a network speech service.
 */
export class BrowserSpeechCaptions {
	private recognition: SpeechRecognitionLike | null = null;
	private running = false;
	private startedAt = 0;
	private previousEndSec = 0;
	private readonly finalSegments: CaptionSegment[] = [];

	constructor(
		private readonly language: string,
		private readonly callbacks: LiveCaptionCallbacks,
	) {}

	start(): boolean {
		const Constructor = browserSpeechRecognition();
		if (!Constructor) {
			this.callbacks.onError(
				"Live speech recognition is unavailable in this browser. Desktop Whisper transcription or an imported SRT/VTT file still works.",
			);
			return false;
		}
		this.recognition = new Constructor();
		this.recognition.lang = this.language;
		this.recognition.continuous = true;
		this.recognition.interimResults = true;
		this.recognition.maxAlternatives = 1;
		this.startedAt = performance.now();
		this.recognition.onresult = (event) => this.handleResults(event);
		this.recognition.onerror = (event) => {
			const message = `Live captions (${this.language}): ${event.message || event.error}`;
			logDiagnostic("warn", "captions", message);
			this.callbacks.onError(message);
		};
		this.recognition.onend = () => {
			if (!this.running || !this.recognition) return;
			// Several browser implementations end a continuous session after a pause.
			// Restart it without inventing text; real final segments remain timestamped.
			try {
				this.recognition.start();
			} catch (error) {
				logDiagnostic("warn", "captions", "Could not restart browser speech recognition", error);
			}
		};
		this.running = true;
		try {
			this.recognition.start();
			logDiagnostic("info", "captions", "Live browser speech recognition started", {
				language: this.language,
				note: "Browser/service dependent; not guaranteed offline",
			});
			return true;
		} catch (error) {
			this.running = false;
			this.recognition = null;
			this.callbacks.onError(error instanceof Error ? error.message : String(error));
			return false;
		}
	}

	private handleResults(event: SpeechRecognitionEventLike): void {
		const interim: string[] = [];
		for (let index = event.resultIndex; index < event.results.length; index++) {
			const result = event.results[index];
			const text = result[0]?.transcript?.trim();
			if (!text) continue;
			if (!result.isFinal) {
				interim.push(text);
				continue;
			}
			const endSec = Math.max(this.previousEndSec + 0.05, (performance.now() - this.startedAt) / 1000);
			const estimatedDuration = Math.min(8, Math.max(0.5, text.length * 0.055));
			const startSec = Math.max(this.previousEndSec, endSec - estimatedDuration);
			const segment = { startSec, endSec, text };
			this.previousEndSec = endSec;
			this.finalSegments.push(segment);
			this.callbacks.onFinal(segment);
			logDiagnostic("info", "captions", "Final live caption phrase", segment);
		}
		this.callbacks.onInterim(interim.join(" "));
	}

	stop(): CaptionSegment[] {
		this.running = false;
		try {
			this.recognition?.stop();
		} catch {
			// Already stopped by the user agent.
		}
		this.recognition = null;
		this.callbacks.onInterim("");
		logDiagnostic("info", "captions", "Live browser speech recognition stopped", {
			phrases: this.finalSegments.length,
		});
		return [...this.finalSegments];
	}
}
