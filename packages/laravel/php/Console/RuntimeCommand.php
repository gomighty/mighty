<?php

declare(strict_types=1);

namespace Mighty\Laravel\Console;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\Config;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Process\Process;

final class RuntimeCommand extends Command
{
    /** @param 'dev'|'build'|'start' $action */
    public function __construct(private readonly string $action)
    {
        $this->signature = "mighty:$action {--runtime= : Node or Bun executable}";
        $this->description = match ($action) {
            'dev' => 'Start the Mighty development sidecar',
            'build' => 'Build Astro and publish browser assets',
            'start' => 'Start the Mighty production sidecar',
        };
        parent::__construct();
    }

    public function handle(): int
    {
        $runtime = $this->option('runtime') ?: Config::string('mighty.runtime');
        $process = new Process([$runtime, '-e', "import('@gomighty/laravel/artisan')"], base_path(), [
            'MIGHTY_COMMAND' => $this->action,
            'MIGHTY_URL' => Config::string('mighty.url'),
            'MIGHTY_HOST' => Config::string('mighty.host'),
            'MIGHTY_ASSET_ORIGIN' => Config::string('mighty.asset_origin'),
            'APP_URL' => Config::string('app.url'),
            'MIGHTY_BUILD_DIR' => app()->bootstrapPath('mighty'),
            'MIGHTY_PUBLIC_DIR' => public_path(),
            'MIGHTY_STORAGE' => storage_path('framework'),
        ], timeout: null);
        $this->trap([15, 2], function (int $signal) use ($process) {
            if ($process->isRunning()) {
                $process->signal($signal);
            }
        });

        return $process->run(fn (string $type, string $output) => $this->output->write($output, false, OutputInterface::OUTPUT_RAW));
    }
}
