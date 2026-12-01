import { useMemo } from "react";
import { captionBackgroundCss, captionCueAt } from "@/lib/ai-edition/captions";
import { useProjectStore } from "@/lib/ai-edition/store/projectStore";
import { useCaptions } from "@/lib/ai-edition/store/useCaptions";

/** Transcript-derived, timeline-timed captions for the DOM playback path. */
export function BrowserCaptionOverlay({ frameHeight }: { frameHeight: number }) {
	const currentTimeSec = useProjectStore((state) => state.currentTimeSec);
	const { cues, settings } = useCaptions();
	const cue = useMemo(() => captionCueAt(cues, currentTimeSec * 1000), [cues, currentTimeSec]);
	if (!cue) return null;
	const horizontal =
		settings.anchorH === "left"
			? { left: `${settings.insetX}%`, right: "auto", transform: "none", textAlign: "left" as const }
			: settings.anchorH === "right"
				? { right: `${settings.insetX}%`, left: "auto", transform: "none", textAlign: "right" as const }
				: { left: "50%", right: "auto", transform: "translateX(-50%)", textAlign: "center" as const };
	return (
		<div
			aria-hidden="true"
			data-caption-id={cue.id}
			style={{
				position: "absolute",
				zIndex: 100_010,
				pointerEvents: "none",
				boxSizing: "border-box",
				maxWidth: settings.anchorH === "center" ? "86%" : "72%",
				padding: `${Math.max(3, frameHeight * 0.009)}px ${Math.max(7, frameHeight * 0.018)}px`,
				borderRadius: Math.max(5, frameHeight * 0.012),
				background: captionBackgroundCss(settings),
				color: settings.color,
				fontFamily: settings.fontFamily,
				fontWeight: settings.fontWeight,
				fontSize: Math.max(10, (settings.fontSize / 1080) * frameHeight),
				lineHeight: 1.16,
				letterSpacing: "-0.015em",
				textWrap: "balance",
				overflowWrap: "anywhere",
				whiteSpace: "pre-wrap",
				textShadow: settings.backgroundEnabled ? "0 1px 2px rgba(0,0,0,.25)" : "0 2px 5px rgba(0,0,0,.95), 0 0 2px rgba(0,0,0,.95)",
				boxDecorationBreak: "clone",
				animation: "framecast-caption-in 180ms cubic-bezier(.2,.8,.2,1) both",
				...(settings.anchorV === "bottom"
					? { bottom: `${settings.insetY}%` }
					: { top: `${settings.insetY}%` }),
				...horizontal,
			}}
		>
			{cue.text}
		</div>
	);
}
