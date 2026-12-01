import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const baseURL = process.env.FRAMECAST_URL ?? "http://127.0.0.1:4173/";
const fixture = process.env.FRAMECAST_FIXTURE ?? "/home/user/framecast-test-media/framecast-fixture.webm";
const browser = await chromium.launch({ headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
const errors = [];
const consoleLines = [];
page.on("pageerror", (error) => errors.push(String(error)));
page.on("console", (message) => {
	consoleLines.push(`${message.type()}: ${message.text()}`);
	if (message.type() === "error") errors.push(message.text());
});
page.on("response", (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
const result = { checks: {}, errors, consoleLines };
try {
	await page.goto(baseURL, { waitUntil: "networkidle" });
	const chooserPromise = page.waitForEvent("filechooser");
	await page.getByRole("button", { name: "Import a video", exact: true }).click();
	const chooser = await chooserPromise;
	await chooser.setFiles(fixture);
	await page.waitForSelector('video[src^="blob:"]', { timeout: 20_000 });
	await page.waitForFunction(() => {
		const video = document.querySelector('video[src^="blob:"]');
		return video && video.readyState >= 2 && video.videoWidth > 0;
	}, { timeout: 20_000 });
	result.checks.metadata = await page.evaluate(() => {
		const video = document.querySelector('video[src^="blob:"]');
		const style = getComputedStyle(video);
		const rect = video.getBoundingClientRect();
		return {
			duration: video.duration,
			videoWidth: video.videoWidth,
			videoHeight: video.videoHeight,
			visibility: style.visibility,
			display: style.display,
			opacity: style.opacity,
			width: rect.width,
			height: rect.height,
			readyState: video.readyState,
			selectedVideoTracks: video.videoTracks ? [...video.videoTracks].map((track) => track.selected) : "not-exposed",
		};
	});
	await page.screenshot({ path: "/home/user/framecast-import-visible.png", fullPage: true });
	await page.getByRole("button", { name: "Play", exact: true }).click();
	await page.waitForTimeout(1400);
	result.checks.playback = await page.evaluate(() => {
		const video = document.querySelector('video[src^="blob:"]');
		return { currentTime: video.currentTime, paused: video.paused, ended: video.ended, readyState: video.readyState };
	});
	await page.screenshot({ path: "/home/user/framecast-playing-visible.png", fullPage: true });
	await page.getByRole("button", { name: "Pause", exact: true }).click();

	// Add real timeline text, edit its contents, and select a real animation.
	await page.getByRole("button", { name: "Add text, an arrow, an image or a blur at the current time", exact: true }).click();
	const annotationText = page.locator("textarea[placeholder='Type your text…']");
	await annotationText.waitFor({ timeout: 10_000 });
	await annotationText.fill("FrameCast makes ideas move");
	await page.getByRole("button", { name: "Pop", exact: true }).click();
	result.checks.annotation = await page.locator("[data-animation='pop']").evaluate((element) => ({
		text: element.textContent,
		animationName: getComputedStyle(element).animationName,
		visibility: getComputedStyle(element).visibility,
	}));

	// Import phrase-timed captions through the actual inspector controls.
	await page.getByRole("button", { name: "Transcript", exact: true }).click();
	await page.getByRole("button", { name: "Captions", exact: true }).click();
	const captionChooserPromise = page.waitForEvent("filechooser");
	await page.getByRole("button", { name: "Import SRT / VTT", exact: true }).click();
	const captionChooser = await captionChooserPromise;
	await captionChooser.setFiles("/home/user/framecast-test-media/framecast-captions.vtt");
	await page.locator("[data-caption-id]").waitFor({ timeout: 10_000 });
	result.checks.firstCaption = await page.locator("[data-caption-id]").textContent();
	await page.screenshot({ path: "/home/user/framecast-captions-annotations-visible.png", fullPage: true });
	await page.getByRole("button", { name: "Play", exact: true }).click();
	await page.waitForTimeout(2800);
	await page.getByRole("button", { name: "Pause", exact: true }).click();
	result.checks.secondCaption = await page.locator("[data-caption-id]").textContent();
	result.checks.playbackAfterCaptions = await page.evaluate(() => document.querySelector('video[src^="blob:"]').currentTime);
	await page.screenshot({ path: "/home/user/framecast-second-caption-visible.png", fullPage: true });

	// Apply a complete studio look through the same undoable settings writer as native.
	await page.getByRole("button", { name: "Presets", exact: true }).click();
	await page.getByRole("menuitemradio", { name: /Glass Jelly/ }).click();
	result.checks.presetApplied = await page.locator('[data-browser-playback="true"]').evaluate((element) => getComputedStyle(element).backgroundImage.includes("radial-gradient"));
	await page.screenshot({ path: "/home/user/framecast-glass-jelly-preset.png", fullPage: true });

	// Verify the cursor halo and material response without replacing the OS cursor.
	const brand = page.getByRole("button", { name: "FrameCast Studio", exact: true });
	await brand.hover();
	await page.waitForTimeout(500);
	result.checks.jelly = await page.evaluate(() => ({
		haloOpacity: getComputedStyle(document.querySelector(".framecast-jelly-cursor")).opacity,
		logoTransform: getComputedStyle(document.querySelector('[aria-label="FrameCast Studio"] img')).transform,
	}));

	await page.getByRole("button", { name: "Diagnostics", exact: true }).click();
	result.checks.diagnostics = {
		metadata: await page.getByText("Video metadata decoded", { exact: true }).count(),
		playback: await page.getByText("Video playback started", { exact: true }).count(),
		captionImport: await page.getByText("Caption file imported", { exact: true }).count(),
	};
	await page.screenshot({ path: "/home/user/framecast-diagnostics-open.png", fullPage: true });

	result.ok = result.checks.metadata.visibility === "visible" &&
		result.checks.metadata.videoWidth === 960 && result.checks.playback.currentTime > 0.5 &&
		result.checks.annotation.text === "FrameCast makes ideas move" && result.checks.annotation.animationName !== "none" &&
		result.checks.firstCaption === "Welcome to FrameCast Studio Real video, animated" &&
		result.checks.secondCaption === "words, and captions" &&
		result.checks.presetApplied === true &&
		result.checks.jelly.haloOpacity === "1" && result.checks.jelly.logoTransform !== "none" &&
		result.checks.diagnostics.metadata > 0 && result.checks.diagnostics.playback > 0 && result.checks.diagnostics.captionImport > 0 &&
		errors.length === 0;
} catch (error) {
	result.fatal = String(error);
	result.ok = false;
	await page.screenshot({ path: "/home/user/framecast-media-verification-failure.png", fullPage: true }).catch(() => undefined);
} finally {
	await writeFile("/home/user/framecast-media-verification.json", JSON.stringify(result, null, 2));
	console.log(JSON.stringify({ ok: result.ok, checks: result.checks, fatal: result.fatal, errors }, null, 2));
	await browser.close();
}
if (!result.ok) process.exitCode = 1;
