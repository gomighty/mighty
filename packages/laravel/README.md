# Mighty for Laravel

## mightyHead

Add `@mightyHead` once inside the document’s `<head>` when embedding Astro partials in Blade.

```blade
<head>
    @mightyHead
</head>
<body>
    <mighty:widgets.card title="Revenue" />
</body>
```

Mighty fills this position with the partials’ styles and scripts after Laravel renders the buffered HTML response. Several widgets can share the same assets. A missing directive leaves widgets without those assets and adds a diagnostic HTML comment outside production.

Use quoted attributes for strings and Blade bindings for expressions. For example, `<mighty:widgets.card :title="$title" />` passes the value through to Astro for escaping. Interpolating `{{ $title }}` into a string attribute would escape it early.

See the [Laravel guide](../docs/src/content/docs/guides/backend-adapters/laravel.mdx) for setup, middleware, deployment and troubleshooting.

## Verify a checkout

Use PHP 8.3 or later with Composer and the curl, DOM, mbstring, pcntl, POSIX and sockets extensions. Install the curl CLI, Node.js 24, pnpm, Vite+ and Bun. From the repository root, run `pnpm install --frozen-lockfile` and then run these commands.

```sh
sh packages/laravel/tests/install.sh
cd packages/laravel
tests/app/vendor/bin/pint --test
tests/app/vendor/bin/phpstan analyse --memory-limit=512M
cd tests/app
npx playwright install --only-shell chromium
vendor/bin/pest
MIGHTY_RUNTIME=bun vendor/bin/pest
```

The installer builds the three npm packages, packs their published exports and installs them in the test app alongside the local Composer package. Rerun it after editing the sidecar.

Pest runs the feature tests for the HTTP contract and process lifecycle, then drives Chromium through Playwright for the browser tests. `MIGHTY_RUNTIME` selects the sidecar runtime. Run the two runtimes sequentially because they share the build output and loopback ports 13715 and 24678. The browser tests temporarily edit the fixture stylesheet to verify hot updates.

Run `vp run check`, `vp exec eslint "**/*.astro"`, `vp run test`, `vp run build` and `vp run build:docs` from the repository root to verify the workspace.
