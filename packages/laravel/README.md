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

Use PHP 8.3 or later with Composer, cURL, DOM, mbstring and pcntl, plus Node.js 24, pnpm, Vite+ and Bun. From the repository root, run `pnpm install --frozen-lockfile` and then run these commands.

```sh
sh packages/laravel/tests/install.sh
cd packages/laravel
tests/app/vendor/bin/pint --test
tests/app/vendor/bin/phpstan analyse
tests/app/vendor/bin/phpunit
MIGHTY_RUNTIME=bun tests/app/vendor/bin/phpunit
cd tests/app
npx playwright install --only-shell chromium
node browser.mjs
MIGHTY_RUNTIME=bun node browser.mjs
```

The installer builds the three npm packages, packs their published exports and installs them in the test app alongside the local Composer package. Rerun it after editing the sidecar. The suites use loopback ports 13715, 18230, 18231 and 24678. Run them sequentially. The browser test temporarily changes the fixture stylesheet and build output.

Run `vp run check`, `vp exec eslint "**/*.astro"`, `vp run test`, `vp run build` and `vp run build:docs` from the repository root to verify the workspace.
