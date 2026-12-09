import { describe, expect, it } from "vite-plus/test";

import { indexPages, type PageRoute } from "#/render-request/index";

function route(component: string, overrides: Partial<PageRoute> = {}): PageRoute {
  return { component, type: "page", origin: "project", params: [], prerender: false, ...overrides };
}

const root = new URL("file:///project/");
const srcDir = new URL("file:///project/src/");

describe("indexPages", () => {
  it.each([
    ["index", "src/pages/index.astro"],
    ["posts", "src/pages/posts.astro"],
    ["posts.index", "src/pages/posts/index.astro"],
    ["posts.drafts.edit", "src/pages/posts/drafts/edit.astro"],
  ])("finds %s at %s", (pageName, component) => {
    const pages = indexPages(
      [
        route("src/pages/index.astro"),
        route("src/pages/posts.astro"),
        route("src/pages/posts/index.astro"),
        route("src/pages/posts/drafts/edit.astro"),
      ],
      root,
      srcDir,
    );
    expect(pages.byName.get(pageName)?.component).toBe(component);
  });

  it("does not match a directory name to its index page", () => {
    const pages = indexPages([route("src/pages/posts/index.astro")], root, srcDir);
    expect(pages.byName.get("posts")).toBeUndefined();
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
    expect(indexPages([pageRoute], root, srcDir).byName.get(pageName)).toBeUndefined();
  });

  it("uses the pages directory inside srcDir", () => {
    const routes = [route("app/pages/index.astro")];
    expect(indexPages(routes, root, new URL("file:///project/app/")).byName.get("index")).toBe(
      routes[0],
    );
    expect(indexPages(routes, root, srcDir).byName.get("index")).toBeUndefined();
  });

  it("lists project .astro pages whose own file name contains a dot", () => {
    const pages = indexPages(
      [
        route("src/pages/a.b.astro"),
        route("src/pages/dir.with.dots/page.astro"),
        route("src/pages/c.d.md"),
        route("src/pages/index.astro"),
      ],
      root,
      srcDir,
    );
    expect(pages.dottedFiles).toEqual(["src/pages/a.b.astro"]);
  });
});
