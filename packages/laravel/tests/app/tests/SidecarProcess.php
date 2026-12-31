<?php

declare(strict_types=1);

use Symfony\Component\Process\Process;

final class SidecarProcess
{
    public static function start(string $mode): Process
    {
        $process = self::command($mode === 'development' ? 'dev' : 'start');
        $process->start();
        if (! $process->waitUntil(fn (string $type, string $output) => str_contains($output, ' ready at '))) {
            throw new RuntimeException($process->getOutput().$process->getErrorOutput());
        }

        return $process;
    }

    public static function command(string $action): Process
    {
        return new Process([PHP_BINARY, 'artisan', 'mighty:'.$action], dirname(__DIR__), ['APP_ENV' => 'local']);
    }
}
