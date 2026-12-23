import { writeFile } from "node:fs/promises";
import type { Server } from "node:net";
import path from "node:path";

import { readBuildOutput } from "@cloudflare/build-output-utils";

import { type Command, freePort, portNumber, type Process, run } from "./commands";

// Preview the actual Astro build alongside the public Worker with Wrangler's multi-Worker dev server.
export async function previewConfig() {
  const { config, bundleDir, assetsDir } = (await readBuildOutput(path.resolve("astro"))).workers
    .default;
  if (!bundleDir || !assetsDir || !config.manifest)
    throw new Error("Missing Worker build. Run mighty build first.");
  const filename = "astro/dist/renderer.json";
  await writeFile(
    filename,
    JSON.stringify({
      name: config.name,
      compatibility_date: config.compatibilityDate,
      compatibility_flags: config.compatibilityFlags,
      main: path.join(bundleDir, config.manifest.mainModule),
      images: { binding: "IMAGES" },
      assets: { directory: assetsDir, binding: "ASSETS", html_handling: "none" },
    }),
  );
  return filename;
}

export async function workers(dev: boolean, reservation: Server, backend?: string, token?: string) {
  const commands: Process[] = [];
  const wrangler: Command = [
    "wrangler",
    "dev",
    "--local",
    "--port",
    String(portNumber(reservation)),
    "--inspector-port",
    "0",
  ];
  if (dev) {
    const readyPort = await freePort();
    commands.push({
      command: [
        "astro",
        "dev",
        "--host",
        "127.0.0.1",
        "--root",
        "astro",
        "--port",
        String(readyPort),
      ],
      readyPort,
    });
    wrangler.push("-c", "wrangler.dev.jsonc");
  } else wrangler.push("-c", "wrangler.jsonc", "-c", await previewConfig());
  if (backend)
    wrangler.push("--var", `MIGHTY_BACKEND:${backend}`, "--var", `MIGHTY_TOKEN:${token}`);
  commands.push({ command: wrangler, reservation });
  return commands;
}

export async function deployWorkers(dryRun: boolean) {
  const flags = dryRun ? ["--dry-run"] : [];
  await run(["cf", "deploy", "--prebuilt", ...flags], "astro");
  if (!dryRun) await run(["wrangler", "deploy", "--config", "wrangler.jsonc"]);
}
