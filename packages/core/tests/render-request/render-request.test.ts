import { getFixture } from "@tests/fixture";
import type { AstroInlineConfig } from "astro";
import { parse } from "node-html-parser";
import { afterAll, assert, beforeAll, describe, expect, it } from "vite-plus/test";

import type { MightyInstance } from "#/index";

type Render = MightyInstance["render"];

type Mode = {
  name: string;
  start: (fixture: ReturnType<typeof getFixture>, config?: AstroInlineConfig) => Promise<Render>;
};

const modes: Mode[] = [
  {
    name: "dev",
    start: async (fixture, config = {}) => {
      const { render } = await fixture.startDevServer({
        config: { ...config, vite: { server: { hmr: { overlay: false } } } },
      });
      return render;
    },
  },
  {
    name: "production",
    start: async (fixture, config = {}) => {
      await fixture.build({ config });
      const { render } = await fixture.startProdServer({ config });
      return render;
    },
  },
];

describe.each(modes)("render requests in $name", (mode) => {
  describe("render-request.basic fixture", () => {
    const fixture = getFixture("render-request/basic");
    let render: Render;

    beforeAll(async () => {
      render = await mode.start(fixture);
    });

    afterAll(async () => {
      await fixture.clean();
    });

    it("keeps Astro’s doctype and optional document tags", async () => {
      await expect(render({ page: "index", props: { title: "Hello" } })).resolves.toEqual({
        status: 200,
        content: expect.stringMatching(
          /^<!DOCTYPE html>(?:<script[^>]*><\/script>)*<p>Hello<\/p>$/,
        ),
      });
    });

    it("keeps JSON-LD ahead of managed CSS and JSON inside main", async () => {
      const data = JSON.stringify({ title: "R&D 🦊 東京 ".repeat(9000), label: "&lt;example&gt;" });
      const result = await render({ page: "data", props: { data } });
      assert("content" in result && result.status === 200);
      const metadata = `<script type="application/ld+json">${data}</script>`;
      expect(result.content).toContain(metadata);
      expect(result.content.indexOf("<style")).toBeGreaterThan(result.content.indexOf(metadata));
      expect(result.content).toContain(
        `<main><script type="application/json">${data}</script></main>`,
      );
    });

    it("preserves the authored title and inline script before the form", async () => {
      const result = await render({ page: "form" });
      assert("content" in result && result.status === 200);
      expect(result.content).toContain("<!DOCTYPE html><title>Draft</title>");
      expect(result.content).toContain('window.marker = "</head>";');
      expect(result.content).toContain('<form><input name="draft"></form>');
    });

    it("keeps indentation and escaped comparisons in a large code example", async () => {
      const line = "    if (x < y) print(x);\n";
      const result = await render({ page: "code", props: { code: line.repeat(3000) } });
      assert("content" in result && result.status === 200);
      const expected = "    if (x &lt; y) print(x);\n".repeat(3000);
      expect(result.content).toContain(`<pre><code>\n${expected}</code></pre>`);
      expect(result.content).toContain("<figcaption>Example</figcaption>");
    });

    it("returns head assets separately for an explicit partial", async () => {
      const result = await render({ page: "index", props: { title: "Hello" }, partial: true });
      expect(result).toEqual({
        status: 200,
        content: "<p>Hello</p>",
        head: {
          styles: [],
          scripts:
            mode.name === "dev"
              ? [{ props: { type: "module", src: "/__mighty__/@vite/client" }, children: "" }]
              : [],
        },
      });
    });

    it("preserves escaped markup and literal references in large text props", async () => {
      const title = "<script>&lt; 🦊 ".repeat(5000);
      const result = await render({ page: "index", props: { title } });
      assert("content" in result && result.status === 200);
      expect(result.content).toContain(`<p>${"&lt;script&gt;&amp;lt; 🦊 ".repeat(5000)}</p>`);
    });

    it("rejects partial render errors", async () => {
      await expect(render({ page: "error", partial: true })).rejects.toThrow("Render failed");
    });

    it("rejects a prerendered partial", async () => {
      await expect(render({ page: "prerendered", partial: true })).rejects.toThrow(
        "cannot be rendered as a partial",
      );
    });

    it("keeps blank lines and indentation before escaped text in pre", async () => {
      const prose = "Sample 🦊 ".repeat(8000);
      const result = await render({ page: "indent", props: { text: "    \n\n\t& " + prose } });
      assert("content" in result && result.status === 200);
      expect(result.content).toContain(`<pre>    \n\n\t&amp; ${prose}</pre>`);
    });

    it("renders a nested page by its path", async () => {
      await expect(render({ page: "nested/index" })).resolves.toEqual({
        status: 200,
        content: expect.stringContaining("<p>Nested</p>"),
      });
    });

    it("passes shared context to getContext()", async () => {
      const request = { page: "context", context: { user: { id: 1 } } };
      const result = await render(request);
      assert("content" in result && result.status === 200);
      expect(parse(result.content).querySelector("p")?.textContent).toBe(
        'Context: {"user":{"id":1}}',
      );
    });

    it.each([
      ["an unknown page name", "non-existent"],
      ["a _-prefixed file", "_helper"],
      ["a dynamic route", "[slug]"],
    ])("returns 404 for %s", async (_, page) => {
      await expect(render({ page, partial: true })).resolves.toEqual({
        status: 404,
        content: `Page ${page} not found`,
      });
    });

    it("rejects props for a prerendered page", async () => {
      await expect(render({ page: "prerendered", props: { title: "Hello" } })).rejects.toThrow(
        "Page prerendered is prerendered",
      );
    });

    it("preserves sparse escapes through the end of a long paragraph", async () => {
      const title = "Research & development in a long article. ".repeat(20000) + "&lt;end&gt;";
      const result = await render({ page: "index", props: { title } });
      assert("content" in result && result.status === 200);
      const expected = "Research &amp; development in a long article. ".repeat(20000);
      expect(result.content).toContain(`<p>${expected}&amp;lt;end&amp;gt;</p>`);
    });

    it("accepts empty props for a prerendered page", async () => {
      const response = await render({
        page: "prerendered",
        props: {},
      });
      const content = expect.stringContaining("<p>Prerendered</p>");
      expect(response).toEqual(
        mode.name === "dev" ? { status: 200, content } : { redirectTo: "/prerendered/index.html" },
      );
    });
  });

  it("finds pages in a custom srcDir", async () => {
    const fixture = getFixture("render-request/basic");
    try {
      const render = await mode.start(fixture, { srcDir: `${fixture.fixtureRoot}/app` });
      await expect(render({ page: "custom" })).resolves.toEqual({
        status: 200,
        content: expect.stringContaining("<p>Custom srcDir</p>"),
      });
      await expect(render({ page: "index" })).resolves.toMatchObject({ status: 404 });
    } finally {
      await fixture.clean();
    }
  });

  it("throws MightyContextError when a prerendered page calls getContext()", async () => {
    const fixture = getFixture("build/context");
    try {
      await expect(
        mode
          .start(fixture, { logLevel: "silent" })
          .then(async (render) => render({ page: "index", context: { user: { id: 1 } } })),
      ).rejects.toMatchObject({ name: "MightyContextError" });
    } finally {
      await fixture.clean();
    }
  });
});
