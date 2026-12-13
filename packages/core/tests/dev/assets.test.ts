import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { getFixture } from "@tests/fixture";
import { expect, it } from "vite-plus/test";

it("keeps Astro page handlers out of asset requests outside Vitest", async () => {
  const env = { ...process.env };
  delete env.VITEST;
  await expect(
    promisify(execFile)(process.execPath, ["tests/dev/assets.mjs"], {
      cwd: new URL("../../", import.meta.url),
      env,
      timeout: 25000,
    }),
  ).resolves.toBeDefined();
});

it("uses the startup origin for the client and imported images", async () => {
  const fixture = getFixture("dev/basic");
  try {
    const { render } = await fixture.startDevServer({ assetOrigin: "http://localhost:4321" });
    const { content } = await render({ component: "imgTag", partial: false });
    expect(content).toContain('src="http://localhost:4321/__mighty__/@vite/client"');
    expect(content).toContain('src="http://localhost:4321/__mighty__/@fs/');
    expect(content).toContain('src="http://localhost:4321/__mighty__/src/assets/sample.png"');
    expect(content).toContain('url("http://localhost:4321/__mighty__/src/assets/sample.png")');
  } finally {
    await fixture.clean();
  }
});
