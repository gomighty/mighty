import type { Plugin } from "vite";

import { isDevAsset } from "#/development/paths";

export function unusedPublicDir(root: URL): URL {
  return new URL(".astro/.unused-public-dir-for-mighty/", root);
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
