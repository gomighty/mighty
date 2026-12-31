import { getFixture } from "@tests/fixture";
import { parse } from "node-html-parser";
import {
  afterAll,
  assert,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vite-plus/test";

import { type MightyInstance, MightyPageNotFoundError } from "#/index";

describe.each(["dev", "production"])("render requests in %s", (mode) => {
  const fixture = getFixture("render-request/basic");
  let server: MightyInstance;

  beforeAll(async () => {
    if (mode === "dev") {
      server = await fixture.startDevServer({
        config: { vite: { server: { hmr: { overlay: false } } } },
      });
    } else {
      // Vitest's BASE_URL overrides the base in Astro's built image service.
      vi.stubEnv("BASE_URL", undefined);
      await fixture.build();
      server = await fixture.startProdServer();
    }
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    await fixture.clean();
  });

  it("keeps Astro’s doctype and optional document tags", async () => {
    await expect(server.render({ page: "index", props: { title: "Hello" } })).resolves.toEqual({
      status: 200,
      content: expect.stringMatching(/^<!DOCTYPE html>(?:<script[^>]*><\/script>)*<p>Hello<\/p>$/),
    });
  });

  it("preserves the authored title and inline script before the form", async () => {
    const result = await server.render({ page: "form" });
    assert("content" in result && result.status === 200);
    expect(result.content).toContain("<!DOCTYPE html><title>Draft</title>");
    expect(result.content).toContain('window.marker = "</head>";');
    expect(result.content).toContain('<form><input name="draft"></form>');
  });

  it("returns head assets separately for an explicit partial", async () => {
    const result = await server.render({ page: "index", props: { title: "Hello" }, partial: true });
    expect(result).toEqual({
      status: 200,
      content: "<p>Hello</p>",
      head: {
        styles: [],
        scripts:
          mode === "dev"
            ? [{ props: { type: "module", src: "/__mighty__/@vite/client" }, children: "" }]
            : [],
      },
    });
  });

  it("serves the optimized image from a partial under the configured base", async () => {
    const { content } = await server.render({ page: "image", partial: true });
    const src = parse(content).querySelector("img")?.getAttribute("src");
    assert(src);
    expect(src).toMatch(/^\/app\/_image\?/);

    const url = new URL(src, "http://localhost");
    const image = await server.handleAssetRequest(new Request(url));
    expect(image?.status).toBe(200);
    expect(image?.headers.get("content-type")).toBe("image/webp");
    const head = await server.handleAssetRequest(new Request(url, { method: "HEAD" }));
    expect(head?.status).toBe(200);
    await expect(
      server.handleAssetRequest(new Request(url, { method: "POST" })),
    ).resolves.toBeUndefined();
  });

  it("rejects partial render errors", async () => {
    await expect(server.render({ page: "error", partial: true })).rejects.toThrow("Render failed");
  });

  it("forwards named and default HTML slots when rendering a full page with styles", async () => {
    const { content } = await server.render({
      page: "reports/index",
      props: { title: "Revenue" },
      slots: { default: "<p>42 orders</p>", actions: '<a href="/export">Export</a>' },
    });
    expect(content).toContain("<p>42 orders</p>");
    expect(content).toContain('<a href="/export">Export</a>');
    expect(content).toContain("<style");
  });

  it("renders slot HTML and returns styles separately for a partial", async () => {
    const { content, head } = await server.render({
      page: "reports/index",
      partial: true,
      props: { title: "Revenue <May>" },
      slots: { default: "<p>42 orders</p>" },
    });
    expect(content).toContain("Revenue &lt;May&gt;");
    expect(content).toContain("<p>42 orders</p>");
    expect(content).not.toContain("<style");
    expect(head.styles).toContainEqual(
      expect.objectContaining({ children: expect.stringMatching(/color:\s*red/) }),
    );
  });

  it("passes shared context to getContext()", async () => {
    const request = { page: "context", context: { user: { id: 1 } } };
    const result = await server.render(request);
    assert("content" in result && result.status === 200);
    expect(parse(result.content).querySelector("p")?.textContent).toBe(
      'Context: {"user":{"id":1}}',
    );
  });

  it.each([
    ["a directory name without /index", "reports"],
    ["a Markdown page", "about"],
    ["a dynamic route", "[slug]"],
  ])("rejects %s", async (_, page) => {
    await expect(server.render({ page, partial: true })).rejects.toMatchObject({
      name: "MightyPageNotFoundError",
      page,
    });
  });

  it("accepts empty props for a prerendered page", async () => {
    const response = await server.render({ page: "prerendered", props: {} });
    expect(response.content).toContain("<p>Prerendered</p>");
  });

  it("rejects partials, props and slots on prerendered pages", async () => {
    const page = "prerendered";
    await expect(server.render({ page, partial: true })).rejects.toThrow(
      "cannot be rendered as a partial",
    );
    await expect(server.render({ page, props: { title: "Hello" } })).rejects.toThrow(
      "cannot pass it props",
    );
    await expect(server.render({ page, slots: {} })).rejects.toThrow("cannot pass it slots");
  });

  it("finds pages in a custom srcDir", async () => {
    const customFixture = getFixture("render-request/basic");
    try {
      const config = { srcDir: `${customFixture.fixtureRoot}/app` };
      if (mode === "production") await customFixture.build({ config });
      const { render } =
        mode === "dev"
          ? await customFixture.startDevServer({ config })
          : await customFixture.startProdServer();
      await expect(render({ page: "custom" })).resolves.toEqual({
        status: 200,
        content: expect.stringContaining("<p>Custom srcDir</p>"),
      });
      await expect(render({ page: "index" })).rejects.toThrow(MightyPageNotFoundError);
    } finally {
      await customFixture.clean();
    }
  });
});

it("rejects getContext() for a prerendered page in development", async () => {
  const fixture = getFixture("build/context");
  onTestFinished(fixture.clean);
  const { render } = await fixture.startDevServer({
    config: { logLevel: "silent", vite: { server: { hmr: { overlay: false } } } },
  });
  await expect(render({ page: "index", context: { user: "Ada" } })).rejects.toMatchObject({
    name: "MightyContextError",
  });
});

it("rejects getContext() during prerendering", async () => {
  const fixture = getFixture("build/context");
  onTestFinished(fixture.clean);
  await expect(fixture.build({ config: { logLevel: "silent" } })).rejects.toMatchObject({
    name: "MightyContextError",
  });
});
