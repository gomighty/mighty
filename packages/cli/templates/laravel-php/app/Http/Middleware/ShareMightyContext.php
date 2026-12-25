<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Symfony\Component\HttpFoundation\Response;

class ShareMightyContext
{
    public function handle(Request $request, Closure $next): Response
    {
        $session = $request->session();
        $old = Arr::only($session->getOldInput(), ['name', 'email', 'title']);
        $errors = $session->get('errors')?->getMessages() ?? [];

        mighty()->share([
            'backend' => 'Laravel PHP',
            'user' => $request->user()?->only(['name', 'email']),
            'csrf' => $session->token(),
            'old' => (object) array_filter($old, 'is_string'),
            'errors' => (object) array_map(fn ($messages) => $messages[0], $errors),
            'status' => $session->get('status', ''),
        ]);

        $response = $next($request);
        $response->headers->set('Cache-Control', 'private, no-store');

        return $response;
    }
}
