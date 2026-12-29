import { getFixture } from "@tests/fixture";
import { parse } from "node-html-parser";
import { afterAll, assert, beforeAll, describe, expect, it, onTestFinished } from "vite-plus/test";

describe("development asset routing", () => {
  const fixture = getFixture("dev/basic");
  let server: Awaited<ReturnType<typeof fixture.startDevServer>>;

  beforeAll(async () => {
    server = await fixture.startDevServer({
      assetOrigin: "",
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
    "/__mighty__foo",
    "/__open-in-editor/other",
    "/@fs",
    "/other/@fs/image.png",
    "/@vite/client",
  ])("leaves %s to the backend", async (path) => {
    expect(await get(path)).toBeUndefined();
  });

  it.each(["HEAD", "POST"])("leaves %s requests under /@fs/ to the backend", async (method) => {
    const request = new Request("http://localhost/@fs/image.png", { method });
    expect(await server.handleAssetRequest(request)).toBeUndefined();
  });

  it("leaves image URLs local for an empty asset origin", async () => {
    const { content } = await server.render({ page: "imgTag" });
    expect(content).toContain('src="/@fs/');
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

it("serves Vite files, authored scripts and CSS from the development origin", async () => {
  const fixture = getFixture("dev/basic");
  onTestFinished(fixture.clean);
  const origin = "http://localhost:4321";
  const { render, handleAssetRequest } = await fixture.startDevServer({
    assetOrigin: origin + "/",
  });
  const { content } = await render({ page: "imgTag" });
  const doc = parse(content);
  expect(content).toContain('src="/logo.png"');
  expect(content).toContain('src="http://localhost:4321/__mighty__/src/assets/sample.png"');
  expect(doc.querySelector("style")?.text).toContain(origin + "/__mighty__/src/assets/sample.png");
  const script = doc.querySelector("body script[src]")?.getAttribute("src");
  assert(script);
  expect(new URL(script).origin).toBe(origin);
  expect(await (await handleAssetRequest(new Request(script)))?.text()).toContain("Page loaded");
  const raw = doc.querySelector("img")?.getAttribute("src");
  assert(raw);
  expect(new URL(raw).origin).toBe(origin);
  const image = await handleAssetRequest(
    new Request(raw, { headers: { origin: "http://localhost:8000" } }),
  );
  expect(image?.headers.get("content-type")).toBe("image/png");
  expect(image?.headers.get("access-control-allow-origin")).toBe("http://localhost:8000");
});

it("uses local optimizer input for images and responsive candidates", async () => {
  const fixture = getFixture("dev/react-renderer");
  onTestFinished(fixture.clean);
  const assetOrigin = "http://localhost:4321";
  const { render, handleAssetRequest } = await fixture.startDevServer({ assetOrigin });
  const { content, head } = await render({ page: "images", partial: true });
  const doc = parse(content);
  const photo = doc.querySelector('img[alt="png"]');
  expect(photo?.attributes).toMatchObject({ width: "96", height: "96" });
  const src = photo?.getAttribute("src");
  assert(src);
  expect(new URL(src).origin).toBe(assetOrigin);
  const urls = ["Image", "Picture", "getImage"].map((alt) =>
    doc.querySelector(`img[alt="${alt}"]`)?.getAttribute("src"),
  );
  for (const selector of ['img[alt="Image"]', "picture source"]) {
    const set = doc.querySelector(selector)?.getAttribute("srcset");
    assert(set);
    urls.push(...set.split(",").map((item) => item.trim().split(" ")[0]));
  }
  await Promise.all(
    Array.from(new Set(urls), async (url) => {
      assert(url);
      const request = new URL(url);
      expect(request.origin).toBe(assetOrigin);
      expect(request.searchParams.get("href")).toBe(src.slice(assetOrigin.length));
      expect((await handleAssetRequest(new Request(request)))?.status).toBe(200);
    }),
  );
  expect(head.scripts.map(({ props }) => props.src)).toContain(
    assetOrigin + "/__mighty__/@vite/client",
  );
  const island = doc.querySelector("astro-island");
  expect(island?.querySelector("button")?.text).toBe("0");
  expect(island?.getAttribute("renderer-url")).toContain(assetOrigin + "/__mighty__/");
  const component = island?.getAttribute("component-url");
  assert(component);
  expect(new URL(component).origin).toBe(assetOrigin);
  expect((await handleAssetRequest(new Request(component)))?.status).toBe(200);
});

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
