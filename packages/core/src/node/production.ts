import path from "node:path";
import { pathToFileURL } from "node:url";

import type { AstroInlineConfig, SSRManifest } from "astro";

import { handleAssetRequest } from "#/asset-request/handler";
import { handleImageRequest } from "#/asset-request/image";
import { createProductionRuntime } from "#/render-request/production";
import { render } from "#/render-request/renderer";
import type { MightyRenderRequest } from "#/types";

import type { ProductionInstance } from "./types";

export function createProductionInstance(config?: AstroInlineConfig): Promise<ProductionInstance>;
export async function createProductionInstance(config: AstroInlineConfig = {}) {
  const entry = path.resolve(
    config.root ?? ".",
    config.outDir ?? "dist",
    config.build?.server ?? "server",
    config.build?.serverEntry ?? "entry.mjs",
  );
  const { manifest }: { manifest: SSRManifest } = await import(pathToFileURL(entry).href).catch(
    (cause: unknown) => {
      throw new Error(
        `Failed to load the Astro server entry at ${entry}. Did you build your project?`,
        { cause },
      );
    },
  );
  const runtime = createProductionRuntime(manifest);
  return {
    mode: "production" as const,
    stop: async () => {},
    handleAssetRequest: (request: Request) =>
      handleAssetRequest(request, { image: (asset) => handleImageRequest(asset, manifest) }),
    render: (request: MightyRenderRequest) => render(request, runtime),
  };
}
