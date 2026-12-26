import { type DevRenderFunction, getFixture } from "@tests/fixture";
import { getContentFromMatchingTags, getMatchingTags } from "@tests/utils";
import { afterEach, assert, beforeEach, describe, expect, it } from "vite-plus/test";

describe("dev basic fixture", () => {
  let render: DevRenderFunction;
  let handleAssetRequest: (request: Request) => Promise<Response | undefined>;
  let stop: () => Promise<void>;

  let fixture: ReturnType<typeof getFixture>;

  beforeEach(async () => {
    fixture = getFixture("dev/basic");
    ({ render, handleAssetRequest, stop } = await fixture.startDevServer());
  });

  afterEach(async () => {
    await stop();
  });

  it("can render a page", async () => {
    const response = await render({
      page: "page",
      props: {
        title: "Hello World",
      },
      partial: false,
    });
    expect(response.status).toBe(200);

    expect(response.content).toBe(
      '<!DOCTYPE html><html lang="en"><head><script type="module" src="/__mighty__/@vite/client"></script></head><body><p>Hello World</p></body></html>',
    );
  });

  it("can render a page with styles", async () => {
    const response = await render({
      page: "styles",
      partial: false,
    });
    expect(response.status).toBe(200);
    expect(response.content).toContain(
      '<script type="module" src="/__mighty__/@vite/client"></script>',
    );

    const styleContent = getContentFromMatchingTags({
      html: response.content,
      tag: "style",
      fragment: false,
    });
    expect(styleContent.length).toBe(1);
    expect(styleContent[0]).toMatch(/p\[data-astro-cid-.+\] \{\s*color: red;\s*\}/);
  });

  it("can render a page with styles from a child component", async () => {
    const response = await render({
      page: "stylesWithChild",
      partial: false,
    });
    expect(response.status).toBe(200);

    const scripts = getMatchingTags({ html: response.content, tag: "script", fragment: false });
    expect(scripts.map((script) => script.properties.src)).toEqual([
      "/__mighty__/@vite/client",
      expect.stringContaining("/__mighty__/src/components/StyleChild.astro?"),
      expect.stringContaining("/__mighty__/src/pages/stylesWithChild.astro?"),
    ]);

    const styleContent = getContentFromMatchingTags({
      html: response.content,
      tag: "style",
      fragment: false,
    });
    const colors = styleContent.map(
      (style) => style.match(/p\[data-astro-cid-.+\] \{\s*color: ([^;]+);\s*\}/)?.[1],
    );
    expect(colors).toHaveLength(2);
    expect(colors).toContain("#00f");
    expect(colors).toContain("red");
  });

  it("serves imported images at Astro's native URL in partials", async () => {
    const response = await render({
      page: "imgTag",
      partial: true,
    });
    expect(response.status).toBe(200);

    const [image] = getMatchingTags({ html: response.content, tag: "img", fragment: true });
    const imageSrc = image?.properties.src;
    assert(typeof imageSrc === "string");
    expect(imageSrc).toMatch(/^\/@fs\/.+sample\.png/);
    const asset = await handleAssetRequest(new Request(new URL(imageSrc, "http://localhost")));
    expect(asset?.status).toBe(200);
    expect(asset?.headers.get("content-type")).toBe("image/png");
  });
});
