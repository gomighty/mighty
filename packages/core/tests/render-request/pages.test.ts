import { describe, expect, it } from "vite-plus/test";

import { findDottedPageFiles, findPage, getPagesDir, type PageRoute } from "#/render-request/pages";

function route(component: string, overrides: Partial<PageRoute> = {}): PageRoute {
  return { component, type: "page", origin: "project", params: [], prerender: false, ...overrides };
}

describe("findPage", () => {
  const pagesDir = "src/pages";

  it.each([
    ["index", "src/pages/index.astro"],
    ["posts", "src/pages/posts.astro"],
    ["posts.index", "src/pages/posts/index.astro"],
    ["posts.drafts.edit", "src/pages/posts/drafts/edit.astro"],
  ])("matches %s to %s", (pageName, component) => {
    const routes = [
      route("src/pages/index.astro"),
      route("src/pages/posts.astro"),
      route("src/pages/posts/index.astro"),
      route("src/pages/posts/drafts/edit.astro"),
    ];
    expect(findPage(routes, pagesDir, pageName)?.component).toBe(component);
  });

  it("does not match a directory name to its index page", () => {
    expect(findPage([route("src/pages/posts/index.astro")], pagesDir, "posts")).toBeUndefined();
  });

  it.each([
    ["an endpoint", route("src/pages/feed.astro", { type: "endpoint" }), "feed"],
    ["an internal route", route("src/pages/internal.astro", { origin: "internal" }), "internal"],
    ["an external route", route("src/pages/external.astro", { origin: "external" }), "external"],
    ["a Markdown page", route("src/pages/about.md"), "about"],
    ["a dynamic route", route("src/pages/[slug].astro", { params: ["slug"] }), "[slug]"],
    ["a rest route", route("src/pages/[...path].astro", { params: ["...path"] }), "[...path]"],
    ["a file with a dot in its name", route("src/pages/a.b.astro"), "a.b"],
    ["a route outside the pages directory", route("src/other/page.astro"), "page"],
  ])("ignores %s", (_, pageRoute, pageName) => {
    expect(findPage([pageRoute], pagesDir, pageName)).toBeUndefined();
  });

  it("uses the given pages directory", () => {
    const routes = [route("app/pages/index.astro")];
    expect(findPage(routes, "app/pages", "index")).toBe(routes[0]);
    expect(findPage(routes, "src/pages", "index")).toBeUndefined();
  });
});

describe("findDottedPageFiles", () => {
  it("lists project .astro pages whose own file name contains a dot", () => {
    const routes = [
      route("src/pages/a.b.astro"),
      route("src/pages/dir.with.dots/page.astro"),
      route("src/pages/c.d.md"),
      route("src/pages/index.astro"),
    ];
    expect(findDottedPageFiles(routes, "src/pages")).toEqual(["src/pages/a.b.astro"]);
  });
});

describe("getPagesDir", () => {
  it("returns the pages directory relative to the root", () => {
    expect(getPagesDir(new URL("file:///project/"), new URL("file:///project/app/"))).toBe(
      "app/pages",
    );
  });
});
