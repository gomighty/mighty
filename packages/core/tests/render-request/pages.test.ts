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

  it.each([
    ["an endpoint", route("src/pages/feed.astro", { type: "endpoint" })],
    [
      "a route that is not from the project",
      route("src/pages/internal.astro", { origin: "internal" }),
    ],
    ["a non-Astro file", route("src/pages/about.md")],
    ["a route with params", route("src/pages/[slug].astro", { params: ["slug"] })],
  ])("ignores %s", (_, pageRoute) => {
    expect(indexPages({ routes: [pageRoute], rootDir, srcDir }).size).toBe(0);
  });
});
