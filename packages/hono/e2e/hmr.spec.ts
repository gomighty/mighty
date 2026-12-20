import { readFile, writeFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

test("loads an imported image through Hono", async ({ page }) => {
  await page.goto(`${process.env.HONO_ORIGIN}/show/image`);
  const image = page.getByRole("img", { name: "Sample" });
  await expect(image).toHaveAttribute("src", /^\/@fs\//);
  await expect(image).toHaveJSProperty("naturalWidth", 96);
});

test("updates styles through Hono without reloading the page", async ({ page }) => {
  const file = "fixtures/cloudflare/astro/src/pages/hello.astro";
  const source = await readFile(file, "utf8");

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
  } finally {
    await writeFile(file, source);
  }
});

test("forwards editor requests to Vite through Hono", async ({ request }) => {
  const response = await request.get(`${process.env.HONO_ORIGIN}/__open-in-editor`);
  expect(response.status()).toBe(500);
  expect(await response.text()).toContain('required query param "file"');
});

test("serves optimized images from the application base through Hono", async ({
  page,
  request,
}) => {
  await page.goto(`${process.env.HONO_ORIGIN}/show/optimized`);
  const image = page.getByRole("img", { name: "Preview" });
  await expect(image).toHaveAttribute("src", /^\/app\/_image\?/);
  await expect(image).toHaveJSProperty("naturalWidth", 48);
  const src = await image.getAttribute("src");
  const response = await request.get(`${process.env.HONO_ORIGIN}${src}`);
  expect(response.headers()["content-type"]).toBe("image/webp");
  expect((await response.body()).toString("ascii", 8, 12)).toBe("WEBP");
  expect((await request.get(`${process.env.HONO_ORIGIN}/__mighty__/missing.js`)).status()).toBe(
    404,
  );
});
