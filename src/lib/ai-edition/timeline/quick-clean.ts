// Local, deterministic silence and filler removal.
//
// Unlike the chat-driven smart-cut pass, Quick Clean needs no LLM, API key or
// network. It works from the word-level transcript produced by the on-device
// Whisper pipeline and writes ordinary non-destructive trim ranges, so every
// automatic cut stays visible and can be restored or undone.

import { createId } from "../document/ids";
import type { AxcutDocument, AxcutTrimRange, AxcutWord } from "../schema";
import { breatheCut, mergeCloseCuts } from "./cut-breath";
import { trimAppliesToClip } from "./trim-mapping";

export const DEFAULT_QUICK_CLEAN_SILENCE_SEC = 0.8;

/** Conservative fillers only. Words such as "like" and "so" carry meaning and
 * are deliberately not included. User-corrected and synthesized words are
 * never auto-removed. */
export const DEFAULT_QUICK_CLEAN_FILLERS = [
	"um",
	"uh",
	"umm",
	"uhh",
	"erm",
	"er",
	"eh",
	"hmm",
	"mmm",
] as const;

export interface QuickCleanOptions {
	removeSilences?: boolean;
	removeFillers?: boolean;
	minSilenceSec?: number;
	fillerWords?: readonly string[];
	/** Test seam; production uses the document's normal UUID ids. */
	createTrimId?: () => string;
}

export interface QuickCleanStats {
	fillerCuts: number;
	silenceCuts: number;
	trimCount: number;
	skippedCount: number;
	secondsRemoved: number;
}

export interface QuickCleanResult {
	document: AxcutDocument;
	stats: QuickCleanStats;
}

type CandidateKind = "filler" | "silence";
interface Candidate {
	startSec: number;
	endSec: number;
	kind: CandidateKind;
}

const EMPTY_STATS: QuickCleanStats = {
	fillerCuts: 0,
	silenceCuts: 0,
	trimCount: 0,
	skippedCount: 0,
	secondsRemoved: 0,
};

function normalizedWord(text: string): string {
	return text
		.toLocaleLowerCase()
		.replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, "")
		.trim();
}

function overlaps(startA: number, endA: number, startB: number, endB: number): boolean {
	return startA < endB && endA > startB;
}

function candidatesForWords(
	words: readonly AxcutWord[],
	options: Required<
		Pick<QuickCleanOptions, "removeSilences" | "removeFillers" | "minSilenceSec">
	> & {
		fillers: ReadonlySet<string>;
	},
): Candidate[] {
	const spoken = words
		.filter(
			(word) =>
				word.source !== "synth" &&
				Number.isFinite(word.startSec) &&
				Number.isFinite(word.endSec) &&
				word.startSec >= 0 &&
				word.endSec > word.startSec,
		)
		.slice()
		.sort((a, b) => a.startSec - b.startSec || a.endSec - b.endSec);
	const candidates: Candidate[] = [];

	for (let index = 0; index < spoken.length; index += 1) {
		const word = spoken[index];
		if (
			options.removeFillers &&
			word.source !== "user" &&
			options.fillers.has(normalizedWord(word.text))
		) {
			candidates.push({ startSec: word.startSec, endSec: word.endSec, kind: "filler" });
		}

		const next = spoken[index + 1];
		if (!options.removeSilences || !next) continue;
		const gap = next.startSec - word.endSec;
		if (gap >= options.minSilenceSec) {
			candidates.push({ startSec: word.endSec, endSec: next.startSec, kind: "silence" });
		}
	}
	return candidates;
}

/**
 * Plan and apply Quick Clean in one pure document operation.
 *
 * A source span is applied independently to every clip that fully contains it,
 * including repeated uses of the same recording. Ambiguous partial overlaps,
 * existing cuts and whole-clip removals are skipped rather than guessed at.
 */
export function applyQuickClean(
	document: AxcutDocument,
	options: QuickCleanOptions = {},
): QuickCleanResult {
	const removeSilences = options.removeSilences ?? true;
	const removeFillers = options.removeFillers ?? true;
	const minSilenceSec = Math.max(0.2, options.minSilenceSec ?? DEFAULT_QUICK_CLEAN_SILENCE_SEC);
	if ((!removeSilences && !removeFillers) || document.timeline.clips.length === 0) {
		return { document, stats: { ...EMPTY_STATS } };
	}

	const fillers = new Set(
		(options.fillerWords ?? DEFAULT_QUICK_CLEAN_FILLERS).map(normalizedWord).filter(Boolean),
	);
	const transcripts = [...document.transcripts];
	if (
		document.transcript &&
		!transcripts.some((transcript) => transcript.assetId === document.transcript?.assetId)
	) {
		transcripts.push(document.transcript);
	}

	let next = document;
	const stats = { ...EMPTY_STATS };

	for (const transcript of transcripts) {
		const candidates = candidatesForWords(transcript.words, {
			removeSilences,
			removeFillers,
			minSilenceSec,
			fillers,
		});
		if (candidates.length === 0) continue;

		for (const clip of document.timeline.clips.filter(
			(item) => item.assetId === transcript.assetId,
		)) {
			const asset = document.assets.find((item) => item.id === clip.assetId);
			const clipSourceEnd =
				clip.sourceEndSec ??
				asset?.durationSec ??
				clip.sourceStartSec + (clip.timelineEndSec - clip.timelineStartSec);

			for (const candidate of candidates) {
				if (
					candidate.startSec < clip.sourceStartSec ||
					candidate.endSec > clipSourceEnd ||
					(candidate.startSec <= clip.sourceStartSec && candidate.endSec >= clipSourceEnd)
				) {
					continue;
				}

				const currentClip = next.timeline.clips.find((item) => item.id === clip.id);
				if (!currentClip) {
					stats.skippedCount += 1;
					continue;
				}
				const siblings = next.timeline.trimRanges.filter((trim) =>
					trimAppliesToClip(trim, currentClip),
				);
				if (
					siblings.some((trim) =>
						overlaps(candidate.startSec, candidate.endSec, trim.startSec, trim.endSec),
					)
				) {
					stats.skippedCount += 1;
					continue;
				}

				const words = transcript.words
					.filter((word) => word.source !== "synth")
					.map((word) => {
						const mid = (word.startSec + word.endSec) / 2;
						const removedByCandidate =
							candidate.kind === "filler" &&
							word.startSec >= candidate.startSec &&
							word.endSec <= candidate.endSec;
						const inClip = mid >= clip.sourceStartSec && mid < clipSourceEnd;
						const cut = siblings.some((trim) => mid >= trim.startSec && mid < trim.endSec);
						return {
							startSec: word.startSec,
							endSec: word.endSec,
							kept: inClip && !cut && !removedByCandidate,
						};
					});
				const shaped = mergeCloseCuts(breatheCut(candidate, words), siblings, asset?.video?.fps);
				if (shaped.endSec - shaped.startSec < 0.04) {
					stats.skippedCount += 1;
					continue;
				}

				const trim: AxcutTrimRange = {
					id: options.createTrimId?.() ?? createId("trim"),
					assetId: clip.assetId,
					clipId: clip.id,
					startSec: shaped.startSec,
					endSec: shaped.endSec,
					reason: `quick-clean:${candidate.kind}`,
					origin: "agent",
				};
				next = {
					...next,
					timeline: {
						...next.timeline,
						trimRanges: [...next.timeline.trimRanges, trim],
					},
				};
				stats.trimCount += 1;
				stats.secondsRemoved += shaped.endSec - shaped.startSec;
				if (candidate.kind === "filler") stats.fillerCuts += 1;
				else stats.silenceCuts += 1;
			}
		}
	}

	stats.secondsRemoved = Math.round(stats.secondsRemoved * 100) / 100;
	return stats.trimCount === 0 ? { document, stats } : { document: next, stats };
}
