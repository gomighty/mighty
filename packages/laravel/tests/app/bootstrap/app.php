<?php

declare(strict_types=1);

use Illuminate\Foundation\Application;

return Application::configure(basePath: dirname(__DIR__))->withRouting(using: static function () {
    require __DIR__.'/../routes/web.php';
})->withExceptions()->create();
