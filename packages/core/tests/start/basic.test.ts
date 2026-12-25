import { readFile, rm } from "node:fs/promises";
import path from "node:path";

import { getFixture } from "@tests/fixture";
import { getContentFromMatchingTags, getMatchingTags } from "@tests/utils";
import { afterEach, assert, beforeEach, describe, expect, it } from "vite-plus/test";

describe("start basic fixture", () => {
  let fixture: ReturnType<typeof getFixture>;

  beforeEach(() => {
    fixture = getFixture("start/basic");
  });

  afterEach(async () => {
    await fixture.clean();
  });

  it("can render a prerendered page", async () => {
    await fixture.build();
    const { render } = await fixture.startProdServer();

    const response = await render({
      component: "index",
    });
    expect(response).toEqual({ status: 200, content: "<!DOCTYPE html><p>Hello World!</p>" });
  });

  it("serves a fully prerendered build without a server entry", async () => {
    await fixture.build();
    await rm(path.join(fixture.outDir, "server"), { recursive: true, force: true });
    const app = await fixture.startProdServer();
    await expect(
      app.handleAssetRequest(new Request("https://example.org/src/_image")),
    ).resolves.toBeUndefined();
    const { content } = await app.render({ component: "imgTag" });
    const src = content.match(/<img src="([^"]+)"/)?.[1];
    assert(src);
    expect(await readFile(path.join(fixture.outDir, "client", src))).toEqual(
      await readFile(path.join(fixture.fixtureRoot, "src/assets/sample.png")),
    );
    await expect(app.render({ component: "missing" })).resolves.toMatchObject({ status: 404 });
  });

  it("rejects missing HTML without falling back to the renderer", async () => {
    await fixture.build();
    const { render } = await fixture.startProdServer();
    await rm(path.join(fixture.outDir, "client/index.html"));
    await expect(render({ component: "index" })).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("can render an on-demand page", async () => {
    await fixture.build({ config: { output: "server" } });
    const { render } = await fixture.startProdServer();

    const response = await render({
      component: "page",
      partial: false,
    });
    expect(response).toEqual({
      status: 200,
      content:
        '<!DOCTYPE html><html lang="en"><head></head><body><p>Hello World!</p></body></html>',
    });
  });

  it("can render an img tag and serve images", async () => {
    await fixture.build({ config: { output: "server" } });
    const { render } = await fixture.startProdServer();

    const response = await render({
      component: "imgTag",
      partial: true,
    });
    expect(response.status).toBe(200);

    const imageSrc = response.content.match(
      /<img src="([^"]+)" width="96" height="96" alt="">/,
    )?.[1];
    assert(typeof imageSrc === "string");
    expect(imageSrc).toMatch(/^\/_astro\//);

    await expect(readFile(path.join(fixture.outDir, "client", imageSrc), "utf-8")).resolves.toBe(
      await readFile(path.join(fixture.fixtureRoot, "src", "assets", "sample.png"), "utf-8"),
    );
  });

  it("can render a prerendered page with inline styles", async () => {
    await fixture.build({
      config: {
        output: "static",
        vite: { build: { assetsInlineLimit: 4096 } },
      },
    });
    const { render } = await fixture.startProdServer();

    const response = await render({
      component: "styles",
      partial: false,
    });
    expect(response.status).toBe(200);
    const output = response.content;

    const styleContent = getContentFromMatchingTags({
      html: output,
      tag: "style",
      fragment: false,
    });
    expect(styleContent.length).toBe(1);
    expect(styleContent[0]).toMatch(/p\[data-astro-cid-.+\]\{color:red\}/);
  });

  it("can render a prerendered page with external styles", async () => {
    await fixture.build({
      config: { output: "static", vite: { build: { assetsInlineLimit: 0 } } },
    });
    const { render } = await fixture.startProdServer();

    const response = await render({
      component: "styles",
      partial: false,
    });
    expect(response.status).toBe(200);
    const output = response.content;

    const matchingTags = getMatchingTags({
      html: output,
      tag: "link",
      fragment: false,
    });
    expect(matchingTags.length).toBe(1);

    const linkHref = matchingTags[0]?.properties.href;
    assert(typeof linkHref === "string");
    expect(linkHref).toMatch(/_astro\/.+\.css/);

    await expect(readFile(path.join(fixture.outDir, "client", linkHref), "utf-8")).resolves.toMatch(
      /p\[data-astro-cid-.+\]\{color:red\}/,
    );
  });

  it("can render an on-demand page with inline styles", async () => {
    await fixture.build({
      config: {
        output: "server",
        vite: { build: { assetsInlineLimit: 4096 } },
      },
    });
    const { render } = await fixture.startProdServer();

    const response = await render({
      component: "styles",
      partial: false,
    });
    expect(response.status).toBe(200);

    const styleContent = getContentFromMatchingTags({
      html: response.content,
      tag: "style",
      fragment: false,
    });
    expect(styleContent.length).toBe(1);
    expect(styleContent[0]).toMatch(/p\[data-astro-cid-.+\]\{color:red\}/);
  });

  it("can render an on-demand page with external styles", async () => {
    await fixture.build({
      config: { output: "server", vite: { build: { assetsInlineLimit: 0 } } },
    });
    const { render } = await fixture.startProdServer();

    const response = await render({
      component: "styles",
      partial: false,
    });
    expect(response.status).toBe(200);

    const matchingTags = getMatchingTags({
      html: response.content,
      tag: "link",
      fragment: false,
    });
    expect(matchingTags.length).toBe(1);

    const linkHref = matchingTags[0]?.properties.href;
    assert(typeof linkHref === "string");
    expect(linkHref).toMatch(/_astro\/.+\.css/);

    await expect(readFile(path.join(fixture.outDir, "client", linkHref), "utf-8")).resolves.toMatch(
      /p\[data-astro-cid-.+\]\{color:red\}/,
    );
  });

  it("can render a prerendered page with an inline script", async () => {
    await fixture.build({
      config: {
        output: "static",
        vite: { build: { assetsInlineLimit: 4096 } },
      },
    });
    const { render } = await fixture.startProdServer();

    const response = await render({
      component: "scriptTag",
      partial: false,
    });
    expect(response.status).toBe(200);
    const output = response.content;

    expect(output).toContain('<script type="module">');
    expect(output).toContain("Hello World!");
    expect(output).toContain("console.log");
    expect(output).toContain("</script>");
  });

  it("can render a prerendered page with an external script", async () => {
    await fixture.build({
      config: { output: "static", vite: { build: { assetsInlineLimit: 0 } } },
    });
    const { render } = await fixture.startProdServer();

    const response = await render({
      component: "scriptTag",
      partial: false,
    });
    expect(response.status).toBe(200);
    const output = response.content;

    const matchingTags = getMatchingTags({
      html: output,
      tag: "script",
      fragment: false,
    });
    expect(matchingTags.length).toBe(1);

    const scriptSrc = matchingTags[0]?.properties.src;
    assert(typeof scriptSrc === "string");
    expect(scriptSrc).toMatch(/_astro\/.+\.js/);

    const scriptContent = await readFile(path.join(fixture.outDir, "client", scriptSrc), "utf-8");
    expect(scriptContent).toContain("Hello World!");
    expect(scriptContent).toContain("console.log");
  });

  it("can render an on-demand page with an inline script", async () => {
    await fixture.build({
      config: {
        output: "server",
        vite: { build: { assetsInlineLimit: 4096 } },
      },
    });
    const { render } = await fixture.startProdServer();

    const response = await render({
      component: "scriptTag",
      partial: false,
    });
    expect(response.status).toBe(200);

    expect(response.content).toContain('<script type="module">');
    expect(response.content).toContain("Hello World!");
    expect(response.content).toContain("console.log");
    expect(response.content).toContain("</script>");
  });

  it("can render an on-demand page with an external script", async () => {
    await fixture.build({
      config: { output: "server", vite: { build: { assetsInlineLimit: 0 } } },
    });
    const { render } = await fixture.startProdServer();

    const response = await render({
      component: "scriptTag",
      partial: false,
    });
    expect(response.status).toBe(200);

    const matchingTags = getMatchingTags({
      html: response.content,
      tag: "script",
      fragment: false,
    });
    expect(matchingTags.length).toBe(1);

    const scriptSrc = matchingTags[0]?.properties.src;
    assert(typeof scriptSrc === "string");
    expect(scriptSrc).toMatch(/_astro\/.+\.js/);

    const scriptContent = await readFile(path.join(fixture.outDir, "client", scriptSrc), "utf-8");
    expect(scriptContent).toContain("Hello World!");
    expect(scriptContent).toContain("console.log");
  });

  it.each([
    [
      "directory format with base",
      { base: "/app" },
      [
        ["page", "page/index.html"],
        ["404/index", "404.html"],
      ],
    ],
    [
      "file format with base",
      { base: "/app/", build: { format: "file" } },
      [["page", "page.html"]],
    ],
    [
      "preserve format",
      { build: { format: "preserve" } },
      [
        ["page", "page.html"],
        ["nested/index", "nested/index.html"],
        ["404/index", "404/index.html"],
      ],
    ],
  ] as const)("serves the original client HTML with %s", async (_, config, cases) => {
    await fixture.build({ config });
    const { render } = await fixture.startProdServer();

    await Promise.all(
      cases.map(async ([component, file]) => {
        const content = await readFile(path.join(fixture.outDir, "client", file), "utf8");
        expect(content).toContain("<p>");
        await expect(render({ component })).resolves.toEqual({ status: 200, content });
      }),
    );
  });

  it("reads HTML from the configured client directory", async () => {
    const build = { client: "./custom/client" };
    await fixture.build({ config: { build } });
    const { render } = await fixture.startProdServer({ config: { build } });
    const content = await readFile(path.join(fixture.outDir, "custom/client/index.html"), "utf8");
    await expect(render({ component: "index" })).resolves.toEqual({ status: 200, content });
  });

  it("loads a custom server directory and nested entrypoint", async () => {
    const build = { server: "./custom/server", serverEntry: "nested/main.mjs" };
    await fixture.build({ config: { output: "server", build } });
    const { render } = await fixture.startProdServer({ config: { build } });

    const response = await render({ component: "index" });
    expect(response).toMatchObject({ status: 200 });
  });

  it("cannot start a prod server without building", async () => {
    await expect(fixture.startProdServer()).rejects.toThrow("Did you build your project?");
  });
});
