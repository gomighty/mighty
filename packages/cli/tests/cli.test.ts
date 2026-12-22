import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { describe, expect, it, onTestFinished } from "vite-plus/test";

const execute = promisify(execFile);
const bin = path.resolve(import.meta.dirname, "../dist/mighty.mjs");

async function fixture() {
  const cwd = await mkdtemp(path.join(tmpdir(), "mighty-"));
  onTestFinished(() => rm(cwd, { recursive: true, force: true }));
  const dir = path.join(cwd, "node_modules/.bin");
  return {
    async tool(name: string, script: string) {
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, name), "#!/usr/bin/env node\n" + script + "\n", {
        mode: 0o755,
      });
    },
    run: (...args: string[]) => execute(process.execPath, [bin, ...args], { cwd }),
    read: (filename: string) => readFile(path.join(cwd, filename), "utf8"),
    write: (filename: string, value: string) => writeFile(path.join(cwd, filename), value),
  };
}

describe.each([
  ["hono", "app.ts"],
  ["laravel-go", "routes/web.go"],
  ["laravel-php", "routes/web.php"],
  ["laravel-rust", "src/routes/web.rs"],
] as const)("%s starter", (adapter, route) => {
  async function generate(workers: boolean) {
    const app = await fixture();
    await app.run(
      "new",
      "demo",
      "--adapter",
      adapter,
      "--no-install",
      ...(workers ? ["--workers"] : []),
    );
    const pkg = JSON.parse(await app.read("demo/package.json"));
    expect(pkg.mighty).toEqual({ adapter, workers });
    expect(pkg.scripts.dev).toBe("mighty dev");
    expect(await app.read("demo/" + route)).toContain("index");
    expect(await app.read("demo/astro/src/pages/index.astro")).toContain("getContext()");
    return app;
  }

  it("generates a Node project with the backend and Astro adapter", async () => {
    const app = await generate(false);
    expect(await app.read("demo/astro/astro.config.ts")).toContain("@gomighty/core/node/adapter");
  });
  it("generates connected Workers with private HTML and live development routes", async () => {
    const app = await generate(true);
    const worker = JSON.parse(await app.read("demo/wrangler.jsonc"));
    expect(worker.assets.run_worker_first).toEqual(["/*", "!/_astro/*"]);
    expect(worker.alias["mighty-build"]).toBe("./astro/dist/mighty/build.json");
    expect(await app.read("demo/wrangler.dev.jsonc")).toContain("./development.json");
    expect(await app.read("demo/astro/cloudflare.config.ts")).toContain(worker.services[0].service);
  });
});

it.each(["laravel-php", "laravel-rust", "laravel-go"])(
  "packages the native adapter in %s",
  async (adapter) => {
    const app = await fixture();
    await app.run("new", "demo", "--adapter", adapter, "--no-install");
    expect(await app.read("demo/mighty/LICENSE")).toContain("MIT");
    expect(await app.read("demo/.env.example")).toContain("APP_KEY=\n");
  },
);

it("leaves existing projects alone and rejects unknown adapters", async () => {
  const app = await fixture();
  await app.write("package.json", "existing");
  await expect(app.run("new", ".", "-a", "hono", "--no-install")).rejects.toThrow("not empty");
  await expect(app.run("new", "other", "-a", "laravel", "--no-install")).rejects.toThrow(
    "Choose an adapter",
  );
  expect(await app.read("package.json")).toBe("existing");
});

it("requires an explicit Node host command before deploying", async () => {
  const app = await fixture();
  await app.write("package.json", JSON.stringify({ mighty: { adapter: "hono" } }));
  await expect(app.run("deploy")).rejects.toThrow("mighty.deploy");
});

it("does not run a deployment hook when the build is interrupted", async () => {
  const app = await fixture();
  const deploy = [process.execPath, "-e", "require('node:fs').writeFileSync('deployed', 'yes')"];
  await app.write("package.json", JSON.stringify({ mighty: { adapter: "hono", deploy } }));
  await app.tool("astro", "process.kill(process.ppid, 'SIGTERM'); setInterval(() => {}, 5000);");
  await expect(app.run("deploy")).rejects.toMatchObject({ code: 143 });
  await expect(app.read("deployed")).rejects.toMatchObject({ code: "ENOENT" });
});

it("runs the configured host command only after a successful build, except in dry runs", async () => {
  const app = await fixture();
  const deploy = [process.execPath, "-e", "require('node:fs').appendFileSync('trace','deploy')"];
  await app.write("package.json", JSON.stringify({ mighty: { adapter: "hono", deploy } }));
  await app.tool("astro", "require('node:fs').appendFileSync('trace','build ');");
  await app.write("app.ts", "export default {};");
  await app.run("deploy", "--dry-run");
  expect(await app.read("trace")).toBe("build ");
  await app.run("deploy");
  expect(await app.read("trace")).toBe("build build deploy");
});

it("checks the public Worker before deploying the renderer and publishes in dependency order", async () => {
  const app = await fixture();
  await app.write("package.json", JSON.stringify({ mighty: { adapter: "hono", workers: true } }));
  await app.tool("astro", "require('node:fs').mkdirSync('astro',{recursive:true});");
  await app.tool(
    "wrangler",
    "require('node:fs').appendFileSync('trace',process.argv.includes('--dry-run')?'check ':'public ');",
  );
  await app.tool(
    "cf",
    "require('node:fs').appendFileSync('../trace',process.argv.includes('--dry-run')?'check-renderer ':'renderer ');",
  );
  await app.run("deploy", "--dry-run");
  expect(await app.read("trace")).toBe("check check-renderer ");
  await app.run("deploy");
  expect(await app.read("trace")).toBe("check check-renderer check renderer public ");
  await app.tool("wrangler", "process.exitCode = 1;");
  await expect(app.run("deploy")).rejects.toThrow("wrangler exited with 1");
  expect(await app.read("trace")).toBe("check check-renderer check renderer public ");
});
