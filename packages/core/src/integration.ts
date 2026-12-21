import type { HookParameters } from "astro";

import { IMAGE_ROUTE } from "#/asset-request/paths";

export function configureAssets(
  { config, updateConfig }: HookParameters<"astro:config:setup">,
  defaultEntrypoint?: string,
): void {
  updateConfig({
    publicDir: new URL(".astro/.unused-public-dir-for-mighty/", config.root),
    image: {
      endpoint: {
        route: IMAGE_ROUTE,
        entrypoint: config.image.endpoint.entrypoint ?? defaultEntrypoint,
      },
    },
  });
}
