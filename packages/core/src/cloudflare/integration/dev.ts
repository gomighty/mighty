import type { Plugin, ViteDevServer } from "vite";

import { ASSET_MOUNT, isDevAsset } from "#/asset-request/paths";

export function developmentPlugin(): Plugin {
  let vite: ViteDevServer;
  return {
    name: "mighty:development",
    configureServer(server) {
      vite = server;
      server.middlewares.use((req, _res, next) => {
        const pathname = req.url?.split("?")[0];
        if (pathname && isDevAsset(pathname) && !pathname.startsWith(ASSET_MOUNT)) {
          req.url = ASSET_MOUNT + req.url;
        }
        next();
      });
    },
    resolveId(id) {
      return id === "virtual:mighty-dev" ? "\0" + id : undefined;
    },
    load(id) {
      if (id !== "\0virtual:mighty-dev") return undefined;
      const url = vite.resolvedUrls?.local[0];
      if (!url) throw new Error("Mighty requires a local Vite development URL");

      const origin = new URL(url).origin;
      const hmr = vite.config.server.hmr;
      const overlay = typeof hmr === "object" ? hmr.overlay !== false : hmr !== false;
      return `export const origin = ${JSON.stringify(origin)}; export const overlay = ${overlay};`;
    },
  };
}
