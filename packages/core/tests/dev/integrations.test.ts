import alpinejs from "@astrojs/alpinejs";
import partytown from "@astrojs/partytown";
import { getFixture } from "@tests/fixture";
import { expect, it, onTestFinished } from "vite-plus/test";

it("injects inline integration scripts and serves page scripts through the dev mount", async () => {
  const fixture = getFixture("dev/basic");
  onTestFinished(fixture.clean);
  const { render, handleAssetRequest } = await fixture.startDevServer({
    config: { integrations: [alpinejs(), partytown()] },
  });
  const { content } = await render({ page: "page" });
  expect(content).toContain("partytown");
  const script = "/__mighty__/@id/astro:scripts/page.js";
  expect(content).toContain(`src="${script}"`);
  const response = await handleAssetRequest(new Request("http://localhost" + script));
  expect(response?.status).toBe(200);
  expect(await response?.text()).toContain("Alpine.start()");
});
