import { describe, expect, it } from "vitest";
import type { AxcutDocument, AxcutWord } from "../schema";
import { applyQuickClean, DEFAULT_QUICK_CLEAN_SILENCE_SEC } from "./quick-clean";

let sequence = 0;
const ids = () => `trim_test_${++sequence}`;

function word(id: string, text: string, startSec: number, endSec: number): AxcutWord {
	return { id, segmentId: "segment_1", text, startSec, endSec, source: "asr" };
}

function documentWith(words: AxcutWord[], duplicateClip = false): AxcutDocument {
	const clips = [
		{
			id: "clip_1",
			assetId: "asset_1",
			timelineStartSec: 0,
			timelineEndSec: 5,
			sourceStartSec: 0,
			sourceEndSec: 5,
		},
		...(duplicateClip
			? [
					{
						id: "clip_2",
						assetId: "asset_1",
						timelineStartSec: 5,
						timelineEndSec: 10,
						sourceStartSec: 0,
						sourceEndSec: 5,
					},
				]
			: []),
	];
	return {
		project: { id: "project_1", primaryAssetId: "asset_1" },
		assets: [{ id: "asset_1", durationSec: 5, video: { fps: 30 } }],
		transcripts: [
			{
				assetId: "asset_1",
				language: "en",
				segments: [],
				words,
			},
		],
		transcript: null,
		timeline: {
			clips,
			gaps: [],
			trimRanges: [],
			muteRanges: [],
			speedRanges: [],
			captionRanges: [],
		},
	} as unknown as AxcutDocument;
}

describe("applyQuickClean", () => {
	it("cuts conservative fillers and long pauses into ordinary restorable trims", () => {
		const document = documentWith([
			word("w1", "Welcome", 0, 0.5),
			word("w2", "um", 0.7, 1.1),
			word("w3", "everyone", 1.4, 1.9),
			word("w4", "today", 3, 3.4),
			word("w5", "we", 3.5, 3.7),
			word("w6", "ship", 3.8, 4.2),
		]);

		const result = applyQuickClean(document, { createTrimId: ids });

		expect(result.stats).toMatchObject({
			fillerCuts: 1,
			silenceCuts: 1,
			trimCount: 2,
			skippedCount: 0,
		});
		expect(result.stats.secondsRemoved).toBeCloseTo(1.36, 2);
		expect(result.document.timeline.trimRanges).toHaveLength(2);
		expect(result.document.timeline.trimRanges.map((trim) => trim.reason)).toEqual([
			"quick-clean:filler",
			"quick-clean:silence",
		]);
		const silence = result.document.timeline.trimRanges[1];
		expect(silence.startSec).toBeCloseTo(1.97, 5);
		expect(silence.endSec).toBeCloseTo(2.93, 5);
		expect(DEFAULT_QUICK_CLEAN_SILENCE_SEC).toBe(0.8);
	});

	it("never treats meaningful words or user corrections as fillers", () => {
		const corrected = { ...word("w2", "uh", 0.6, 0.9), source: "user" as const };
		const document = documentWith([
			word("w1", "I", 0, 0.2),
			corrected,
			word("w3", "like", 1.0, 1.2),
			word("w4", "this", 1.3, 1.6),
		]);

		const result = applyQuickClean(document, { createTrimId: ids });
		expect(result.document).toBe(document);
		expect(result.stats.trimCount).toBe(0);
	});

	it("is idempotent against trims it already created", () => {
		const document = documentWith([
			word("w1", "Hello", 0, 0.4),
			word("w2", "uh", 0.6, 0.9),
			word("w3", "there", 1.1, 1.5),
		]);
		const first = applyQuickClean(document, { createTrimId: ids });
		const second = applyQuickClean(first.document, { createTrimId: ids });

		expect(second.document).toBe(first.document);
		expect(second.stats.trimCount).toBe(0);
		expect(second.stats.skippedCount).toBe(1);
	});

	it("cleans each use of a repeated recording without cross-linking its trims", () => {
		const document = documentWith(
			[word("w1", "Hello", 0, 0.4), word("w2", "um", 0.6, 0.9), word("w3", "there", 1.1, 1.5)],
			true,
		);
		const result = applyQuickClean(document, { createTrimId: ids });

		expect(result.stats.fillerCuts).toBe(2);
		expect(result.document.timeline.trimRanges.map((trim) => trim.clipId)).toEqual([
			"clip_1",
			"clip_2",
		]);
	});

	it("can run a silence-only pass and honours the chosen threshold", () => {
		const document = documentWith([
			word("w1", "Hello", 0, 0.4),
			word("w2", "um", 0.5, 0.8),
			word("w3", "there", 2, 2.4),
		]);
		const result = applyQuickClean(document, {
			removeFillers: false,
			minSilenceSec: 1,
			createTrimId: ids,
		});

		expect(result.stats).toMatchObject({ fillerCuts: 0, silenceCuts: 1, trimCount: 1 });
		expect(result.document.timeline.trimRanges[0].reason).toBe("quick-clean:silence");
	});
});
