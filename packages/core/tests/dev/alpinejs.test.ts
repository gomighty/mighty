import { type DevRenderFunction, getFixture } from "@tests/fixture";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

describe("dev alpinejs fixture", () => {
  let render: DevRenderFunction;
  let handleAssetRequest: (request: Request) => Promise<Response | undefined>;
  let stop: () => Promise<void>;

  let fixture: ReturnType<typeof getFixture>;

  beforeEach(async () => {
    fixture = getFixture("dev/alpinejs");
    ({ render, handleAssetRequest, stop } = await fixture.startDevServer());
  });

  afterEach(async () => {
    await stop();
  });

  it("can render a page with alpinejs", async () => {
    const response = await render({
      component: "basic",
      props: {
        initialCount: 0,
      },
      partial: false,
    });
    expect(response.status).toBe(200);
    expect(response.content).toContain(
      '<script type="module" src="/__mighty__/@id/astro:scripts/page.js"></script>',
    );

    const scriptResponse = await handleAssetRequest(
      new Request("http://localhost/__mighty__/@id/astro:scripts/page.js"),
    );
    expect(scriptResponse?.status).toBe(200);
    const scriptContent = await scriptResponse?.text();
    expect(scriptContent).toContain("Alpine.start()");
  });
});
