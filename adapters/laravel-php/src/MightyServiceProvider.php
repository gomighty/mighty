<?php

namespace Mighty;

use Illuminate\Support\ServiceProvider;

final class MightyServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../config/mighty.php', 'mighty');

        $this->app->scoped(Renderer::class);
    }
}
