<?php

use App\Http\Middleware\ShareMightyContext;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(web: __DIR__.'/../routes/web.php')
    ->withMiddleware(function (Middleware $middleware) {
        $middleware->web(append: [ShareMightyContext::class]);

        if (getenv('MIGHTY_BACKEND')) {
            $middleware->trustProxies(
                at: ['127.0.0.1'],
                headers: Request::HEADER_X_FORWARDED_HOST | Request::HEADER_X_FORWARDED_PROTO,
            );
        }
    })
    ->withExceptions()
    ->create();
