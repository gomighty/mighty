import { getFixture } from "@tests/fixture";
import { parse } from "node-html-parser";
import { afterAll, assert, beforeAll, describe, expect, it, onTestFinished } from "vite-plus/test";

describe("development image and hydration URLs", () => {
  const assetOrigin = "http://localhost:4321";
  const fixture = getFixture("dev/react-renderer");
  let server: Awaited<ReturnType<typeof fixture.startDevServer>>;

  beforeAll(async () => {
    server = await fixture.startDevServer({ assetOrigin });
  });

  afterAll(fixture.clean);

  it("resolves page scripts and React hydration from the asset origin", async () => {
    const { content } = await server.render({ page: "assets", partial: true });
    const doc = parse(content);
    const script = doc.querySelector('script[src*="type=script"]')?.getAttribute("src");
    expect(script).toMatch(/^http:\/\/localhost:4321\/__mighty__\/src\/pages\/assets\.astro\?/);

    const island = doc.querySelector("astro-island");
    const componentUrl = island?.getAttribute("component-url");
    assert(componentUrl);
    expect(componentUrl).toMatch(/^http:\/\/localhost:4321\/__mighty__\//);
    expect(island?.getAttribute("renderer-url")).toMatch(/^http:\/\/localhost:4321\/__mighty__\//);
    expect((await server.handleAssetRequest(new Request(componentUrl)))?.status).toBe(200);
  });

  it("serves local images and responsive candidates with the configured origin", async () => {
    const { render, handleAssetRequest } = server;
    const { content } = await render({ page: "images", partial: true });
    const doc = parse(content);
    const src = doc.querySelector('img[alt="png"]')?.getAttribute("src");
    assert(src);
    expect(src.startsWith(assetOrigin + "/@fs/")).toBe(true);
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
        expect(url.startsWith(assetOrigin + "/_image?")).toBe(true);
        const request = new URL(url);
        expect(request.searchParams.get("href")).toBe(src.slice(assetOrigin.length));
        expect((await handleAssetRequest(new Request(request)))?.status).toBe(200);
      }),
    );
  });
});

it("preserves the configured build service and its CDN URLs in development", async () => {
  const fixture = getFixture("dev/react-renderer");
  onTestFinished(fixture.clean);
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
});
