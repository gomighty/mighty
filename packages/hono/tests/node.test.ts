import { setImmediate } from "node:timers/promises";

import { Hono } from "hono";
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

import { mighty } from "@/index";
import type { MightyMiddlewareHandler } from "@/types";

import { getFixture, imageEndpointUrl } from "./fixture";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe.each(["development", "production"] as const)("%s middleware", (mode) => {
  const fixture = getFixture("server");
  let middleware: MightyMiddlewareHandler;

  beforeAll(async () => {
    if (mode === "production") await fixture.build("server");
    middleware = await fixture.start(mode);
  });

  afterAll(fixture.clean);

  it("renders pages and preserves missing page status", async () => {
    const app = new Hono()
      .use(middleware)
      .get("/:page", (c) => c.render({ page: c.req.param("page") }));
    const response = await app.request("/context");
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("</head><body><p>Context: {}</p></body></html>");
    expect((await app.request("/unknown")).status).toBe(404);
  });

  it("serves the optimized image URL from a partial", async () => {
    const app = new Hono()
      .use(middleware)
      .get("/", (c) => c.render({ page: "image", partial: true }));
    app.post("/_image", (c) => c.text("backend"));
    const src = imageEndpointUrl(await (await app.request("/")).text());
    const image = await app.request(src);
    expect(image.status).toBe(200);
    expect(image.headers.get("content-type")).toBe("image/webp");
    expect((await app.request(src, { method: "HEAD" })).status).toBe(200);
    expect(await (await app.request(src, { method: "POST" })).text()).toBe("backend");
  });

  it.each([
    "/api/filter?state=%7B%7D",
    "/api?next=/_image",
    "/api#/_image",
    "/other/_image",
    "/_image/",
    "/_images",
    "/%5Fimage",
  ])("leaves GET and HEAD requests for %s to the backend", async (path) => {
    const app = new Hono().use(middleware).get("*", (c) => c.body(null, 204));
    expect((await app.request(path)).status).toBe(204);
    expect((await app.request(path, { method: "HEAD" })).status).toBe(204);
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
    const app = new Hono().use(middleware).get("/:id", (c) => {
      const reqId = c.req.param("id");
      c.var.share({ reqId });
      if (reqId === "a") c.var.share({ user: "alice" });
      return c.render({ page: "context", partial: true });
    });
    const [a, b] = await Promise.all([app.request("/a"), app.request("/b")]);
    expect(await a.text()).toBe(
      "<p>Context: {&quot;reqId&quot;:&quot;a&quot;,&quot;user&quot;:&quot;alice&quot;}</p>",
    );
    expect(await b.text()).toBe("<p>Context: {&quot;reqId&quot;:&quot;b&quot;}</p>");
  });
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
    .get("/", (c) => c.render({ page: "index" }))
    .get("*", (c) => c.text("backend"));
  const response = await app.request("/");
  expect(response.status).toBe(302);
  expect(response.headers.get("Location")).toBe("/index.html");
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
