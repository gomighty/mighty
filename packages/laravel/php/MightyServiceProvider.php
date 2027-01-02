<?php

declare(strict_types=1);

namespace Mighty\Laravel;

use Illuminate\Foundation\Http\Events\RequestHandled;
use Illuminate\Http\Client\Factory;
use Illuminate\Support\Facades\Blade;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\ServiceProvider;

final class MightyServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../config/mighty.php', 'mighty');
        $this->app->scoped(DocumentHead::class);
        $this->app->scoped(Mighty::class, function () {
            $hot = storage_path('framework/mighty.hot');
            $development = ! app()->isProduction() && is_file($hot);
            $url = $development ? trim((string) file_get_contents($hot)) : Config::string('mighty.url');

            return new Mighty(new Sidecar(app(Factory::class), rtrim($url, '/')), $development ? null : new Build(app()->bootstrapPath('mighty')));
        });
    }

    public function boot(): void
    {
        Blade::precompiler((new BladeTags)->compile(...));
        Blade::directive('mightyHead', fn () => '<?php echo app(\Mighty\Laravel\DocumentHead::class)->marker(); ?>');
        Event::listen(RequestHandled::class, function (RequestHandled $event) {
            if (app()->resolved(DocumentHead::class)) {
                app(DocumentHead::class)->finish($event->response);
            }
        });
    }
}
