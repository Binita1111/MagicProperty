// Bundles tests/api-integration.mjs (the real src/lib/api.js client) for Node with esbuild — already installed as a Vite dependency — and runs it.
import { build } from "esbuild";
import { spawnSync } from "node:child_process";

const API_URL = process.env.API_URL || "http://127.0.0.1:8000/api";
const out = ".tmp/api-test.mjs";
await build({
  entryPoints: ["tests/api-integration.mjs"], bundle: true, platform: "node", format: "esm", outfile: out, logLevel: "error",
  define: { "import.meta.env.VITE_API_URL": JSON.stringify(API_URL) },
});
process.exit(spawnSync(process.execPath, [out], { stdio: "inherit" }).status ?? 1);
