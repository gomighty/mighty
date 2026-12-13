import { getFixture } from "@tests/fixture";
import { getMatchingTags } from "@tests/utils";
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
    expect(content).toContain("See the example (/@fs/example.png)");
    expect(content).toContain('src="http://localhost:4321/__mighty__/@vite/client"');
    expect(content).toContain('src="http://localhost:4321/__mighty__/@fs/');
    expect(content).toContain('src="http://localhost:4321/__mighty__/src/assets/sample.png"');
    const cssUrl = 'url("http://localhost:4321/__mighty__/src/assets/sample.png")';
    expect(content).toContain(cssUrl);

    const partial = await render({ component: "imgTag", partial: true });
    assert(partial.status === 200);
    expect(partial.content).toContain("See the example (/@fs/example.png)");
    expect(partial.content).toContain('src="http://localhost:4321/__mighty__/@fs/');
    const head = partial.head.join("");
    expect(head).toContain('data-vite-dev-id="');
    expect(head).toContain(cssUrl);
    expect(head).toContain('src="http://localhost:4321/__mighty__/@vite/client"');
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

it("mounts SVG and PNG imports while keeping optimizer inputs local", async () => {
  const fixture = getFixture("dev/basic");
  onTestFinished(fixture.clean);
  const assetOrigin = "http://localhost:4321";
  const { render } = await fixture.startDevServer({ assetOrigin });
  const { content } = await render({ component: "images", partial: true });
  expect(content).toContain("<circle");
  const sources = getMatchingTags({ html: content, tag: "img", fragment: true }).map((img) =>
    String(img.properties.src),
  );
  const [icon, copy, original, spread, override] = sources;
  assert(copy && original && spread && override);
  expect(icon).toMatch(/^http:\/\/localhost:4321\/__mighty__\/@fs\/.+icon\.svg\?/);
  expect(copy).toMatch(/^http:\/\/localhost:4321\/__mighty__\/@fs\/.+sample\.png\?origWidth=/);
  const href = (src: string) => new URL(src, assetOrigin).searchParams.get("href");
  expect(href(original)).toBe(copy.slice((assetOrigin + "/__mighty__").length));
  expect(href(spread)).toBe(href(original));
  expect(href(override)).toBe("/other.png");
});

it.each(["single", "split"])(
  "delegates to the configured %s image service with its options",
  async (mode) => {
    const fixture = getFixture("dev/basic");
    onTestFinished(fixture.clean);
    const service = {
      entrypoint: "./image-service.ts",
      config: { prefix: ["/custom"] },
    };
    const split = { build: service, runtime: { entrypoint: "astro/assets/services/noop" } };
    const { render } = await fixture.startDevServer({
      config: { image: { service: mode === "single" ? service : split } },
    });
    const { content } = await render({ component: "images", partial: true });
    expect(content.match(/src="\/custom\/@fs\//g)).toHaveLength(2);
    expect(content).toContain('src="/custom/other.png"');
  },
);

it("mounts collection image metadata and keeps Markdown images local to Astro", async () => {
  const fixture = getFixture("dev/content");
  onTestFinished(fixture.clean);
  const { render } = await fixture.startDevServer({
    assetOrigin: "http://localhost:4321",
    config: { output: "server" },
  });
  const { content } = await render({ component: "post", partial: true });
  expect(content).toContain('src="http://localhost:4321/__mighty__/@fs/');
  expect(content).toContain("href=%2F%40fs%2F");
});
