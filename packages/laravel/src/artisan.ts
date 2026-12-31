import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdir, open, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { serve } from "@hono/node-server";

import { createApp } from "./sidecar";

const root = path.resolve("resources/astro");
const outDir = process.env.MIGHTY_BUILD_DIR ?? path.resolve("bootstrap/mighty");
const storage = process.env.MIGHTY_STORAGE ?? path.resolve("storage/framework");
const url = new URL(process.env.MIGHTY_URL ?? "http://127.0.0.1:13715");
const mode = process.env.MIGHTY_COMMAND === "dev" ? "development" : "production";
const id = randomUUID();
const instance = path.join(storage, "mighty.instance");
const hot = path.join(storage, "mighty.hot");

async function publish(file: string, data: string) {
  const temp = file + "." + id;
  await writeFile(temp, data, { mode: 0o600 });
  await rename(temp, file);
}

async function checkEntry() {
  const metadata: { serverEntry: string } = JSON.parse(
    await readFile(path.join(outDir, "mighty/build.json"), "utf8"),
  );
  const entry = await open(path.resolve(outDir, metadata.serverEntry), "r");
  try {
    const info = await entry.stat();
    if (!info.isFile() || !info.size) throw new Error("Invalid server entry");
  } finally {
    await entry.close();
  }
}

async function run() {
  const hostname = process.env.MIGHTY_HOST || url.hostname;
  const port = Number(url.port || 80);
  const app = createApp({
    root,
    outDir,
    mode,
    hostname,
    port,
    allowedOrigins:
      mode === "development" && process.env.APP_URL
        ? [(await import("vite")).defaultAllowedOrigins, new URL(process.env.APP_URL).origin]
        : undefined,
    assetOrigin: process.env.MIGHTY_ASSET_ORIGIN || url.origin,
  });
  app.post("/__mighty__/check", async (c) => {
    if (mode === "production") {
      try {
        await checkEntry();
      } catch (error) {
        console.error(error);
        return c.text(
          "Missing or unreadable server entry. Run php artisan mighty:build or deploy the complete build.",
          503,
        );
      }
    }
    return c.json({ mode });
  });
  app.post("/__mighty__/stop", (c) => {
    if (c.req.header("X-Mighty-Instance") !== id) return c.notFound();
    setImmediate(shutdown);
    return c.text("Stopping Mighty");
  });

  const server = serve({ fetch: app.fetch, hostname, port });
  await once(server, "listening");
  const ready = await app.request("/__mighty__/check", { method: "POST" });
  if (!ready.ok) throw new Error(await ready.text());

  await mkdir(storage, { recursive: true });
  await publish(instance, id);
  if (mode === "development") await publish(hot, url.origin);
  console.log(`Mighty ${mode} ready at ${url.origin}`);

  let stopping = false;
  function shutdown() {
    if (stopping) return;
    stopping = true;
    server.close(async () => {
      if ((await readFile(instance, "utf8").catch(() => null)) === id) {
        if (
          mode === "development" &&
          (await readFile(hot, "utf8").catch(() => null)) === url.origin
        )
          await unlink(hot);
        await unlink(instance);
      }
      process.exit(0);
    });
  }

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

try {
  if (process.env.MIGHTY_COMMAND === "build") {
    const { buildApp } = await import("./build");
    await buildApp(root, outDir, process.env.MIGHTY_PUBLIC_DIR ?? path.resolve("public"));
  } else {
    await run();
  }
} catch (error) {
  console.error(error);
  process.exit(1);
}
