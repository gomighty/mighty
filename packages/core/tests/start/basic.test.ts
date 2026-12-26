import { readFile } from "node:fs/promises";
import path from "node:path";

import { getFixture } from "@tests/fixture";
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

  it("renders a document with inline assets from a custom server entry", async () => {
    const build = { server: "./custom/server", serverEntry: "nested/main.mjs" };
    await fixture.build({ config: { output: "server", build } });
    const { render } = await fixture.startProdServer({ config: { build } });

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

  it("cannot start a prod server without building", async () => {
    await expect(fixture.startProdServer()).rejects.toThrow("Did you build your project?");
  });
});
