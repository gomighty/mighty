import { getFixture } from "@tests/fixture";
import { afterAll, beforeAll, describe, expect, it, onTestFinished, vi } from "vite-plus/test";

beforeAll(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterAll(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("development error overlay", () => {
  const fixture = getFixture("dev/basic");
  let server: Awaited<ReturnType<typeof fixture.startDevServer>>;

  beforeAll(async () => {
    server = await fixture.startDevServer({
      assetOrigin: "http://localhost:4321/",
      config: { logLevel: "silent" },
    });
  });

  afterAll(fixture.clean);

  it("rejects a partial with the original error", async () => {
    await expect(server.render({ page: "error", partial: true })).rejects.toThrow(
      "Unexpected token",
    );
  });

  it("renders the overlay for a full page", async () => {
    const response = await server.render({ page: "error", partial: false });
    expect(response.status).toBe(500);
    expect(response.content).toContain(
      'import { ErrorOverlay } from "http://localhost:4321/__mighty__/@vite/client"',
    );
    expect(response.content).toContain("new ErrorOverlay(");
    expect(response.content).toContain("Unexpected token");
  });
});

it("rejects a full page when hmr.overlay is false", async () => {
  const fixture = getFixture("dev/basic");
  onTestFinished(fixture.clean);
  const { render } = await fixture.startDevServer({
    config: {
      logLevel: "silent",
      vite: { server: { hmr: { overlay: false } } },
    },
  });
  await expect(render({ page: "error", partial: false })).rejects.toThrow("Unexpected token");
});
