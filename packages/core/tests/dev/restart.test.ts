import { randomUUID } from "node:crypto";
import { cp, rename, rm, writeFile } from "node:fs/promises";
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
      expect((await get("page"))?.ok).toBe(false);
      await expect(
        devServer.render({ page: "page", props: { title: "Hello World" } }),
      ).resolves.toEqual({
        status: 200,
        content: expect.stringContaining("<body><p>Hello World</p></body>"),
      });
    };
    await checkServer();
    await viteServer.restart();
    await checkServer();

    await stop();
    stop = undefined;
    expect(onDone).toHaveBeenCalledOnce();
  });

  async function startEditableFixture() {
    const fixture = getFixture("dev/config-restart");
    const root = path.join(fixture.fixtureRoot, ".tmp", `root-${randomUUID()}`);
    stop = async () => {
      await fixture.clean();
      await rm(root, { recursive: true, force: true });
    };
    await cp(path.join(fixture.fixtureRoot, "src"), path.join(root, "src"), { recursive: true });
    await cp(path.join(fixture.fixtureRoot, "astro.config.ts"), path.join(root, "astro.config.ts"));

    // Sandboxed macOS processes may never receive native file events.
    const { render } = await fixture.startDevServer({
      config: { root, vite: { server: { watch: { usePolling: process.platform === "darwin" } } } },
    });
    return { root, render, fixture };
  }

  it("tracks added, edited and deleted pages and their styles", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { root, render } = await startEditableFixture();
    const file = path.join(root, "src/pages/added.astro");
    const added = () => render({ page: "added" });
    expect((await added()).status).toBe(404);
    async function changePage(color: string) {
      await writeFile(file, `<p>${color}</p><style>p { color: ${color}; }</style>`);
      await vi.waitFor(
        async () => {
          const { content } = await added();
          expect(content).toContain(`>${color}</p>`);
          expect(content).toContain(`color: ${color};`);
        },
        { timeout: 8000 },
      );
    }
    await changePage("red");
    await changePage("tan");
    await rm(file);
    await vi.waitFor(async () => expect((await added()).status).toBe(404), { timeout: 8000 });
  });

  it("tracks prerender changes and renames without a change in page count", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { root, render } = await startEditableFixture();
    const file = path.join(root, "src/pages/index.astro");
    const partial = () => render({ page: "index", partial: true });
    expect((await partial()).status).toBe(200);

    await writeFile(file, "---\nexport const prerender = true;\n---\n<p>Updated</p>");
    await vi.waitFor(
      async () => {
        await expect(partial()).rejects.toThrow("Page index is prerendered");
      },
      { timeout: 8000 },
    );

    await rename(file, path.join(root, "src/pages/renamed.astro"));
    await vi.waitFor(
      async () => {
        expect((await partial()).status).toBe(404);
        expect((await render({ page: "renamed" })).content).toContain("<p>Updated</p>");
      },
      { timeout: 8000 },
    );
  });

  it("renders with the new config after the Astro config file changes", async () => {
    const { root, render, fixture } = await startEditableFixture();
    const renderIndex = async () => (await render({ page: "index", partial: false })).content;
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
