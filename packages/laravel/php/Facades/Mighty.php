<?php

declare(strict_types=1);

namespace Mighty\Laravel\Facades;

use Illuminate\Support\Facades\Facade;

/** @mixin \Mighty\Laravel\Mighty */
final class Mighty extends Facade
{
    protected static $cached = false;

    protected static function getFacadeAccessor(): string
    {
        return \Mighty\Laravel\Mighty::class;
    }
}
