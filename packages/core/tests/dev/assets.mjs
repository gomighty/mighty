import assert from "node:assert/strict";

import { runnerImport } from "vite";

const {
  module: { createMighty },
} = await runnerImport("./src/index.ts", { configFile: false, logLevel: "error" });
let vite;
let stopped = false;
const server = await createMighty({
  mode: "development",
  config: {
    root: "./fixtures/dev/basic",
    logLevel: "error",
    vite: {
      server: { ws: false },
      plugins: [
        {
          name: "broken-asset",
          load(id) {
            if (id.endsWith("/broken.js")) throw new Error("Cannot load asset");
          },
        },
      ],
    },
    integrations: [
      {
        name: "test-lifecycle",
        hooks: {
          "astro:server:setup": ({ server: viteServer }) => {
            vite = viteServer;
          },
          "astro:server:done": () => {
            stopped = true;
          },
        },
      },
    ],
  },
});
const get = (path) => server.handleAssetRequest(new Request("http://localhost" + path));
try {
  await Promise.all(
    ["/page", "/other/__mighty__/page", "/__mighty__foo", "/__open-in-editor/other"].map(
      async (path) => assert.equal(await get(path), undefined, path),
    ),
  );
  assert.equal((await get("/__mighty__/broken.js")).status, 500);
  const editor = await get("/__open-in-editor");
  assert.equal(editor.status, 500);
  assert.match(await editor.text(), /required query param "file"/);
  await Promise.all(
    ["", "/missing.js", "/missing.css", "/missing.png"].map(async (path) => {
      assert.equal((await get("/__mighty__" + path)).status, 404, path);
    }),
  );
  async function checkServer() {
    assert.equal((await get("/__mighty__/@vite/client")).status, 200);
    assert.equal((await get("/__mighty__/page")).status, 404);
    assert.equal((await server.render({ component: "page" })).status, 200);
  }
  await checkServer();
  await vite.restart();
  await checkServer();
} finally {
  await server.stop();
}
assert.ok(stopped);
