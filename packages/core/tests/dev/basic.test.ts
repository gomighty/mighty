import { type DevRenderFunction, getFixture } from "@tests/fixture";
import { getContentFromMatchingTags, getMatchingTags } from "@tests/utils";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

describe("dev basic fixture", () => {
  const fixture = getFixture("dev/basic");
  let render: DevRenderFunction;

  beforeAll(async () => {
    ({ render } = await fixture.startDevServer());
  });

  afterAll(fixture.clean);

  it("can render a page", async () => {
    const response = await render({
      page: "page",
      props: {
        title: "Hello World",
      },
      partial: false,
    });
    expect(response.status).toBe(200);

    expect(response.content).toContain('src="/__mighty__/@vite/client"');
    expect(response.content).toContain("<body><p>Hello World</p></body>");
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
    expect(styleContent).toHaveLength(2);
    expect(styleContent).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/color:\s*(?:blue|#00f)/),
        expect.stringMatching(/color:\s*red/),
      ]),
    );
  });
});
