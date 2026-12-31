<?php

declare(strict_types=1);

namespace Mighty\Laravel;

use Illuminate\Http\Client\Factory;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\ServiceProvider;

final class MightyServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../config/mighty.php', 'mighty');
        $this->app->scoped(Mighty::class, function () {
            $hot = storage_path('framework/mighty.hot');
            $development = ! app()->isProduction() && is_file($hot);
            $url = $development ? trim((string) file_get_contents($hot)) : Config::string('mighty.url');

            return new Mighty(new Sidecar(app(Factory::class), rtrim($url, '/')), $development ? null : new Build(app()->bootstrapPath('mighty')));
        });
    }
}
