import { describe, expect, it } from "vitest";
import { parseSrtOrVtt, transcriptFromCaptionFile } from "./importCaptionFile";

describe("SRT/WebVTT caption import", () => {
	it("parses SRT cues, formatting, and word bounds", () => {
		const transcript = transcriptFromCaptionFile(
			"asset-1",
			`1\n00:00:00,500 --> 00:00:02,500\nHello <b>FrameCast</b>\n\n2\n00:00:03,000 --> 00:00:04,000\nSecond cue`,
			"en",
		);
		expect(transcript.segments).toHaveLength(2);
		expect(transcript.segments[0]).toMatchObject({ startSec: 0.5, endSec: 2.5, text: "Hello FrameCast" });
		expect(transcript.words.map((word) => word.text)).toEqual(["Hello", "FrameCast", "Second", "cue"]);
		expect(transcript.words.at(-1)?.endSec).toBe(4);
	});

	it("accepts WebVTT identifiers and minute-form timestamps", () => {
		expect(parseSrtOrVtt(`WEBVTT\n\nintro\n00:01.000 --> 00:03.250 align:center\nOne &amp; two`)).toEqual([
			{ startSec: 1, endSec: 3.25, text: "One & two" },
		]);
	});

	it("rejects text without valid cues", () => {
		expect(() => parseSrtOrVtt("not captions")).toThrow("No valid SRT or WebVTT cues");
	});
});
