import { randomUUID } from "node:crypto";
import { cp, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { getFixture } from "@tests/fixture";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

const INJECTED_SCRIPT = "window.injectedAfterRestart = true;";

describe("dev server config restart", () => {
  const fixture = getFixture("dev.config-restart");
  const root = path.join(fixture.fixtureRoot, ".tmp", `root-${randomUUID()}`);

  afterEach(async () => {
    await fixture.clean();
    await rm(root, { recursive: true, force: true });
  });

  it("renders with the new config after the Astro config file changes", async () => {
    await cp(path.join(fixture.fixtureRoot, "src"), path.join(root, "src"), { recursive: true });
    await cp(path.join(fixture.fixtureRoot, "astro.config.ts"), path.join(root, "astro.config.ts"));

    const { render } = await fixture.startDevServer({ config: { root } });
    const renderIndex = async () => (await render({ component: "index", partial: false })).content;

    expect(await renderIndex()).not.toContain(INJECTED_SCRIPT);

    await writeFile(
      path.join(root, "astro.config.ts"),
      `import { defineConfig } from "astro/config";

export default defineConfig({
  output: "server",
  devToolbar: { enabled: false },
  integrations: [
    {
      name: "inject-script",
      hooks: {
        "astro:config:setup": ({ injectScript }) => {
          injectScript("head-inline", ${JSON.stringify(INJECTED_SCRIPT)});
        },
      },
    },
  ],
});
`,
    );

    await vi.waitFor(async () => expect(await renderIndex()).toContain(INJECTED_SCRIPT), {
      timeout: 20_000,
      interval: 250,
    });
  });
});
