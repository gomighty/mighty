import path from "node:path";

import type { AstroInlineConfig, SSRLoadedRenderer, SSRManifest } from "astro";

import { getBuildPathsFromInlineConfig } from "#/utils/getBuildPathsFromInlineConfig";
import { SERVER_ENTRY_FILE } from "#/utils/moduleIds";

/**
 * Import the manifest and renderers from the Astro build.
 */
export async function importManifestAndRenderers(
  config: AstroInlineConfig,
): Promise<{ manifest: SSRManifest; renderers: SSRLoadedRenderer[] }> {
  const { buildServerPath } = getBuildPathsFromInlineConfig(config);

  try {
    const entryModule = await import(path.join(buildServerPath, SERVER_ENTRY_FILE));
    const manifest: SSRManifest = entryModule.manifest;
    const renderers: SSRLoadedRenderer[] = manifest.renderers;
    return { manifest, renderers };
  } catch (cause) {
    throw new Error("Failed to load manifest file and/or renderers. Did you build your project?", {
      cause,
    });
  }
}
