// Native availability is a property of the process, not of the compatibility shim.
// Snapshot it BEFORE browserShim installs window.electronAPI; checking the property
// afterwards would misidentify every plain-browser session as Electron.
const nativeAvailableAtStartup = typeof window !== "undefined" && Boolean(window.electronAPI);

export function isBrowserRuntime(): boolean {
	return typeof window !== "undefined" && !nativeAvailableAtStartup;
}

export function hasNativeRuntime(): boolean {
	return nativeAvailableAtStartup;
}
