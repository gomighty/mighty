import type { MightyRenderResult } from "@gomighty/core";
import { afterEach, expect, it, vi } from "vite-plus/test";

import { renderPath, sidecar } from "../src/sidecar";

const origin = "http://localhost:4321";
const env = { MIGHTY_TOKEN: "private" };
const render = vi.fn<() => Promise<MightyRenderResult>>(async () => ({
  status: 200 as const,
  content: "<b>Hi</b>",
  head: ["<style></style>"],
}));
const handleAssetRequest = vi.fn<() => Promise<Response | undefined>>();
const handle = sidecar({ render, handleAssetRequest });

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it("authenticates before reading input and fails closed without a configured secret", async () => {
  const request = new Request(origin + renderPath, {
    method: "POST",
    headers: { authorization: "Bearer wrong" },
  });
  expect((await handle(request, {})).status).toBe(403);
  expect((await handle(request, env)).status).toBe(403);
  expect(render).not.toHaveBeenCalled();
  expect(handleAssetRequest).not.toHaveBeenCalled();
});

it("transports page data and partial head assets without caching the result", async () => {
  const input = {
    component: "card",
    props: { name: "Lin" },
    context: { locale: "en" },
    partial: true,
  };
  const headers = { authorization: "Bearer private" };
  expect((await handle(new Request(origin + renderPath, { headers }), env)).status).toBe(405);
  const response = await handle(
    new Request(origin + renderPath, { method: "POST", headers, body: JSON.stringify(input) }),
    env,
  );
  expect(render).toHaveBeenCalledWith(input);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({
    status: 200,
    content: "<b>Hi</b>",
    head: ["<style></style>"],
  });
});

it("returns handled assets and never exposes private HTML by path", async () => {
  handleAssetRequest.mockResolvedValueOnce(new Response("css"));
  expect(await (await handle(new Request(origin + "/__mighty__/test.css"), env)).text()).toBe(
    "css",
  );
  expect((await handle(new Request(origin + "/__mighty__/pages/index.html"), env)).status).toBe(
    404,
  );
});

it("keeps a Laravel form redirect on the public origin and passes cookies through", async () => {
  const backend = "http://127.0.0.1:5678";
  vi.stubGlobal("fetch", async (request: Request) => {
    expect(request.url).toBe(backend + "/form?edit=1");
    expect(request.headers.get("cookie")).toBe("session=1");
    expect(request.headers.get("authorization")).toBeNull();
    expect(request.headers.get("x-forwarded-host")).toBe("localhost:4321");
    expect(request.headers.get("x-forwarded-for")).toBeNull();
    expect(request.headers.get("x-forwarded-port")).toBeNull();
    expect(await request.text()).toBe("name=Lin");
    return new Response(null, {
      status: 302,
      headers: { location: backend + "/done", "set-cookie": "session=2" },
    });
  });
  const response = await handle(
    new Request(origin + "/form?edit=1", {
      method: "POST",
      body: "name=Lin",
      headers: { cookie: "session=1", "X-Forwarded-For": "spoof", "X-Forwarded-Port": "42" },
    }),
    { ...env, MIGHTY_BACKEND: backend },
  );
  expect(response.status).toBe(302);
  expect(response.headers.get("location")).toBe(origin + "/done");
  expect(response.headers.get("set-cookie")).toBe("session=2");
});
