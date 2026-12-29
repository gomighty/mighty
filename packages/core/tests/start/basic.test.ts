import { readFile } from "node:fs/promises";
import path from "node:path";

import { getFixture } from "@tests/fixture";
import { parse } from "node-html-parser";
import { afterEach, assert, beforeEach, describe, expect, it } from "vite-plus/test";

describe("start basic fixture", () => {
  let fixture: ReturnType<typeof getFixture>;

  beforeEach(() => {
    fixture = getFixture("start/basic");
  });

  afterEach(async () => {
    await fixture.clean();
  });

  it.each([
    [
      "directory format with base",
      { base: "/app" },
      [
        ["index", "index.html", "Hello World!"],
        ["scriptTag", "scriptTag/index.html", "Hello World!"],
        ["404/index", "404.html", "Not found"],
      ],
    ],
    [
      "file format with base",
      { base: "/app/", build: { format: "file" } },
      [["page", "page.html", "Hello World!"]],
    ],
    [
      "preserve format",
      { build: { format: "preserve" } },
      [
        ["page", "page.html", "Hello World!"],
        ["nested/index", "nested/index.html", "Nested"],
        ["404/index", "404/index.html", "Not found"],
      ],
    ],
  ] as const)("serves the original prerendered HTML using %s", async (_, config, cases) => {
    await fixture.build({ config });
    const { render } = await fixture.startProdServer();

    await Promise.all(
      cases.map(async ([page, file, text]) => {
        const content = await readFile(path.join(fixture.outDir, "client", file), "utf8");
        expect(content).toContain(text);
        await expect(render({ page })).resolves.toEqual({ status: 200, content });
      }),
    );
  });

  it("resolves a prerendered page and its assets under a custom client directory and base", async () => {
    await fixture.build({
      config: {
        output: "server",
        base: "/app/",
        build: { client: "./public-pages", inlineStylesheets: "never" },
        vite: { build: { assetsInlineLimit: 0 } },
      },
    });
    const { render } = await fixture.startProdServer();
    const response = await render({ page: "café" });
    expect(response.status).toBe(200);
    const html = parse(response.content);
    const asset = (url: string | undefined) => {
      assert(url);
      expect(url).toMatch(/^\/app\/_astro\//);
      return readFile(
        path.join(fixture.outDir, "public-pages", decodeURIComponent(url.slice("/app/".length))),
      );
    };
    const css = await asset(html.querySelector('link[rel="stylesheet"]')?.getAttribute("href"));
    await asset(css.toString().match(/url\(["']?([^"')]+\.woff2)/)?.[1]);
    await asset(html.querySelector("script[src]")?.getAttribute("src"));
    await asset(html.querySelector("img")?.getAttribute("src"));
    await asset(html.querySelector('img[alt="Optimized"]')?.getAttribute("src"));
  });

  it("renders an on-demand document with inline assets from a custom server entry", async () => {
    const build = { server: "./custom/server", serverEntry: "nested/main.mjs" };
    await fixture.build({ config: { output: "server", build } });
    const { render } = await fixture.startProdServer();

    const response = await render({ page: "scriptTag", partial: false });
    expect(response.status).toBe(200);
    expect(response.content).toContain('<html lang="en"');
    expect(response.content).toContain(">Hello World!</p>");
    expect(response.content).toMatch(/<head><style>[^<]*color:red/);
    expect(response.content).toContain('<script type="module">console.log');
  });
});
