// @ts-check

import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import starlightLinksValidator from "starlight-links-validator";

// https://astro.build/config
export default defineConfig({
  experimental: {
    clientPrerender: true,
  },
  integrations: [
    starlight({
      title: "Mighty",
      plugins: [starlightLinksValidator()],
      logo: {
        src: "@/assets/mighty.svg",
      },
      components: {
        SiteTitle: "@/components/starlight/SiteTitle.astro",
        Hero: "@/components/starlight/Hero.astro",
      },
      customCss: ["@fontsource-variable/geist-mono/index.css", "./src/styles/custom.css"],
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/gomighty/mighty",
        },
      ],
      head: [
        {
          // The header logo draws itself in when visitors arrive from elsewhere, not on every
          // page change, and stays rewound if it was when the last page left (SiteTitle.astro)
          // until the pointer moves off the header. Both apply before first paint. The flag is
          // read on pagereveal: a page prerendered on hover runs this before the flag is set.
          tag: "script",
          content: `(() => {
            const root = document.documentElement;
            if (document.referrer.startsWith(location.origin + "/")) root.dataset.logoDrawn = "";
            addEventListener("pagereveal", () => {
              const elapsed = sessionStorage.getItem("mighty-logo-held");
              if (elapsed === null) return;
              sessionStorage.removeItem("mighty-logo-held");
              root.style.setProperty("--logo-held-elapsed", elapsed + "ms");
              root.dataset.logoHeld = "";
              const release = (event) => {
                if (event.target.closest?.(".site-title")) return;
                delete root.dataset.logoHeld;
                removeEventListener("pointermove", release);
              };
              addEventListener("pointermove", release);
            });
          })();`,
        },
        {
          tag: "link",
          attrs: {
            rel: "icon",
            type: "image/png",
            href: "/favicon-96x96.png",
            sizes: "96x96",
          },
        },
      ],
      sidebar: [
        {
          label: "Hello, World!",
          items: [{ autogenerate: { directory: "guides/hello-world" } }],
        },
        {
          label: "Core Concepts",
          items: [{ autogenerate: { directory: "guides/core-concepts" } }],
        },
        {
          label: "Backend Adapters",
          items: [{ autogenerate: { directory: "guides/backend-adapters" } }],
        },
        {
          slug: "guides/roadmap",
        },
      ],
    }),
  ],
});
