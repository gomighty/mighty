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
    if (mode === "development") vi.stubEnv("NODE_ENV", "development");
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

  it("keeps empty slots empty in a full document", async () => {
    const app = new Hono().use(middleware).get("/", async (c) => {
      const result = await c.var.renderRaw({
        page: "card",
        slots: { header: "<strong>Revenue</strong>", default: "" },
      });
      return c.json(result);
    });
    const full = await (await testClient(app).index.$get()).json();
    expect(full).not.toHaveProperty("head");
    const html = full.content;
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(html).toMatch(/<header[^>]*>\s*<strong>Revenue<\/strong>\s*<\/header>/);
    expect(html).not.toContain("Empty");
    expect(html).toContain("<style");
    expect(html).toContain("<script");
  });

  it("renders a partial with fallback, HTML, text props and separate assets", async () => {
    const app = new Hono().use(middleware).get("/", async (c) =>
      c.json(
        await c.var.renderRaw({
          page: "card",
          partial: true,
          props: { title: "<May>" },
          slots: { default: "<p><em>42</em></p>" },
        }),
      ),
    );
    const { content, head, status } = await (await testClient(app).index.$get()).json();
    expect(status).toBe(200);
    expect(content).not.toMatch(/<!DOCTYPE|<style/);
    expect(content).toContain("&lt;May&gt;");
    expect(content).toMatch(/<header[^>]*>\s*Untitled\s*<\/header>\s*<p><em>42<\/em><\/p>/);
    expect(head.styles.length).toBeGreaterThan(0);
    expect(head.scripts.some(({ props }) => props.src?.endsWith("/@vite/client"))).toBe(
      mode === "development",
    );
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
  expect(await response.text()).toContain("cannot pass it slots");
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
