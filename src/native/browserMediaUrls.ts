import { logDiagnostic } from "@/lib/diagnostics";

const urls = new Set<string>();
let cleanupInstalled = false;

function installCleanup(): void {
	if (cleanupInstalled || typeof window === "undefined") return;
	cleanupInstalled = true;
	window.addEventListener("pagehide", () => {
		for (const url of urls) URL.revokeObjectURL(url);
		urls.clear();
	});
}

export function createBrowserMediaUrl(blob: Blob, label: string): string {
	installCleanup();
	const url = URL.createObjectURL(blob);
	urls.add(url);
	logDiagnostic("info", "media", "Created browser media URL", { label, bytes: blob.size, type: blob.type });
	return url;
}

export function releaseBrowserMediaUrl(url: string): void {
	if (!urls.delete(url)) return;
	URL.revokeObjectURL(url);
	logDiagnostic("info", "media", "Released browser media URL", { url: url.slice(0, 80) });
}
