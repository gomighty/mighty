<?php

declare(strict_types=1);

namespace Mighty\Laravel;

use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;

final class ImageController
{
    public function __invoke(Request $request): Response
    {
        $url = rtrim(Config::string('mighty.url'), '/').$request->getPathInfo();
        $image = Http::withoutRedirecting()->get($url.'?'.$request->server->getString('QUERY_STRING'));
        $response = new Response($request->isMethod('HEAD') ? '' : $image->body(), $image->status());
        foreach (['Content-Type', 'Cache-Control', 'ETag', 'Last-Modified', 'Expires', 'Vary'] as $name) {
            if ($image->header($name) !== '') {
                $response->headers->set($name, $image->header($name));
            }
        }

        return $response;
    }
}
