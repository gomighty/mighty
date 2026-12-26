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

it("resolves a shared island renderer once per render and picks up Vite changes", async () => {
  const fixture = getFixture("dev/react-renderer");
  onTestFinished(fixture.clean);
  let renderer = "virtual:renderer-v1";
  let lookups = 0;
  const { render } = await fixture.startDevServer({
    config: {
      vite: {
        plugins: [
          {
            name: "custom-react-renderer",
            enforce: "pre",
            resolveId(id) {
              if (id !== "@astrojs/react/client.js") return null;
              lookups++;
              return renderer;
            },
          },
        ],
      },
    },
  });

  async function rendererUrls() {
    const { content } = await render({ page: "repeated", partial: true });
    return getMatchingTags({ html: content, tag: "astro-island", fragment: true }).map(
      ({ properties }) => properties["renderer-url"],
    );
  }

  const first = "/__mighty__/@id/virtual:renderer-v1";
  expect(await rendererUrls()).toEqual([first, first]);
  expect(lookups).toBe(1);

  renderer = "virtual:renderer-v2";
  const second = "/__mighty__/@id/virtual:renderer-v2";
  expect(await rendererUrls()).toEqual([second, second]);
  expect(lookups).toBe(2);
});
