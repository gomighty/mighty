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
          // page change. Runs before first paint so the draw-in never starts.
          tag: "script",
          content: `if (document.referrer.startsWith(location.origin + "/")) document.documentElement.dataset.logoDrawn = "";`,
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
