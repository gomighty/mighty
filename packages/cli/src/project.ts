import { readFile } from "node:fs/promises";

import type { Command } from "./commands";

export const adapters = {
  hono: "Hono",
  "laravel-php": "Laravel PHP",
  "laravel-rust": "Laravel Rust",
  "laravel-go": "Laravel Go",
};

export type Adapter = keyof typeof adapters;
export type Project = {
  adapter: Adapter;
  workers?: boolean;
  prepareLocal?: Command;
  deploy?: Command;
};

function isAdapter(name: string): name is Adapter {
  return Object.hasOwn(adapters, name);
}

export function adapterName(name: string): Adapter {
  if (!isAdapter(name)) throw new Error(`Choose an adapter: ${Object.keys(adapters).join(", ")}`);
  return name;
}

export async function readProject(): Promise<Project> {
  const { mighty }: { mighty?: Project } = JSON.parse(await readFile("package.json", "utf8"));
  if (!mighty)
    throw new Error('Add "mighty": { "adapter": "hono" } to package.json or run mighty new.');
  adapterName(mighty.adapter);
  return mighty;
}

type Native = Exclude<Adapter, "hono">;
export const native: Record<
  Native,
  { build: Command; serve: (dev: boolean, port: number) => Command }
> = {
  "laravel-php": {
    build: ["composer", "install", "--no-interaction", "--optimize-autoloader"],
    serve: (_, port) => [
      "php",
      "artisan",
      "serve",
      "--no-reload",
      "--host=127.0.0.1",
      `--port=${port}`,
    ],
  },
  "laravel-rust": {
    build: ["cargo", "build", "--release"],
    serve: (dev) => (dev ? ["cargo", "run"] : ["cargo", "run", "--release"]),
  },
  "laravel-go": {
    build: ["go", "build", "-o", "build/app", "."],
    serve: (dev) => (dev ? ["go", "run", "."] : ["./build/app"]),
  },
};
