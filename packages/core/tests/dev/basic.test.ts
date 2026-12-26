import { type DevRenderFunction, getFixture } from "@tests/fixture";
import { getContentFromMatchingTags, getMatchingTags } from "@tests/utils";
import { defaultTreeAdapter } from "parse5";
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

describe("dev basic fixture", () => {
  const fixture = getFixture("dev/basic");
  let render: DevRenderFunction;

  beforeAll(async () => {
    ({ render } = await fixture.startDevServer());
  });

  afterAll(fixture.clean);

  it("reuses only the latest full head and keeps partial tags private to each response", async () => {
    const page = "stylesWithChild";
    const first = await render({ page });
    expect(first.status).toBe(200);
    const createFragment = vi.spyOn(defaultTreeAdapter, "createDocumentFragment");
    onTestFinished(() => createFragment.mockRestore());

    const partial = await render({ page, partial: true });
    assert(partial.status === 200);
    expect(Reflect.set(partial.head, 0, "<script>unexpected()</script>")).toBe(true);
    const next = await render({ page, partial: true });
    assert(next.status === 200);
    expect(next.head[0]).not.toBe(partial.head[0]);
    await render({ page: "page", partial: true });
    expect(await render({ page })).toEqual(first);
    expect(createFragment).not.toHaveBeenCalled();

    const other = await render({ page: "page" });
    expect(other.content).not.toContain("data-vite-dev-id");
    expect(await render({ page })).toEqual(first);
    expect(createFragment).toHaveBeenCalledTimes(2);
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
