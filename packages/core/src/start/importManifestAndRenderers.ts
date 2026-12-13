import path from "node:path";

import type { SSRLoadedRenderer, SSRManifest } from "astro";

import { SERVER_ENTRY_FILE } from "#/utils/moduleIds";

/**
 * Import the manifest and renderers from the Astro build.
 */
export async function importManifestAndRenderers(
  buildServerPath: string,
): Promise<{ manifest: SSRManifest; renderers: SSRLoadedRenderer[] }> {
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
