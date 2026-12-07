import type { AstroIntegration, AstroRenderer, SSRLoadedRenderer } from "astro";
import type { ModuleRunner } from "vite/module-runner";

import { executeIntegrationsConfigSetup } from "#/utils/integrations";

export async function loadRenderers(
  renderers: AstroRenderer[],
  runner: ModuleRunner,
): Promise<SSRLoadedRenderer[]> {
  const loadedRenderers = await Promise.all(
    renderers.map(async (renderer) => {
      const mod = await runner.import(renderer.serverEntrypoint.toString());
      if (typeof mod.default !== "undefined") {
        return {
          name: renderer.name,
          ...(renderer.clientEntrypoint ? { clientEntrypoint: renderer.clientEntrypoint } : {}),
          ssr: mod.default,
        };
      }
      return undefined;
    }),
  );

  return loadedRenderers.filter(
    (renderer): renderer is SSRLoadedRenderer => renderer !== undefined,
  );
}

export async function collectRenderers(integrations: AstroIntegration[]): Promise<AstroRenderer[]> {
  const renderers: AstroRenderer[] = [];
  await executeIntegrationsConfigSetup(integrations, {
    addRenderer: (renderer: AstroRenderer) => {
      renderers.push(renderer);
    },
  });

  return renderers;
}
