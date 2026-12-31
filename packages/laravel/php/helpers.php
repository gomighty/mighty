<?php

declare(strict_types=1);

use Illuminate\Contracts\Support\Htmlable;
use Mighty\Laravel\Mighty;
use Mighty\Laravel\MightyResponse;

/**
 * @param  array<string,mixed>  $props
 * @param  array<string,string|Htmlable>  $slots
 * @return ($page is null ? Mighty : MightyResponse)
 */
function mighty(?string $page = null, array $props = [], array $slots = []): Mighty|MightyResponse
{
    $mighty = app(Mighty::class);

    return $page === null ? $mighty : $mighty->render($page, $props, $slots);
}
