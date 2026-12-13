import { getFixture } from "@tests/fixture";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

describe("dev error fixture", () => {
  let fixture: ReturnType<typeof getFixture>;

  beforeEach(() => {
    fixture = getFixture("dev/basic");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await fixture.clean();
  });

  it("renders the Astro error overlay", async () => {
    const { render } = await fixture.startDevServer({
      assetOrigin: "http://localhost:4321/",
      config: { logLevel: "silent" },
    });

    await expect(render({ component: "error", partial: true })).rejects.toThrow("Unexpected token");
    const response = await render({
      component: "error",
      partial: false,
    });
    expect(response.status).toBe(500);
    expect(response.content).toContain(
      '<script type="module" src="http://localhost:4321/__mighty__/@vite/client"></script>',
    );
  });

  it("throws an error when hmr.overlay is false", async () => {
    const { render } = await fixture.startDevServer({
      config: {
        logLevel: "silent",
        vite: { server: { hmr: { overlay: false } } },
      },
    });

    await expect(
      render({
        component: "error",
        partial: false,
      }),
    ).rejects.toThrow("Unexpected token");
  });

  it("renders the Astro error overlay for props passed to a prerendered page", async () => {
    const prerenderedFixture = getFixture("render-request/basic");
    try {
      const { render } = await prerenderedFixture.startDevServer({
        config: { logLevel: "silent" },
      });

      await expect(render({ component: "prerendered", partial: true })).rejects.toThrow(
        "cannot be rendered as a partial",
      );
      const response = await render({ component: "prerendered", props: { title: "Hello" } });
      expect(response.status).toBe(500);
      expect(response.content).toContain(
        '<script type="module" src="/__mighty__/@vite/client"></script>',
      );
    } finally {
      await prerenderedFixture.clean();
    }
  });
});

it("resolves unknown pages before loading a broken renderer", async () => {
  const fixture = getFixture("dev/basic");
  try {
    const { render } = await fixture.startDevServer({
      config: {
        logLevel: "silent",
        integrations: [
          {
            name: "broken-renderer",
            hooks: {
              "astro:config:setup": ({ addRenderer }) => {
                addRenderer({ name: "broken", serverEntrypoint: "missing-renderer" });
              },
            },
          },
        ],
      },
    });
    await expect(render({ component: "missing" })).resolves.toEqual({
      status: 404,
      content: "Page missing not found",
    });
    await expect(render({ component: "index", partial: true })).rejects.toThrow("missing-renderer");
  } finally {
    await fixture.clean();
  }
});
