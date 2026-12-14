import { readFile, writeFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

test("reloads markup, recovers from errors and updates styles on the Hono origin", async ({
  page,
}) => {
  const origin = process.env.HONO_ORIGIN;
  if (!origin) throw new Error("Missing Wrangler URL");
  const backend = await page.request.get(origin + "/src/backend.js");
  expect(await backend.text()).toBe("backend");
  const missing = await page.request.get(origin + "/__mighty__/robots.txt");
  expect(missing.status()).toBe(404);
  const file = "fixtures/cloudflare/astro/src/pages/hello.astro";
  const source = await readFile(file, "utf8");
  const connected = () =>
    page.waitForEvent("console", (message) => message.text() === "[vite] connected.");
  const [socket] = await Promise.all([
    page.waitForEvent("websocket"),
    connected(),
    page.goto(origin + "/show/hello"),
  ]);
  expect(new URL(socket.url()).host).toBe(new URL(origin).host);
  expect(new URL(socket.url()).pathname).toBe("/__mighty__/hmr");
  await expect(page.locator("body")).toHaveAttribute("data-loaded", "yes");

  let reloads = 0;
  page.on("framenavigated", () => reloads++);
  try {
    const updated = source.replace("first", "second");
    await Promise.all([connected(), writeFile(file, updated)]);
    await expect(page.locator("p")).toContainText("second");
    expect(reloads).toBeGreaterThan(0);

    await Promise.all([
      connected(),
      writeFile(file, updated.replace("await Promise.resolve();", 'throw new Error("broken");')),
    ]);
    await expect(page.locator("vite-error-overlay")).toContainText("broken");

    await Promise.all([connected(), writeFile(file, source.replace("tomato", "teal"))]);
    await expect(page.locator("p")).toContainText("first");
    await expect(page.locator("p")).toHaveCSS("color", "rgb(0, 128, 128)");
    reloads = 0;
  } finally {
    await writeFile(file, source);
  }
  await expect(page.locator("p")).toHaveCSS("color", "rgb(255, 99, 71)");
  expect(reloads).toBe(0);
});
