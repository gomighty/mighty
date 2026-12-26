import { getFixture } from "@tests/fixture";
import type { experimental_AstroContainer as AstroContainer } from "astro/container";
import { afterAll, beforeAll, expect, it, vi } from "vite-plus/test";

const create = vi.hoisted(() => vi.fn<() => Promise<Pick<AstroContainer, "renderToResponse">>>());
vi.mock("astro/container", () => ({ experimental_AstroContainer: { create } }));

const fixture = getFixture("dev/basic");
let server: Awaited<ReturnType<typeof fixture.startDevServer>>;

beforeAll(async () => {
  server = await fixture.startDevServer({ config: { base: "/app/" } });
});

afterAll(fixture.clean);

it.each(["/app/page", "/_image", "/other/_image"])(
  "leaves aborted requests for %s to the backend",
  async (path) => {
    const request = new Request("http://localhost" + path, { signal: AbortSignal.abort() });
    await expect(server.handleAssetRequest(request)).resolves.toBeUndefined();
  },
);

it.each(["GET", "HEAD"])("skips container creation for an aborted image %s", async (method) => {
  create.mockClear();
  const signal = AbortSignal.abort(new Error("Disconnected"));
  const request = new Request("http://localhost/app/_image?w=960", { method, signal });
  await expect(server.handleAssetRequest(request)).rejects.toBe(signal.reason);
  expect(create).not.toHaveBeenCalled();
});

it("skips the image endpoint if the client disconnects during container creation", async () => {
  const controller = new AbortController();
  const reason = new Error("Disconnected");
  const request = new Request("http://localhost/app/_image", { signal: controller.signal });
  const renderToResponse = vi.fn<AstroContainer["renderToResponse"]>();
  create.mockImplementationOnce(async () => {
    controller.abort(reason);
    return { renderToResponse };
  });

  await expect(server.handleAssetRequest(request)).rejects.toBe(reason);
  expect(renderToResponse).not.toHaveBeenCalled();
});
