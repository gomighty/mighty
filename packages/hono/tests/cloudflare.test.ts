import { beforeAll, expect, it, vi } from "vite-plus/test";

import { startCloudflareFixture } from "./fixture";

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
  expect(await (await app.request("/app/caf%C3%A9.html")).text()).toContain("Café");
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
    expect(await (await app.request("/src/backend.js")).text()).toBe("backend");
  } finally {
    await app.setRendererAvailable(true);
  }
  expect((await app.request("/show/hello")).status).toBe(200);
});
