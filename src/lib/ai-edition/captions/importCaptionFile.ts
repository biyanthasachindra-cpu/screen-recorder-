import type { AxcutTranscript } from "../schema";

function timestampSec(value: string): number | null {
	const match = value.trim().match(/^(?:(\d{2}):)?(\d{2}):(\d{2})[.,](\d{3})$/);
	if (!match) return null;
	const hours = match[1] ? Number(match[1]) : 0;
	const minutes = Number(match[2]);
	const seconds = Number(match[3]);
	if (minutes >= 60 || seconds >= 60) return null;
	return hours * 3600 + minutes * 60 + seconds + Number(match[4]) / 1000;
}

function plainCueText(lines: string[]): string {
	return lines
		.join(" ")
		.replace(/<[^>]+>/g, "")
		.replace(/&nbsp;/gi, " ")
		.replace(/&amp;/gi, "&")
		.replace(/&lt;/gi, "<")
		.replace(/&gt;/gi, ">")
		.replace(/&quot;/gi, '"')
		.replace(/&#39;/gi, "'")
		.replace(/\s+/g, " ")
		.trim();
}

export interface ImportedCaptionCue {
	startSec: number;
	endSec: number;
	text: string;
}

/** Accept conventional SRT and WebVTT, including numeric VTT cue identifiers. */
export function parseSrtOrVtt(input: string): ImportedCaptionCue[] {
	const cues: ImportedCaptionCue[] = [];
	const blocks = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split(/\n{2,}/);
	for (const block of blocks) {
		const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
		if (!lines.length || /^(WEBVTT|NOTE|STYLE|REGION)\b/.test(lines[0])) continue;
		const timingIndex = lines.findIndex((line) => line.includes("-->"));
		if (timingIndex < 0) continue;
		const timing = lines[timingIndex].match(
			/((?:\d{2}:)?\d{2}:\d{2}[.,]\d{3})\s+-->\s+((?:\d{2}:)?\d{2}:\d{2}[.,]\d{3})/,
		);
		if (!timing) continue;
		const startSec = timestampSec(timing[1]);
		const endSec = timestampSec(timing[2]);
		const text = plainCueText(lines.slice(timingIndex + 1));
		if (startSec === null || endSec === null || endSec <= startSec || !text) continue;
		cues.push({ startSec, endSec, text });
	}
	if (cues.length === 0) throw new Error("No valid SRT or WebVTT cues were found in this file.");
	return cues.sort((a, b) => a.startSec - b.startSec || a.endSec - b.endSec);
}

/** Imported phrase bounds are real; per-word bounds are proportional estimates. */
export function transcriptFromCaptionFile(
	assetId: string,
	input: string,
	language = "und",
): AxcutTranscript {
	const cues = parseSrtOrVtt(input);
	const transcript: AxcutTranscript = { assetId, language: language || "und", segments: [], words: [] };
	cues.forEach((cue, cueIndex) => {
		const segmentId = `import-segment-${cueIndex + 1}`;
		const parts = cue.text.split(/\s+/).filter(Boolean);
		const totalWeight = parts.reduce((sum, part) => sum + Math.max(1, part.length), 0);
		let cursor = cue.startSec;
		const wordIds: string[] = [];
		parts.forEach((part, wordIndex) => {
			const id = `import-word-${cueIndex + 1}-${wordIndex + 1}`;
			const endSec = wordIndex === parts.length - 1
				? cue.endSec
				: Math.min(cue.endSec, cursor + ((cue.endSec - cue.startSec) * Math.max(1, part.length)) / Math.max(1, totalWeight));
			wordIds.push(id);
			transcript.words.push({
				id,
				segmentId,
				startSec: cursor,
				endSec,
				text: part,
				source: "asr",
			});
			cursor = endSec;
		});
		transcript.segments.push({
			id: segmentId,
			kind: "speech",
			startSec: cue.startSec,
			endSec: cue.endSec,
			text: cue.text,
			wordIds,
		});
	});
	return transcript;
}
