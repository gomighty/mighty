#!/bin/sh
set -eu
cd "$(dirname "$0")/app"
mkdir -p bootstrap/cache storage/framework/views
composer install --no-interaction
for package in core hono laravel; do
  pnpm --dir "../../../$package" pack --out "$PWD/$package.tgz"
done
npm install --package-lock=false --no-audit --no-fund
