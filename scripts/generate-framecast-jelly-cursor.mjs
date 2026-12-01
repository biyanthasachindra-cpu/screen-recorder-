import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const design = path.join(root, "design", "cursors", "framecast-jelly");
const output = path.join(root, "public", "cursors", "framecast-jelly");
await Promise.all([mkdir(design, { recursive: true }), mkdir(output, { recursive: true })]);
const defs = `
<defs>
  <linearGradient id="edge" x1="12" y1="8" x2="110" y2="120" gradientUnits="userSpaceOnUse"><stop stop-color="#a7f3d0"/><stop offset=".38" stop-color="#60a5fa"/><stop offset=".7" stop-color="#a78bfa"/><stop offset="1" stop-color="#fb7185"/></linearGradient>
  <linearGradient id="body" x1="28" y1="12" x2="86" y2="110" gradientUnits="userSpaceOnUse"><stop stop-color="#ecfeff"/><stop offset=".18" stop-color="#67e8f9"/><stop offset=".52" stop-color="#818cf8"/><stop offset=".82" stop-color="#c084fc"/><stop offset="1" stop-color="#f472b6"/></linearGradient>
  <linearGradient id="shine" x1="20" y1="10" x2="70" y2="90" gradientUnits="userSpaceOnUse"><stop stop-color="white" stop-opacity=".95"/><stop offset=".42" stop-color="white" stop-opacity=".12"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
  <filter id="shadow" x="-40%" y="-40%" width="190%" height="200%"><feDropShadow dx="3" dy="6" stdDeviation="4" flood-color="#25134f" flood-opacity=".45"/></filter>
</defs>`;
const arrow = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">${defs}
<path d="M16 10 Q13 7 15 16 L25 80 Q27 88 33 81 L44 67 L59 101 Q62 108 68 104 L76 99 Q81 96 77 89 L62 58 L88 55 Q97 53 88 47 Z" fill="url(#body)" stroke="#312e81" stroke-width="6" stroke-linejoin="round" filter="url(#shadow)"/>
<path d="M19 16 L27 73 L41 57 Q46 52 50 58 L63 84 L55 57 Q53 50 61 49 L79 47 Z" fill="url(#shine)"/>
<path d="M23 22 L43 29" fill="none" stroke="white" stroke-opacity=".8" stroke-width="4" stroke-linecap="round"/>
</svg>`;
const pointer = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">${defs}
<path d="M43 116 Q32 111 29 98 L24 76 Q21 64 29 61 Q36 58 41 70 L44 78 L40 20 Q39 5 50 4 Q61 4 61 19 L62 53 Q64 43 73 45 Q80 46 80 56 Q84 47 92 51 Q99 54 96 65 Q104 59 110 67 Q114 72 109 84 L102 104 Q96 121 72 123 Q52 124 43 116 Z" fill="url(#body)" stroke="#312e81" stroke-width="6" stroke-linejoin="round" filter="url(#shadow)"/>
<path d="M47 18 Q47 11 51 11 Q55 11 55 19 L56 70 Q56 77 51 76 Q47 75 47 68 Z M33 69 Q29 66 30 73 L36 96 Q40 108 51 112" fill="none" stroke="url(#shine)" stroke-width="6" stroke-linecap="round"/>
<path d="M64 57 L65 76 M82 60 L80 78 M97 69 L93 83" stroke="#4c1d95" stroke-opacity=".42" stroke-width="3" stroke-linecap="round"/>
</svg>`;
const browser = await chromium.launch({ headless: true });
try {
	const page = await browser.newPage();
	for (const [name, svg] of [["arrow", arrow], ["pointer", pointer]]) {
		await writeFile(path.join(design, `${name}.svg`), svg);
		const data = await page.evaluate(async (source) => {
			const image = new Image();
			image.src = `data:image/svg+xml;base64,${btoa(source)}`;
			await image.decode();
			const canvas = document.createElement("canvas");
			canvas.width = canvas.height = 128;
			canvas.getContext("2d").drawImage(image, 0, 0);
			return canvas.toDataURL("image/png").split(",")[1];
		}, svg);
		await writeFile(path.join(output, `${name}.png`), Buffer.from(data, "base64"));
	}
} finally {
	await browser.close();
}
console.log("Generated original FrameCast Jelly cursor artwork (arrow hotspot 0.125,0.078125; pointer 0.390625,0.03125).");
