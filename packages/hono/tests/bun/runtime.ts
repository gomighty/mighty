import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";

import { mighty } from "@gomighty/hono";
import { Hono } from "hono";

assert(process.versions.bun);
const development = process.env.NODE_ENV === "development";
const server = createServer();
if (development) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
}

class Author {
  constructor(readonly name: string) {}
  displayName() {
    return this.name;
  }
}

const app = new Hono()
  .use(mighty({ config: { vite: { server: { ws: { server } } } } }))
  .onError((error, c) => c.text(error.message, 500))
  .get("/post/:name", (c) => {
    c.var.share({ author: new Author(c.req.param("name")) });
    return c.render({ page: "post", props: { published: new Date("2026-01-01") }, partial: true });
  })
  .get("/about-us", (c) => c.render({ page: "about" }))
  .get("/:page", (c) =>
    c.render({ page: c.req.param("page"), partial: c.req.query("partial") === "true" }),
  );

async function get(url: string, status = 200) {
  const response = await app.request(url);
  const text = await response.text();
  assert.equal(response.status, status, text);
  return text;
}

const html = await get("/runtime");
assert.match(html, /^<!DOCTYPE html>/);
assert(html.includes(`<p>${process.versions.bun}</p>`));
await Promise.all(
  ["Ada", "Lin"].map(async (name) => {
    assert.equal(await get(`/post/${name}`), `<p>${name}, 2026-01-01T00:00:00.000Z</p>`);
  }),
);
await get("/missing", 404);
assert.equal(await get("/error?partial=true", 500), "Render failed");
const error = await get("/error", 500);
if (development) assert.match(error, /new ErrorOverlay/);
else assert.equal(error, "Render failed");

const src = (await get("/image?partial=true")).match(/src="(\/_image\?[^"]+)"/)?.[1];
assert(src);
const image = await app.request(src.replaceAll("&amp;", "&"));
assert.equal(image.status, 200);
assert.equal(image.headers.get("content-type"), "image/webp");
assert((await image.arrayBuffer()).byteLength > 0);

if (development) {
  assert(html.includes('src="/__mighty__/@vite/client"'));
  assert.match(await get("/__mighty__/@vite/client"), /createHotContext/);
  const css = html
    .match(/src="(\/__mighty__\/src\/pages\/runtime\.astro\?[^"]+)"/)?.[1]
    ?.replaceAll("&amp;", "&");
  assert(css, html);
  const page = "astro/src/pages/runtime.astro";
  const source = await readFile(page, "utf8");
  assert.match(await get(css), /color: red/);
  const address = server.address();
  assert(address && typeof address === "object");
  const socket = new WebSocket(`ws://127.0.0.1:${address.port}/__mighty__/`, "vite-hmr");
  await new Promise<void>((resolve, reject) => {
    socket.addEventListener("error", () => reject(new Error("Vite WebSocket failed")));
    socket.addEventListener("message", ({ data }) => {
      const message = JSON.parse(data);
      if (message.type === "connected") {
        void writeFile(page, source.replace("red", "blue")).catch(reject);
      }
      if (
        message.type === "update" &&
        message.updates.some((update: { path: string }) => `/__mighty__${update.path}` === css)
      )
        resolve();
    });
  });
  assert.match(await get(css), /color: blue/);
  socket.close();
  server.close();
} else {
  const css = html.match(/href="(\/_astro\/[^"]+\.css)"/)?.[1];
  assert(css);
  assert.match(await readFile(`astro/dist/client${css}`, "utf8"), /color:red/);
  assert.match(await get("/about-us"), /Built with Node.js/);
  const prerendered = new Hono()
    .use(mighty({ config: { root: "./static" } }))
    .get("/welcome", (c) => c.render({ page: "index" }));
  const response = await prerendered.request("/welcome");
  assert.equal(response.status, 200);
  assert.equal(response.headers.has("location"), false);
  assert.match(await response.text(), /Hello World!/);
}

console.log(`Bun ${process.versions.bun} ${process.env.NODE_ENV} passed`);
process.exit(0);
