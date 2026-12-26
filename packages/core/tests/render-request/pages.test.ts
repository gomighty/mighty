import type { RouteData, RouteInfo } from "astro";
import { describe, expect, it } from "vite-plus/test";

import { indexPages } from "#/render-request/pages";

function route(component: string, overrides: Partial<RouteData> = {}): RouteInfo {
  return {
    file: "",
    links: [],
    scripts: [],
    styles: [],
    routeData: {
      route: "/",
      pattern: /^\/$/,
      distURL: [],
      segments: [],
      fallbackRoutes: [],
      isIndex: false,
      component,
      type: "page",
      origin: "project",
      params: [],
      prerender: false,
      ...overrides,
    },
  };
}

const rootDir = new URL("file:///project/");
const srcDir = new URL("file:///project/src/");

describe("indexPages", () => {
  it("tells a page apart from a directory's index page", () => {
    const pages = indexPages({
      routes: [route("src/pages/posts.astro"), route("src/pages/posts/index.astro")],
      rootDir,
      srcDir,
    });
    expect([...pages.keys()]).toEqual(["posts", "posts/index"]);
  });

  it("uses the configured source directory and preserves dots in page names", () => {
    const pages = indexPages({
      routes: [
        route("site/pages/docs/v1.2.astro"),
        route("site/pages/.hidden.astro"),
        route("src/pages/about.astro"),
        route("site/pages-extra/index.astro"),
      ],
      rootDir,
      srcDir: new URL("site/", rootDir),
    });
    expect([...pages.keys()]).toEqual(["docs/v1.2", ".hidden"]);
  });

  it("keeps the last route when different paths normalize to the same page", () => {
    const first = route("src/pages/docs/about.astro");
    const last = route("src/pages/docs//about.astro");
    const pages = indexPages({ routes: [first, last], rootDir, srcDir });
    expect([...pages.keys()]).toEqual(["docs/about"]);
    expect(pages.get("docs/about")).toBe(last);
  });

  it.each([
    ["an endpoint", route("src/pages/feed.astro", { type: "endpoint" })],
    [
      "a route that is not from the project",
      route("src/pages/internal.astro", { origin: "internal" }),
    ],
    ["a non-Astro file", route("src/pages/about.md")],
    ["a file named only .astro", route("src/pages/docs/.astro")],
    ["a file with another extension after .astro", route("src/pages/about.astro.md")],
    ["a file outside the pages directory", route("src/pages/../about.astro")],
    ["a route with params", route("src/pages/[slug].astro", { params: ["slug"] })],
  ])("ignores %s", (_, pageRoute) => {
    expect(indexPages({ routes: [pageRoute], rootDir, srcDir }).size).toBe(0);
  });
});
