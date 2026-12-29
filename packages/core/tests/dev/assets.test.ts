import { getFixture } from "@tests/fixture";
import { parse } from "node-html-parser";
import { afterAll, assert, beforeAll, describe, expect, it } from "vite-plus/test";

describe("development assets", () => {
  const fixture = getFixture("dev/basic");
  let server: Awaited<ReturnType<typeof fixture.startDevServer>>;

  beforeAll(async () => {
    server = await fixture.startDevServer({
      assetOrigin: "http://localhost:4321/",
      config: {
        integrations: [
          {
            name: "fixture-scripts",
            hooks: {
              "astro:config:setup": ({ injectScript }) => {
                injectScript("head-inline", "window.injected = true;");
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

  it("preserves Vite transform failures", async () => {
    expect((await get("/__mighty__/broken.js"))?.status).toBe(500);
  });

  it("forwards editor requests to Vite", async () => {
    expect(await get("/__open-in-editor")).toBeDefined();
  });

  it("mounts injected page scripts at the development origin", async () => {
    const { content } = await server.render({ page: "page" });
    expect(content).toContain("window.injected = true");
    const script = "/__mighty__/@id/astro:scripts/page.js";
    expect(content).toContain(`src="http://localhost:4321${script}"`);
    expect((await get(script))?.status).toBe(200);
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
});
