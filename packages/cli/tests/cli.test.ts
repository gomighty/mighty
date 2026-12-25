import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { describe, expect, it, onTestFinished } from "vite-plus/test";

import { portNumber, reservePort } from "../src/commands";

const execute = promisify(execFile);
const bin = path.resolve(import.meta.dirname, "../dist/mighty.mjs");
const listen = (port: string) =>
  `require("node:net").createServer().listen(Number(${port}), "127.0.0.1");`;

async function fixture(env: NodeJS.ProcessEnv = {}) {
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
    run: (...args: string[]) =>
      execute(process.execPath, [bin, ...args], { cwd, env: { ...process.env, ...env } }),
    read: (filename: string) => readFile(path.join(cwd, filename), "utf8"),
    async write(filename: string, value: string) {
      const file = path.join(cwd, filename);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, value);
    },
  };
}

// Leave a listener on an OS-assigned port and check that its successor is free.
async function occupiedPort(): Promise<number> {
  const server = await reservePort();
  onTestFinished(() => server[Symbol.asyncDispose]());
  const port = portNumber(server);
  if (port === 65535) return occupiedPort();
  await using next = await reservePort(port + 1);
  return portNumber(next) === port + 1 ? port : occupiedPort();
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
    expect(pkg.mighty).toMatchObject({ adapter, workers });
    expect(pkg.scripts.dev).toBe("mighty dev");
    expect(await app.read("demo/" + route)).toContain("index");
    expect(await app.read("demo/astro/src/context.ts")).toContain("getContext()");
    const layout = await app.read("demo/astro/src/layouts/Page.astro");
    expect(layout).toContain('transition:animate="none"');
    expect(layout).toContain('<ClientRouter fallback="swap" />');
    expect(await app.read("demo/astro/src/pages/dashboard.astro")).toContain('action="/tasks"');
    expect(await app.read("demo/astro/src/pages/settings.astro")).toContain(
      'action="/settings/password"',
    );
    expect(await app.read("demo/astro/src/components/Credentials.astro")).toContain(
      'name="_token"',
    );
    expect(await app.read("demo/astro/src/pages/register.astro")).toContain("Credentials");
    expect(await app.read("demo/astro/src/pages/login.astro")).toContain("Credentials");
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

it("provisions independent local Hono secrets and applies migrations to local D1 only", async () => {
  const app = await fixture();
  await app.run("new", "demo", "-a", "hono", "--workers", "--no-install");
  await app.run("new", "node", "-a", "hono", "--no-install");
  const worker = JSON.parse(await app.read("demo/wrangler.jsonc"));
  const development = JSON.parse(await app.read("demo/wrangler.dev.jsonc"));
  expect(worker.d1_databases[0]).toEqual({
    binding: "DB",
    database_name: "demo-db",
    preview_database_id: "DB",
  });
  expect(development.d1_databases).toEqual(worker.d1_databases);
  expect(JSON.parse(await app.read("demo/package.json")).mighty.prepareLocal).toContain("--local");
  expect(await app.read("demo/migrations/0001_auth.sql")).toContain('create table "user"');
  expect(await app.read("node/migrations/0002_tasks.sql")).toContain("CREATE TABLE tasks");
  const secret = await app.read("demo/.dev.vars");
  expect(secret).toMatch(/^BETTER_AUTH_SECRET=[a-f0-9]{64}\n$/);
  expect(await app.read("node/.env")).not.toBe(secret);
  expect(await app.read("demo/.dev.vars.example")).toBe("BETTER_AUTH_SECRET=\n");
});

it("leaves existing projects alone and rejects unknown adapters", async () => {
  const app = await fixture();
  await app.write("package.json", "existing");
  await expect(app.run("new", ".", "-a", "hono", "--no-install")).rejects.toThrow("not empty");
  await expect(app.run("new", "other", "-a", "laravel", "--no-install")).rejects.toThrow(
    "Choose an adapter",
  );
  expect(await app.read("package.json")).toBe("existing");
});

it("uses the next port for both Wrangler and Laravel's render URL in dev", async () => {
  const port = await occupiedPort();
  const app = await fixture();
  await app.write(
    "package.json",
    JSON.stringify({ mighty: { adapter: "laravel-rust", workers: true } }),
  );
  const portArg = "process.argv[process.argv.indexOf('--port') + 1]";
  await app.tool(
    "cargo",
    "console.log(process.env.MIGHTY_URL);" + listen("process.env.SERVER_PORT"),
  );
  await app.tool("astro", listen(portArg));
  await app.tool("wrangler", `console.log("wrangler", ${portArg});`);
  const { stdout } = await app.run("dev", "--port", String(port));
  expect(stdout).toContain(`Port ${port} is in use`);
  expect(stdout).toContain(`http://127.0.0.1:${port + 1}/__mighty__/render`);
  expect(stdout).toContain(`wrangler ${port + 1}`);
});

async function builtApp(port: number) {
  const app = await fixture({ PORT: String(port), HOST: "127.0.0.1" });
  await app.write("package.json", JSON.stringify({ type: "module", mighty: { adapter: "hono" } }));
  await app.write("astro/dist/mighty/build.json", "{}");
  await app.write("app.ts", "export default { fetch: () => new Response('ok') };");
  return app;
}

it("starts a Node preview on the next port when PORT is occupied", async () => {
  const port = await occupiedPort();
  const app = await builtApp(port);
  const preview = app.run("preview");
  onTestFinished(() => {
    preview.child.kill();
  });
  preview.child.stdout?.on("data", (chunk) => {
    if (String(chunk).includes("Mighty listening on")) preview.child.kill();
  });
  await expect(preview).rejects.toMatchObject({
    code: 143,
    stdout: expect.stringContaining(`Mighty listening on http://127.0.0.1:${port + 1}`),
  });
});

it("keeps the configured port in production", async () => {
  const app = await builtApp(await occupiedPort());
  await expect(app.run("start")).rejects.toMatchObject({
    code: 1,
    stderr: expect.stringContaining("EADDRINUSE"),
  });
});

it("fails on an occupied port when --strict-port is set", async () => {
  const port = await occupiedPort();
  const app = await fixture();
  await app.write("package.json", JSON.stringify({ mighty: { adapter: "hono" } }));
  await expect(app.run("dev", "-p", String(port), "--strict-port")).rejects.toMatchObject({
    code: 1,
    stderr: `Port ${port} is in use.\n`,
  });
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
