import { Activity, Check, Copy, Download, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
	clearDiagnostics,
	diagnosticsText,
	getDiagnosticEntries,
	subscribeDiagnostics,
} from "@/lib/diagnostics";
import { browserSpeechRecognition } from "@/native/browserSpeechCaptions";
import { isBrowserRuntime } from "@/native/runtimeMode";
import styles from "./DiagnosticsMenu.module.css";
import topbarStyles from "./v4/EditorShellV4.module.css";

export function DiagnosticsMenu() {
	const [open, setOpen] = useState(false);
	const [, setRevision] = useState(0);
	const [copied, setCopied] = useState(false);
	useEffect(() => subscribeDiagnostics(() => setRevision((value) => value + 1)), []);
	const entries = getDiagnosticEntries();
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(diagnosticsText());
			setCopied(true);
			window.setTimeout(() => setCopied(false), 1400);
		} catch {
			toast.error("Clipboard access was denied. Download the log instead.");
		}
	};
	const download = () => {
		const blob = new Blob([diagnosticsText()], { type: "text/plain;charset=utf-8" });
		const url = URL.createObjectURL(blob);
		const anchor = document.createElement("a");
		anchor.href = url;
		anchor.download = `framecast-diagnostics-${new Date().toISOString().replace(/[:.]/g, "-")}.log`;
		anchor.click();
		window.setTimeout(() => URL.revokeObjectURL(url), 1000);
	};
	const speech = browserSpeechRecognition() !== null;
	const recorder = typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getDisplayMedia);
	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<button type="button" className={topbarStyles.ghostBtn} aria-expanded={open} aria-label="Diagnostics">
					<Activity size={15} /> Logs
				</button>
			</PopoverTrigger>
			<PopoverContent align="end" sideOffset={6} collisionPadding={12} animated={false} className="w-auto border-0 bg-transparent p-0 shadow-none">
				<section className={styles.panel} aria-label="FrameCast diagnostics">
					<header className={styles.head}>
						<div><strong>Diagnostics</strong><span>Local session · nothing uploaded</span></div>
						<span className={styles.count}>{entries.length}</span>
					</header>
					<div className={styles.capabilities}>
						<span data-ok={!isBrowserRuntime()}>{isBrowserRuntime() ? "Browser DOM preview" : "Native compositor"}</span>
						<span data-ok={recorder}>Capture {recorder ? "ready" : "unavailable"}</span>
						<span data-ok={speech}>Live speech {speech ? "available" : "not exposed"}</span>
					</div>
					<div className={styles.actions}>
						<button type="button" onClick={() => void copy()}>{copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}</button>
						<button type="button" onClick={download}><Download /> Download</button>
						<button type="button" onClick={clearDiagnostics} disabled={entries.length === 0}><Trash2 /> Clear</button>
					</div>
					<div className={styles.log} role="log" aria-live="off">
						{entries.length === 0 ? <p className={styles.empty}>Recording, import, playback, and caption events will appear here.</p> : null}
						{[...entries].reverse().slice(0, 100).map((entry) => (
							<article key={entry.id} className={styles.entry} data-level={entry.level}>
								<div><time>{entry.at.slice(11, 19)}</time><strong>{entry.scope}</strong><span>{entry.level}</span></div>
								<p>{entry.message}</p>
								{entry.detail ? <pre>{entry.detail}</pre> : null}
							</article>
						))}
					</div>
				</section>
			</PopoverContent>
		</Popover>
	);
}
