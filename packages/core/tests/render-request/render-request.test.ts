import { getFixture } from "@tests/fixture";
import type { AstroInlineConfig } from "astro";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

import type { MightyRenderRequest } from "#/types";

type Render = (request: MightyRenderRequest) => Promise<unknown>;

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
    const fixture = getFixture("render-request.basic");
    let render: Render;

    beforeAll(async () => {
      render = await mode.start(fixture);
    });

    afterAll(async () => {
      await fixture.clean();
    });

    it("renders a partial by default", async () => {
      await expect(render({ component: "index", props: { title: "Hello" } })).resolves.toEqual({
        status: 200,
        content: "<p>Hello</p>",
      });
    });

    it("renders a nested page by its path", async () => {
      await expect(render({ component: "nested/index" })).resolves.toEqual({
        status: 200,
        content: "<p>Nested</p>",
      });
    });

    it("renders a page whose file name contains a dot", async () => {
      await expect(render({ component: "dotted.name" })).resolves.toEqual({
        status: 200,
        content: "<p>Dotted</p>",
      });
    });

    it("passes shared context to getContext()", async () => {
      await expect(render({ component: "context", context: { user: { id: 1 } } })).resolves.toEqual(
        {
          status: 200,
          content: "<p>Context: {&quot;user&quot;:{&quot;id&quot;:1}}</p>",
        },
      );
    });

    it.each([
      ["an unknown page name", "non-existent"],
      ["a _-prefixed file", "_helper"],
      ["a dotted name for a nested page", "nested.index"],
      ["a dynamic route", "[slug]"],
      ["a directory without its index", "nested"],
    ])("returns 404 for %s", async (_, component) => {
      await expect(render({ component })).resolves.toEqual({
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
      expect(response).toEqual(
        mode.name === "dev"
          ? { status: 200, content: "<p>Prerendered</p>" }
          : { redirectTo: "/prerendered/index.html" },
      );
    });
  });

  it("finds pages in a custom srcDir", async () => {
    const fixture = getFixture("render-request.basic");
    try {
      const render = await mode.start(fixture, { srcDir: `${fixture.fixtureRoot}/app` });
      await expect(render({ component: "custom" })).resolves.toEqual({
        status: 200,
        content: "<p>Custom srcDir</p>",
      });
      await expect(render({ component: "index" })).resolves.toMatchObject({ status: 404 });
    } finally {
      await fixture.clean();
    }
  });

  it("throws MightyContextError when a prerendered page calls getContext()", async () => {
    const fixture = getFixture("build.context");
    try {
      await expect(
        mode.start(fixture).then((render) => render({ component: "index" })),
      ).rejects.toMatchObject({ name: "MightyContextError" });
    } finally {
      await fixture.clean();
    }
  });
});
