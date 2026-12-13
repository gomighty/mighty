import { type DevRenderFunction, getFixture } from "@tests/fixture";
import { getContentFromMatchingTags, getMatchingTags } from "@tests/utils";
import { afterEach, assert, beforeEach, describe, expect, it } from "vite-plus/test";

describe("dev react fixture", () => {
  let render: DevRenderFunction;
  let handleAssetRequest: (request: Request) => Promise<Response | undefined>;
  let stop: () => Promise<void>;

  let fixture: ReturnType<typeof getFixture>;

  beforeEach(async () => {
    fixture = getFixture("dev/react-renderer");
    ({ render, handleAssetRequest, stop } = await fixture.startDevServer({
      assetOrigin: "http://localhost:4321",
    }));
  });

  afterEach(async () => {
    await stop();
  });

  it("can render a react component", async () => {
    const response = await render({
      component: "basic",
      props: {
        title: "Hello World",
      },
      partial: true,
    });

    expect(response.status).toBe(200);
    expect(response.content).toBe('<h1>Hello World</h1><button type="button">0</button>');
  });

  it("can render a react component and hydrate it", async () => {
    const response = await render({
      component: "clientload",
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
});
