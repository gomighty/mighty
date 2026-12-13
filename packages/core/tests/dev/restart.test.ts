import { randomUUID } from "node:crypto";
import { cp, rm } from "node:fs/promises";
import path from "node:path";

import { getFixture } from "@tests/fixture";
import type { ViteDevServer } from "vite";
import { afterEach, assert, describe, expect, it, vi } from "vite-plus/test";

describe("dev server restart", () => {
  let stop: (() => Promise<void>) | undefined;

  afterEach(async () => {
    vi.unstubAllEnvs();
    await stop?.();
    stop = undefined;
  });

  it("keeps page rendering and asset routing separate across Vite restarts", async () => {
    // Astro checks VITEST when installing its page handlers on startup and restart.
    vi.stubEnv("VITEST", undefined);

    let viteServer: ViteDevServer | undefined;
    const onDone = vi.fn<() => void>();
    const devServer = await getFixture("dev/basic").startDevServer({
      config: {
        logLevel: "silent",
        integrations: [
          {
            name: "capture-vite-server",
            hooks: {
              "astro:server:setup": ({ server }) => {
                viteServer ??= server;
              },
              "astro:server:done": onDone,
            },
          },
        ],
      },
    });
    stop = devServer.stop;
    assert(viteServer);

    const get = (asset: string) =>
      devServer.handleAssetRequest(new Request("http://localhost/__mighty__/" + asset));
    const checkServer = async () => {
      expect((await get("@vite/client"))?.status).toBe(200);
      expect((await get("page"))?.status).toBe(404);
      await expect(
        devServer.render({ component: "index", props: { title: "Hello World" } }),
      ).resolves.toEqual({ status: 200, content: "<p>Hello World</p>" });
    };
    await checkServer();
    await viteServer.restart();
    await checkServer();

    await stop();
    stop = undefined;
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("renders with the new config after the Astro config file changes", async () => {
    const fixture = getFixture("dev/config-restart");
    const root = path.join(fixture.fixtureRoot, ".tmp", `root-${randomUUID()}`);
    stop = async () => {
      await fixture.clean();
      await rm(root, { recursive: true, force: true });
    };
    await cp(path.join(fixture.fixtureRoot, "src"), path.join(root, "src"), { recursive: true });
    await cp(path.join(fixture.fixtureRoot, "astro.config.ts"), path.join(root, "astro.config.ts"));

    const { render } = await fixture.startDevServer({ config: { root } });
    const renderIndex = async () => (await render({ component: "index", partial: false })).content;
    expect(await renderIndex()).not.toContain("window.injectedAfterRestart");

    await cp(
      path.join(fixture.fixtureRoot, "astro.config.updated.ts"),
      path.join(root, "astro.config.ts"),
    );

    await vi.waitFor(
      async () => expect(await renderIndex()).toContain("window.injectedAfterRestart"),
      { timeout: 20_000, interval: 250 },
    );
  });
});
