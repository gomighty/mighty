import type { ExternalImageService } from "astro";

export default {
  getURL({ src, width }, { service }) {
    if (typeof src === "string") return src;
    return `${service.config.cdn}/${width}.${src.format}`;
  },
} satisfies ExternalImageService<{ cdn: string }>;
