<?php

declare(strict_types=1);

namespace Mighty\Laravel\Console;

use Illuminate\Console\Command;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Mighty\Laravel\Build;
use Mighty\Laravel\Exceptions\DeploymentException;

final class CheckCommand extends Command
{
    protected $signature = 'mighty:check';

    protected $description = 'Check the deployed Mighty build and rendering sidecar';

    public function handle(Build $build): int
    {
        try {
            $pages = $build->metadata()['pages'];
            $live = false;
            foreach ($pages as $page) {
                if ($page['kind'] === 'prerendered') {
                    $build->requireFile($page['file']);
                } else {
                    $live = true;
                }
            }
        } catch (DeploymentException $error) {
            $this->error($error->getMessage());

            return self::FAILURE;
        }
        if (! $live) {
            $this->info('All '.count($pages).' pages are prerendered. No rendering sidecar is required.');

            return self::SUCCESS;
        }
        $this->info('Manifest and prerendered files are present.');
        try {
            $response = Http::timeout(5)->withoutRedirecting()->post(rtrim(Config::string('mighty.url'), '/').'/__mighty__/check');
        } catch (ConnectionException) {
            $this->error('Sidecar unreachable. Run php artisan mighty:start or check the configured address.');

            return self::FAILURE;
        }
        if (! $response->ok() || $response->json('mode') !== 'production') {
            $this->error($response->status() === 503 ? $response->body() : 'Unexpected response. Check the production sidecar address and restart mighty:start.');

            return self::FAILURE;
        }
        $this->info('Production sidecar reachable and server entry readable.');

        return self::SUCCESS;
    }
}
