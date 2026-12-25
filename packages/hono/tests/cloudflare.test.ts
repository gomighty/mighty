import { readdir } from "node:fs/promises";

import { beforeAll, describe, expect, it, vi, onTestFinished } from "vite-plus/test";

import { imageEndpointUrl, startCloudflareFixture, startStaticWorker } from "./fixture";

beforeAll(() => {
  vi.stubEnv("DEV", false);
  vi.stubEnv("BASE_URL", undefined);
  return () => vi.unstubAllEnvs();
});

it("serves an entirely prerendered build without deploying a renderer", async () => {
  const server = await startStaticWorker();
  onTestFinished(() => server.close());
  const response = await server.fetch("/show/index", { redirect: "manual" });
  expect(response.status).toBe(200);
  expect(await response.text()).toContain("Hello World!");
  expect((await server.fetch("/__mighty__/pages/index.html")).status).toBe(404);
});

describe("with a renderer", () => {
  let app: Awaited<ReturnType<typeof startCloudflareFixture>>;

  beforeAll(async () => {
    app = await startCloudflareFixture();
    return app.stop;
  });

  it("renders a document and serves the emitted CSS and scripts", async () => {
    const response = await app.request("/show/hello");
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toMatch(/^<!DOCTYPE html>.*<head>.*<\/head>.*Hello \/ guest \/ first/s);
    const assets = html.match(/\/app\/static\/[^"]+/g) ?? [];
    expect(assets).toHaveLength(2);
    await Promise.all(
      assets.map(async (asset) => {
        const file = await app.request(asset);
        expect(file.status).toBe(200);
        expect(await file.text()).toMatch(asset.endsWith(".css") ? /tomato/ : /dataset.loaded/);
      }),
    );
  });

  it("isolates props and shared context across concurrent partials", async () => {
    await Promise.all(
      ["A", "B", "C"].map(async (user) => {
        const response = await app.request(`/show/hello?partial=1&user=${user}&title=${user}`);
        const html = await response.text();
        expect(html).toMatch(/^<p /);
        expect(html).toContain(`${user} / ${user} / first`);
      }),
    );
  });

  it("serves private HTML at the backend URL and its linked assets directly", async () => {
    const response = await app.request("/show/café", { redirect: "manual" });
    const html = await response.text();
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.has("etag")).toBe(false);
    expect(html).toContain("Café");
    const links = html.match(/\/app\/static\/[^"]+/g) ?? [];
    expect(links).toHaveLength(3);
    await Promise.all(
      links.map(async (link) => {
        const asset = await app.request(link, { redirect: "manual" });
        expect(asset.status).toBe(200);
        expect(asset.headers.has("x-frame-options")).toBe(false);
        const type = link.endsWith(".webp")
          ? "image/webp"
          : link.endsWith(".css")
            ? "text/css"
            : "javascript";
        expect(asset.headers.get("content-type")).toContain(type);
        expect((await asset.arrayBuffer()).byteLength).toBeGreaterThan(0);
      }),
    );
  });

  it.each(["GET", "HEAD"])(
    "blocks %s access to both HTML paths and build metadata",
    async (method) => {
      await Promise.all(
        ["/app/caf%C3%A9.html", "/__mighty__/pages/caf%C3%A9.html", "/build.json"].map(
          async (url) => {
            expect((await app.request(url, { method, redirect: "manual" })).status).toBe(404);
          },
        ),
      );
    },
  );

  it("keeps prerendered pages under the public asset prefix private", async () => {
    const page = await app.request("/show/static%2Fprivate");
    expect(await page.text()).toContain("Private page");
    expect((await app.request("/app/static/private.html", { redirect: "manual" })).status).toBe(
      404,
    );
  });

  it("excludes HTML and build metadata from the renderer upload", async () => {
    const files = await readdir(app.rendererAssets, { recursive: true });
    expect(files.some((file) => file.endsWith(".webp"))).toBe(true);
    expect(files.filter((file) => /\.html$|build\.json$/.test(file))).toEqual([]);
  });

  it("leaves backend routes and errors to Hono", async () => {
    const echo = await app.request("/echo", { method: "POST", body: "hello" });
    expect(await echo.text()).toBe("hello");
    expect((await app.request("/show/missing")).status).toBe(404);
    expect(await (await app.request("/src/backend.js")).text()).toBe("backend");
    expect((await app.request("/__mighty__/@vite/client")).status).toBe(404);
    expect((await app.request("/app/robots.txt")).status).toBe(404);
    const error = await app.request("/show/error");
    expect(error.status).toBe(500);
    expect(await error.text()).toBe("Page failed");
    expect(await (await app.request("/show/error?partial=1")).text()).toBe("Page failed");
  });

  it("recovers when the renderer binding becomes available again", async () => {
    await app.setRendererAvailable(false);
    try {
      expect((await app.request("/show/hello")).status).toBe(503);
      expect((await app.request("/show/café")).status).toBe(200);
      expect((await app.request("/health")).status).toBe(200);
      expect((await app.request("/app/_image")).status).toBe(404);
      expect(await (await app.request("/src/backend.js")).text()).toBe("backend");
    } finally {
      await app.setRendererAvailable(true);
    }
    expect((await app.request("/show/hello")).status).toBe(200);
    expect((await app.request("/app/_image")).status).toBe(403);
  });

  it("serves the optimized image URL through Hono", async () => {
    const src = imageEndpointUrl(await (await app.request("/show/image")).text());
    const response = await app.request(src);
    expect(response.status).toBe(200);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    const head = await app.request(src, { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(head.body).toBeNull();
  });

  it("leaves other paths and methods to Hono and preserves image errors", async () => {
    expect(await (await app.request("/src/_image")).text()).toBe("backend");
    expect((await app.request("/app/_image", { method: "POST" })).status).toBe(404);
    const missing = await app.request("/app/_image?href=/missing.png");
    expect(missing.status).toBe(404);
    expect(await missing.text()).toBe("Not Found");
  });
});
