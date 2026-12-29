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

  it("leaves routing and missing page errors to Hono", async () => {
    const app = new Hono()
      .use(middleware)
      .get("/html", (c) => c.render({ page: "missing" }))
      .get("/raw", async (c) => c.json(await c.var.renderRaw({ page: "missing" })))
      .notFound((c) => c.text("unmatched", 404))
      .onError((error, c) => {
        if (error instanceof MightyPageNotFoundError) return c.text(error.page, 422);
        throw error;
      });
    const [html, raw, other] = await Promise.all([
      app.request("/html"),
      app.request("/raw"),
      app.request("/other"),
    ]);
    expect([html.status, raw.status, other.status]).toEqual([422, 422, 404]);
    expect(await Promise.all([html.text(), raw.text(), other.text()])).toEqual([
      "missing",
      "missing",
      "unmatched",
    ]);
  });

  it("keeps empty slots empty in a full document", async () => {
    const app = new Hono().use(middleware).get("/", (c) =>
      c.render({
        page: "card",
        slots: { header: "<strong>Revenue</strong>", default: "" },
      }),
    );
    const html = await (await app.request("/")).text();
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

  it("keeps shared objects per request and lets the latest value win", async () => {
    class Author {
      constructor(readonly name: string) {}
      displayName() {
        return this.name;
      }
    }
    const app = new Hono().use(middleware).get("/:id", async (c) => {
      const id = c.req.param("id");
      if (id === "a") {
        c.var.share({ author: new Author("first"), reqId: id });
        c.var.share({ author: new Author("Ada") });
      }
      const request = { page: "post", props: { published: new Date("2026-01-01") } };
      if (id === "a") return c.render(request);
      const result = await c.var.renderRaw(request);
      return c.json(result);
    });
    const [a, b] = await Promise.all([app.request("/a"), app.request("/b")]);
    expect(await a.text()).toContain("Ada, a, 2026-01-01T00:00:00.000Z");
    expect(await b.json()).toEqual({
      status: 200,
      content: expect.stringContaining("anonymous, none, 2026-01-01T00:00:00.000Z"),
    });
  });
});

describe("default development mode", () => {
  const fixture = getFixture("basic");
  let middleware: MightyMiddlewareHandler;
  beforeAll(async () => {
    vi.stubEnv("NODE_ENV", "development");
    middleware = await fixture.start();
  });
  afterAll(fixture.clean);
  it("preserves the 500 response for invalid prerendered props", async () => {
    const app = new Hono()
      .use(middleware)
      .get("/", (c) => c.render({ page: "index", props: { title: "invalid" } }));
    const invalid = await app.request("/");
    expect(invalid.status).toBe(500);
    expect(await invalid.text()).toContain("cannot pass it props");
  });
  it("serves Vite assets and passes lookalike paths through", async () => {
    const app = new Hono().use(middleware).get("*", (c) => c.text("backend"));
    const client = await app.request("/__mighty__/@vite/client", {
      headers: { origin: "http://localhost:8000" },
    });
    expect(client.status).toBe(200);
    expect(client.headers.get("access-control-allow-origin")).toBe("http://localhost:8000");
    expect(await (await app.request("/__mighty__/robots.txt")).text()).not.toBe("backend");
    expect(await (await app.request("/@fs-other/image.png")).text()).toBe("backend");
    expect(await (await app.request("/other/__mighty__/page")).text()).toBe("backend");
  });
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
