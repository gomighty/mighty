import { getFixture } from "@tests/fixture";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";

describe("development asset routing", () => {
  const fixture = getFixture("dev/basic");
  let server: Awaited<ReturnType<typeof fixture.startDevServer>>;

  beforeAll(async () => {
    // Astro skips its page handlers when VITEST is set.
    vi.stubEnv("VITEST", undefined);
    server = await fixture.startDevServer({
      config: {
        logLevel: "silent",
        vite: {
          plugins: [
            {
              name: "broken-asset",
              load(id) {
                if (id.endsWith("/broken.js")) throw new Error("Cannot load asset");
              },
            },
          ],
        },
      },
    });
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    await fixture.clean();
  });

  const get = (path: string) => server.handleAssetRequest(new Request("http://localhost" + path));

  it.each(["/page", "/other/__mighty__/page", "/__mighty__foo", "/__open-in-editor/other"])(
    "leaves %s to the backend",
    async (path) => {
      expect(await get(path)).toBeUndefined();
    },
  );

  it.each(["", "/missing.js", "/missing.css", "/missing.png"])(
    "returns 404 for /__mighty__%s",
    async (path) => {
      expect((await get("/__mighty__" + path))?.status).toBe(404);
    },
  );

  it("never serves a real page through the asset mount", async () => {
    expect((await server.render({ component: "page" })).status).toBe(200);
    expect((await get("/__mighty__/page"))?.status).toBe(404);
  });

  it("preserves Vite transform failures", async () => {
    expect((await get("/__mighty__/broken.js"))?.status).toBe(500);
  });

  it("forwards editor requests to Vite", async () => {
    const response = await get("/__open-in-editor");
    expect(response?.status).toBe(500);
    expect(await response?.text()).toContain('required query param "file"');
  });
});

it("uses the startup origin for the client and imported images", async () => {
  const fixture = getFixture("dev/basic");
  try {
    const { render } = await fixture.startDevServer({ assetOrigin: "http://localhost:4321" });
    const { content } = await render({ component: "imgTag", partial: false });
    expect(content).toContain('src="http://localhost:4321/__mighty__/@vite/client"');
    expect(content).toContain('src="http://localhost:4321/__mighty__/@fs/');
    expect(content).toContain('src="http://localhost:4321/__mighty__/src/assets/sample.png"');
    expect(content).toContain('url("http://localhost:4321/__mighty__/src/assets/sample.png")');
  } finally {
    await fixture.clean();
  }
});

it("applies the development asset origin and mount once to page scripts", async () => {
  const fixture = getFixture("start/basic");
  try {
    const { render } = await fixture.startDevServer({ assetOrigin: "http://localhost:4321" });
    const { content } = await render({ component: "scriptTag" });
    expect(content).toContain('src="http://localhost:4321/__mighty__/src/pages/scriptTag.astro?');
  } finally {
    await fixture.clean();
  }
});
