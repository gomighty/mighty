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
  let receivedUrl: string | undefined;

  beforeAll(async () => {
    // Astro skips its page handlers when VITEST is set.
    vi.stubEnv("VITEST", undefined);
    server = await fixture.startDevServer({
      config: {
        logLevel: "silent",
        vite: {
          plugins: [
            {
              name: "test-assets",
              configureServer(vite) {
                vite.middlewares.use((req, _res, next) => {
                  receivedUrl = req.url;
                  next();
                });
              },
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

  it.each([
    "/page",
    "/other/__mighty__/page",
    "/__mighty__foo",
    "/__open-in-editor/other",
    "/@fs",
    "/@fsx/image.png",
    "/other/@fs/image.png",
    "/@vite/client",
    "/@id/module",
    "/src/assets/sample.png",
    "/node_modules/package/index.js",
  ])("leaves %s to the backend", async (path) => {
    expect(await get(path)).toBeUndefined();
  });

  it.each(["HEAD", "POST"])("leaves %s requests under /@fs/ to the backend", async (method) => {
    const request = new Request("http://localhost/@fs/image.png", { method });
    expect(await server.handleAssetRequest(request)).toBeUndefined();
  });

  it.each(["", "/missing.js", "/missing.css", "/missing.png"])(
    "returns 404 for /__mighty__%s",
    async (path) => {
      expect((await get("/__mighty__" + path))?.status).toBe(404);
    },
  );

  it("preserves the encoded path and query when mounting a missing native image", async () => {
    const path = `/@fs${encodeURI(fixture.fixtureRoot)}/missing%20image.png?origWidth=96&origHeight=96&origFormat=png`;
    expect((await get(path))?.status).toBe(404);
    expect(receivedUrl).toBe("/__mighty__" + path);
  });

  it("never serves a real page through the asset mount", async () => {
    expect((await server.render({ component: "page" })).status).toBe(200);
    expect((await get("/__mighty__/page"))?.status).toBe(404);
  });

  it("preserves Vite transform failures", async () => {
    expect((await get("/__mighty__/broken.js"))?.status).toBe(500);
    expect((await get(`/@fs${fixture.fixtureRoot}/broken.js`))?.status).toBe(500);
  });

  it("forwards editor requests to Vite", async () => {
    const response = await get("/__open-in-editor");
    expect(response?.status).toBe(500);
    expect(await response?.text()).toContain('required query param "file"');
  });
});

it("serves imported images on the page origin with a separate asset origin", async () => {
  const fixture = getFixture("dev/basic");
  try {
    const { render, handleAssetRequest } = await fixture.startDevServer({
      assetOrigin: "http://localhost:4321",
    });
    const { content } = await render({ component: "imgTag", partial: false });
    expect(content).toContain("See the example (/@fs/example.png)");
    expect(content).toContain('src="http://localhost:4321/__mighty__/@vite/client"');
    const src = getMatchingTags({ html: content, tag: "img", fragment: false })[0]?.properties.src;
    assert(typeof src === "string");
    expect(src).toMatch(/^\/@fs\/.+sample\.png\?/);
    const image = await handleAssetRequest(
      new Request(new URL(src, "http://localhost:8000"), {
        headers: { origin: "http://localhost:8000" },
      }),
    );
    expect(image?.status).toBe(200);
    expect(image?.headers.get("content-type")).toBe("image/png");
    expect(image?.headers.get("access-control-allow-origin")).toBe("http://localhost:8000");
    expect(content).toContain('src="http://localhost:4321/__mighty__/src/assets/sample.png"');
    const cssUrl = 'url("http://localhost:4321/__mighty__/src/assets/sample.png")';
    expect(content).toContain(cssUrl);

    const partial = await render({ component: "imgTag", partial: true });
    assert(partial.status === 200);
    expect(partial.content).toContain("See the example (/@fs/example.png)");
    expect(
      getMatchingTags({ html: partial.content, tag: "img", fragment: true })[0]?.properties.src,
    ).toBe(src);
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

it("keeps SVG imports callable and passes native image URLs to the optimizer", async () => {
  const fixture = getFixture("dev/basic");
  onTestFinished(fixture.clean);
  const assetOrigin = "http://localhost:4321";
  const { render } = await fixture.startDevServer({ assetOrigin });
  const { content } = await render({ component: "images", partial: true });
  expect(content).toContain("<circle");
  const sources = getMatchingTags({ html: content, tag: "img", fragment: true }).map((img) =>
    String(img.properties.src),
  );
  const [icon, sample, optimized] = sources;
  assert(optimized);
  expect(icon).toMatch(/^\/@fs\/.+icon\.svg\?/);
  expect(sample).toMatch(/^\/@fs\/.+sample\.png\?/);
  expect(new URL(optimized, assetOrigin).searchParams.get("href")).toBe(sample);
});

it("keeps collection and Markdown image URLs local to Astro", async () => {
  const fixture = getFixture("dev/content");
  onTestFinished(fixture.clean);
  const { render } = await fixture.startDevServer({
    assetOrigin: "http://localhost:4321",
    config: { output: "server" },
  });
  const { content } = await render({ component: "post", partial: true });
  expect(content).toContain('src="/@fs/');
  expect(content).toContain("href=%2F%40fs%2F");
});
