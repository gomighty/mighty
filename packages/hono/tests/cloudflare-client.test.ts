import type { MightyRenderRequest, MightyRenderResult } from "@gomighty/core";
import { Hono } from "hono";
import { expect, it, vi } from "vite-plus/test";

import { mighty } from "@/cloudflare";

const renderer = vi.hoisted(() => ({
  render: vi.fn<(request: MightyRenderRequest) => Promise<MightyRenderResult>>(),
  resolveAssetRequest: vi.fn<(request: Request) => Promise<Response | undefined>>(),
}));
const fetchHtml = vi.hoisted(() => vi.fn<typeof fetch>());

vi.mock("cloudflare:workers", () => ({
  env: { GOMIGHTY_RENDERER: renderer, ASSETS: { fetch: fetchHtml } },
}));
vi.mock("mighty-build", () => ({
  default: {
    imageEndpoint: "/app/_image",
    pages: { about: { kind: "prerendered", file: "__mighty__/pages/about.html" } },
  },
}));

it("handles prerendered pages and unknown names without even probing the renderer", async () => {
  const app = new Hono().use(mighty());
  app.get("/about-us", (c) => c.render({ component: "about" }));
  app.get("/src/_image", (c) => c.render({ component: "missing" }));
  app.onError((error, c) => c.text(error.message, 500));

  fetchHtml.mockResolvedValueOnce(
    new Response("About", { headers: { "Content-Type": "text/html" } }),
  );
  const result = await app.request("/about-us?token=private", {
    headers: { cookie: "session=private" },
  });
  expect(await result.text()).toBe("About");
  expect(fetchHtml).toHaveBeenCalledWith("https://assets.invalid/__mighty__/pages/about.html", {
    redirect: "manual",
  });
  fetchHtml.mockResolvedValueOnce(new Response("Missing", { status: 404 }));
  expect((await app.request("/about-us")).status).toBe(500);
  expect((await app.request("/src/_image")).status).toBe(404);
  expect(renderer.render).not.toHaveBeenCalled();
  expect(renderer.resolveAssetRequest).not.toHaveBeenCalled();
  await app.request("/app/_image?href=sample.png");
  expect(renderer.resolveAssetRequest).toHaveBeenCalledOnce();
});
