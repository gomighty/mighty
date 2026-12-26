import { type DevRenderFunction, getFixture } from "@tests/fixture";
import { getContentFromMatchingTags, getMatchingTags } from "@tests/utils";
import { defaultTreeAdapter } from "parse5";
import { isRunnableDevEnvironment, type ViteDevServer } from "vite";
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

import { prepareDevHead } from "#/render-request/head";

describe("dev basic fixture", () => {
  const fixture = getFixture("dev/basic");
  let render: DevRenderFunction;
  let server: ViteDevServer;

  beforeAll(async () => {
    ({ render } = await fixture.startDevServer({
      config: {
        vite: {
          plugins: [
            {
              name: "capture-ssr",
              configureServer(vite) {
                server = vite;
              },
            },
          ],
        },
      },
    }));
  });

  afterAll(fixture.clean);

  it("reuses alternating full heads and keeps partial tags private to each response", async () => {
    const page = "stylesWithChild";
    const first = await render({ page });
    expect(first.status).toBe(200);
    const other = await render({ page: "page" });
    expect(other.content).not.toContain("data-vite-dev-id");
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
    expect(await render({ page: "page" })).toEqual(other);
    expect(await render({ page })).toEqual(first);
    expect(createFragment).not.toHaveBeenCalled();
  });

  it("keeps the four most recently used exact tag sequences", () => {
    const env = server.environments.ssr;
    assert(isRunnableDevEnvironment(env));
    const a = "<style>a{}</style>";
    const b = "<style>b{}</style>";
    const prepare = (...tags: string[]) => prepareDevHead(env, tags);
    const first = prepare(a, b);
    const second = prepare(b, a);
    expect(second).not.toBe(first);
    expect(prepare(a)).not.toBe(first);
    expect(prepare(a, a)).not.toBe(first);
    expect(prepare(a, b)).toBe(first);
    prepare(b);
    expect(prepare(a, b)).toBe(first);
    expect(prepare(b, a)).not.toBe(second);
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
