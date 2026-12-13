import type { ExternalImageService } from "astro";

export default {
  async validateOptions(options, config) {
    const src = typeof options.src === "string" ? options.src : options.src.src;
    return { ...options, src: config.service.config.prefix.join("") + src };
  },
  getURL(options) {
    return typeof options.src === "string" ? options.src : options.src.src;
  },
} satisfies ExternalImageService<{ prefix: string[] }>;
