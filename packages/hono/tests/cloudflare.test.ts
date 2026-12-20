import cloudflare from "@astrojs/cloudflare";
import { beforeAll, expect, it, vi } from "vite-plus/test";

import { startCloudflareFixture } from "./fixture";
import { checkVariants, checkRemote, expectImage, imageSrc } from "./images";

let app: Awaited<ReturnType<typeof startCloudflareFixture>>;

beforeAll(async () => {
  vi.stubEnv("DEV", false);
  try {
    app = await startCloudflareFixture();
  } finally {
    vi.unstubAllEnvs();
  }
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
      expect(file.headers.get("x-content-type-options")).toBe("nosniff");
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

it("redirects to the encoded HTML path under the app base", async () => {
  const response = await app.request("/show/café", { redirect: "manual" });
  expect(response.status).toBe(302);
  expect(response.headers.get("location")).toBe("/app/caf%C3%A9.html");
  const html = await (await app.request("/app/caf%C3%A9.html")).text();
  expect(html).toContain("Café");
  const src = imageSrc(html);
  expect(src).toMatch(/^\/app\/static\/.+\.webp$/);
  await expectImage(await app.request(src), "webp", 40);
});

it("leaves backend routes and errors to Hono", async () => {
  expect((await app.request("/show/missing")).status).toBe(404);
  expect(await (await app.request("/src/backend.js")).text()).toBe("backend");
  expect((await app.request("/__mighty__/@vite/client")).status).toBe(404);
  expect((await app.request("/app/robots.txt")).status).toBe(404);
  const error = await app.request("/show/error");
  expect(error.status).toBe(500);
  expect(await error.text()).toContain("failPage");
  expect(await (await app.request("/show/error?partial=1")).text()).toContain("Page failed");
});

it("recovers when the renderer binding becomes available again", async () => {
  await app.setRendererAvailable(false);
  try {
    expect((await app.request("/show/hello")).status).toBe(503);
    expect((await app.request("/health")).status).toBe(200);
    expect(await (await app.request("/_image")).text()).toBe("backend");
    expect(await (await app.request("/src/backend.js")).text()).toBe("backend");
  } finally {
    await app.setRendererAvailable(true);
  }
  expect((await app.request("/show/hello")).status).toBe(200);
  expect((await app.request("/_image")).status).toBe(403);
});

it("serves only the emitted image endpoint and preserves its errors", async () => {
  await checkVariants(app.request, "/show/optimized", "/_image");
  await Promise.all(
    ["/app/_image", "/_image/", "/custom", "/optimized", "/app/static/missing.webp"].map(
      async (path) => {
        expect(await (await app.request(path)).text()).toBe("backend");
      },
    ),
  );
  expect(await (await app.request("/_image", { method: "POST" })).text()).toBe("backend");
  const missing = await app.request("/_image?href=/missing.png");
  expect(missing.status).toBe(404);
  expect(await missing.text()).toBe("Not Found");
});

it("applies the Cloudflare image service's remote permissions", async () => {
  expect.hasAssertions();
  await checkRemote(app.request, "/show/remote");
});

it("uses the configured service and propagates endpoint errors through RPC", async ({
  onTestFinished,
}) => {
  vi.stubEnv("DEV", false);
  vi.stubEnv("BASE_URL", undefined);
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  const custom = await startCloudflareFixture({
    adapter: cloudflare({ remoteBindings: false, imageService: "custom" }),
    image: {
      endpoint: { entrypoint: "./src/endpoint.ts", route: "/elsewhere" },
      service: {
        build: { entrypoint: "astro/assets/services/sharp" },
        runtime: { entrypoint: "@astrojs/cloudflare/image-service" },
      },
    },
  });
  onTestFinished(custom.stop);
  const src = imageSrc(await (await custom.request("/show/optimized")).text());
  expect(src).toContain("/cdn-cgi/image/");
  expect(await (await custom.request(src)).text()).toBe("backend");
  const response = await custom.request("/app/_image?key=a%26b", {
    headers: { "x-test": "hello" },
  });
  expect(response.status).toBe(503);
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  expect(await response.text()).toBe("hello a&b");
  const error = await custom.request("/app/_image?fail");
  expect(error.status).toBe(500);
  expect(await error.text()).toContain("image failed");
});
