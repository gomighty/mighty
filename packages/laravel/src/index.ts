import path from "node:path";

import { mighty, MightyPageNotFoundError } from "@gomighty/hono";
import { serve, type ServerType } from "@hono/node-server";
import { Hono } from "hono";

export interface SidecarOptions {
  mode: "development" | "production";
  root?: string;
  outDir?: string;
  hostname?: string;
  port?: number;
  assetOrigin?: string;
}

function isMap(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSlots(value: unknown): value is Record<string, string> {
  return isMap(value) && Object.values(value).every((slot) => typeof slot === "string");
}

function parseRequest(body: unknown) {
  if (!isMap(body)) return undefined;
  const { page, props, context, slots, partial } = body;
  if (
    typeof page !== "string" ||
    !page ||
    (props !== undefined && !isMap(props)) ||
    (context !== undefined && !isMap(context)) ||
    (slots !== undefined && !isSlots(slots)) ||
    (partial !== undefined && typeof partial !== "boolean")
  )
    return undefined;
  return { page, props, context, slots, partial };
}

export function startSidecar({
  mode,
  root = "resources/astro",
  outDir = "bootstrap/mighty",
  hostname = "127.0.0.1",
  port = 13715,
  assetOrigin = `http://${hostname}:${port}`,
}: SidecarOptions): ServerType {
  const config = { root: path.resolve(root), outDir: path.resolve(outDir) };
  const app = new Hono().use(
    mighty(mode === "development" ? { mode, config, assetOrigin } : { mode, config }),
  );

  app.post("/__mighty__/render", async (c) => {
    const json =
      c.req.header("content-type")?.split(";")[0]?.trim().toLowerCase() === "application/json";
    const input = json && parseRequest(await c.req.json<unknown>().catch(() => null));
    if (!input)
      return c.json({ error: { code: "invalid_request", message: "Invalid render request" } }, 400);
    const { context = {}, ...request } = input;
    c.var.share(context);
    return c.json(await c.var.renderRaw(request));
  });

  app.onError((error, c) => {
    if (error instanceof MightyPageNotFoundError) {
      return c.json(
        { error: { code: "page_not_found", message: `Page ${error.page} not found` } },
        500,
      );
    }
    console.error(error);
    return c.json(
      {
        error: {
          code: "render_failed",
          message: mode === "development" ? error.message : "Astro render failed",
        },
      },
      500,
    );
  });

  return serve({ fetch: app.fetch, hostname, port });
}
