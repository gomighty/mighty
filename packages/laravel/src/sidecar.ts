import path from "node:path";

import { mighty, MightyPageNotFoundError } from "@gomighty/hono";
import { z } from "astro/zod";
import { Hono } from "hono";

export interface SidecarOptions {
  mode: "development" | "production";
  root?: string;
  outDir?: string;
  hostname?: string;
  port?: number;
  assetOrigin?: string;
  allowedOrigins?: (string | RegExp)[];
}

const renderRequest = z.object({
  page: z.string().min(1),
  props: z.record(z.string(), z.unknown()).optional(),
  context: z.record(z.string(), z.unknown()).optional(),
  slots: z.record(z.string(), z.string()).optional(),
  partial: z.boolean().optional(),
});

export function createApp({
  mode,
  root = "resources/astro",
  outDir = "bootstrap/mighty",
  hostname = "127.0.0.1",
  port = 13715,
  allowedOrigins,
  assetOrigin = `http://${hostname}:${port}`,
}: SidecarOptions): Hono {
  const config = {
    root: path.resolve(root),
    outDir: path.resolve(outDir),
    ...(allowedOrigins && { vite: { server: { cors: { origin: allowedOrigins } } } }),
  };
  const app = new Hono();
  const renderer = app.use(
    mighty(mode === "development" ? { mode, config, assetOrigin } : { mode, config }),
  );

  renderer.post("/__mighty__/render", async (c) => {
    const json =
      c.req.header("content-type")?.split(";")[0]?.trim().toLowerCase() === "application/json";
    const input = renderRequest.safeParse(
      json ? await c.req.json<unknown>().catch(() => null) : null,
    );
    if (!input.success)
      return c.json({ error: { code: "invalid_request", message: "Invalid render request" } }, 400);
    const { context = {}, ...request } = input.data;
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

  return app;
}
