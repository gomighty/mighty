<?php

declare(strict_types=1);

namespace Mighty\Laravel\Console;

use Illuminate\Console\Command;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;

final class StopCommand extends Command
{
    protected $signature = 'mighty:stop';

    protected $description = 'Request a graceful shutdown of this application’s Mighty sidecar';

    public function handle(): int
    {
        $instance = storage_path('framework/mighty.instance');
        if (! is_file($instance)) {
            $this->error('No local Mighty instance found.');

            return self::FAILURE;
        }

        try {
            $response = Http::timeout(5)->withoutRedirecting()
                ->withHeader('X-Mighty-Instance', trim((string) file_get_contents($instance)))
                ->post(rtrim(Config::string('mighty.url'), '/').'/__mighty__/stop');
        } catch (ConnectionException) {
            $this->error('Sidecar unreachable. Check the configured address.');

            return self::FAILURE;
        }
        if (! $response->ok()) {
            $this->error('The sidecar did not accept this instance’s shutdown request.');

            return self::FAILURE;
        }
        $this->info('Mighty shutdown requested.');

        return self::SUCCESS;
    }
}
