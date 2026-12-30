import { getFixture } from "@tests/fixture";
import { parse } from "node-html-parser";
import { afterAll, assert, beforeAll, describe, expect, it, onTestFinished } from "vite-plus/test";

const assetOrigin = "http://localhost:4321";
const inlineScript = "window.ready && window.ready();";

describe("development assets", () => {
  const fixture = getFixture("dev/basic");
  let server: Awaited<ReturnType<typeof fixture.startDevServer>>;

  beforeAll(async () => {
    server = await fixture.startDevServer({
      assetOrigin: assetOrigin + "/",
      config: {
        integrations: [
          {
            name: "fixture-scripts",
            hooks: {
              "astro:config:setup": ({ injectScript }) => {
                injectScript("head-inline", inlineScript);
                injectScript("page", "console.log('integration');");
              },
            },
          },
        ],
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
    "/__mighty__foo",
    "/other/__mighty__/page",
    "/__open-in-editor/other",
    "/@fs",
    "/@fsx/image.png",
    "/@vite/client",
    "/@id/module",
    "/node_modules/example/index.js",
    "/src/assets/sample.png",
  ])("leaves %s to the backend", async (path) => {
    expect(await get(path)).toBeUndefined();
  });

  it.each(["HEAD", "POST"])("leaves %s requests under /@fs/ to the backend", async (method) => {
    const request = new Request("http://localhost/@fs/image.png", { method });
    expect(await server.handleAssetRequest(request)).toBeUndefined();
  });

  it("does not serve the backend's public files under the asset mount", async () => {
    expect((await get("/__mighty__/robots.txt"))?.ok).toBe(false);
  });

  it("preserves Vite transform failures", async () => {
    expect((await get("/__mighty__/broken.js"))?.status).toBe(500);
  });

  it("forwards editor requests to Vite", async () => {
    expect(await get("/__open-in-editor")).toBeDefined();
  });

  it("mounts injected page scripts at the development origin", async () => {
    const { content } = await server.render({ page: "page" });
    expect(content).toContain(inlineScript);
    const script = "/__mighty__/@id/astro:scripts/page.js";
    expect(content).toContain(`src="${assetOrigin}${script}"`);
    expect((await get(script))?.status).toBe(200);

    const { head } = await server.render({ page: "page", partial: true });
    expect(head.scripts).toContainEqual({ props: {}, children: inlineScript });
    expect(head.scripts.map(({ props }) => props.src)).toContain(assetOrigin + script);
  });

  it("includes styles and hot update scripts from child components", async () => {
    const { head } = await server.render({ page: "stylesWithChild", partial: true });
    expect(head.scripts.map(({ props }) => props.src)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("/__mighty__/src/components/StyleChild.astro?"),
        expect.stringContaining("/__mighty__/src/pages/stylesWithChild.astro?"),
      ]),
    );
    expect(head.styles.map(({ children }) => children)).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/color:\s*(?:blue|#00f)/),
        expect.stringMatching(/color:\s*red/),
      ]),
    );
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
