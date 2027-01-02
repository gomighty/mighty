#!/bin/sh
set -eu
cd "$(dirname "$0")/../../.."
vp run build
cd packages/laravel/tests/app
mkdir -p bootstrap/cache storage/framework/views
composer update --no-interaction
for package in core hono laravel; do
  pnpm --dir "../../../$package" pack --out "$PWD/$package.tgz"
done
npm install --package-lock=false --no-audit --no-fund --no-save ./core.tgz ./hono.tgz ./laravel.tgz
