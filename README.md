# Mighty

Render Astro pages from Hono, Laravel PHP, Laravel Rust or Laravel Go. Your backend owns the URL, middleware and response. Astro renders a complete document or a partial from the data you pass in.

## Start a project

Use Node.js 24, pnpm 10 and [Vite+](https://viteplus.dev/guide/). In this checkout, run the following commands.

```sh
pnpm install
pnpm mighty new ../my-app
cd ../my-app
npm run dev
```

Choose a backend and a renderer in the installer, or pass `--adapter hono`, `--adapter laravel-php`, `--adapter laravel-rust` or `--adapter laravel-go`. Add `--workers` to render on Cloudflare Workers. Laravel apps also need their native toolchain and host.

Open the app URL printed in your terminal and create an account. Mighty tries `http://127.0.0.1:4321` first and moves to the next free port if it's busy.

Every starter includes sign-in, a private task dashboard and settings for your display name and password. The Laravel kits use their framework's authentication. Hono uses Better Auth. Local storage is SQLite, or D1 for Hono on Workers.

The installer packs the local npm packages into your app's `.mighty/` folder and copies the native adapter into `mighty/` for Laravel. Keep both in source control. Use `npm run build`, `npm run preview` and `npm run deploy -- --dry-run` inside the app. Node deployments require a configured host command.

## Guides

- [Starter kits and prerequisites](packages/docs/src/content/docs/guides/hello-world/installation.mdx)
- [CLI](packages/docs/src/content/docs/guides/hello-world/cli.mdx) and [deployment](packages/docs/src/content/docs/guides/core-concepts/production-server.mdx)
- [Hono](packages/hono), [Laravel PHP](adapters/laravel-php), [Laravel Rust](adapters/laravel-rust) and [Laravel Go](adapters/laravel-go)

## Contribute

Use `vp run check`, `vp run test`, `vp run build` and `pnpm build:docs`. Each Laravel adapter has its own native tests. Run `pnpm -C packages/docs dev` to work on the documentation site.
