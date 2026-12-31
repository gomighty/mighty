import { getFixture } from "@tests/fixture";
import { parse } from "node-html-parser";
import { afterAll, assert, beforeAll, describe, expect, it, onTestFinished } from "vite-plus/test";

const assetOrigin = "http://localhost:4321";

describe("development assets", () => {
  const fixture = getFixture("dev/basic");
  let server: Awaited<ReturnType<typeof fixture.startDevServer>>;

  beforeAll(async () => {
    server = await fixture.startDevServer({
      assetOrigin: assetOrigin + "/",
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

  it("serves imported images from the development asset origin", async () => {
    const { render, handleAssetRequest } = server;
    const { content } = await render({ page: "imgTag" });
    expect(content).toContain('src="http://localhost:4321/__mighty__/@vite/client"');
    const src = parse(content).querySelector("img")?.getAttribute("src");
    assert(src);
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
    expect(parse(partial.content).querySelector("img")?.getAttribute("src")).toBe(src);
    const { styles, scripts } = partial.head;
    expect(styles).toContainEqual({
      props: { "data-vite-dev-id": expect.stringContaining("imgTag.astro") },
      children: expect.stringContaining(cssUrl),
    });
    expect(scripts.map(({ props }) => props.src)).toEqual(
      expect.arrayContaining([
        "http://localhost:4321/__mighty__/@vite/client",
        expect.stringContaining("http://localhost:4321/__mighty__/src/pages/imgTag.astro?"),
      ]),
    );
  });

  it("serves local images and responsive candidates with the configured origin", async () => {
    const { render, handleAssetRequest } = server;
    const { content } = await render({ page: "images", partial: true });
    const doc = parse(content);
    const src = doc.querySelector('img[alt="png"]')?.getAttribute("src");
    assert(src);
    expect(src).toMatch(/^http:\/\/localhost:4321\/@fs\//);
    const urls = ["Image", "Picture", "getImage"].map((alt) =>
      doc.querySelector(`img[alt="${alt}"]`)?.getAttribute("src"),
    );
    for (const selector of ['img[alt="Image"]', "picture source", "picture img"]) {
      const set = doc.querySelector(selector)?.getAttribute("srcset");
      assert(set);
      urls.push(...set.split(",").map((item) => item.trim().split(" ")[0]));
    }
    await Promise.all(
      Array.from(new Set(urls), async (url) => {
        assert(url);
        expect(url).toMatch(/^http:\/\/localhost:4321\/_image\?/);
        const request = new URL(url);
        expect(request.searchParams.get("href")).toBe(src.slice(assetOrigin.length));
        expect((await handleAssetRequest(new Request(request)))?.status).toBe(200);
      }),
    );
  });
});

it("preserves the configured build service and its CDN URLs in development", async () => {
  const fixture = getFixture("dev/basic");
  onTestFinished(fixture.clean);
  const { render } = await fixture.startDevServer({
    assetOrigin,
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
