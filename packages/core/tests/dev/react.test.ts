import { getFixture } from "@tests/fixture";
import { getContentFromMatchingTags, getMatchingTags } from "@tests/utils";
import { assert, expect, it, onTestFinished } from "vite-plus/test";

it("renders a React island and serves its hydration module from the asset origin", async () => {
  const fixture = getFixture("dev/react-renderer");
  onTestFinished(fixture.clean);
  const { render, handleAssetRequest } = await fixture.startDevServer({
    assetOrigin: "http://localhost:4321",
  });
  const response = await render({
    page: "clientload",
    props: {
      title: "Hello World",
    },
    partial: true,
  });

  expect(response.status).toBe(200);

  const astroIslandContent = getContentFromMatchingTags({
    html: response.content,
    tag: "astro-island",
    fragment: true,
  });

  expect(astroIslandContent.length).toBe(1);
  expect(astroIslandContent[0]).toContain('<h1>Hello World</h1><button type="button">0</button>');

  const astroIslands = getMatchingTags({
    html: response.content,
    tag: "astro-island",
    fragment: true,
  });
  const componentUrl = astroIslands[0]?.properties["component-url"];
  assert(typeof componentUrl === "string");
  expect(componentUrl).toMatch(/^http:\/\/localhost:4321\/__mighty__\//);
  expect(astroIslands[0]?.properties["renderer-url"]).toMatch(
    /^http:\/\/localhost:4321\/__mighty__\//,
  );
  const scriptResponse = await handleAssetRequest(new Request(componentUrl));
  expect(scriptResponse?.status).toBe(200);
});
