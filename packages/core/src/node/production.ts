import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { AstroInlineConfig, SSRManifest } from "astro";

import { createImageHandler } from "#/asset-request/image";
import { createProductionRuntime } from "#/render-request/production";
import { render } from "#/render-request/renderer";
import { createProductionRender } from "#/render-request/resolveRenderRequest";
import type { BuildMetadata } from "#/types";

import type { ProductionInstance } from "./types";

export function createProductionInstance(config?: AstroInlineConfig): Promise<ProductionInstance>;
export async function createProductionInstance(config: AstroInlineConfig = {}) {
  const output = path.resolve(config.root ?? ".", config.outDir ?? "dist");
  const directory = path.join(output, "mighty");
  const metadata: BuildMetadata = JSON.parse(
    await readFile(path.join(directory, "build.json"), "utf8").catch((cause: unknown) => {
      throw new Error(`Failed to load build.json at ${directory}. Did you build your project?`, {
        cause,
      });
    }),
  );
  async function loadRuntime() {
    const entry = path.resolve(
      output,
      config.build?.server ?? "server",
      config.build?.serverEntry ?? "entry.mjs",
    );
    const { manifest }: { manifest: SSRManifest } = await import(pathToFileURL(entry).href);
    return createProductionRuntime(manifest);
  }
  let runtime: ReturnType<typeof loadRuntime> | undefined;
  let image: ReturnType<typeof createImageHandler> | undefined;
  return {
    mode: "production" as const,
    stop: async () => {},
    async handleAssetRequest(request: Request) {
      if (request.method !== "GET" && request.method !== "HEAD") return undefined;
      if (new URL(request.url).pathname !== metadata.imageEndpoint) return undefined;
      const { manifest } = await (runtime ??= loadRuntime());
      return (await (image ??= createImageHandler(manifest)))(request);
    },
    render: createProductionRender(
      metadata.pages,
      (file) => readFile(path.join(directory, "assets", file), "utf8"),
      async (request) => render(request, await (runtime ??= loadRuntime())),
    ),
  };
}
