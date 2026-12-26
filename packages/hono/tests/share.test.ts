import type { MightyContext } from "@gomighty/core";
import { Hono } from "hono";
import { expect, it } from "vite-plus/test";

import { createMiddleware } from "@/middleware";

function captureRenders() {
  const contexts: MightyContext[] = [];
  const app = new Hono().use(
    createMiddleware({
      mode: "production",
      handleAssetRequest: async () => undefined,
      stop: async () => {},
      render: async ({ context }) => {
        if (context) contexts.push(context);
        return { status: 404, content: "" } as const;
      },
    }),
  );
  return { app, contexts };
}

it("keeps each in-flight render's shared context intact within one request", async () => {
  const { app, contexts } = captureRenders();
  app.get("/", async (c) => {
    c.var.share({ reqId: "a" });
    c.var.share({ user: "alice" });
    const first = c.render({ page: "context" });
    c.var.share({ user: "bob" });
    c.var.share({ reqId: "b" });
    const second = c.render({ page: "context" });
    await first;
    return second;
  });
  await app.request("/");
  expect(contexts).toStrictEqual([
    { reqId: "a", user: "alice" },
    { reqId: "b", user: "bob" },
  ]);
});

it("copies enumerable own values at share time, including symbols and __proto__", async () => {
  const { app, contexts } = captureRenders();
  const key = Symbol("key");
  const proto = { value: true };
  let name = "alice";
  const data = {
    get user() {
      return name;
    },
    [key]: 1,
    ["__proto__"]: proto,
  };
  Object.defineProperty(data, "hidden", { value: true });
  app.get("/", (c) => {
    c.var.share({ user: "old" });
    c.var.share(data);
    name = "bob";
    return c.render({ page: "context" });
  });
  await app.request("/");
  const [context] = contexts;
  expect(context).toStrictEqual({ user: "alice", [key]: 1, ["__proto__"]: proto });
  expect(Object.getPrototypeOf(context)).toBe(Object.prototype);
  expect(Object.getOwnPropertyDescriptor(context, "__proto__")?.value).toBe(proto);
});

it("does not apply earlier keys when a getter throws", async () => {
  const { app, contexts } = captureRenders();
  app.get("/", (c) => {
    c.var.share({ user: "alice" });
    const data = {
      user: "bob",
      get reqId(): string {
        throw new Error("unavailable");
      },
    };
    expect(() => c.var.share(data)).toThrow("unavailable");
    return c.render({ page: "context" });
  });
  await app.request("/");
  expect(contexts).toStrictEqual([{ user: "alice" }]);
});

it("preserves the snapshot seen by a render started inside a getter", async () => {
  const { app, contexts } = captureRenders();
  app.get("/", async (c) => {
    c.var.share({ user: "alice" });
    let first: Promise<Response> | undefined;
    c.var.share({
      get user() {
        first = c.render({ page: "context" });
        const [snapshot] = contexts;
        if (snapshot) snapshot.reqId = "nested";
        return "bob";
      },
    });
    await first;
    return c.render({ page: "context" });
  });
  await app.request("/");
  expect(contexts).toStrictEqual([{ user: "alice", reqId: "nested" }, { user: "bob" }]);
});
