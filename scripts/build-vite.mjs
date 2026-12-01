import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const viteBin = path.join(root, "node_modules", "vite", "bin", "vite.js");

function run(args, env = process.env) {
	const result = spawnSync(process.execPath, args, {
		cwd: root,
		env,
		stdio: "inherit",
	});
	if (result.error) {
		throw result.error;
	}
	if (result.status !== 0) {
		process.exit(result.status ?? 1);
	}
}

// Separate processes are intentional: Rollup's renderer and main-process graphs
// can otherwise exceed 2 GB together even though each phase succeeds on its own.
run([viteBin, "build"], { ...process.env, FRAMECAST_RENDERER_ONLY: "1" });
run([path.join(root, "scripts", "build-electron.mjs")]);
