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
  });

  expect(astroIslandContent.length).toBe(1);
  expect(astroIslandContent[0]).toContain('<h1>Hello World</h1><button type="button">0</button>');

  const astroIslands = getMatchingTags({
    html: response.content,
    tag: "astro-island",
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

it("preserves a large slot and the hydration boundary on a full page", async () => {
  const fixture = getFixture("dev/react-renderer");
  onTestFinished(fixture.clean);
  const { render } = await fixture.startDevServer();
  const text = "Research & development 🦊 ".repeat(3000);
  const result = await render({ page: "slot", props: { text } });
  expect(result.status).toBe(200);
  expect(result.content).toContain(
    `<astro-slot><p>${"Research &amp; development 🦊 ".repeat(3000)}</p></astro-slot>`,
  );
  expect(result.content).toContain("<!--astro:end--></astro-island>");
  const island = getMatchingTags({ html: result.content, tag: "astro-island" })[0];
  expect(island?.properties.props).toContain("A & B");
});
