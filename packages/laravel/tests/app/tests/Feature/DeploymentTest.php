<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Http;
use Mighty\Laravel\Exceptions\SidecarUnavailableException;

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
