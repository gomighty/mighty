import { getFixture } from "@tests/fixture";
import { getMatchingTags } from "@tests/utils";
import { afterAll, assert, beforeAll, describe, expect, it } from "vite-plus/test";

describe("development asset routing", () => {
  const fixture = getFixture("dev/basic");
  let server: Awaited<ReturnType<typeof fixture.startDevServer>>;

  beforeAll(async () => {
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

  afterAll(fixture.clean);

  const get = (path: string) => server.handleAssetRequest(new Request("http://localhost" + path));

  it.each([
    "/page",
    "/other/__mighty__/page",
    "/__mighty__foo",
    "/__open-in-editor/other",
    "/@fs",
    "/@fsx/image.png",
    "/other/@fs/image.png",
    "/@vite/client",
  ])("leaves %s to the backend", async (path) => {
    expect(await get(path)).toBeUndefined();
  });

  it.each(["HEAD", "POST"])("leaves %s requests under /@fs/ to the backend", async (method) => {
    const request = new Request("http://localhost/@fs/image.png", { method });
    expect(await server.handleAssetRequest(request)).toBeUndefined();
  });

  it("preserves Vite transform failures", async () => {
    expect((await get("/__mighty__/broken.js"))?.status).toBe(500);
    expect((await get(`/@fs${fixture.fixtureRoot}/broken.js`))?.status).toBe(500);
  });

  it("forwards editor requests to Vite", async () => {
    const response = await get("/__open-in-editor");
    expect(response?.status).toBe(500);
    expect(await response?.text()).toContain("file");
  });
});

it("serves imported images from the development asset origin", async () => {
  const fixture = getFixture("dev/basic");
  try {
    const { render, handleAssetRequest } = await fixture.startDevServer({
      assetOrigin: "http://localhost:4321/",
    });
    const { content } = await render({ page: "imgTag", partial: false });
    expect(content).toContain('src="http://localhost:4321/__mighty__/@vite/client"');
    const src = getMatchingTags({ html: content, tag: "img" })[0]?.properties.src;
    assert(typeof src === "string");
    expect(src).toMatch(/^http:\/\/localhost:4321\/@fs\/.+sample\.png\?/);
    const image = await handleAssetRequest(
      new Request(src, {
        headers: { origin: "http://localhost:8000" },
      }),
    );
    expect(image?.status).toBe(200);
    expect(image?.headers.get("content-type")).toBe("image/png");
    expect(image?.headers.get("access-control-allow-origin")).toBe("http://localhost:8000");
    expect(content).toContain('src="http://localhost:4321/__mighty__/src/assets/sample.png"');
    expect(content).toContain('src="/logo.png"');
    const cssUrl = 'url("http://localhost:4321/__mighty__/src/assets/sample.png")';
    expect(content).toContain(cssUrl);

    const partial = await render({ page: "imgTag", partial: true });
    expect(getMatchingTags({ html: partial.content, tag: "img" })[0]?.properties.src).toBe(src);
    const { styles, scripts } = partial.head;
    expect(styles).toContainEqual({
      props: { "data-vite-dev-id": expect.stringContaining("imgTag.astro") },
      children: expect.stringContaining(cssUrl),
    });
    expect(scripts.map(({ props }) => props.src)).toEqual([
      "http://localhost:4321/__mighty__/@vite/client",
      expect.stringContaining("http://localhost:4321/__mighty__/src/pages/imgTag.astro?"),
    ]);
  } finally {
    await fixture.clean();
  }
});

it("applies the development asset origin and mount once to page scripts", async () => {
  const fixture = getFixture("start/basic");
  try {
    const { render } = await fixture.startDevServer({ assetOrigin: "http://localhost:4321" });
    const { content } = await render({ page: "scriptTag" });
    expect(content).toContain('src="http://localhost:4321/__mighty__/src/pages/scriptTag.astro?');
  } finally {
    await fixture.clean();
  }
});

it.each(["", "http://localhost:4321"])(
  "serves local images and responsive candidates with origin '%s'",
  async (assetOrigin) => {
    const fixture = getFixture("dev/react-renderer");
    try {
      const { render, handleAssetRequest } = await fixture.startDevServer({ assetOrigin });
      const { content } = await render({ page: "images", partial: true });
      const [raw, ...images] = getMatchingTags({ html: content, tag: "img" });
      expect(raw?.properties).toMatchObject({ width: "96", height: "96", alt: "png" });
      const src = raw?.properties.src;
      assert(src);
      expect(src.startsWith(assetOrigin + "/@fs/")).toBe(true);
      expect(images).toHaveLength(3);
      const sets = getMatchingTags({ html: content, tag: "[srcset]" });
      expect(sets.length).toBeGreaterThanOrEqual(3);
      const candidates = sets.flatMap(
        ({ properties }) => properties.srcset?.split(", ").map((item) => item.split(" ")[0]) ?? [],
      );
      const urls = new Set([...images.map(({ properties }) => properties.src), ...candidates]);
      await Promise.all(
        Array.from(urls, async (url) => {
          assert(url);
          expect(url.startsWith(assetOrigin + "/_image?")).toBe(true);
          const request = new URL(url, "http://localhost");
          expect(request.searchParams.get("href")).toBe(src.slice(assetOrigin.length));
          const image = await handleAssetRequest(new Request(request));
          expect(image?.status).toBe(200);
        }),
      );
    } finally {
      await fixture.clean();
    }
  },
);

it("preserves the configured build service and its CDN URLs in development", async () => {
  const fixture = getFixture("dev/react-renderer");
  try {
    const { render } = await fixture.startDevServer({
      assetOrigin: "http://localhost:4321",
      config: {
        image: {
          service: {
            build: {
              entrypoint: fixture.fixtureRoot + "/image-service.ts",
              config: { cdn: "https://images.example.com" },
            },
            runtime: { entrypoint: "astro/assets/services/noop" },
          },
        },
      },
    });
    const { content } = await render({ page: "images", partial: true });
    expect(content).toContain('src="https://images.example.com/36.png"');
  } finally {
    await fixture.clean();
  }
});
