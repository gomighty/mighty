import { describe, expect, it } from "vite-plus/test";

import { indexPages, type PageRoute } from "#/render-request/pages";

function route(component: string, overrides: Partial<PageRoute> = {}): PageRoute {
  return { component, type: "page", origin: "project", params: [], prerender: false, ...overrides };
}

const root = new URL("file:///project/");
const srcDir = new URL("file:///project/src/");

describe("indexPages", () => {
  it("tells a page apart from a directory's index page", () => {
    const pages = indexPages(
      [route("src/pages/posts.astro"), route("src/pages/posts/index.astro")],
      root,
      srcDir,
    );
    expect([...pages.keys()]).toEqual(["posts", "posts/index"]);
  });

  it("keeps dots in file and directory names", () => {
    const pages = indexPages([route("src/pages/v1.0/2024.recap.astro")], root, srcDir);
    expect([...pages.keys()]).toEqual(["v1.0/2024.recap"]);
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
    expect(indexPages([pageRoute], root, srcDir).size).toBe(0);
  });
});
