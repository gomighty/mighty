import { setImmediate } from "node:timers/promises";

import { Hono } from "hono";
import { afterAll, beforeAll, describe, expect, it, onTestFinished, vi } from "vite-plus/test";

import { mighty, MightyPageNotFoundError } from "@/index";
import type { MightyMiddlewareHandler } from "@/types";

import { getFixture } from "./fixture";

describe.each(["development", "production"] as const)("%s middleware", (mode) => {
  const fixture = getFixture("server");
  let middleware: MightyMiddlewareHandler;

  beforeAll(async () => {
    if (mode === "production") await fixture.build("server");
    vi.stubEnv("NODE_ENV", mode === "development" ? "development" : "test");
    middleware = await fixture.start();
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    await fixture.clean();
  });

  it("sends missing pages from both render APIs to onError", async () => {
    const app = new Hono()
      .use(middleware)
      .get("/html", (c) => c.render({ page: "missing" }))
      .get("/raw", async (c) => c.json(await c.var.renderRaw({ page: "missing" })))
      .onError((error, c) => {
        if (error instanceof MightyPageNotFoundError) return c.text(error.page, 422);
        throw error;
      });
    const [html, raw] = await Promise.all([app.request("/html"), app.request("/raw")]);
    expect([html.status, raw.status]).toEqual([422, 422]);
    expect(await Promise.all([html.text(), raw.text()])).toEqual(["missing", "missing"]);
  });

  it("passes dates and class instances to the page without serializing them", async () => {
    class Author {
      displayName() {
        return "Ada";
      }
    }
    const app = new Hono().use(middleware).get("/", (c) => {
      c.var.share({ author: new Author() });
      const props = { published: new Date("2026-01-01") };
      return c.render({ page: "post", props, partial: true });
    });
    expect(await (await app.request("/")).text()).toBe("<p>Ada, 2026-01-01T00:00:00.000Z</p>");
  });

  it("returns fragments with independent shared context for concurrent partial requests", async () => {
    const app = new Hono().use(middleware).get("/:id", async (c) => {
      const reqId = c.req.param("id");
      c.var.share({ reqId: "before" });
      if (reqId === "a") c.var.share({ user: "alice" });
      c.var.share({ reqId });
      const result = await c.var.renderRaw({ page: "context", partial: true });
      return c.html(result.content);
    });
    const [a, b] = await Promise.all([app.request("/a"), app.request("/b")]);
    expect(await a.text()).toBe(
      "<p>Context: {&quot;reqId&quot;:&quot;a&quot;,&quot;user&quot;:&quot;alice&quot;}</p>",
    );
    expect(await b.text()).toBe("<p>Context: {&quot;reqId&quot;:&quot;b&quot;}</p>");
  });
});

describe("development middleware on a static site", () => {
  const fixture = getFixture("basic");
  let middleware: MightyMiddlewareHandler;

  beforeAll(async () => {
    vi.stubEnv("NODE_ENV", "development");
    middleware = await fixture.start("development");
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    await fixture.clean();
  });

  it("returns the 500 overlay for invalid slots", async () => {
    const app = new Hono().use(middleware).get("/", (c) => c.render({ page: "index", slots: {} }));
    const response = await app.request("/");
    expect(response.status).toBe(500);
    expect(await response.text()).toContain("cannot pass it slots");
  });

  it("leaves backend routes alone", async () => {
    const app = new Hono().use(middleware).get("*", (c) => c.text("backend"));
    expect((await app.request("/__mighty__/robots.txt")).ok).toBe(false);
    expect(await (await app.request("/@fs-other/image.png")).text()).toBe("backend");
    expect(await (await app.request("/other/__mighty__/page")).text()).toBe("backend");
  });

  it("forwards asset headers and passes POST through to Hono", async () => {
    const path = "/__mighty__/@vite/client";
    const app = new Hono().use(middleware).post(path, async (c) => c.text(await c.req.text()));

    const client = await app.request(path, { headers: { origin: "http://localhost:8000" } });
    expect(client.status).toBe(200);
    expect(client.headers.get("access-control-allow-origin")).toBe("http://localhost:8000");
    expect(await client.text()).not.toBe("");

    const post = await app.request(path, { method: "POST", body: "backend" });
    expect(await post.text()).toBe("backend");
  });
});

it.each([
  ["development", "production"],
  ["test", undefined],
] as const)("uses the build under NODE_ENV=%s with mode %s", async (env, mode) => {
  const fixture = getFixture("basic");
  onTestFinished(async () => {
    vi.unstubAllEnvs();
    await fixture.clean();
  });
  await fixture.build("static");
  vi.stubEnv("NODE_ENV", env);
  const app = new Hono()
    .use(await fixture.start(mode))
    .get("/about-us", (c) => c.render({ page: "index" }))
    .get("*", (c) => c.text("backend"));
  const response = await app.request("/about-us");
  expect(response.status).toBe(200);
  expect(response.headers.has("Location")).toBe(false);
  expect(await response.text()).toContain("<p>Hello World!</p>");
  expect(await (await app.request("/@fs/image.png")).text()).toBe("backend");
  expect(await (await app.request("/__mighty__/@vite/client")).text()).toBe("backend");
});

it("surfaces startup failures through Hono even if the first request arrives later", async () => {
  const fixture = getFixture("basic");
  const app = new Hono().use(
    mighty({ mode: "production", config: { root: fixture.fixtureRoot, outDir: "missing" } }),
  );
  app.onError((error, c) => c.text(error.message, 500));
  await setImmediate();
  const response = await app.request("/");
  expect(response.status).toBe(500);
  expect(await response.text()).toContain("Did you build your project?");
});
