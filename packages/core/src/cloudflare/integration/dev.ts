import type { Plugin, ViteDevServer } from "vite";

export function developmentPlugin(): Plugin {
  let vite: ViteDevServer;
  return {
    name: "mighty:development",
    configureServer(server) {
      vite = server;
    },
    resolveId(id) {
      return id === "virtual:mighty-dev" ? "\0" + id : undefined;
    },
    load(id) {
      if (id !== "\0virtual:mighty-dev") return undefined;
      const address = vite.httpServer?.address();
      if (!address || typeof address === "string")
        throw new Error("Mighty renderer is not listening");
      const hmr = vite.config.server.hmr;
      const overlay = typeof hmr === "object" ? hmr.overlay !== false : hmr !== false;
      return `export const port = ${address.port}; export const overlay = ${overlay};`;
    },
  };
}
