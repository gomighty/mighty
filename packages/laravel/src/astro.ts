import mighty from "@gomighty/hono/astro";
import type { AstroIntegration } from "astro";

export default function laravel(): AstroIntegration {
  const adapter = mighty();
  return {
    ...adapter,
    hooks: {
      ...adapter.hooks,
      "astro:config:setup": (event) => {
        event.updateConfig({ srcDir: event.config.root });
        return adapter.hooks["astro:config:setup"]?.(event);
      },
    },
  };
}
