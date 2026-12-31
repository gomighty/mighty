<?php

declare(strict_types=1);

namespace Mighty\Laravel;

use Closure;
use Illuminate\Contracts\Support\Responsable;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

final readonly class MightyResponse implements Responsable
{
    /** @param Closure(Request):Response $render */
    public function __construct(private Closure $render) {}

    public function toResponse($request): Response
    {
        return ($this->render)($request);
    }
}
