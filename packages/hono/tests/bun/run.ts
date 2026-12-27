import { execFileSync } from "node:child_process";
import { cp, mkdir, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";

import { build } from "astro";

const fixtures = path.resolve(import.meta.dirname, "../../fixtures");
const tmp = path.join(fixtures, ".tmp");
await mkdir(tmp, { recursive: true });
const cwd = await mkdtemp(path.join(tmp, "bun-"));

function run(mode: "development" | "production") {
  execFileSync("bun", [path.join(import.meta.dirname, "runtime.ts")], {
    cwd,
    env: { ...process.env, NODE_ENV: mode },
    stdio: "inherit",
    timeout: 30000,
  });
}

async function buildFixture(fixture: string, root: string) {
  const source = path.join(fixtures, fixture);
  const target = path.join(cwd, root);
  await cp(path.join(source, "src"), path.join(target, "src"), { recursive: true });
  await cp(path.join(source, "astro.config.ts"), path.join(target, "astro.config.ts"));
  await build({ root: target, build: { inlineStylesheets: "never" }, logLevel: "warn" });
}

try {
  await buildFixture("server", "astro");
  await buildFixture("basic", "static");
  await rm(path.join(cwd, "static/dist/server"), { recursive: true, force: true });
  run("production");
  run("development");
} finally {
  await rm(cwd, { recursive: true, force: true });
}
