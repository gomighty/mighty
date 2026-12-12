import { randomUUID } from "node:crypto";
import { cp, rm } from "node:fs/promises";
import path from "node:path";

import { getFixture } from "@tests/fixture";
import type { ViteDevServer } from "vite";
import { afterEach, assert, describe, expect, it, vi } from "vite-plus/test";

describe("dev server restart", () => {
  let stop: (() => Promise<void>) | undefined;

  afterEach(async () => {
    await stop?.();
    stop = undefined;
  });

  it("keeps rendering after the Vite server restarts", async () => {
    let viteServer: ViteDevServer | undefined;
    const devServer = await getFixture("dev/basic").startDevServer({
      config: {
        integrations: [
          {
            name: "capture-vite-server",
            hooks: {
              "astro:server:setup": ({ server }) => {
                viteServer ??= server;
              },
            },
          },
        ],
      },
    });
    stop = devServer.stop;
    assert(viteServer);

    const render = () => devServer.render({ component: "index", props: { title: "Hello World" } });
    await expect(render()).resolves.toEqual({ status: 200, content: "<p>Hello World</p>" });

    await viteServer.restart();

    await expect(render()).resolves.toEqual({ status: 200, content: "<p>Hello World</p>" });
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
