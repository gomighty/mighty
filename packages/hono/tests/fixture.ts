import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import path from "node:path";

import { build } from "@gomighty/core/build";
import type { AstroInlineConfig } from "astro";
import { Hono } from "hono";

import { createMightyMiddleware } from "@/middleware";
import type { MightyHonoOptions, SharedContext } from "@/types";

declare module "@/types" {
  interface SharedContext {
    user?: string;
    reqId?: string;
  }
}

type AppEnv = {
  Variables: {
    share: (data: Partial<SharedContext>) => void;
  };
};

export function getFixture(fixtureName: string): {
  fixtureRoot: string;
  build: (output: "static" | "server") => Promise<void>;
  createApp: (mode?: MightyHonoOptions["mode"]) => Hono<AppEnv>;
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
    build: (output) => build({ config: { ...config, output } }),
    createApp: (mode) => {
      const instance = createMightyMiddleware({ mode, config });
      stop = instance.stop;
      const app = new Hono<AppEnv>();
      app.use(instance.middleware);
      return app;
    },
    clean: async () => {
      await stop?.();
      await rm(instanceDir, { recursive: true, force: true });
    },
  };
}
