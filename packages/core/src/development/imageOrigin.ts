import type { AstroIntegration, ImageService } from "astro";
import type { Plugin } from "vite";

const WRAPPED_SERVICE = "\0mighty:image-service";

export function imageOrigin(assetOrigin?: string): AstroIntegration {
  return {
    name: "mighty:image-origin",
    hooks: {
      "astro:config:setup": ({ updateConfig }) => {
        if (!assetOrigin) return;
        const origin = new URL(assetOrigin).origin;
        updateConfig({ vite: { server: { origin }, plugins: [imageOriginPlugin(origin)] } });
      },
    },
  };
}

function imageOriginPlugin(origin: string): Plugin {
  return {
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
      return id === "virtual:image-service" && importer !== WRAPPED_SERVICE
        ? WRAPPED_SERVICE
        : null;
    },
    load(id) {
      if (id !== WRAPPED_SERVICE) return null;
      return `
        import service from "virtual:image-service";
        export default (${wrapImageService.toString()})(service, ${JSON.stringify(origin)});
      `;
    },
  };
}

function wrapImageService(service: ImageService, origin: string): ImageService {
  return {
    ...service,
    async getURL(options, ...args) {
      const { src: originalSrc } = options;
      if (typeof originalSrc !== "string" && originalSrc.src.startsWith(origin + "/@fs/")) {
        const src = { ...originalSrc, src: originalSrc.src.slice(origin.length) };
        options = { ...options, src };
      }
      const url = await service.getURL(options, ...args);
      if (url === originalSrc) return url;
      return url.startsWith("/") && !url.startsWith("//") ? origin + url : url;
    },
  };
}
