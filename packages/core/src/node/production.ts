import path from "node:path";

import type { AstroInlineConfig, SSRManifest } from "astro";

import { createProductionRuntime } from "#/render-request/production";
import { render } from "#/render-request/renderer";
import type { MightyRenderRequest } from "#/types";
import { PRERENDERED_PAGES_FILE, SERVER_ENTRY_FILE } from "#/utils/moduleIds";

import type { ProductionInstance } from "./types";

export function createProductionInstance(config?: AstroInlineConfig): Promise<ProductionInstance>;
export async function createProductionInstance(config: AstroInlineConfig = {}) {
  const buildServerPath = path.resolve(
    config.root ?? ".",
    config.outDir ?? "dist",
    config.build?.server ?? "server",
  );
  const manifest = await loadManifest(buildServerPath);
  const prerenderedPaths: Record<string, string> = await import(
    path.join(buildServerPath, PRERENDERED_PAGES_FILE)
  ).then((module) => module.default);
  const runtime = createProductionRuntime(manifest, prerenderedPaths);
  return {
    mode: "production" as const,
    stop: async () => {},
    render: (request: MightyRenderRequest) => render(request, runtime),
  };
}

async function loadManifest(buildServerPath: string): Promise<SSRManifest> {
  try {
    const entry = await import(path.join(buildServerPath, SERVER_ENTRY_FILE));
    return entry.manifest;
  } catch (cause) {
    throw new Error("Failed to load manifest file and/or renderers. Did you build your project?", {
      cause,
    });
  }
}
