import { setImmediate } from "node:timers/promises";

import { Hono } from "hono";
import { testClient } from "hono/testing";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vite-plus/test";

import { mighty, MightyPageNotFoundError } from "@/index";
import type { MightyMiddlewareHandler } from "@/types";

import { getFixture, imageEndpointUrl } from "./fixture";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe.each(["development", "production"] as const)("%s middleware", (mode) => {
  const fixture = getFixture("server");
  let middleware: MightyMiddlewareHandler;

  beforeAll(async () => {
    if (mode === "production") {
      // Vitest’s BASE_URL overrides Astro’s configured base in the built image service.
      vi.stubEnv("BASE_URL", undefined);
      await fixture.build("server");
    }
    middleware = await fixture.start(mode);
  });

  afterAll(fixture.clean);

  it("renders pages and leaves unmatched routes to Hono", async () => {
    const app = new Hono()
      .use(middleware)
      .get("/:page", (c) => c.render({ page: c.req.param("page") }));
    const response = await app.request("/context");
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("<p>Context: {}</p>");
    expect((await app.request("/unmatched/path")).status).toBe(404);
  });

  it.each(["/html", "/raw"])("sends unknown pages from %s to onError", async (path) => {
    const app = new Hono()
      .use(middleware)
      .get("/html", (c) => c.render({ page: "missing" }))
      .get("/raw", async (c) => c.json(await c.var.renderRaw({ page: "missing" })))
      .onError((error, c) => {
        if (error instanceof MightyPageNotFoundError) return c.text(error.page, 422);
        throw error;
      });
    const response = await app.request(path);
    expect(response.status).toBe(422);
    expect(await response.text()).toBe("missing");
  });

  it("renders trusted slots, escapes props and separates partial assets", async () => {
    const request = {
      page: "card",
      props: { title: "<May>" },
      slots: { header: "<strong>Revenue</strong>", default: "<p><em>42</em></p>" },
    };
    const app = new Hono()
      .use(middleware)
      .get("/raw", async (c) => {
        const full = await c.var.renderRaw(request);
        const partial = await c.var.renderRaw({ ...request, partial: true });
        return c.json({ full, content: partial.content, head: partial.head });
      })
      .get("/html", (c) => c.render(request));
    const { full, content, head } = await (await testClient(app).raw.$get()).json();
    expect(content).not.toMatch(/<!DOCTYPE|<style/);
    expect(head.styles).toContainEqual({
      props: expect.any(Object),
      children: expect.stringContaining("color:"),
    });
    expect(head.scripts[0]).toEqual(
      mode === "development"
        ? { props: { type: "module", src: "/__mighty__/@vite/client" }, children: "" }
        : undefined,
    );
    expect(full).not.toHaveProperty("head");
    expect(full.content).toContain("<style");
    expect(full.content).toContain("<script");
    for (const html of [full.content, content]) {
      expect(html).toContain("&lt;May&gt;");
      expect(html).toContain("<strong>Revenue</strong>");
      expect(html).toContain("<p><em>42</em></p>");
    }
    expect(await (await app.request("/html")).text()).toBe(full.content);
  });

  it("distinguishes omitted slots from explicit empty HTML", async () => {
    const app = new Hono()
      .use(middleware)
      .get("/fallback", (c) => c.render({ page: "card", partial: true }))
      .get("/empty", (c) => c.render({ page: "card", slots: { header: "", default: "" } }));
    const fallback = await (await app.request("/fallback")).text();
    expect(fallback).toContain("Untitled");
    expect(fallback).toContain("Empty");
    const response = await app.request("/empty");
    expect(response.status).toBe(200);
    expect(await response.text()).not.toMatch(/Untitled|Empty/);
  });

  it("serves the optimized image URL from a partial", async () => {
    const app = new Hono()
      .use(middleware)
      .get("/", (c) => c.render({ page: "image", partial: true }));
    app.post("/app/_image", (c) => c.text("backend"));
    const src = imageEndpointUrl(await (await app.request("/")).text());
    expect(src).toMatch(/^\/app\/_image\?/);
    const image = await app.request(src);
    expect(image.status).toBe(200);
    expect(image.headers.get("content-type")).toBe("image/webp");
    expect((await app.request(src, { method: "HEAD" })).status).toBe(200);
    expect(await (await app.request(src, { method: "POST" })).text()).toBe("backend");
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

it("returns a 500 overlay for invalid prerendered inputs in development", async () => {
  const fixture = getFixture("basic");
  onTestFinished(fixture.clean);
  vi.stubEnv("NODE_ENV", "development");
  const app = new Hono()
    .use(await fixture.start())
    .get("/", (c) => c.render({ page: "index", slots: {} }));
  const response = await app.request("/");
  expect(response.status).toBe(500);
  expect(await response.text()).toContain("new ErrorOverlay(");
});

it("serves assets only in development and passes backend routes through", async () => {
  const fixture = getFixture("basic");
  onTestFinished(fixture.clean);
  vi.stubEnv("NODE_ENV", "development");
  const app = new Hono().use(await fixture.start()).get("*", (c) => c.text("backend"));
  const client = await app.request("/__mighty__/@vite/client", {
    headers: { origin: "http://localhost:8000" },
  });
  expect(client.status).toBe(200);
  expect(client.headers.get("access-control-allow-origin")).toBe("http://localhost:8000");
  expect((await app.request("/__mighty__/robots.txt")).ok).toBe(false);
  expect(await (await app.request("/@fs-other/image.png")).text()).toBe("backend");
  expect(await (await app.request("/other/__mighty__/page")).text()).toBe("backend");
});

it.each([
  ["development", "production"],
  ["test", undefined],
] as const)("uses the build under NODE_ENV=%s with mode %s", async (env, mode) => {
  const fixture = getFixture("basic");
  onTestFinished(fixture.clean);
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
