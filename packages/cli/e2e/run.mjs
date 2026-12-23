import { spawn } from "node:child_process";
import { once } from "node:events";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import { freePort } from "../src/commands.ts";

const [cwd, requested = "0", mode = "preview"] = process.argv.slice(2);
const port = String(await freePort(Number(requested)));
const origin = "http://127.0.0.1:" + port;
const app = spawn("node_modules/.bin/mighty", [mode, "--port", port, "--strict-port"], {
  cwd,
  stdio: "inherit",
});
const exit = once(app, "exit");

async function waitForApp(deadline = Date.now() + 90_000) {
  // Rust may still be compiling, and Wrangler has to connect both Workers.
  if (Date.now() > deadline || app.exitCode !== null)
    throw new Error("Starter did not start at " + origin);
  const result = await fetch(origin, { signal: AbortSignal.timeout(4000) }).catch(() => null);
  await result?.body?.cancel();
  if (result?.ok) return;
  await delay(500);
  return waitForApp(deadline);
}

try {
  await waitForApp();
  const suite = spawn(
    process.execPath,
    ["--test", path.join(import.meta.dirname, "starter.test.mjs")],
    {
      env: { ...process.env, MIGHTY_TEST_ORIGIN: origin },
      stdio: "inherit",
    },
  );
  const [code] = await once(suite, "exit");
  process.exitCode = code ?? 1;
} finally {
  app.kill();
  await exit;
}
