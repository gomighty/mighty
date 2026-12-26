import { setImmediate } from "node:timers/promises";

import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { mighty } from "@/index";

import { getFixture, imageEndpointUrl } from "./fixture";

let fixture: ReturnType<typeof getFixture>;

afterEach(async () => {
  vi.unstubAllEnvs();
  await fixture.clean();
});

describe.each(["development", "production"] as const)("%s middleware", (mode) => {
  it("renders pages and preserves missing page status", async () => {
    fixture = getFixture("basic");
    if (mode === "production") await fixture.build("server");
    const app = (await fixture.createApp(mode)).get("/:page", (c) =>
      c.render({ page: c.req.param("page") }),
    );
    const response = await app.request("/index");
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("</head><body><p>Hello World!</p></body></html>");
    expect((await app.request("/unknown")).status).toBe(404);
  });

  it("serves the optimized image URL from a partial", async () => {
    fixture = getFixture("image");
    if (mode === "production") await fixture.build("server");
    const app = (await fixture.createApp(mode)).get("/", (c) =>
      c.render({ page: "image", partial: true }),
    );
    app.post("/_image", (c) => c.text("backend"));
    const src = imageEndpointUrl(await (await app.request("/")).text());
    expect((await app.request(src)).status).toBe(200);
    expect((await app.request(src, { method: "HEAD" })).status).toBe(200);
    expect(await (await app.request(src, { method: "POST" })).text()).toBe("backend");
  });

  it("passes dates and class instances to the page without serializing them", async () => {
    class Author {
      displayName() {
        return "Ada";
      }
    }
    interface Props {
      published: Date;
    }
    fixture = getFixture("context");
    if (mode === "production") await fixture.build("server");
    const app = (await fixture.createApp(mode)).get("/", (c) => {
      c.var.share({ author: new Author() });
      const props = { published: new Date("2026-01-01") } satisfies Props;
      return c.render({ page: "post", props, partial: true });
    });
    expect(await (await app.request("/")).text()).toBe("<p>Ada, 2026-01-01T00:00:00.000Z</p>");
  });

  it("returns fragments with independent shared context for concurrent partial requests", async () => {
    fixture = getFixture("context");
    if (mode === "production") await fixture.build("server");
    const app = (await fixture.createApp(mode)).get("/:id", (c) => {
      const reqId = c.req.param("id");
      c.var.share({ reqId });
      if (reqId === "a") c.var.share({ user: "alice" });
      return c.render({ page: "index", partial: true });
    });
    const [a, b] = await Promise.all([app.request("/a"), app.request("/b")]);
    expect(await a.text()).toBe(
      "<p>Context: {&quot;reqId&quot;:&quot;a&quot;,&quot;user&quot;:&quot;alice&quot;}</p>",
    );
    expect(await b.text()).toBe("<p>Context: {&quot;reqId&quot;:&quot;b&quot;}</p>");
  });
});

it("serves assets only in development and passes backend routes through", async () => {
  fixture = getFixture("basic");
  vi.stubEnv("NODE_ENV", "development");
  const app = (await fixture.createApp()).get("*", (c) => c.text("backend"));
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
  fixture = getFixture("basic");
  await fixture.build("static");
  vi.stubEnv("NODE_ENV", env);
  const app = (await fixture.createApp(mode))
    .get("/", (c) => c.render({ page: "index" }))
    .get("*", (c) => c.text("backend"));
  const response = await app.request("/");
  expect(response.status).toBe(302);
  expect(response.headers.get("Location")).toBe("/index.html");
  expect(await (await app.request("/@fs/image.png")).text()).toBe("backend");
  expect(await (await app.request("/__mighty__/@vite/client")).text()).toBe("backend");
});

it("surfaces startup failures through Hono even if the first request arrives later", async () => {
  fixture = getFixture("basic");
  const app = new Hono().use(
    mighty({ mode: "production", config: { root: fixture.fixtureRoot, outDir: "missing" } }),
  );
  app.onError((error, c) => c.text(error.message, 500));
  await setImmediate();
  const response = await app.request("/");
  expect(response.status).toBe(500);
  expect(await response.text()).toContain("Did you build your project?");
});
