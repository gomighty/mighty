import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { getFixture } from "@tests/fixture";
import type { SSRManifest } from "astro";
import { defaultTreeAdapter } from "parse5";
import {
  afterAll,
  afterEach,
  assert,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vite-plus/test";

import { indexPages } from "#/render-request/pages";
import type { ProductionInstance } from "#/types";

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
        ["index", "/app/index.html", "Hello World!"],
        ["page", "/app/page/index.html", "Hello World!"],
        ["404/index", "/app/404.html", "Not found"],
      ],
    ],
    [
      "file format with base",
      { base: "/app/", build: { format: "file" } },
      [["page", "/app/page.html", "Hello World!"]],
    ],
    [
      "preserve format",
      { build: { format: "preserve" } },
      [
        ["page", "/page.html", "Hello World!"],
        ["nested/index", "/nested/index.html", "Nested"],
        ["404/index", "/404/index.html", "Not found"],
      ],
    ],
  ] as const)(
    "redirects prerendered pages to their built files with %s",
    async (_, config, cases) => {
      await fixture.build({ config });
      const { render } = await fixture.startProdServer();
      const base = "base" in config ? config.base : "/";

      await Promise.all(
        cases.map(async ([page, redirectTo, text]) => {
          await expect(render({ page })).resolves.toEqual({ redirectTo });
          const html = await readFile(
            path.join(fixture.outDir, "client", redirectTo.slice(base.length)),
            "utf-8",
          );
          expect(html).toContain(`<p>${text}</p>`);
        }),
      );
    },
  );

  it("cannot start a prod server without building", async () => {
    await expect(fixture.startProdServer()).rejects.toThrow("Did you build your project?");
  });
});

describe("on-demand pages from a custom server entry", () => {
  const fixture = getFixture("start/basic");
  let render: ProductionInstance["render"];

  beforeAll(async () => {
    const build = { server: "./custom/server", serverEntry: "nested/main.mjs" };
    await fixture.build({ config: { output: "server", build } });
    // Astro puts page-authored scripts in the body. Vary the manifest's head scripts directly.
    const entry = path.join(fixture.outDir, build.server, build.serverEntry);
    const { manifest }: { manifest: SSRManifest } = await import(pathToFileURL(entry).href);
    const pages = indexPages(manifest);
    for (const page of ["index", "page", "nested/index", "404/index"]) {
      const route = pages.get(page);
      assert(route);
      route.styles = [{ type: "inline", content: "p{color:blue}" }];
      if (page === "nested/index" || page === "404/index") {
        const scripts = page === "nested/index" ? ["a()", "b()"] : ["b()", "a()"];
        route.scripts = scripts.map((children) => ({ stage: "head-inline", children }));
      }
    }
    render = (await fixture.startProdServer({ config: { build } })).render;
  });

  afterAll(fixture.clean);

  it("renders a document with inline assets", async () => {
    const partial = await render({ page: "scriptTag", partial: true });
    assert(partial.status === 200);
    const tags = [...partial.head];
    Reflect.set(partial.head, 0, "<script>unexpected()</script>");

    const response = await render({ page: "scriptTag" });
    assert("content" in response);
    expect(response.status).toBe(200);
    expect(response.content).toContain('<html lang="en"');
    expect(response.content).toContain(">Hello World!</p>");
    expect(response.content).toMatch(/<head><style>[^<]*color:red/);
    expect(response.content).toContain('<script type="module">console.log');
    expect(response.content).not.toContain("unexpected()");
    await expect(render({ page: "scriptTag", partial: true })).resolves.toMatchObject({
      head: tags,
    });
    await expect(render({ page: "scriptTag" })).resolves.toEqual(response);
  });

  it("shares only identical heads and gives partial requests their own copies", async () => {
    const [nested, missing] = await Promise.all([
      render({ page: "nested/index" }),
      render({ page: "404/index" }),
    ]);
    assert("content" in nested && "content" in missing);
    expect(nested.content).toContain(
      "<style>p{color:blue}</style><script>a()</script><script>b()</script></head>",
    );
    expect(missing.content).toContain(
      "<style>p{color:blue}</style><script>b()</script><script>a()</script></head>",
    );

    // The next two routes have the same stylesheet and no scripts.
    const createFragment = vi.spyOn(defaultTreeAdapter, "createDocumentFragment");
    onTestFinished(() => createFragment.mockRestore());
    const partial = await render({ page: "index", partial: true });
    assert(partial.status === 200);
    const tags = [...partial.head];
    expect(tags).toEqual(["<style>p{color:blue}</style>"]);
    expect(Reflect.set(partial.head, 0, "<style>unexpected</style>")).toBe(true);

    const [index, page, copy] = await Promise.all([
      render({ page: "index" }),
      render({ page: "page" }),
      render({ page: "page", partial: true }),
    ]);
    expect(copy).toMatchObject({ head: tags });
    for (const result of [index, page]) {
      assert("content" in result);
      expect(result.content).toContain(`<head>${tags.join("")}</head>`);
    }
    expect(createFragment).toHaveBeenCalledTimes(1);
  });
});
