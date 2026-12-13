import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import path from "node:path";

import type { AstroInlineConfig } from "astro";
import { mergeConfig } from "astro/config";

import {
  build,
  createMighty,
  type MightyBuildOptions,
  type MightyServer,
  type MightyServerOptions,
} from "#/index";

type DevServer = Extract<MightyServer, { mode: "development" }>;
export type DevRenderFunction = DevServer["render"];

type DevOptions = Omit<Extract<MightyServerOptions, { mode: "development" }>, "mode">;

export function getFixture(fixtureName: string): {
  fixtureRoot: string;
  outDir: string;
  startDevServer: (params?: DevOptions) => Promise<DevServer>;
  build: (params?: MightyBuildOptions) => Promise<void>;
  startProdServer: (params?: MightyBuildOptions) => Promise<MightyServer>;
  clean: () => Promise<void>;
} {
  const fixtureRoot = path.join(import.meta.dirname, "..", "fixtures", fixtureName);
  const instanceDir = path.join(fixtureRoot, ".tmp", randomUUID());
  const outDir = path.join(instanceDir, "dist");
  const config = (overrides: AstroInlineConfig = {}) =>
    mergeConfig<AstroInlineConfig>(
      {
        root: fixtureRoot,
        logLevel: "warn",
        outDir,
        cacheDir: path.join(instanceDir, "cache"),
        vite: { cacheDir: path.join(instanceDir, "vite") },
      },
      overrides,
    );

  let server: MightyServer | undefined;

  const clean = async () => {
    await server?.stop();
    server = undefined;
    await rm(instanceDir, { recursive: true, force: true, maxRetries: 3 });
  };

  return {
    fixtureRoot,
    outDir,
    startDevServer: async (params = {}) => {
      server = await createMighty({
        mode: "development",
        ...params,
        config: config(
          mergeConfig<AstroInlineConfig>({ vite: { server: { ws: false } } }, params.config ?? {}),
        ),
      });
      if (server.mode !== "development") throw new Error("Expected development mode");
      return { ...server, stop: clean };
    },
    build: (params?: MightyBuildOptions) => build({ config: config(params?.config) }),
    startProdServer: async (params?: MightyBuildOptions) => {
      server = await createMighty({ mode: "production", config: config(params?.config) });

      return { ...server, stop: clean };
    },
    clean,
  };
}
