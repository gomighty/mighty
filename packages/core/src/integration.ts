import type { HookParameters } from "astro";
import type { Plugin } from "vite";

import { imageRoute, isDevAsset } from "#/asset-request/paths";

export function configureAssets(
  { config, updateConfig }: HookParameters<"astro:config:setup">,
  defaultEntrypoint?: string,
): void {
  updateConfig({
    publicDir: new URL(".astro/.unused-public-dir-for-mighty/", config.root),
    image: {
      endpoint: {
        route: imageRoute(config.trailingSlash),
        entrypoint: config.image.endpoint.entrypoint ?? defaultEntrypoint,
      },
    },
  });
}

export const assetMiddleware: Plugin = {
  name: "mighty:assets",
  configureServer: {
    // Stop missing assets after Vite's handlers, before Cloudflare can send them back to the renderer.
    order: "pre",
    handler(server) {
      return () => {
        server.middlewares.use((req, res, next) => {
          const pathname = req.originalUrl?.split("?")[0];
          if (!pathname || !isDevAsset(pathname)) return next();
          res.statusCode = 404;
          res.end();
        });
      };
    },
  },
};
