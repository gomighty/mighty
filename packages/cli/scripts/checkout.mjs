import { execFileSync } from "node:child_process";
import path from "node:path";

// Run the same CLI and package contents a published install would get.
const destination = path.resolve(".tmp/packages");
console.log("Building Mighty from this checkout…");
execFileSync("vp", ["run", "build"]);
execFileSync("pnpm", [
  "--filter",
  "@gomighty/core",
  "--filter",
  "@gomighty/hono",
  "--filter",
  "@gomighty/cli",
  "pack",
  "--pack-destination",
  destination,
]);
// Do not pass pnpm's workspace-specific npmrc settings to the starter's npm install.
for (const key of Object.keys(process.env)) {
  if (key.startsWith("npm_config_")) delete process.env[key];
}
process.env.MIGHTY_PACKAGES = destination;
await import("../dist/mighty.mjs");
