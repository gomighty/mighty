import { getFixture } from "@tests/fixture";
import { expect, it, onTestFinished, vi } from "vite-plus/test";

vi.mock("astro/container", () => {
  throw new Error("Unexpected Astro container import");
});

it("redirects static pages without loading the renderer even in a mixed build", async () => {
  const fixture = getFixture("render-request/basic");
  onTestFinished(fixture.clean);
  await fixture.build();
  const { handleAssetRequest, render } = await fixture.startProdServer();

  await expect(
    handleAssetRequest(new Request("https://example.org/other")),
  ).resolves.toBeUndefined();
  await expect(render({ page: "missing" })).resolves.toMatchObject({ status: 404 });
  await expect(render({ page: "prerendered" })).resolves.toEqual({
    redirectTo: "/prerendered/index.html",
  });
});
