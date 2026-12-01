export type DiagnosticLevel = "info" | "warn" | "error";

export interface DiagnosticEntry {
	id: number;
	at: string;
	level: DiagnosticLevel;
	scope: string;
	message: string;
	detail?: string;
}

const MAX_ENTRIES = 300;
const entries: DiagnosticEntry[] = [];
const listeners = new Set<() => void>();
let sequence = 0;
let hooksInstalled = false;

function printable(value: unknown): string | undefined {
	if (value === undefined) return undefined;
	if (typeof value === "string") return value.slice(0, 4000);
	try {
		return JSON.stringify(value, (_key, item: unknown) => {
			if (item instanceof Error) return { name: item.name, message: item.message, stack: item.stack };
			if (typeof item === "bigint") return String(item);
			return item;
		}).slice(0, 4000);
	} catch {
		return String(value).slice(0, 4000);
	}
}

export function logDiagnostic(
	level: DiagnosticLevel,
	scope: string,
	message: string,
	detail?: unknown,
): void {
	const entry: DiagnosticEntry = {
		id: ++sequence,
		at: new Date().toISOString(),
		level,
		scope,
		message,
		detail: printable(detail),
	};
	entries.push(entry);
	if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
	const line = `[framecast:${scope}] ${message}`;
	const consoleDetail = entry.detail ? ` ${entry.detail}` : "";
	if (level === "error") console.error(line + consoleDetail);
	else if (level === "warn") console.warn(line + consoleDetail);
	else console.info(line + consoleDetail);
	for (const listener of listeners) listener();
}

export function getDiagnosticEntries(): readonly DiagnosticEntry[] {
	return entries;
}

export function subscribeDiagnostics(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function clearDiagnostics(): void {
	entries.splice(0, entries.length);
	for (const listener of listeners) listener();
}

export function diagnosticsText(): string {
	const runtime = {
		generatedAt: new Date().toISOString(),
		userAgent: typeof navigator === "undefined" ? "unknown" : navigator.userAgent,
		platform: typeof navigator === "undefined" ? "unknown" : navigator.platform,
		language: typeof navigator === "undefined" ? "unknown" : navigator.language,
		online: typeof navigator === "undefined" ? null : navigator.onLine,
	};
	return `${JSON.stringify(runtime, null, 2)}\n\n${entries
		.map((entry) => `${entry.at} ${entry.level.toUpperCase()} [${entry.scope}] ${entry.message}${entry.detail ? `\n${entry.detail}` : ""}`)
		.join("\n")}`;
}

/** Capture failures which would otherwise only exist in a closed developer console. */
export function installDiagnosticHooks(): void {
	if (hooksInstalled || typeof window === "undefined") return;
	hooksInstalled = true;
	window.addEventListener("error", (event) => {
		logDiagnostic("error", "window", event.message, {
			source: event.filename,
			line: event.lineno,
			column: event.colno,
			error: event.error,
		});
	});
	window.addEventListener("unhandledrejection", (event) => {
		logDiagnostic("error", "promise", "Unhandled rejection", event.reason);
	});
	logDiagnostic("info", "runtime", "Diagnostic logging ready");
}
