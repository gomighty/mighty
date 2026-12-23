import type { Plugin, ViteDevServer } from "vite";

import { mountDevAsset } from "#/asset-request/integration";

export function developmentPlugin(): Plugin {
  let vite: ViteDevServer;
  return {
    name: "mighty:development",
    // Apply the path after Astro merges the app's WebSocket options.
    config: () => ({ server: { ws: { path: "hmr" } } }),
    configureServer(server) {
      vite = server;
      server.middlewares.use(mountDevAsset);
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
