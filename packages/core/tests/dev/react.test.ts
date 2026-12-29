import { getFixture } from "@tests/fixture";
import { parse } from "node-html-parser";
import { assert, expect, it, onTestFinished } from "vite-plus/test";

it("resolves page scripts and React hydration from the asset origin", async () => {
  const fixture = getFixture("dev/react-renderer");
  onTestFinished(fixture.clean);
  const server = await fixture.startDevServer({ assetOrigin: "http://localhost:4321" });
  const { content } = await server.render({ page: "assets", partial: true });
  const doc = parse(content);
  const script = doc.querySelector('script[src*="type=script"]')?.getAttribute("src");
  expect(script).toMatch(/^http:\/\/localhost:4321\/__mighty__\/src\/pages\/assets\.astro\?/);

  const island = doc.querySelector("astro-island");
  const componentUrl = island?.getAttribute("component-url");
  assert(componentUrl);
  expect(componentUrl).toMatch(/^http:\/\/localhost:4321\/__mighty__\//);
  expect(island?.getAttribute("renderer-url")).toMatch(/^http:\/\/localhost:4321\/__mighty__\//);
  expect((await server.handleAssetRequest(new Request(componentUrl)))?.status).toBe(200);
});
