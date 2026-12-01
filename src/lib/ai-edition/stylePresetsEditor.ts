// Renderer half of style presets: between the editor settings snapshot and a preset's
// appearance. The file format and its validation live in stylePresets.ts, which the main
// process shares.

import {
	DEFAULT_EDITOR_SETTINGS,
	type EditorSettingsPatch,
	type EditorSettingsSnapshot,
} from "@/lib/ai-edition/store/editorSettings";
import type { StylePreset, StylePresetAppearance } from "@/lib/ai-edition/stylePresets";

/** Copies the appearance fields out of a settings snapshot — nothing footage-dependent. */
export function stylePresetAppearanceFromSettings(
	settings: EditorSettingsSnapshot,
): StylePresetAppearance {
	return {
		wallpaper: settings.wallpaper,
		wallpaperMotion: settings.wallpaperMotion,
		frame: settings.frame,
		frameTheme: settings.frameTheme,
		aspectRatio: settings.aspectRatio,
		shadowIntensity: settings.shadowIntensity,
		backgroundBlur: settings.backgroundBlur,
		motionBlurAmount: settings.motionBlurAmount,
		depthOfField: settings.depthOfField,
		borderRadius: settings.borderRadius,
		padding: settings.padding,
		webcamLayoutPreset: settings.webcamLayoutPreset,
		webcamMaskShape: settings.webcamMaskShape,
		webcamRoundness: settings.webcamRoundness,
		webcamMirrored: settings.webcamMirrored,
		webcamReactiveZoom: settings.webcamReactiveZoom,
		webcamSizePreset: settings.webcamSizePreset,
		webcamBackgroundMode: settings.webcamBackgroundMode,
		webcamWallpaper: settings.webcamWallpaper,
		webcamBlurIntensity: settings.webcamBlurIntensity,
		cursor: {
			size: settings.cursor.size,
			smoothing: settings.cursor.smoothing,
			motionBlur: settings.cursor.motionBlur,
			clickBounce: settings.cursor.clickBounce,
			model3d: settings.cursor.model3d,
			asArrow: [...settings.cursor.asArrow],
			clickImpact: settings.cursor.clickImpact,
			clickSound: settings.cursor.clickSound,
			clickSoundGainDb: settings.cursor.clickSoundGainDb,
		},
		cursorShow: settings.cursorShow,
		cursorAutoHide: settings.cursorAutoHide,
		cursorTheme: settings.cursorTheme,
	};
}

/** Whether two appearances look the same. The output format is part of the look: left out of
 *  this, two presets saved at different formats match at once and switching between them
 *  applies an identical patch — nothing moves, and two rows read as active. */
export function sameStylePresetLook(a: StylePresetAppearance, b: StylePresetAppearance): boolean {
	return sameValue(a, b);
}

/** Structural equality over plain JSON-shaped values. A preset read from disk carries its
 *  keys in file order, so a key-order-sensitive comparison would never light a row. */
function sameValue(a: unknown, b: unknown): boolean {
	if (a === b) return true;
	if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
	const aKeys = Object.keys(a);
	const bKeys = Object.keys(b);
	if (aKeys.length !== bKeys.length) return false;
	return aKeys.every((key) =>
		sameValue((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
	);
}

export function factoryStylePresetAppearance(): StylePresetAppearance {
	return stylePresetAppearanceFromSettings(DEFAULT_EDITOR_SETTINGS);
}

/** Curated, read-only looks. Applying one is the same undoable settings patch as a user preset. */
export function editorialStylePresets(): StylePreset[] {
	const factory = factoryStylePresetAppearance();
	const make = (
		id: string,
		name: string,
		patch: Partial<StylePresetAppearance>,
		cursor: Partial<StylePresetAppearance["cursor"]> = {},
	): StylePreset => ({
		id: `framecast-${id}`,
		name,
		updatedAt: "1970-01-01T00:00:00.000Z",
		appearance: {
			...factory,
			...patch,
			cursor: { ...factory.cursor, ...patch.cursor, ...cursor },
		},
	});
	return [
		make("aurora", "Aurora Demo", {
			wallpaper: "linear-gradient(135deg, #06152f 0%, #25358a 42%, #7928ca 72%, #ff5da2 100%)",
			wallpaperMotion: "aurora",
			frame: "window",
			frameTheme: "dark",
			aspectRatio: "16:9",
			shadowIntensity: 0.82,
			backgroundBlur: 0.35,
			motionBlurAmount: 0.45,
			borderRadius: 34,
			padding: 64,
			webcamMaskShape: "square",
			webcamRoundness: 0.72,
			cursorTheme: "prism-glow",
		}, { model3d: true, clickBounce: 1.25, clickImpact: true }),
		make("jelly", "Glass Jelly", {
			wallpaper: "radial-gradient(circle at 18% 20%, #5eead4 0%, transparent 38%), radial-gradient(circle at 82% 18%, #f0abfc 0%, transparent 38%), linear-gradient(135deg, #172554, #4c1d95 55%, #9d174d)",
			wallpaperMotion: "waves",
			frame: "monitor",
			frameTheme: "dark",
			aspectRatio: "16:9",
			shadowIntensity: 0.9,
			backgroundBlur: 0.55,
			motionBlurAmount: 0.55,
			borderRadius: 42,
			padding: 58,
			webcamMaskShape: "square",
			webcamRoundness: 1,
			cursorTheme: "framecast-jelly",
		}, { model3d: true, size: 4, clickBounce: 1.65, motionBlur: 0.55, clickImpact: true }),
		make("launch", "Product Launch", {
			wallpaper: "linear-gradient(120deg, #fff7ed 0%, #fed7aa 35%, #fb7185 72%, #be123c 100%)",
			wallpaperMotion: "drift",
			frame: "window",
			frameTheme: "light",
			aspectRatio: "16:9",
			shadowIntensity: 0.65,
			backgroundBlur: 0.2,
			borderRadius: 26,
			padding: 56,
			cursorTheme: "pop-coral",
		}, { model3d: true, clickBounce: 1.2 }),
		make("tutorial", "Clean Tutorial", {
			wallpaper: "linear-gradient(145deg, #f8fafc, #dbeafe)",
			wallpaperMotion: "none",
			frame: "window",
			frameTheme: "light",
			aspectRatio: "16:9",
			shadowIntensity: 0.4,
			backgroundBlur: 0,
			motionBlurAmount: 0.1,
			borderRadius: 18,
			padding: 42,
			cursorTheme: "star-sprout",
		}, { model3d: true, size: 3.2, clickBounce: 0.8 }),
		make("terminal", "Code & Terminal", {
			wallpaper: "linear-gradient(145deg, #020617 0%, #0f172a 55%, #064e3b 100%)",
			wallpaperMotion: "none",
			frame: "laptop",
			frameTheme: "dark",
			aspectRatio: "16:9",
			shadowIntensity: 0.75,
			backgroundBlur: 0.25,
			borderRadius: 12,
			padding: 46,
			cursorTheme: "studio-ink",
		}, { model3d: true, size: 3, clickBounce: 0.6 }),
		make("vertical", "Vertical Social", {
			wallpaper: "linear-gradient(165deg, #2e1065 0%, #831843 52%, #f59e0b 100%)",
			wallpaperMotion: "aurora",
			frame: "phone",
			frameTheme: "dark",
			aspectRatio: "9:16",
			shadowIntensity: 0.8,
			backgroundBlur: 0.4,
			motionBlurAmount: 0.35,
			borderRadius: 34,
			padding: 38,
			webcamMaskShape: "square",
			webcamRoundness: 0.85,
			cursorTheme: "pixel-candy",
		}, { model3d: true, size: 3.8, clickBounce: 1.35, clickImpact: true }),
	];
}

/**
 * The whole preset as ONE settings patch, so `useEditorSettings().set(patch)` applies it as
 * a single undo step.
 *
 * `EditorSettingsPatch` has no top-level `cursorTheme` or `cursorShow`: both travel inside
 * `cursor` as `theme` and `show`. Auto-hide is written both ways (`cursor.autoHide` and
 * `cursorAutoHide`) because `nextLegacy` accepts either and they land on the same key.
 *
 * `aspectRatio` travels with the look: a preset saved at 16:9 restores 16:9, and a look is
 * only ever active at the one format it was saved at. `aspectRatio` stays out of what a NEW
 * project takes from a preset (`stylePresetLegacyEditor`) — the format belongs to the take.
 */
export function stylePresetPatch(appearance: StylePresetAppearance): EditorSettingsPatch {
	return {
		wallpaper: appearance.wallpaper,
		wallpaperMotion: appearance.wallpaperMotion,
		frame: appearance.frame,
		frameTheme: appearance.frameTheme,
		aspectRatio: appearance.aspectRatio,
		shadowIntensity: appearance.shadowIntensity,
		backgroundBlur: appearance.backgroundBlur,
		motionBlurAmount: appearance.motionBlurAmount,
		depthOfField: appearance.depthOfField,
		borderRadius: appearance.borderRadius,
		padding: appearance.padding,
		webcamLayoutPreset: appearance.webcamLayoutPreset,
		webcamMaskShape: appearance.webcamMaskShape,
		webcamRoundness: appearance.webcamRoundness,
		webcamMirrored: appearance.webcamMirrored,
		webcamReactiveZoom: appearance.webcamReactiveZoom,
		webcamSizePreset: appearance.webcamSizePreset,
		webcamBackgroundMode: appearance.webcamBackgroundMode,
		webcamWallpaper: appearance.webcamWallpaper,
		webcamBlurIntensity: appearance.webcamBlurIntensity,
		cursor: {
			...appearance.cursor,
			theme: appearance.cursorTheme,
			show: appearance.cursorShow,
			autoHide: appearance.cursorAutoHide,
		},
		cursorAutoHide: appearance.cursorAutoHide,
	};
}
