import { getFixture } from "@tests/fixture";
import type { ViteDevServer } from "vite";
import { afterEach, assert, describe, expect, it } from "vite-plus/test";

describe("dev server restart", () => {
  let stop: (() => Promise<void>) | undefined;

  afterEach(async () => {
    await stop?.();
    stop = undefined;
  });

  it("keeps rendering after the Vite server restarts", async () => {
    let viteServer: ViteDevServer | undefined;
    const devServer = await getFixture("dev.basic").startDevServer({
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
});
