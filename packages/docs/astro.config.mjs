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
      customCss: ["./src/styles/custom.css"],
      expressiveCode: {
        themes: ["vitesse-dark", "vitesse-light"],
        useStarlightUiThemeColors: true,
      },
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/gomighty/mighty",
        },
      ],
      head: [
        {
          tag: "link",
          attrs: {
            rel: "icon",
            type: "image/png",
            href: "/favicon-96x96.png",
            sizes: "96x96",
          },
        },
        {
          tag: "link",
          attrs: { rel: "apple-touch-icon", href: "/apple-touch-icon.png", sizes: "180x180" },
        },
        {
          tag: "link",
          attrs: { rel: "manifest", href: "/site.webmanifest" },
        },
        {
          tag: "meta",
          attrs: {
            name: "theme-color",
            content: "#142422",
            media: "(prefers-color-scheme: dark)",
          },
        },
        {
          tag: "meta",
          attrs: {
            name: "theme-color",
            content: "#eef6f1",
            media: "(prefers-color-scheme: light)",
          },
        },
      ],
      sidebar: [
        {
          label: "Get started",
          items: [{ autogenerate: { directory: "guides/hello-world" } }],
        },
        {
          label: "Running your app",
          items: [{ autogenerate: { directory: "guides/core-concepts" } }],
        },
        {
          label: "Backend adapters",
          items: [{ autogenerate: { directory: "guides/backend-adapters" } }],
        },
        {
          slug: "guides/roadmap",
        },
      ],
    }),
  ],
});
