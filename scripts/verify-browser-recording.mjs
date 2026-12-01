import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const baseURL = process.env.FRAMECAST_URL ?? "http://127.0.0.1:4173/";
const browser = await chromium.launch({
	headless: true,
	args: [
		"--autoplay-policy=no-user-gesture-required",
		"--use-fake-ui-for-media-stream",
		"--use-fake-device-for-media-stream",
		"--auto-select-tab-capture-source-by-title=FrameCast Studio",
	],
});
const context = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
const page = await context.newPage();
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
	await page.getByRole("button", { name: "Record your screen", exact: true }).click();
	await page.getByRole("button", { name: "Start recording", exact: true }).click();
	await page.getByRole("region", { name: "Browser recording controls", exact: true }).waitFor({ timeout: 20_000 });
	await page.getByRole("button", { name: "Pause", exact: true }).waitFor({ timeout: 20_000 });
	await page.waitForTimeout(1400);
	result.checks.started = await page.getByLabel("Recording elapsed time", { exact: true }).textContent();
	await page.screenshot({ path: "/home/user/framecast-recording-active.png", fullPage: true });
	await page.getByRole("button", { name: "Pause", exact: true }).click();
	await page.getByRole("button", { name: "Resume", exact: true }).waitFor();
	const pausedAt = await page.getByLabel("Recording elapsed time", { exact: true }).textContent();
	await page.waitForTimeout(1100);
	result.checks.pause = { pausedAt, afterWait: await page.getByLabel("Recording elapsed time", { exact: true }).textContent() };
	await page.getByRole("button", { name: "Resume", exact: true }).click();
	await page.waitForTimeout(900);
	await page.getByRole("button", { name: "Stop & edit", exact: true }).click();
	await page.waitForSelector('video[src^="blob:"]', { timeout: 30_000 });
	await page.waitForFunction(() => {
		const video = document.querySelector('video[src^="blob:"]');
		return video && video.readyState >= 2 && video.videoWidth > 0;
	});
	result.checks.imported = await page.evaluate(async () => {
		const video = document.querySelector('video[src^="blob:"]');
		const blob = await (await fetch(video.src)).blob();
		return {
			bytes: blob.size,
			type: blob.type,
			duration: video.duration,
			videoWidth: video.videoWidth,
			videoHeight: video.videoHeight,
			visibility: getComputedStyle(video).visibility,
		};
	});
	await page.getByRole("button", { name: "Play", exact: true }).click();
	await page.waitForTimeout(1200);
	result.checks.playback = await page.evaluate(() => {
		const video = document.querySelector('video[src^="blob:"]');
		return { currentTime: video.currentTime, paused: video.paused, readyState: video.readyState };
	});
	await page.getByRole("button", { name: "Pause", exact: true }).click();
	await page.screenshot({ path: "/home/user/framecast-recording-imported-playing.png", fullPage: true });
	await page.getByRole("button", { name: "Diagnostics", exact: true }).click();
	result.checks.diagnostics = {
		started: await page.getByText("Browser recording started", { exact: true }).count(),
		stopped: await page.getByText("Browser recording finalized", { exact: true }).count(),
		imported: await page.getByText("Importing completed recording into a new project", { exact: true }).count(),
	};
	result.ok = result.checks.pause.pausedAt === result.checks.pause.afterWait &&
		result.checks.imported.bytes > 10_000 && result.checks.imported.videoWidth > 0 &&
		result.checks.imported.visibility === "visible" && result.checks.playback.currentTime > 0.5 &&
		result.checks.diagnostics.started > 0 && result.checks.diagnostics.stopped > 0 && result.checks.diagnostics.imported > 0 &&
		errors.length === 0;
} catch (error) {
	result.fatal = String(error);
	result.ok = false;
	await page.screenshot({ path: "/home/user/framecast-recording-verification-failure.png", fullPage: true }).catch(() => undefined);
} finally {
	await writeFile("/home/user/framecast-recording-verification.json", JSON.stringify(result, null, 2));
	console.log(JSON.stringify({ ok: result.ok, checks: result.checks, fatal: result.fatal, errors }, null, 2));
	await browser.close();
}
if (!result.ok) process.exitCode = 1;
