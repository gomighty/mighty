import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import path from "node:path";

import { build, type AstroInlineConfig } from "astro";
import { Hono } from "hono";

import { createInstance, type MightyHonoOptions } from "@/instance";
import { createMiddleware } from "@/middleware";

import type { SharedContext } from "../fixtures/context/shared";

type AppEnv = {
  Variables: {
    share: (data: Partial<SharedContext>) => void;
  };
};

export function getFixture(fixtureName: string): {
  fixtureRoot: string;
  build: (output: "static" | "server") => Promise<void>;
  createApp: (mode?: MightyHonoOptions["mode"]) => Promise<Hono<AppEnv>>;
  clean: () => Promise<void>;
} {
  const fixtureRoot = path.join(import.meta.dirname, "..", "fixtures", fixtureName);
  const instanceDir = path.join(fixtureRoot, ".tmp", randomUUID());
  const config: AstroInlineConfig = {
    root: fixtureRoot,
    logLevel: "warn",
    outDir: path.join(instanceDir, "dist"),
    cacheDir: path.join(instanceDir, "cache"),
    vite: { cacheDir: path.join(instanceDir, "vite"), server: { ws: false } },
  };
  let stop: (() => Promise<void>) | undefined;

  return {
    fixtureRoot,
    build: (output) => build({ ...config, output }),
    createApp: async (mode) => {
      const instance = await createInstance({ mode, config });
      stop = instance.stop;
      const app = new Hono<AppEnv>();
      app.use(createMiddleware(instance));
      return app;
    },
    clean: async () => {
      await stop?.();
      await rm(instanceDir, { recursive: true, force: true });
    },
  };
}

export function imageEndpointUrl(html: string): string {
  const src = html.match(/src="([^"]*\/_image\?[^"]+)"/)?.[1];
  if (!src) throw new Error("Missing Astro image URL");
  return src.replaceAll("&amp;", "&");
}
