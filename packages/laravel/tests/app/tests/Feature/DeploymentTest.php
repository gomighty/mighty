<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Mighty\Laravel\Exceptions\SidecarUnavailableException;
use Symfony\Component\Process\Process;

use function Pest\Laravel\get;

test('stale hot file gives recovery advice and production ignores it', function (): void {
    $hot = storage_path('framework/mighty.hot');
    file_put_contents($hot, 'http://127.0.0.1:1');
    try {
        expect(fn () => mighty('about')->toResponse(request()))
            ->toThrow(SidecarUnavailableException::class, 'mighty:dev');
        app()->forgetScopedInstances();
        app()->detectEnvironment(fn () => 'production');
        expect((string) mighty('about')->toResponse(request())->getContent())->toContain('About');
    } finally {
        unlink($hot);
    }
});

test('checks static files offline', function (): void {
    $file = base_path('bootstrap/mighty/mighty/build.json');
    $original = (string) file_get_contents($file);
    try {
        $manifest = ['base' => '/', 'serverEntry' => 'missing.mjs', 'pages' => ['about' => ['kind' => 'prerendered', 'file' => 'client/about/index.html']]];
        file_put_contents($file, json_encode($manifest, JSON_THROW_ON_ERROR));
        $check = SidecarProcess::command('check')->mustRun();
        expect($check->getOutput())->toContain('No rendering sidecar is required');
        $manifest['pages']['about']['file'] = 'missing.html';
        file_put_contents($file, json_encode($manifest, JSON_THROW_ON_ERROR));
        $check = SidecarProcess::command('check');
        expect($check->run())->toBe(1);
        expect($check->getOutput())->toContain('missing.html');
    } finally {
        file_put_contents($file, $original);
    }
});

test('publishes only assets and keeps the image query', function (): void {
    expect(public_path('_astro'))->toBeDirectory();
    expect(public_path('offline/index.html'))->not->toBeFile();
    expect(public_path('mighty/build.json'))->not->toBeFile();
    expect(public_path('server/entry.mjs'))->not->toBeFile();
    Http::fake(['*' => Http::response('missing', 404, ['Content-Type' => 'text/plain'])]);
    get('/_image?href=%2F_astro%2Foriginal.png&w=48')->assertNotFound()->assertContent('missing');
    expect(Http::recorded()[0][0]->url())->toEndWith('/_image?href=%2F_astro%2Foriginal.png&w=48');
});

test('a port conflict leaves the running sidecar to drain on group shutdown', function (): void {
    $sidecar = new Process([
        PHP_BINARY, '-r', 'posix_setsid(); require "artisan";', '--',
        'mighty:start', '--runtime='.Config::string('mighty.runtime'),
    ], base_path(), ['MIGHTY_RUNTIME' => 'missing-runtime', 'APP_ENV' => 'local']);
    $sidecar->start();
    try {
        expect($sidecar->waitUntil(fn (string $type, string $line) => str_contains($line, ' ready at ')))->toBeTrue($sidecar->getOutput());
        $pid = $sidecar->getPid() ?? throw new RuntimeException($sidecar->getErrorOutput());
        expect(posix_getpgid($pid))->toBe($pid);

        $other = SidecarProcess::command('start')->setTimeout(10);
        expect($other->run())->not->toBe(0);
        expect($other->getOutput().$other->getErrorOutput())->toMatch('/EADDRINUSE|address already in use/i');

        $render = new Process(['curl', '--fail', '--silent', '--show-error', '--json', '{"page":"slow"}', Config::string('mighty.url').'/__mighty__/render']);
        $render->start();
        expect($sidecar->waitUntil(fn (string $type, string $line) => str_contains($line, 'Render started')))->toBeTrue();
        expect(posix_kill(-$pid, SIGTERM))->toBeTrue();
        expect($sidecar->wait())->toBe(0);
        expect($render->wait())->toBe(0, $render->getErrorOutput());
        expect($render->getOutput())->toContain('Render finished');
        expect(storage_path('framework/mighty.instance'))->not->toBeFile();
    } finally {
        $sidecar->stop();
    }
    $check = SidecarProcess::command('check');
    expect($check->run())->toBe(1);
    expect($check->getOutput())->toContain('unreachable');
});

test('start and check verify the entry without importing it', function (): void {
    $entry = base_path('bootstrap/mighty/server/entry.mjs');
    rename($entry, $entry.'.bak');
    try {
        $start = SidecarProcess::command('start')->setTimeout(10);
        expect($start->run())->toBe(1);
        expect($start->getOutput().$start->getErrorOutput())->toContain('server entry');
        file_put_contents($entry, 'throw new Error("Health check imported the application");');
        $process = SidecarProcess::start('production');
        try {
            expect(SidecarProcess::command('check')->mustRun()->getOutput())->toContain('server entry readable');
            file_put_contents($entry, '');
            $check = SidecarProcess::command('check');
            expect($check->run())->toBe(1);
            expect($check->getOutput())->toContain('server entry');
            expect(SidecarProcess::command('stop')->mustRun()->getOutput())->toContain('shutdown requested');
            expect($process->wait())->toBe(0);
        } finally {
            $process->stop();
        }
    } finally {
        rename($entry.'.bak', $entry);
    }
});
