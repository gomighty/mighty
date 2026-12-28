import { readFile, rm } from "node:fs/promises";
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
        ["page", "page/index.html", "Hello World!"],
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
  ] as const)(
    "serves the original HTML without a server bundle using %s",
    async (_, config, cases) => {
      await fixture.build({ config });
      await rm(path.join(fixture.outDir, "server"), { recursive: true, force: true });
      const { render } = await fixture.startProdServer();

      await Promise.all(
        cases.map(async ([page, file, text]) => {
          const content = await readFile(path.join(fixture.outDir, "client", file), "utf8");
          expect(content).toContain(`<p>${text}</p>`);
          await expect(render({ page })).resolves.toEqual({ status: 200, content });
        }),
      );
    },
  );

  it("serves linked assets under the public base when the mixed build's renderer is unavailable", async () => {
    await fixture.build({
      config: {
        output: "server",
        base: "/app/",
        build: { client: "./public-pages", inlineStylesheets: "never" },
        vite: { build: { assetsInlineLimit: 0 } },
      },
    });
    await rm(path.join(fixture.outDir, "server"), { recursive: true });
    const { render, handleAssetRequest } = await fixture.startProdServer();
    await Promise.all(
      ["/about-us", "/_image", "/app/other/_image", "/app/_image/"].map(async (pathname) => {
        await expect(
          handleAssetRequest(new Request(`https://example.org${pathname}`)),
        ).resolves.toBeUndefined();
      }),
    );
    const image = "https://example.org/app/_image?src=photo";
    await expect(
      handleAssetRequest(new Request(image, { method: "POST" })),
    ).resolves.toBeUndefined();
    await expect(render({ page: "constructor" })).rejects.toThrow("Page constructor not found");
    await expect(render({ page: "page" })).rejects.toThrow("Failed to load the Astro server entry");
    await expect(handleAssetRequest(new Request(image))).rejects.toThrow(
      "Failed to load the Astro server entry",
    );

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
    const font = await asset(css.toString().match(/url\(["']?([^"')]+\.woff2)/)?.[1]);
    expect(font.toString("ascii", 0, 4)).toBe("wOF2");
    const script = await asset(html.querySelector("script[src]")?.getAttribute("src"));
    expect(script.toString()).toContain("Coffee");
    const png = await asset(html.querySelector("img")?.getAttribute("src"));
    expect(png.toString("ascii", 1, 4)).toBe("PNG");
    const webp = await asset(html.querySelector('img[alt="Optimized"]')?.getAttribute("src"));
    expect(webp.toString("ascii", 8, 12)).toBe("WEBP");
  });

  it("rejects missing HTML without falling back to the renderer", async () => {
    await fixture.build();
    const { render } = await fixture.startProdServer();
    await rm(path.join(fixture.outDir, "client/index.html"));
    await expect(render({ page: "index" })).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("renders a document with inline assets from a custom server entry", async () => {
    const build = { server: "./custom/server", serverEntry: "nested/main.mjs" };
    await fixture.build({ config: { output: "server", build } });
    const metadata = await readFile(path.join(fixture.outDir, "mighty/build.json"), "utf8");
    expect(JSON.parse(metadata)).toMatchObject({
      base: "/",
      serverEntry: "custom/server/nested/main.mjs",
      pages: {
        café: { kind: "prerendered", file: "client/café/index.html" },
        scriptTag: { kind: "onDemand" },
      },
    });
    const { render } = await fixture.startProdServer();

    const response = await render({ page: "scriptTag" });
    expect(response.status).toBe(200);
    expect(response.content).toContain('<html lang="en"');
    expect(response.content).toContain(">Hello World!</p>");
    expect(response.content).toMatch(/<head><style>[^<]*color:red/);
    expect(response.content).toContain('<script type="module">console.log');
  });

  it("cannot start a prod server without building", async () => {
    await expect(fixture.startProdServer()).rejects.toThrow("Did you build your project?");
  });
});
