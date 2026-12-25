# Mighty for Laravel PHP

Render Astro pages from [Laravel PHP 13](https://laravel.com/php/docs/13.x/routing) routes and controllers. Requires PHP 8.3+ and Composer 2.

The PHP starter includes this directory as a Composer path repository. For an existing app, copy the package to `mighty/` and run these commands in the app root.

```sh
composer config repositories.mighty path ./mighty
composer require gomighty/laravel-php:@dev
```

Laravel discovers the service provider automatically. Point `MIGHTY_URL` at the renderer's full endpoint (default `http://127.0.0.1:4321/__mighty__/render`) and set the same `MIGHTY_TOKEN` on both processes. The CLI supplies both values during development and preview.

```php
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    mighty()->share(['backend' => 'Laravel PHP']);

    return mighty('index', ['name' => 'Mighty']);
});
```

Read props in `Astro.props` and shared context with `getContext()` from `@gomighty/core/context`. For Blade, render fragments with `$card = mighty()->partial('card', $props)` before returning the view. Output `{{ mighty()->head() }}` in its head and `{{ $card }}` in its body. Both return Laravel HTML strings. Head assets and shared context last for one request.

To run the adapter tests, run `composer install` and `composer test` in this directory.
