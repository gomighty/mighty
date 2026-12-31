<?php

declare(strict_types=1);

use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\HtmlString;
use Mighty\Laravel\Build;
use Mighty\Laravel\Exceptions\DeploymentException;
use Mighty\Laravel\Exceptions\InvalidRenderRequestException;
use Mighty\Laravel\Exceptions\PageNotFoundException;
use Mighty\Laravel\Exceptions\SidecarUnavailableException;
use Mighty\Laravel\Facades\Mighty;

use function Pest\Laravel\get;
use function Pest\Laravel\withoutExceptionHandling;

test('protected HTML stays available when sidecar stops', function (): void {
    Route::get('/internal', function () {
        abort_unless(request()->header('X-Member') === 'yes', 403);

        return mighty('about', []);
    });
    Route::get('/dashboard', fn () => Mighty::render('posts/index', ['posts' => [1]], slots: ['header' => new HtmlString('<b>News</b>')]));
    $process = SidecarProcess::start('production');
    try {
        get('/dashboard')->assertOk()->assertSee('[1]')->assertSee('<b>News</b>', false);
    } finally {
        $process->stop();
    }
    get('/internal')->assertForbidden();
    withoutExceptionHandling();
    get('/internal', ['X-Member' => 'yes'])->assertOk()->assertSee('About');
    expect(fn () => get('/dashboard'))->toThrow(SidecarUnavailableException::class);
});

test('helper and facade defer rendering and skip HTTP for static pages', function (): void {
    Http::fake(['*' => Http::response(['content' => 'Hello', 'status' => 200])]);
    expect(Mighty::getFacadeRoot())->toBe(mighty());
    $response = mighty('posts/index', slots: ['header' => '<b>']);
    expect((string) Mighty::render('about')->toResponse(request())->getContent())->toContain('About');
    Http::assertNothingSent();
    expect($response->toResponse(request())->getContent())->toBe('Hello');
    Http::assertSent(fn (Request $request) => $request->data()['slots'] === ['header' => '&lt;b&gt;']);
});

test('development returns the overlay status', function (): void {
    $process = SidecarProcess::start('development');
    $hot = storage_path('framework/mighty.hot');
    file_put_contents($hot, 'http://127.0.0.1:13715');
    try {
        Route::get('/overlay', fn () => mighty('about', ['bad' => 1]));
        get('/overlay')->assertStatus(500)->assertSee('new ErrorOverlay');
    } finally {
        unlink($hot);
        $process->stop();
    }
});

test('page names are exact', function (): void {
    expect(fn () => mighty('posts')->toResponse(request()))->toThrow(PageNotFoundException::class);
});

test('prerendered pages reject props', function (): void {
    expect(fn () => mighty('about', ['bad' => true])->toResponse(request()))->toThrow(InvalidRenderRequestException::class);
});

test('prerendered pages reject slots', function (): void {
    expect(fn () => mighty('about', slots: ['header' => ''])->toResponse(request()))->toThrow(InvalidRenderRequestException::class);
});

test('missing manifest', function (): void {
    expect(fn () => (new Build(base_path('missing')))->metadata())->toThrow(DeploymentException::class);
});

test('missing deployed HTML', function (): void {
    $path = base_path('bootstrap/mighty/client/about/index.html');
    rename($path, $path.'.bak');
    try {
        expect(fn () => mighty('about')->toResponse(request()))->toThrow(DeploymentException::class);
    } finally {
        rename($path.'.bak', $path);
    }
});
