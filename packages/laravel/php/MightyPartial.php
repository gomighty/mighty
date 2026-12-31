<?php

declare(strict_types=1);

namespace Mighty\Laravel;

use Closure;
use Illuminate\Contracts\Support\Htmlable;

final class MightyPartial implements Htmlable
{
    private ?string $html = null;

    /** @param Closure():string $render */
    public function __construct(private readonly Closure $render) {}

    public function toHtml(): string
    {
        return $this->html ??= ($this->render)();
    }
}
