import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite-plugin-electron";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Keep these options aligned with the development configuration in vite.config.ts.
// vite-plugin-electron supplies the Node/Electron externals and dist-electron layout.
await build({
	entry: "electron/main.ts",
	vite: {
		mode: "production",
		root,
		build: { minify: false },
		resolve: {
			alias: { "@": path.join(root, "src") },
		},
	},
});

await build({
	vite: {
		mode: "production",
		root,
		build: {
			rollupOptions: {
				input: path.join(root, "electron/preload.ts"),
				output: {
					format: "cjs",
					inlineDynamicImports: true,
					entryFileNames: "[name].mjs",
					chunkFileNames: "[name].mjs",
					assetFileNames: "[name].[ext]",
				},
			},
		},
	},
});
