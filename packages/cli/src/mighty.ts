#!/usr/bin/env node
import { existsSync } from "node:fs";
import { parseArgs } from "node:util";

import { build, deploy, local } from "./lifecycle";
import { create } from "./new";
import { readProject } from "./project";

const usage = `Mighty · Astro with your backend

  mighty new [directory] [--adapter hono|laravel-php|laravel-rust|laravel-go] [--workers] [--no-install]
  mighty dev [--port 4321]       Run your app with Astro HMR
  mighty build                   Build the frontend and backend
  mighty preview [--port 4321]   Run the production build locally
  mighty start [--port 4321]     Serve Hono or a standalone Node renderer
  mighty deploy [--dry-run]      Build and deploy to the configured host

  dev and preview try the next available port. Use --strict-port to require the requested port.`;

async function main() {
  const {
    positionals: [command, directory, ...extra],
    values,
  } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      adapter: { type: "string", short: "a" },
      workers: { type: "boolean" },
      "no-install": { type: "boolean" },
      port: { type: "string", short: "p" },
      "strict-port": { type: "boolean" },
      "dry-run": { type: "boolean" },
    },
  });
  if (!command || values.help) return console.log(usage);
  if (extra.length || (directory && command !== "new")) throw new Error(usage);
  if (values["strict-port"] && command !== "dev" && command !== "preview") throw new Error(usage);
  if (command !== "new" && (values.workers || values.adapter || values["no-install"]))
    throw new Error("Choose the backend and runtime with mighty new or in package.json.");
  if (command === "new")
    return create(directory, values.adapter, values.workers, !values["no-install"]);
  if (!["dev", "build", "preview", "deploy", "start"].includes(command)) throw new Error(usage);
  const project = await readProject();
  if (command === "build") return build(project);
  if (command === "deploy") return deploy(project, values["dry-run"] ?? false);
  if (command !== "dev" && !existsSync("astro/dist/mighty/build.json"))
    throw new Error("No production build found. Run mighty build first.");
  const port = Number(values.port ?? process.env.PORT ?? 4321);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("Expected a port between 1 and 65535");
  switch (command) {
    case "dev":
    case "preview":
      return local(project, command === "dev", port, values["strict-port"]);
    case "start": {
      if (project.workers) throw new Error("Run mighty preview for a local Workers build.");
      if (project.adapter !== "hono" && !process.env.MIGHTY_TOKEN)
        throw new Error("Set MIGHTY_TOKEN for the renderer and the Laravel app.");
      process.env.NODE_ENV = "production";
      const { start } = await import("./node");
      return start(port, project.adapter === "hono", false, process.env.HOST ?? "127.0.0.1");
    }
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode ??= 1;
}
