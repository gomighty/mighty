import { cp, glob } from "node:fs/promises";
import path from "node:path";

// Only ship starter sources. Local databases, generated caches and secrets stay out of the package.
const sources = [
  "common/astro/src/**/*.tmpl",
  "hono*/*.tmpl",
  "hono/migrations/*.sql",
  "node/astro/astro.config.ts.tmpl",
  "workers/astro/astro.config.ts.tmpl",
  "laravel-php/.env.example",
  "laravel-php/artisan",
  "laravel-php/composer.json",
  "laravel-php/{bootstrap,public,routes}/*.php",
  "laravel-php/{app,database/migrations}/**/*.php",
  "laravel-go/go.{mod,sum}",
  "laravel-go/*.go",
  "laravel-go/{database,handlers,models,routes}/**/*.go",
  "laravel-rust/Cargo.toml",
  "laravel-rust/build.rs",
  "laravel-rust/{src,database/migrations}/**/*.rs",
];
const sourceFiles = await Array.fromAsync(glob(sources, { cwd: "templates" }));
await Promise.all(
  sourceFiles.map((file) => cp(path.join("templates", file), path.join("dist/templates", file))),
);
const adapters = {
  "laravel-php": ["composer.json", "config", "src"],
  "laravel-go": ["go.mod", "go.sum", "mighty.go"],
  "laravel-rust": ["Cargo.toml", "src"],
};
await Promise.all(
  Object.entries(adapters).flatMap(([adapter, files]) => {
    const target = path.join("dist/templates", adapter, "mighty");
    const copies = files.concat("README.md").map((file) =>
      cp(path.join("../../adapters", adapter, file), path.join(target, file), {
        recursive: true,
      }),
    );
    copies.push(cp("../../LICENSE", path.join(target, "LICENSE")));
    return copies;
  }),
);
