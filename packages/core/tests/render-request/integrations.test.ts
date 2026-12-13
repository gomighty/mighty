import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import alpinejs from "@astrojs/alpinejs";
import partytown from "@astrojs/partytown";
import { getFixture } from "@tests/fixture";
import { getMatchingTags } from "@tests/utils";
import type { AstroInlineConfig } from "astro";
import { onTestFinished, assert, expect, it, vi } from "vite-plus/test";

import { renderHead, type MightyServer } from "#/index";

it.each(["dev", "base", "cdn"])(
  "uses Astro integration assets and directives with %s",
  async (mode) => {
    const fixture = getFixture("dev/react-renderer");
    onTestFinished(async () => {
      await fixture.clean();
      Reflect.deleteProperty(globalThis, "mightyPageSSR");
    });
    const setup = vi.fn<() => void>();
    const config: AstroInlineConfig = {
      base: "/app/",
      build: {
        inlineStylesheets: "never",
        assetsPrefix:
          mode === "cdn"
            ? { css: "https://css.example.com", fallback: "https://cdn.example.com/" }
            : undefined,
      },
      integrations: [
        alpinejs(),
        partytown(),
        {
          name: "scripts",
          hooks: {
            "astro:config:setup": ({ config: { root }, injectScript, addClientDirective }) => {
              setup();
              if (fileURLToPath(root) !== fixture.fixtureRoot + path.sep)
                throw new Error("Unexpected root");
              injectScript("head-inline", "window.first = 1 < 2;");
              injectScript("head-inline", "window.second = 2;");
              injectScript("head-inline", "window.second = 2;");
              injectScript("page", "window.pageMarker = true;");
              injectScript("page-ssr", 'globalThis.mightyPageSSR = "SSR marker";');
              injectScript("before-hydration", "window.beforeMarker = true;");
              addClientDirective({
                name: "hover",
                entrypoint: new URL("src/hover.ts", root),
              });
            },
          },
        },
      ],
    };
    let server: MightyServer;
    if (mode === "dev") {
      server = await fixture.startDevServer({ config, assetOrigin: "http://localhost:4321" });
    } else {
      await fixture.build({ config });
      server = await fixture.startProdServer();
    }

    const ready = Promise.withResolvers<void>();
    const pending = server.render({
      component: "hover",
      partial: true,
      props: { ready: ready.promise },
    });
    const other = await server.render({ component: "other", partial: true });
    ready.resolve();
    const hover = await pending;
    assert(hover.status === 200 && other.status === 200);
    expect(setup).toHaveBeenCalledOnce();
    expect(hover.content).toContain("<h1>SSR marker</h1>");
    expect(hover.content).toContain("window.authored");
    expect(hover.content).toContain("mouseenter");
    expect(hover.content).not.toContain("window.first");
    expect(hover.content).not.toContain("<head>");

    const head = renderHead(hover, other, hover);
    expect(head).toBe(renderHead(hover) + other.head[0]);
    expect(renderHead(other, hover)).toBe(renderHead(other) + hover.head[0]);
    expect(head.match(/window.second/g)).toHaveLength(1);
    expect(head).toContain(
      "<script>window.first = 1 < 2;</script><script>window.second = 2;</script>",
    );
    expect(head).toContain("partytown");
    expect(head).not.toContain("authored");

    const full = await server.render({ component: "hover" });
    assert("content" in full && full.status === 200);
    expect(full.content).toContain(`<head>${renderHead(hover)}</head>`);
    expect(full.content).toContain('client="hover"');
    const [island] = getMatchingTags({ html: hover.content, tag: "astro-island", fragment: true });
    expect(island?.properties.client).toBe("hover");

    const prefix =
      mode === "dev"
        ? "http://localhost:4321/__mighty__/"
        : mode === "cdn"
          ? "https://cdn.example.com/_astro/"
          : "/app/_astro/";
    const scripts = getMatchingTags({ html: head, tag: "script", fragment: true }).filter(
      ({ properties }) => properties.src,
    );
    expect(scripts).toHaveLength(mode === "dev" ? 2 : 1);
    const pageUrl = scripts.at(-1)?.properties.src;
    const beforeUrl = island?.properties["before-hydration-url"];
    assert(typeof pageUrl === "string" && typeof beforeUrl === "string");
    const componentUrl = island?.properties["component-url"];
    const rendererUrl = island?.properties["renderer-url"];
    assert(typeof componentUrl === "string" && typeof rendererUrl === "string");
    for (const url of [pageUrl, beforeUrl, rendererUrl, componentUrl]) {
      expect(new URL(url, "https://backend.example.com/posts/42").href).toBe(
        new URL(url, "https://backend.example.com/").href,
      );
      expect(url.startsWith(prefix)).toBe(true);
    }
    async function readAsset(url: string) {
      if (server.mode === "development") {
        const response = await server.handleAssetRequest(new Request(url));
        assert(response?.ok, `Unable to load ${url}`);
        return response.text();
      }
      return readFile(
        path.join(fixture.outDir, "client", "_astro", url.slice(prefix.length)),
        "utf8",
      );
    }
    const [page, before, renderer, component] = await Promise.all(
      [pageUrl, beforeUrl, rendererUrl, componentUrl].map(readAsset),
    );
    expect(page).toContain("Alpine");
    expect(page).toContain("pageMarker");
    expect(before).toContain("beforeMarker");
    expect(renderer).toBeTruthy();
    expect(component).toContain("Counter");
    const style =
      mode === "dev"
        ? "data-vite-dev-id"
        : `href="${mode === "cdn" ? "https://css.example.com/_astro/" : prefix}`;
    expect(head).toContain(style);
  },
);

it("deduplicates complete tags, preserving distinct Vite IDs, attributes and content", () => {
  const styles = [
    '<style data-vite-dev-id="a">p{color:red}</style>',
    '<style data-vite-dev-id="b">p{color:red}</style>',
    '<style data-vite-dev-id="a">p{color:tan}</style>',
  ];
  const script = '<script src="/app.js"></script>';
  const module = '<script type="module" src="/app.js"></script>';
  expect(
    renderHead(
      { status: 200, content: "", head: [script, ...styles] },
      { status: 200, content: "", head: [...styles, module, script] },
    ),
  ).toBe(script + styles.join("") + module);
});
