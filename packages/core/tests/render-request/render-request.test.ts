import { rm } from "node:fs/promises";
import path from "node:path";

import { getFixture } from "@tests/fixture";
import type { AstroInlineConfig } from "astro";
import { afterAll, assert, beforeAll, describe, expect, it } from "vite-plus/test";

import { renderHead, type MightyInstance } from "#/index";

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

    it("renders a complete document by default", async () => {
      await expect(render({ component: "index", props: { title: "Hello" } })).resolves.toEqual({
        status: 200,
        content: expect.stringMatching(
          /^<!DOCTYPE html><html><head>.*<\/head><body><p>Hello<\/p><\/body><\/html>$/,
        ),
      });
    });

    it("keeps the authored title and script in the implied head", async () => {
      const result = await render({ component: "form" });
      assert("content" in result && result.status === 200);
      expect(result.content).toContain("<head><title>Draft</title>");
      expect(result.content).toContain('window.marker = "</head>";');
      expect(result.content).toContain('</head><body><form><input name="draft"></form></body>');
    });

    it("returns head assets separately for an explicit partial", async () => {
      const result = await render({ component: "index", props: { title: "Hello" }, partial: true });
      expect(result).toEqual({
        status: 200,
        content: "<p>Hello</p>",
        head:
          mode.name === "dev"
            ? ['<script type="module" src="/__mighty__/@vite/client"></script>']
            : [],
      });
    });

    it.each([true, false])("handles a dynamic partial flag of %s", async (partial) => {
      const result = await render({ component: "index", partial });
      expect("head" in result && renderHead(result)).toBe(
        partial
          ? mode.name === "dev"
            ? '<script type="module" src="/__mighty__/@vite/client"></script>'
            : ""
          : false,
      );
    });

    it("rejects partial render errors", async () => {
      await expect(render({ component: "error", partial: true })).rejects.toThrow("Render failed");
    });

    it("rejects a prerendered partial", async () => {
      await expect(render({ component: "prerendered", partial: true })).rejects.toThrow(
        "cannot be rendered as a partial",
      );
    });

    it("renders a nested page by its path", async () => {
      await expect(render({ component: "nested/index" })).resolves.toEqual({
        status: 200,
        content: expect.stringContaining("<body><p>Nested</p></body>"),
      });
    });

    it("passes shared context to getContext()", async () => {
      await expect(render({ component: "context", context: { user: { id: 1 } } })).resolves.toEqual(
        {
          status: 200,
          content: expect.stringContaining('<body><p>Context: {"user":{"id":1}}</p></body>'),
        },
      );
    });

    it.each([
      ["an unknown page name", "non-existent"],
      ["a _-prefixed file", "_helper"],
      ["a dynamic route", "[slug]"],
    ])("returns 404 for %s", async (_, component) => {
      await expect(render({ component, partial: true })).resolves.toEqual({
        status: 404,
        content: `Page ${component} not found`,
      });
    });

    it("rejects props for a prerendered page", async () => {
      await expect(render({ component: "prerendered", props: { title: "Hello" } })).rejects.toThrow(
        "Page prerendered is prerendered",
      );
    });

    it("accepts empty props and ignores shared context for a prerendered page", async () => {
      const response = await render({
        component: "prerendered",
        props: {},
        context: { user: { id: 1 } },
      });
      const content = expect.stringContaining("<p>Prerendered</p>");
      expect(response).toEqual({ status: 200, content });
    });
  });

  it("finds pages in a custom srcDir", async () => {
    const fixture = getFixture("render-request/basic");
    try {
      const render = await mode.start(fixture, { srcDir: `${fixture.fixtureRoot}/app` });
      await expect(render({ component: "custom" })).resolves.toEqual({
        status: 200,
        content: expect.stringContaining("<body><p>Custom srcDir</p></body>"),
      });
      await expect(render({ component: "index" })).resolves.toMatchObject({ status: 404 });
    } finally {
      await fixture.clean();
    }
  });

  it("throws MightyContextError when a prerendered page calls getContext()", async () => {
    const fixture = getFixture("build/context");
    try {
      await expect(
        mode.start(fixture).then(async (render) => render({ component: "index" })),
      ).rejects.toMatchObject({ name: "MightyContextError" });
    } finally {
      await fixture.clean();
    }
  });
});

it("serves a mixed build when the renderer cannot load", async () => {
  const fixture = getFixture("render-request/basic");
  try {
    await fixture.build();
    await rm(path.join(fixture.outDir, "server/entry.mjs"));
    const { render } = await fixture.startProdServer();
    await expect(render({ component: "index" })).rejects.toThrow("entry.mjs");
    await expect(render({ component: "prerendered" })).resolves.toEqual({
      status: 200,
      content: "<!DOCTYPE html><p>Prerendered</p>",
    });
  } finally {
    await fixture.clean();
  }
});
