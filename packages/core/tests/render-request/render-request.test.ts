import { getFixture } from "@tests/fixture";
import type { AstroInlineConfig } from "astro";
import { afterAll, assert, beforeAll, describe, expect, it } from "vite-plus/test";

import { type MightyInstance, MightyPageNotFoundError } from "#/index";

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
      const { render } = await fixture.startProdServer();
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

    it("preserves the authored title and inline script before the form", async () => {
      const result = await render({ page: "form" });
      assert("content" in result && result.status === 200);
      expect(result.content).toContain("<!DOCTYPE html><title>Draft</title>");
      expect(result.content).toContain('window.marker = "</head>";');
      expect(result.content).toContain('<form><input name="draft"></form>');
    });

    it("rejects partial render errors", async () => {
      await expect(render({ page: "error", partial: true })).rejects.toThrow("Render failed");
    });

    it("rejects a prerendered partial", async () => {
      await expect(render({ page: "prerendered", partial: true })).rejects.toThrow(
        "cannot be rendered as a partial",
      );
    });

    it("renders a nested page by its path", async () => {
      await expect(render({ page: "nested/index" })).resolves.toEqual({
        status: 200,
        content: expect.stringContaining("<p>Nested</p>"),
      });
    });

    it.each([
      ["a directory name without /index", "nested"],
      ["a Markdown page", "about"],
      ["a _-prefixed file", "_helper"],
      ["a dynamic route", "[slug]"],
    ])("rejects %s", async (_, page) => {
      await expect(render({ page, partial: true })).rejects.toMatchObject({
        name: "MightyPageNotFoundError",
        page,
      });
    });

    it("rejects props for a prerendered page", async () => {
      await expect(render({ page: "prerendered", props: { title: "Hello" } })).rejects.toThrow(
        "Page prerendered is prerendered",
      );
    });

    it("rejects even an empty slots object for a prerendered page", async () => {
      await expect(render({ page: "prerendered", slots: {} })).rejects.toThrow(
        "cannot pass it slots",
      );
    });

    it("accepts empty props for a prerendered page", async () => {
      const response = await render({
        page: "prerendered",
        props: {},
      });
      const content = expect.stringContaining("<p>Prerendered</p>");
      expect(response).toEqual({ status: 200, content });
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
      await expect(render({ page: "index" })).rejects.toThrow(MightyPageNotFoundError);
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
