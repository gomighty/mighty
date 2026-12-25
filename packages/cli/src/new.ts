import { randomBytes } from "node:crypto";
import { cp, mkdir, readdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";

import { confirm, isCancel, select, text } from "@clack/prompts";

import { version } from "../package.json";
import { run } from "./commands";
import { adapterName, adapters, type Project } from "./project";

async function cloudflare(root: string, name: string, hono: boolean) {
  const renderer = name + "-pages";
  const worker = {
    name,
    main: hono ? "app.ts" : "worker.ts",
    compatibility_date: "2026-12-01",
    services: [{ binding: "GOMIGHTY_RENDERER", service: renderer }],
    // Keep the same local D1 database after a production database_id is configured.
    ...(hono && {
      d1_databases: [{ binding: "DB", database_name: name + "-db", preview_database_id: "DB" }],
    }),
  };
  const save = (file: string, data: unknown) =>
    writeFile(path.join(root, file), JSON.stringify(data, null, 2) + "\n");
  if (!hono)
    await writeFile(
      path.join(root, "worker.ts"),
      'export { default } from "@gomighty/cli/worker";\n',
    );
  await writeFile(
    path.join(root, "astro/cloudflare.config.ts"),
    `import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "${renderer}",
    compatibilityDate: "${worker.compatibility_date}",
    entrypoint: "@gomighty/core/cloudflare",
    assets: { htmlHandling: "none" },
  },
});
`,
  );
  await save("development.json", null);
  await save("wrangler.dev.jsonc", { ...worker, alias: { "mighty-build": "./development.json" } });
  await save("wrangler.jsonc", {
    ...worker,
    alias: { "mighty-build": "./astro/dist/mighty/build.json" },
    assets: {
      directory: "./astro/dist/mighty/assets",
      binding: "ASSETS",
      run_worker_first: ["/*", "!/_astro/*"],
      html_handling: "none",
      not_found_handling: "none",
    },
  });
}

// The repository's launcher supplies packed artifacts, so a checkout works before publication.
async function packages(root: string, hono: boolean) {
  const directory = process.env.MIGHTY_PACKAGES;
  const names = hono ? ["cli", "core", "hono"] : ["cli", "core"];
  const entries = await Promise.all(
    names.map(async (pkg) => {
      const name = "@gomighty/" + pkg;
      if (!directory) return [name, version];
      const filename = `gomighty-${pkg}-${version}.tgz`;
      const file = ".mighty/" + filename;
      await cp(path.join(directory, filename), path.join(root, file));
      return [name, "file:" + file];
    }),
  );
  return Object.fromEntries(entries);
}

async function scaffold(root: string, project: Project) {
  const templates = path.join(import.meta.dirname, "templates");
  const name = path
    .basename(path.resolve(root))
    .toLowerCase()
    .replaceAll(/[^a-z0-9-]/g, "-");
  if (!/^[a-z][a-z0-9-]*[a-z0-9]$|^[a-z]$/.test(name))
    throw new Error(
      "Choose a directory name starting with a letter and ending with a letter or digit.",
    );
  await mkdir(root, { recursive: true });
  if ((await readdir(root)).length) throw new Error(`Directory is not empty: ${root}`);
  const { adapter, workers } = project;
  const hono = adapter === "hono";
  await cp(path.join(templates, "common"), root, { recursive: true });
  await cp(path.join(templates, adapter), root, { recursive: true });
  if (hono)
    await cp(path.join(templates, workers ? "hono-workers" : "hono-node"), root, {
      recursive: true,
    });
  await cp(path.join(templates, workers ? "workers" : "node"), root, { recursive: true });
  const files = await readdir(root, { recursive: true });
  await Promise.all(
    files
      .filter((file) => file.endsWith(".tmpl"))
      .map((file) => rename(path.join(root, file), path.join(root, file.slice(0, -5)))),
  );
  if (workers) await cloudflare(root, name, hono);
  if (hono) {
    const file = workers ? ".dev.vars" : ".env";
    const secret = randomBytes(32).toString("hex");
    await writeFile(path.join(root, file), "BETTER_AUTH_SECRET=" + secret + "\n", { mode: 0o600 });
    await writeFile(path.join(root, file + ".example"), "BETTER_AUTH_SECRET=\n");
  } else if (adapter !== "laravel-php") {
    const storage =
      adapter === "laravel-go"
        ? "DATABASE_URL=sqlite:storage/database.sqlite\nCACHE_STORE=database\n"
        : "DB_CONNECTION=sqlite\nDATABASE_URL=sqlite://storage/app.sqlite?mode=rwc\nCACHE_STORE=database\n";
    const env = "APP_ENV=local\nAPP_KEY=\nSESSION_DRIVER=database\n" + storage;
    await writeFile(path.join(root, ".env.example"), env);
    await writeFile(
      path.join(root, ".env"),
      env.replace("APP_KEY=", `APP_KEY=base64:${randomBytes(32).toString("base64")}`),
      { mode: 0o600 },
    );
  }
  await writeFile(
    path.join(root, ".gitignore"),
    `node_modules/
.astro/
dist/
.dev.vars*
!.dev.vars.example
*.sqlite*
.env
.cloudflare/
.wrangler/
vendor/
target/
/build/
/bootstrap/cache/
/storage/
`,
  );
  const manifest = {
    name,
    private: true,
    type: "module",
    mighty: {
      ...project,
      ...(workers &&
        hono && {
          prepareLocal: [
            "wrangler",
            "d1",
            "migrations",
            "apply",
            "DB",
            "--config",
            "wrangler.dev.jsonc",
            "--local",
            "--force",
          ],
        }),
    },
    scripts: {
      dev: "mighty dev",
      build: "mighty build",
      preview: "mighty preview",
      deploy: "mighty deploy",
      ...(!workers && { start: "mighty start" }),
    },
    devDependencies: {
      "@types/node": "^24",
      ...(workers && hono && { "@cloudflare/workers-types": "5.20261208.1" }),
    },
    // Keep SVGO’s selector dependencies on patched versions.
    overrides: { svgo: { "css-what": "8.1.0", "css-select": "7.0.0" } },
    dependencies: {
      ...(await packages(root, hono)),
      astro: "7.5.0",
      vite: "8.4.5",
      "@fontsource-variable/space-grotesk": "5.3.1",
      ...(hono && { hono: "4.13.28", "better-auth": "1.7.31" }),
      ...(workers && { "@astrojs/cloudflare": "15.0.0", cf: "1.1.0", wrangler: "4.173.1" }),
    },
  };
  await writeFile(path.join(root, "package.json"), JSON.stringify(manifest, null, 2) + "\n");
  await writeFile(
    path.join(root, "tsconfig.json"),
    JSON.stringify(
      {
        extends: "astro/tsconfigs/strict",
        include: ["astro/.astro/types.d.ts", "astro/src/**/*", "*.ts"],
        compilerOptions: {
          allowImportingTsExtensions: true,
          ...(workers && { customConditions: ["workerd"] }),
          ...(workers && hono && { types: ["@cloudflare/workers-types", "node"] }),
        },
      },
      null,
      2,
    ) + "\n",
  );
}

export async function create(
  directory: string | undefined,
  selection: string | undefined,
  workers: boolean | undefined,
  install: boolean,
) {
  const root =
    directory ??
    (await text({
      message: "Where should we create your app?",
      defaultValue: "my-app",
      placeholder: "my-app",
    }));
  if (isCancel(root)) return;
  const name =
    selection ??
    (await select({
      message: "Which backend?",
      options: Object.entries(adapters).map(([value, label]) => ({ value, label })),
    }));
  if (isCancel(name)) return;
  const adapter = adapterName(name);
  const cloud =
    workers ??
    (selection
      ? false
      : await confirm({ message: "Render on Cloudflare Workers?", initialValue: false }));
  if (isCancel(cloud)) return;
  await scaffold(root, { adapter, workers: cloud });
  if (install) {
    await run(["npm", "install"], root);
    if (adapter === "laravel-php") await run(["composer", "install", "--no-interaction"], root);
  }
  console.log(
    `\n${adapters[adapter]} + Astro · ${cloud ? "Cloudflare Workers" : "Node.js"}\n\n  cd ${root}`,
  );
  if (!install)
    console.log("  npm install" + (adapter === "laravel-php" ? "\n  composer install" : ""));
  console.log("  npm run dev\n\nOpen /register to create your first account.\n");
}
