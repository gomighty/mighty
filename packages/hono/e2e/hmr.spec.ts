import { readFile, writeFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

test("passes partial rendering errors to Hono", async ({ request }) => {
  const response = await request.get(`${process.env.HONO_ORIGIN}/show/error?partial=1`);
  expect(response.status()).toBe(500);
  expect(await response.text()).toBe("Page failed");
});

test("loads imported and optimized images through Hono", async ({ page }) => {
  const optimized = page.waitForResponse(/\/app\/_image\?/);
  await page.goto(`${process.env.HONO_ORIGIN}/show/image`);
  const image = page.getByRole("img", { name: "Sample" });
  await expect(image).toHaveAttribute("src", /^\/@fs\//);
  await expect(image).toHaveJSProperty("naturalWidth", 96);
  expect((await optimized).status()).toBe(200);
});

test("updates styles through Hono without reloading the page", async ({ page }) => {
  const file = "fixtures/cloudflare/astro/src/pages/hello.astro";
  const source = await readFile(file, "utf8");
  const sockets: URL[] = [];
  page.on("websocket", (socket) => sockets.push(new URL(socket.url())));

  await Promise.all([
    page.waitForEvent("console", (message) => message.text() === "[vite] connected."),
    page.goto(`${process.env.HONO_ORIGIN}/show/hello`),
  ]);

  const paragraph = page.locator("p");
  await expect(paragraph).toHaveCSS("color", "rgb(255, 99, 71)");

  let reloaded = false;
  page.on("framenavigated", () => {
    reloaded = true;
  });

  try {
    await writeFile(file, source.replace("tomato", "teal"));

    await expect(paragraph).toHaveCSS("color", "rgb(0, 128, 128)");
    expect(reloaded).toBe(false);
    expect(sockets).toHaveLength(1);
    expect(sockets[0]?.host).toBe(new URL(page.url()).host);
    expect(sockets[0]?.pathname).toBe("/__mighty__/hmr");
  } finally {
    await writeFile(file, source);
  }
});

test("forwards editor requests to Vite through Hono", async ({ request }) => {
  const response = await request.get(`${process.env.HONO_ORIGIN}/__open-in-editor`);
  expect(response.status()).toBe(500);
  expect(await response.text()).toContain('required query param "file"');
});
