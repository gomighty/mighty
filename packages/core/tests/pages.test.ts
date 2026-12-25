import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { getFixture } from "@tests/fixture";
import type { RouteData, RouteInfo, SSRManifest } from "astro";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { indexPages } from "#/pages";
import type { BuildMetadata } from "#/types";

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

describe("page discovery", () => {
  const fixture = getFixture("render-request/basic");
  let manifest: SSRManifest;

  beforeAll(async () => {
    await fixture.build();
    const entry = pathToFileURL(path.join(fixture.outDir, "server/entry.mjs"));
    ({ manifest } = await import(entry.href));
    return fixture.clean;
  });

  it("indexes the same page names and kinds at build time and runtime", async () => {
    const metadata: BuildMetadata = JSON.parse(
      await readFile(path.join(fixture.outDir, "mighty/build.json"), "utf8"),
    );
    const pages = indexPages(manifest);
    expect(new Set(pages.keys())).toEqual(new Set(Object.keys(metadata.pages)));
    for (const [name, page] of pages) {
      expect(page.kind).toBe(metadata.pages[name]?.kind);
    }
  });

  it("tells a page apart from a directory's index page", () => {
    const pages = indexPages({
      ...manifest,
      routes: [route("src/pages/posts.astro"), route("src/pages/posts/index.astro")],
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
    expect(indexPages({ ...manifest, routes: [pageRoute] }).size).toBe(0);
  });
});
