import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";

import { chromium } from "playwright";

const runtime = process.env.MIGHTY_RUNTIME ?? "node";
const origin = "http://127.0.0.1:18230";
const sidecar = "http://127.0.0.1:18231";
const hot = "storage/framework/mighty.hot";
const css = "resources/astro/components/gallery.css";
const env = { ...process.env, APP_URL: "http://localhost", APP_ENV: "local", MIGHTY_URL: sidecar };
const serve = spawn(
  "php",
  [
    "-S",
    "127.0.0.1:18230",
    "../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php",
  ],
  { cwd: "public", env, stdio: ["ignore", "ignore", "pipe"] },
);
serve.stderr.on("data", (chunk) => {
  if (!chunk.toString().includes("127.0.0.1")) process.stderr.write(chunk);
});
let processHandle;

function artisan(action, success = true, extra = {}) {
  const result = spawnSync("php", ["artisan", "mighty:" + action], {
    env: { ...env, ...extra },
    encoding: "utf8",
    timeout: 30000,
  });
  const output = result.stdout + result.stderr;
  assert.equal(result.status === 0, success, output);
  return output;
}

async function start(action) {
  processHandle = spawn("php", ["artisan", "mighty:" + action, "--runtime=" + runtime], {
    env: { ...env, MIGHTY_RUNTIME: "missing-runtime" },
    stdio: ["ignore", "pipe", "inherit"],
    detached: true,
  });
  processHandle.stdout.pipe(process.stdout);
  await waitForOutput(" ready at ");
}

function waitForOutput(message) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("Missing sidecar output: " + message)),
      30000,
    );
    const onData = (chunk) => {
      if (chunk.toString().includes(message)) {
        clearTimeout(timeout);
        processHandle.stdout.off("data", onData);
        resolve();
      }
    };
    processHandle.stdout.on("data", onData);
    processHandle.once("exit", (code) => {
      clearTimeout(timeout);
      reject(new Error("Sidecar exited: " + code));
    });
  });
}

async function stop(signal = false) {
  const exited = once(processHandle, "exit", { signal: AbortSignal.timeout(20000) });
  if (signal) process.kill(-processHandle.pid, "SIGTERM");
  else assert.match(artisan("stop"), /shutdown requested/);
  const [code] = await exited;
  assert.equal(code, 0);
  assert.ok(!existsSync(hot));
}

async function exercise(browser, route, count, dev) {
  const page = await browser.newPage({
    extraHTTPHeaders: route === "/protected" ? { "X-Member": "yes" } : {},
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("requestfailed", (req) => errors.push(req.url() + " " + req.failure()?.errorText));
  page.on("response", (res) => {
    if (
      res.status() >= 400 ||
      (dev && res.url().startsWith(origin) && res.request().resourceType() !== "document")
    )
      errors.push(res.status() + " " + res.url());
  });
  const response = await page.goto(origin + route);
  assert.equal(response.status(), 200);
  const buttons = page.locator("button");
  assert.equal(await buttons.count(), count);
  await page.locator("astro-island[ssr]").first().waitFor({ state: "detached" });
  await buttons.first().click();
  if (count === 2) await buttons.last().click();
  assert.deepEqual(
    await buttons.allTextContents(),
    Array.from({ length: count }, () => "Clicks 1"),
  );
  assert.equal(await page.locator("img").count(), count * 5);
  const images = await page
    .locator("img")
    .evaluateAll((nodes) => nodes.map((node) => [node.currentSrc, node.naturalWidth]));
  for (const [src, width] of images) {
    assert.ok(width > 0, src);
    assert.equal(new URL(src).origin, dev ? sidecar : origin);
  }
  assert.equal(await page.locator("a").first().getAttribute("href"), "/application");
  if (count === 2) {
    assert.equal(
      (await page.locator("head script").allTextContents()).filter((text) =>
        text.includes("dataset.card"),
      ).length,
      1,
    );
    assert.equal(
      (await page.locator("head style").allTextContents()).filter((text) =>
        text.includes("gallery"),
      ).length,
      1,
    );
  }
  if (dev) {
    assert.equal(await page.locator('script[src*="@vite/client"]').count(), 1);
    const before = await readFile(css, "utf8");
    try {
      await writeFile(css, before.replace("12, 34, 56", "56, 34, 12"));
      await page.waitForFunction(
        () =>
          globalThis.getComputedStyle(globalThis.document.querySelector("section")).color ===
          "rgb(56, 34, 12)",
      );
      assert.equal(await buttons.first().textContent(), "Clicks 1");
    } finally {
      await writeFile(css, before);
    }
  }
  if (!dev && route !== "/protected") {
    const image = images.find(([src]) => src.includes("/_image?"));
    assert.ok(image);
    const get = await fetch(image[0]);
    const head = await fetch(image[0], { method: "HEAD" });
    assert.equal(head.status, 200);
    for (const key of ["etag", "cache-control", "content-type"]) {
      assert.ok(get.headers.has(key));
      assert.equal(head.headers.get(key), get.headers.get(key));
    }
    assert.equal((await head.arrayBuffer()).byteLength, 0);
  }
  assert.deepEqual(errors, []);
  await page.close();
}

let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
  await start("dev");
  assert.equal(await readFile(hot, "utf8"), sidecar);
  await exercise(browser, "/document", 1, true);
  await exercise(browser, "/widgets", 2, true);
  await stop(true);
  await mkdir("public/build", { recursive: true });
  await writeFile("public/build/keep.txt", "Laravel");
  artisan("build", true, { TEST_BASE: "/demo", TEST_ASSETS: "media" });
  assert.equal(await readFile("public/build/keep.txt", "utf8"), "Laravel");
  assert.ok(!existsSync("public/demo/media/private/index.html"));
  assert.ok(existsSync("bootstrap/mighty/client/media/private/index.html"));
  await start("start");
  assert.match(artisan("check"), /server entry readable/);
  assert.match(artisan("start", false), /EADDRINUSE|address already in use/i);
  await exercise(browser, "/document", 1, false);
  await exercise(browser, "/widgets", 2, false);
  const started = waitForOutput("Render started");
  const pending = fetch(sidecar + "/__mighty__/render", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ page: "slow" }),
  }).then((result) => result.json());
  await started;
  await stop(true);
  assert.match((await pending).content, /Render finished/);
  assert.match(artisan("check", false), /unreachable/);
  await exercise(browser, "/protected", 1, false);
  const entry = "bootstrap/mighty/server/entry.mjs";
  await rename(entry, entry + ".bak");
  try {
    assert.match(artisan("start", false), /server entry/);
    await writeFile(entry, 'throw new Error("Health check imported the application");');
    await start("start");
    assert.match(artisan("check"), /server entry readable/);
    await writeFile(entry, "");
    assert.match(artisan("check", false), /server entry/);
  } finally {
    await rename(entry + ".bak", entry);
  }
  await stop();
  console.log("Browser and lifecycle checks passed", runtime);
} finally {
  if (processHandle?.exitCode === null) processHandle.kill("SIGTERM");
  serve.kill();
  await browser?.close();
}
