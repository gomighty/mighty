<?php

declare(strict_types=1);

use Symfony\Component\Process\Process;

final class SidecarProcess
{
    public static function start(string $mode): Process
    {
        $process = self::command('sidecar.mjs', $mode);
        $process->start();
        if (! $process->waitUntil(fn (string $type, string $output) => str_contains($output, 'Listening'))) {
            throw new RuntimeException($process->getErrorOutput());
        }

        return $process;
    }

    public static function command(string ...$arguments): Process
    {
        return new Process([getenv('MIGHTY_RUNTIME') ?: 'node', ...$arguments], dirname(__DIR__));
    }
}
