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
  };
  Object.defineProperty(data, "hidden", { value: true });
  const special = Object.fromEntries([["__proto__", proto]]);
  app.get("/", (c) => {
    c.var.share({ user: "old" });
    c.var.share(data);
    c.var.share(special);
    name = "bob";
    return c.render({ page: "context" });
  });
  await app.request("/");
  const [context] = contexts;
  expect(context).toStrictEqual({ user: "alice", [key]: 1, ["__proto__"]: proto });
  expect(Object.getPrototypeOf(context)).toBe(Object.prototype);
  expect(Object.getOwnPropertyDescriptor(context, "__proto__")?.value).toBe(proto);
});

it("enumerates a proxy and reads its getter only once", async () => {
  const { app, contexts } = captureRenders();
  const calls: string[] = [];
  const data = new Proxy(
    {
      get user() {
        calls.push("getter");
        return "bob";
      },
    },
    {
      ownKeys(target) {
        calls.push("keys");
        return Reflect.ownKeys(target);
      },
      getOwnPropertyDescriptor(target, key) {
        calls.push("descriptor");
        return Reflect.getOwnPropertyDescriptor(target, key);
      },
    },
  );
  app.get("/", (c) => {
    c.var.share({ user: "alice" });
    c.var.share(data);
    return c.render({ page: "context" });
  });
  await app.request("/");
  expect(calls).toStrictEqual(["keys", "descriptor", "getter"]);
  expect(contexts).toStrictEqual([{ user: "bob" }]);
});

it("checks enumerability as getters run and keeps explicit undefined values", async () => {
  const { app, contexts } = captureRenders();
  const data = {
    get user() {
      Object.defineProperty(this, "reqId", { enumerable: false });
      return undefined;
    },
    reqId: "hidden",
  };
  app.get("/", (c) => {
    c.var.share({ user: "alice", reqId: "original" });
    c.var.share(data);
    return c.render({ page: "context" });
  });
  await app.request("/");
  expect(contexts).toStrictEqual([{ user: undefined, reqId: "original" }]);
});

it("discards a failed update and retries from the original context", async () => {
  const { app, contexts } = captureRenders();
  const error = new Error("unavailable");
  app.get("/", async (c) => {
    c.var.share({ user: "alice" });
    const data = {
      user: "bob",
      get reqId(): string {
        throw error;
      },
    };
    expect(() => c.var.share(data)).toThrow(error);
    let nested: Promise<Response> | undefined;
    c.var.share({
      get reqId() {
        c.var.share({ user: "nested" });
        nested = c.render({ page: "context" });
        return "retry";
      },
    });
    await nested;
    return c.render({ page: "context" });
  });
  await app.request("/");
  expect(contexts).toStrictEqual([{ user: "nested" }, { user: "alice", reqId: "retry" }]);
});

it("keeps a nested share when the outer getter throws", async () => {
  const { app, contexts } = captureRenders();
  app.get("/", async (c) => {
    c.var.share({ user: "alice" });
    const update = {
      user: "bob",
      get reqId(): string {
        c.var.share({ reqId: "nested" });
        throw new Error("failed");
      },
    };
    expect(() => c.var.share(update)).toThrow("failed");
    const first = c.render({ page: "context" });
    c.var.share({ user: "carol" });
    await first;
    return c.render({ page: "context" });
  });
  await app.request("/");
  expect(contexts).toStrictEqual([
    { user: "alice", reqId: "nested" },
    { user: "carol", reqId: "nested" },
  ]);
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
