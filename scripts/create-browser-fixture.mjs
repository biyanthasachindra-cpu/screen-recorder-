import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const output = path.resolve(process.argv[2] ?? "../framecast-test-media/framecast-fixture.webm");
await mkdir(path.dirname(output), { recursive: true });
const browser = await chromium.launch({ headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
try {
	const page = await browser.newPage();
	const base64 = await page.evaluate(async () => {
		const canvas = document.createElement("canvas");
		canvas.width = 960;
		canvas.height = 540;
		const context = canvas.getContext("2d");
		const stream = canvas.captureStream(30);
		const audio = new AudioContext();
		const destination = audio.createMediaStreamDestination();
		const oscillator = audio.createOscillator();
		const gain = audio.createGain();
		oscillator.frequency.value = 440;
		gain.gain.value = 0.035;
		oscillator.connect(gain).connect(destination);
		oscillator.start();
		for (const track of destination.stream.getAudioTracks()) stream.addTrack(track);
		const chunks = [];
		const recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8,opus" });
		recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
		const stopped = new Promise((resolve) => { recorder.onstop = resolve; });
		recorder.start(250);
		const started = performance.now();
		await new Promise((resolve) => {
			const draw = (now) => {
				const elapsed = (now - started) / 1000;
				const hue = (220 + elapsed * 45) % 360;
				const gradient = context.createLinearGradient(0, 0, 960, 540);
				gradient.addColorStop(0, `hsl(${hue} 85% 55%)`);
				gradient.addColorStop(1, `hsl(${(hue + 100) % 360} 85% 35%)`);
				context.fillStyle = gradient;
				context.fillRect(0, 0, 960, 540);
				context.fillStyle = "rgba(5, 10, 30, .72)";
				context.roundRect(70, 65, 820, 410, 34);
				context.fill();
				context.fillStyle = "white";
				context.font = "700 62px sans-serif";
				context.fillText("FrameCast Studio", 120, 180);
				context.font = "34px sans-serif";
				context.fillStyle = "#bde8ff";
				context.fillText("Real decoded browser video", 120, 245);
				context.fillStyle = "#fef08a";
				context.font = "700 44px monospace";
				context.fillText(`${elapsed.toFixed(1)} s`, 120, 350);
				context.fillStyle = "#5eead4";
				context.beginPath();
				context.arc(700 + Math.sin(elapsed * 3) * 110, 355, 54, 0, Math.PI * 2);
				context.fill();
				if (elapsed < 5) requestAnimationFrame(draw);
				else resolve();
			};
			requestAnimationFrame(draw);
		});
		recorder.stop();
		await stopped;
		oscillator.stop();
		await audio.close();
		stream.getTracks().forEach((track) => track.stop());
		const blob = new Blob(chunks, { type: "video/webm" });
		const bytes = new Uint8Array(await blob.arrayBuffer());
		let binary = "";
		for (let index = 0; index < bytes.length; index += 0x8000) {
			binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
		}
		return btoa(binary);
	});
	await writeFile(output, Buffer.from(base64, "base64"));
	console.log(output);
} finally {
	await browser.close();
}
