<?php

declare(strict_types=1);

namespace Mighty\Laravel;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class HandleMightyRequests
{
    /** @param Closure(Request):Response $next */
    public function handle(Request $request, Closure $next): Response
    {
        mighty()->share($this->share($request));

        return $next($request);
    }

    /** @return array<string,mixed> */
    public function share(Request $request): array
    {
        return [];
    }
}
