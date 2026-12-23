import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";

import { type Process, freePort, portNumber, reservePort, run, supervise } from "./commands";
import { native, type Project } from "./project";
import { renderPath } from "./sidecar";
import { deployWorkers, workers } from "./workers";

export async function build(project: Project) {
  await run(["astro", "build", "--root", "astro"]);
  if (project.workers) {
    await mkdir("astro/dist/mighty/assets", { recursive: true });
    await run(["wrangler", "deploy", "--config", "wrangler.jsonc", "--dry-run"]);
  } else if (project.adapter === "hono") await run([process.execPath, "--check", "app.ts"]);
  if (project.adapter !== "hono") await run(native[project.adapter].build);
}

export async function deploy(project: Project, dryRun: boolean) {
  if (!project.workers && !project.deploy) {
    const hint = 'Set mighty.deploy in package.json to your host command, e.g. ["fly", "deploy"].';
    if (!dryRun) throw new Error(hint);
    console.log(hint);
  }
  await build(project);
  if (project.workers) await deployWorkers(dryRun);
  if (project.deploy) {
    if (dryRun) console.log("Would run", ...project.deploy);
    else await run(project.deploy);
  }
}

export async function local(project: Project, dev: boolean, requested: number, strict = false) {
  await using reservation = await reservePort(requested, strict);
  const port = portNumber(reservation);
  if (port !== requested)
    console.log(`Port ${requested} is in use. Using http://127.0.0.1:${port} instead.`);
  if (project.prepareLocal) await run(project.prepareLocal);
  const tasks: Process[] = [];
  const env: NodeJS.ProcessEnv = {
    NODE_ENV: dev ? "development" : "production",
    PORT: String(port),
  };
  if (project.adapter !== "hono") {
    const readyPort = await freePort();
    tasks.push({ command: native[project.adapter].serve(dev, readyPort), readyPort });
    env.MIGHTY_BACKEND = `http://127.0.0.1:${readyPort}`;
    env.MIGHTY_TOKEN = randomBytes(32).toString("hex");
    env.MIGHTY_URL = `http://127.0.0.1:${port}${renderPath}`;
    env.SERVER_PORT = String(readyPort);
    env.SERVER_HOST = "127.0.0.1";
  }
  if (project.workers) {
    env.CLOUDFLARE_DEV_REGISTRY_PATH = path.resolve(".wrangler/dev-registry");
    env.ASTRO_DEV_BACKGROUND = "0";
    env.CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV = "false";
    tasks.push(...(await workers(dev, reservation, env.MIGHTY_BACKEND, env.MIGHTY_TOKEN)));
  } else {
    if (dev) env.MIGHTY_HMR_PORT = String(await freePort());
    tasks.push({
      reservation,
      command: [
        process.execPath,
        ...(dev && project.adapter === "hono" ? ["--watch"] : []),
        path.join(import.meta.dirname, "serve.mjs"),
        String(port),
      ],
    });
  }
  await supervise(tasks, env);
}
