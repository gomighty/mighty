<?php

use Illuminate\Http\Response;
use Mighty\Renderer;

/** @return ($page is null ? Renderer : Response) */
function mighty(?string $page = null, array $props = []): Renderer|Response
{
    $renderer = app(Renderer::class);

    return $page === null ? $renderer : $renderer->render($page, $props);
}
