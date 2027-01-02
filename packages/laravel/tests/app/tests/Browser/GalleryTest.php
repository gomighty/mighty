<?php

declare(strict_types=1);

use Illuminate\Support\Facades\File;
use Pest\Browser\Api\PendingAwaitablePage;

use function Pest\Laravel\get;
use function Pest\Laravel\head;

beforeAll(function (): void {
    $public = __DIR__.'/../../public';
    if (! is_dir($public.'/build')) {
        mkdir($public.'/build');
    }
    file_put_contents($public.'/build/keep.txt', 'Laravel');
    SidecarProcess::command('build')->setEnv([
        'TEST_BASE' => '/demo',
        'TEST_ASSETS' => 'media',
    ])->mustRun();
});

dataset('galleries', ['document' => ['/document', 1], 'Blade' => ['/widgets', 2]]);

function assertGallery(PendingAwaitablePage $page, int $count): void
{
    $page->assertScript('performance.getEntriesByType("navigation")[0].responseStatus', 200)
        ->assertCount('.gallery button', $count)
        ->assertCount('astro-island[ssr]', 0)
        ->assertCount('.gallery img', 5 * $count)
        ->assertScript('Array.from(document.images).every(img => img.complete)')
        ->assertNoBrokenImages()
        ->assertCount('a[href="/application"]', $count)
        ->assertScript('performance.getEntriesByType("resource").every(entry => entry.responseStatus < 400)')
        ->assertNoJavaScriptErrors();

    if ($count === 2) {
        $page->assertScript('Array.from(document.head.querySelectorAll("script")).filter(el => el.textContent.includes("dataset.card")).length', 1)
            ->assertScript('Array.from(document.head.querySelectorAll("style")).filter(el => el.textContent.includes("gallery")).length', 1);
    }

    for ($i = 0; $i < $count; $i++) {
        $page->click("button >> nth=$i")->assertSeeIn(".gallery >> nth=$i", 'Clicks 1');
    }
}

it('hydrates and hot updates without reloading', function (string $route, int $count) use (&$process): void {
    app()->detectEnvironment(fn () => 'local');
    $css = resource_path('astro/components/gallery.css');
    $original = File::get($css);
    $process = SidecarProcess::start('development');
    try {
        expect(File::get(storage_path('framework/mighty.hot')))->toBe(config('mighty.url'));
        $page = visit($route);
        assertGallery($page, $count);
        $page->assertCount('script[src*="@vite/client"]', 1)
            ->assertScript('performance.getEntriesByType("resource").every(entry => !entry.name.startsWith(location.origin))')
            ->assertScript('Array.from(document.images).every(img => img.currentSrc.startsWith("http://127.0.0.1:13715/"))');

        File::put($css, str_replace('12, 34, 56', '56, 34, 12', $original));
        $page->assertScript('getComputedStyle(document.querySelector("section")).color', 'rgb(56, 34, 12)')
            ->assertSee('Clicks 1')->assertNoJavaScriptErrors();
    } finally {
        File::put($css, $original);
    }
})->with('galleries');

it('hydrates with published assets and optimized images', function (string $route, int $count) use (&$process): void {
    $process = SidecarProcess::start('production');
    $page = visit($route);
    assertGallery($page, $count);
    $page->assertScript('Array.from(document.images).every(img => img.currentSrc.startsWith(location.origin + "/demo/"))');
    $url = $page->script('document.querySelector("img[alt=getImage]").currentSrc');
    if (! is_string($url)) {
        throw new UnexpectedValueException('Expected an image URL from the browser.');
    }
    expect($url)->toContain('/demo/_image?');
    $image = get($url)->assertOk();
    $headers = head($url)->assertOk()->assertContent('');
    foreach (['ETag', 'Cache-Control', 'Content-Type'] as $header) {
        $image->assertHeader($header);
        $headers->assertHeader($header, $image->headers->get($header));
    }
})->with('galleries');

afterEach(function () use (&$process): void {
    if ($process === null) {
        return;
    }

    $exitCode = $process->stop();
    $process = null;
    expect($exitCode)->toBe(0);
    expect(storage_path('framework/mighty.hot'))->not->toBeFile();
});

it('hydrates protected prerendered HTML with the sidecar offline', function (): void {
    expect(File::get(public_path('build/keep.txt')))->toBe('Laravel');
    expect(public_path('demo/media/private/index.html'))->not->toBeFile();
    expect(base_path('bootstrap/mighty/client/media/private/index.html'))->toBeFile();
    $page = visit('/protected', ['extraHTTPHeaders' => [['name' => 'X-Member', 'value' => 'yes']]]);
    assertGallery($page, 1);
    $page->assertScript('Array.from(document.images).every(img => img.currentSrc.startsWith(location.origin + "/demo/media/"))');
});
