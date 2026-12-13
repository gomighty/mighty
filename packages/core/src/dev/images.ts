import type { Plugin } from "vite";

const imageImport = /^[^?#]+\.(?:jpe?g|a?png|tiff|webp|gif|svg|avif)$/i;
const imageService = "virtual:image-service";
const wrapper = "\0mighty:image:";

export function devImages(assetBase: string): Plugin {
  const base = JSON.stringify(assetBase);
  return {
    name: "mighty:images",
    apply: "serve",
    enforce: "pre",
    applyToEnvironment: (env) => env.name === "ssr",
    async resolveId(id, importer) {
      if (importer?.startsWith(wrapper)) return null;
      if (id === imageService) return wrapper + imageService;
      if (!imageImport.test(id)) return null;

      const resolved = await this.resolve(id, importer, { skipSelf: true });
      if (resolved && !resolved.external && imageImport.test(resolved.id)) {
        return wrapper + resolved.id + ".js";
      }
      return null;
    },
    load(id) {
      if (!id.startsWith(wrapper)) return null;
      if (id === wrapper + imageService) {
        // Astro's optimizer needs the local /@fs/ URL even when a page spreads the metadata.
        return `
          import service from "${imageService}";
          const base = ${base};
          export default {
            __proto__: service,
            validateOptions(options, ...args) {
              const image = options.src;
              if (image?.src?.startsWith(base + "/@fs/")) {
                options = { ...options, src: { ...image, src: image.src.slice(base.length) } };
              }
              return service.validateOptions ? service.validateOptions(options, ...args) : options;
            }
          };
        `;
      }

      // Astro attaches non-enumerable metadata and makes SVG imports callable.
      const file = id.slice(wrapper.length).replace(/\.js(?=\?|$)/, "");
      return `
        import image from ${JSON.stringify(file)};
        export default image?.src?.startsWith("/@fs/") ? new Proxy(image, {
          get(target, key) {
            return key === "src" ? ${base} + target.src : target[key];
          }
        }) : image;
      `;
    },
  };
}
