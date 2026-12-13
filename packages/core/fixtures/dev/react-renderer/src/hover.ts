import type { ClientDirective } from "astro";

const hover: ClientDirective = (load, _options, element) => {
  element.addEventListener(
    "mouseenter",
    async () => {
      const hydrate = await load();
      await hydrate();
    },
    { once: true },
  );
};

export default hover;

declare global {
  namespace Astro {
    interface ClientDirectives {
      "client:hover"?: boolean;
    }
  }
}
