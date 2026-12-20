import { getFixture } from "@tests/fixture";
import { assert, expect, it, onTestFinished, vi } from "vite-plus/test";

it.each([
  { option: "base", assetsPrefix: undefined, css: "/app/", js: "/app/" },
  {
    option: "string assetsPrefix",
    assetsPrefix: "https://static.example.com",
    css: "https://static.example.com/",
    js: "https://static.example.com/",
  },
  {
    option: "assetsPrefix",
    assetsPrefix: { css: "https://css.example.com", fallback: "https://cdn.example.com/" },
    css: "https://css.example.com/",
    js: "https://cdn.example.com/",
  },
])("applies $option to styles, scripts and hydration URLs", async ({ assetsPrefix, css, js }) => {
  const fixture = getFixture("dev/react-renderer");
  onTestFinished(fixture.clean);
  await fixture.build({
    config: {
      base: "/app/",
      build: { assetsPrefix, inlineStylesheets: "never" },
      vite: { build: { assetsInlineLimit: 0 } },
    },
  });
  const { render } = await fixture.startProdServer();
  const result = await render({ component: "assets" });
  assert("content" in result && result.status === 200);
  expect(result.content).toContain(`href="${css}_astro/`);
  expect(result.content).toContain(`src="${js}_astro/`);
  expect(result.content).toContain(`component-url="${js}_astro/`);
  expect(result.content).toContain(`renderer-url="${js}_astro/`);

  const partial = await render({ component: "assets", partial: true });
  assert(partial.status === 200);
  expect(partial.head.join("")).toContain(`href="${css}_astro/`);
  expect(partial.content).toContain(`src="${js}_astro/`);
  expect(partial.content).toContain(`component-url="${js}_astro/`);
  expect(partial.content).toContain(`renderer-url="${js}_astro/`);
});

it("matches the image service's build environment when its URL base differs from the app base", async () => {
  vi.stubEnv("BASE_URL", "/");
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  const fixture = getFixture("dev/config-restart");
  onTestFinished(fixture.clean);
  await fixture.build({
    config: {
      base: "/app",
      image: { endpoint: { entrypoint: "./src/image.ts", route: "/custom" } },
    },
  });
  const { handleAssetRequest } = await fixture.startProdServer();
  const get = (path: string) => handleAssetRequest(new Request("https://example.com" + path));
  expect(await (await get("/_image"))?.text()).toBe("custom image");
  expect(await get("/app/_image")).toBeUndefined();
  expect(await get("/custom")).toBeUndefined();
});
