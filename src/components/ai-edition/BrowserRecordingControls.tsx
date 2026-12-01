import { Captions, Circle, Pause, Play, Square, Trash2, X } from "lucide-react";
import { useSyncExternalStore } from "react";
import { browserRecorder } from "@/native/browserRecorder";
import styles from "./BrowserRecordingControls.module.css";

function elapsedLabel(seconds: number): string {
	const whole = Math.max(0, Math.floor(seconds));
	const hours = Math.floor(whole / 3600);
	const minutes = Math.floor((whole % 3600) / 60);
	const secs = whole % 60;
	return hours > 0
		? `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
		: `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function BrowserRecordingControls() {
	const state = useSyncExternalStore(
		browserRecorder.subscribe,
		browserRecorder.getSnapshot,
		browserRecorder.getServerSnapshot,
	);
	if (state.phase === "idle") return null;
	if (state.phase === "error") {
		return (
			<div className={styles.errorCard} role="alert">
				<Circle aria-hidden />
				<div>
					<strong>Recording could not start</strong>
					<p>{state.error}</p>
				</div>
				<button type="button" aria-label="Dismiss recording error" onClick={() => browserRecorder.dismissError()}>
					<X />
				</button>
			</div>
		);
	}
	const busy = state.phase === "requesting" || state.phase === "saving";
	const caption = state.interimCaption || state.lastCaption;
	return (
		<div className={styles.dock} role="region" aria-label="Browser recording controls">
			<div className={styles.statusRow}>
				<span className={styles.recordDot} data-paused={state.phase === "paused"} aria-hidden />
				<strong>
					{state.phase === "requesting"
						? "Choose a source…"
						: state.phase === "saving"
							? "Finishing recording…"
							: state.phase === "paused"
								? "Paused"
								: "Recording"}
				</strong>
				<output className={styles.time} aria-label="Recording elapsed time">
					{elapsedLabel(state.elapsedSec)}
				</output>
				{state.captionStatus !== "off" ? (
					<span className={styles.captionBadge} title={`Speech-timed captions: ${state.captionLanguage}`}>
						<Captions aria-hidden /> {state.captionLanguage}
					</span>
				) : null}
				<div className={styles.actions}>
					<button
						type="button"
						data-jelly
						disabled={busy || !state.canPause}
						onClick={() => (state.phase === "paused" ? browserRecorder.resume() : browserRecorder.pause())}
					>
						{state.phase === "paused" ? <Play aria-hidden /> : <Pause aria-hidden />}
						{state.phase === "paused" ? "Resume" : "Pause"}
					</button>
					<button type="button" data-jelly disabled={busy} onClick={() => void browserRecorder.cancel()}>
						<Trash2 aria-hidden /> Discard
					</button>
					<button
						type="button"
						data-jelly
						className={styles.stop}
						disabled={busy}
						onClick={() => void browserRecorder.stop()}
					>
						<Square aria-hidden /> Stop & edit
					</button>
				</div>
			</div>
			{caption ? (
				<div className={styles.liveCaption} aria-live="polite" data-interim={Boolean(state.interimCaption)}>
					{caption}
				</div>
			) : null}
			{state.warning ? <p className={styles.warning}>{state.warning}</p> : null}
		</div>
	);
}
