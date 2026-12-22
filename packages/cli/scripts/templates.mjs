import { cp } from "node:fs/promises";
import path from "node:path";

// Only ship starter sources. Local installs, framework caches and secrets stay out of the package.
const sources = [
  "common/astro/src/pages/index.astro.tmpl",
  "hono/app.ts.tmpl",
  "node/astro/astro.config.ts.tmpl",
  "workers/astro/astro.config.ts.tmpl",
  "laravel-php/.env.example",
  "laravel-php/artisan",
  "laravel-php/composer.json",
  "laravel-php/bootstrap/app.php",
  "laravel-php/bootstrap/setup.php",
  "laravel-php/public/index.php",
  "laravel-php/routes/web.php",
  "laravel-go/go.mod",
  "laravel-go/go.sum",
  "laravel-go/main.go",
  "laravel-go/routes/web.go",
  "laravel-rust/Cargo.toml",
  "laravel-rust/src",
];
await Promise.all(
  sources.map((file) =>
    cp(path.join("templates", file), path.join("dist/templates", file), { recursive: true }),
  ),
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
