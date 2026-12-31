<?php

declare(strict_types=1);

namespace Mighty\Laravel;

use Illuminate\Foundation\DevCommands;
use Illuminate\Foundation\Http\Events\RequestHandled;
use Illuminate\Http\Client\Factory;
use Illuminate\Support\Facades\Blade;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;
use Mighty\Laravel\Console\CheckCommand;
use Mighty\Laravel\Console\RuntimeCommand;
use Mighty\Laravel\Console\StopCommand;
use Mighty\Laravel\Exceptions\DeploymentException;

final class MightyServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../config/mighty.php', 'mighty');
        $this->app->scoped(DocumentHead::class);
        $this->app->scoped(Build::class, fn () => new Build(app()->bootstrapPath('mighty')));
        $this->app->scoped(Mighty::class, function () {
            $hot = storage_path('framework/mighty.hot');
            $development = ! app()->isProduction() && is_file($hot);
            $url = $development ? trim((string) file_get_contents($hot)) : Config::string('mighty.url');

            return new Mighty(new Sidecar(app(Factory::class), rtrim($url, '/')), $development ? null : app(Build::class));
        });
    }

    public function boot(): void
    {
        if ($this->app->runningInConsole()) {
            $this->commands([new RuntimeCommand('dev'), new RuntimeCommand('build'), new RuntimeCommand('start'), CheckCommand::class, StopCommand::class]);
            if (class_exists(DevCommands::class) && is_file(resource_path('astro/astro.config.ts'))) {
                DevCommands::artisan('mighty:dev', 'mighty');
            }
        }
        if (! $this->app->routesAreCached() && Config::boolean('mighty.image_route') && is_file($this->app->bootstrapPath('mighty/mighty/build.json'))) {
            try {
                $base = app(Build::class)->metadata()['base'];
                Route::get(rtrim($base, '/').'/_image', ImageController::class);
            } catch (DeploymentException) {
                // Keep mighty:build and mighty:check available to repair a broken release.
            }
        }

        Blade::precompiler((new BladeTags)->compile(...));
        Blade::directive('mightyHead', fn () => '<?php echo app(\Mighty\Laravel\DocumentHead::class)->marker(); ?>');
        Event::listen(RequestHandled::class, function (RequestHandled $event) {
            if (app()->resolved(DocumentHead::class)) {
                app(DocumentHead::class)->finish($event->response);
            }
        });
    }
}
