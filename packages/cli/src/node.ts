import { once } from "node:events";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";

import { sidecar } from "./sidecar";

export async function start(port: number, hono: boolean, development: boolean, hostname: string) {
  const app = new Hono();
  if (!development) app.use("/_astro/*", serveStatic({ root: "./astro/dist/client" }));
  if (hono) {
    const { default: backend }: { default: Hono } = await import(
      pathToFileURL(path.resolve("app.ts")).href
    );
    app.all("*", (c) => backend.fetch(c.req.raw, c.env));
  } else {
    const { createMighty } = await import("@gomighty/core");
    const renderer = await createMighty({
      mode: development ? "development" : "production",
      config: { root: "./astro" },
    });
    const handle = sidecar(renderer);
    app.all("*", (c) => handle(c.req.raw, process.env));
  }
  const server = serve({ fetch: app.fetch, port, hostname, overrideGlobalObjects: false });
  await once(server, "listening");
  console.log(`Mighty listening on http://${hostname}:${port}`);
}
