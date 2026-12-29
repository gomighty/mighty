import { getFixture } from "@tests/fixture";
import { afterAll, beforeAll, describe, expect, it, onTestFinished } from "vite-plus/test";

import type { MightyInstance } from "#/index";

describe.each(["dev", "production"])("render requests in %s", (mode) => {
  const fixture = getFixture("render-request/basic");
  let render: MightyInstance["render"];

  beforeAll(async () => {
    if (mode === "dev") {
      ({ render } = await fixture.startDevServer({
        config: { vite: { server: { hmr: { overlay: false } } } },
      }));
    } else {
      await fixture.build();
      ({ render } = await fixture.startProdServer());
    }
  });

  afterAll(fixture.clean);

  it("returns head assets separately for an explicit partial", async () => {
    const result = await render({ page: "index", props: { title: "Hello" }, partial: true });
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

  it("rejects partial render errors", async () => {
    await expect(render({ page: "error", partial: true })).rejects.toThrow("Render failed");
  });

  it("forwards named and default HTML slots when rendering a full page with styles", async () => {
    const { content } = await render({
      page: "reports/index",
      props: { title: "Revenue" },
      slots: { default: "<p>42 orders</p>", actions: '<a href="/export">Export</a>' },
    });
    expect(content).toContain("<p>42 orders</p>");
    expect(content).toContain('<a href="/export">Export</a>');
    expect(content).toContain("<style");
  });

  it("returns a report fragment with its styles separate and its actions hidden", async () => {
    const { content, head } = await render({
      page: "reports/index",
      partial: true,
      props: { title: "Revenue <May>" },
      slots: { default: "<p>42 orders</p>", actions: "" },
    });
    expect(content).toContain("Revenue &lt;May&gt;");
    expect(content).toContain("<p>42 orders</p>");
    expect(content).not.toContain("All reports");
    expect(content).not.toContain("<style");
    expect(head.styles).toContainEqual(
      expect.objectContaining({ children: expect.stringMatching(/color:\s*red/) }),
    );
  });

  it("passes shared context to getContext()", async () => {
    const result = await render({ page: "context", context: { user: "Ada" } });
    expect(result.content).toContain("<p>Ada</p>");
  });

  it.each([
    ["a directory name without /index", "reports"],
    ["a Markdown page", "about"],
    ["a dynamic route", "[slug]"],
  ])("rejects %s", async (_, page) => {
    await expect(render({ page, partial: true })).rejects.toMatchObject({
      name: "MightyPageNotFoundError",
      page,
    });
  });

  it("accepts empty props for a prerendered page", async () => {
    const response = await render({ page: "prerendered", props: {} });
    expect(response.content).toContain("<p>Prerendered</p>");
  });

  it("rejects partials, props and slots on prerendered pages", async () => {
    const page = "prerendered";
    await expect(render({ page, partial: true })).rejects.toThrow(
      "cannot be rendered as a partial",
    );
    await expect(render({ page, props: { title: "Hello" } })).rejects.toThrow(
      "cannot pass it props",
    );
    await expect(render({ page, slots: {} })).rejects.toThrow("cannot pass it slots");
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
