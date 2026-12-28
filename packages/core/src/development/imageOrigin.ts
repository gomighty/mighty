import type { AstroIntegration } from "astro";
import type { Plugin } from "vite";

const wrappedService = "\0mighty:image-service";

export function imageOrigin(origin: string): AstroIntegration {
  const plugin: Plugin = {
    name: "mighty:image-origin",
    enforce: "pre",
    transform: {
      filter: {
        id: /\.(?:jpe?g|a?png|tiff|webp|gif|svg|avif)$/i,
        code: '"src":"/@fs/',
      },
      handler(code) {
        return code.replace('"src":"/@fs/', `"src":"${origin}/@fs/`);
      },
    },
    resolveId(id, importer) {
      return id === "virtual:image-service" && importer !== wrappedService ? wrappedService : null;
    },
    load(id) {
      if (id !== wrappedService) return null;
      return `
        import service from "virtual:image-service";
        const origin = ${JSON.stringify(origin)};
        export default {
          ...service,
          async getURL(options, ...args) {
            const { src } = options;
            if (src.src?.startsWith(origin + "/@fs/")) {
              options = { ...options, src: { ...src, src: src.src.slice(origin.length) } };
            }
            const url = await service.getURL(options, ...args);
            if (url === src) return url;
            return url.startsWith("/") && !url.startsWith("//") ? origin + url : url;
          },
        };
      `;
    },
  };

  return {
    name: plugin.name,
    hooks: {
      "astro:config:setup": ({ updateConfig }) => {
        updateConfig({ vite: { plugins: [plugin] } });
      },
    },
  };
}
