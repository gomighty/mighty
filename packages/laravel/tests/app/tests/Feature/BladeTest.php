<?php

declare(strict_types=1);

use App\Livewire\Report;
use Illuminate\Support\Facades\Blade;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\HtmlString;
use Livewire\Livewire;
use Mighty\Laravel\DocumentHead;
use Mighty\Laravel\Exceptions\InvalidRenderRequestException;

use function Pest\Laravel\get;
use function Pest\Laravel\withoutExceptionHandling;

beforeEach(function (): void {
    withoutExceptionHandling();
    config(['app.key' => str_repeat('x', 32)]);
});

test('nested slots escaping and head placement', function (string $mode): void {
    $process = SidecarProcess::start($mode);
    $hot = storage_path('framework/mighty.hot');
    if ($mode === 'development') {
        file_put_contents($hot, 'http://127.0.0.1:13715');
    }
    try {
        Route::get('/dashboard', fn () => view('dashboard', [
            'title' => 'A & B',
            'description' => '<img onerror=bad>',
            'card' => mighty()->partial('widgets/card', ['title' => 'A & B'], ['default' => new HtmlString('<i>Prepared</i>')]),
        ]));
        $result = get('/dashboard')->assertOk()->assertSeeInOrder(['<head>', '<style', '<script', '</head>', '<h1>Dashboard</h1>', '<b>A &amp; B</b>', '<em>Nested</em>', '<p>&lt;img onerror=bad&gt;</p>', '<i>Prepared</i>', '<i>Prepared</i>'], false);
        $result->assertViewIs('dashboard')->assertViewHas('title', 'A & B');
        $html = (string) $result->getContent();
        expect(substr_count($html, '<style'))->toBe(1);
        expect($html)->not->toContain('&amp;amp;');
        expect($html)->not->toContain('Suppressed');
        expect(substr_count($html, 'A &amp; B'))->toBe(3);
        expect(substr_count($html, $mode === 'development' ? '/@vite/client' : '<script'))->toBe(1);
    } finally {
        if (is_file($hot)) {
            unlink($hot);
        }
        $process->stop();
    }
})->with(['production', 'development']);

test('static page cannot be a partial', function (): void {
    expect(fn () => mighty()->partial('about')->toHtml())->toThrow(InvalidRenderRequestException::class);
});

describe('with a fake partial', function (): void {
    beforeEach(function (): void {
        File::put(storage_path('framework/mighty.hot'), Config::string('mighty.url'));
        Http::fake(['*' => Http::response(['status' => 200, 'content' => '<article>ok</article>', 'head' => [
            'styles' => [['props' => ['rel' => 'stylesheet', 'href' => '/a.css'], 'children' => '']],
            'scripts' => [['props' => ['type' => 'module'], 'children' => 'run()']],
        ]])]);
    });

    afterEach(function (): void {
        File::delete(storage_path('framework/mighty.hot'));
    });

    test('inline attributes and slots are data', function (): void {
        $posts = collect([1, 2]);
        $page = 'posts.v2/index';
        $title = 'A & B <b>';
        Blade::render(<<<'BLADE'
            <mighty:posts.index :$posts :count="$posts->count()" featured title="literal" :chart-data="$posts" data-x="1" aria-label="2" camelCase="3" is="ordinary" />
            <mighty:dynamic-page :is="$page" :limit="10" :active="false" :title="$title">
                <mighty:slot name="header"></mighty:slot>
                <strong>{{ $title }}</strong>
            </mighty:dynamic-page>
            BLADE, compact('posts', 'page', 'title'));
        Http::assertSentCount(2);
        $requests = Http::recorded();
        $first = $requests[0][0]->data();
        expect($first['page'])->toBe('posts/index');
        expect($first['partial'])->toBeTrue();
        expect($first)->not->toHaveKey('slots');
        expect($first['props'])->toBe(['posts' => [1, 2], 'count' => 2, 'featured' => true, 'title' => 'literal', 'chartData' => [1, 2], 'data-x' => '1', 'aria-label' => '2', 'camelCase' => '3', 'is' => 'ordinary']);
        $second = $requests[1][0]->data();
        expect($second['page'])->toBe($page);
        expect($second['props'])->toBe(['limit' => 10, 'active' => false, 'title' => $title]);
        expect($second['slots'])->toBe(['default' => '<strong>A &amp; B &lt;b&gt;</strong>', 'header' => '']);
    });

    test('lazy partials and shared values are memoized', function (): void {
        $calls = 0;
        mighty()->share('value', function () use (&$calls) {
            return ++$calls;
        });
        $unused = mighty()->partial('unused', ['never' => fn () => throw new LogicException]);
        $partial = mighty()->partial('widgets/card', slots: ['header' => '<img>']);
        Http::assertNothingSent();
        expect($calls)->toBe(0);
        expect(Blade::render('{{ $partial }}{{ $partial }}', compact('partial', 'unused')))->toBe('<article>ok</article><article>ok</article>');
        Blade::render('<mighty:widgets.card /><mighty:widgets.card />');
        Http::assertSentCount(3);
        expect($calls)->toBe(1);
        expect(Http::recorded()[0][0]->data()['slots'])->toBe(['header' => '&lt;img&gt;']);
    });

    test('initial Livewire HTML', function (): void {
        Livewire::component('report', Report::class);
        Route::get('/report', fn () => Blade::render('<head>@mightyHead</head><livewire:report />'));
        get('/report')->assertOk()->assertSeeInOrder(['<script', '</head>', 'wire:id=', '<article>ok</article>'], false);
    });

    test('same template head and worker reset', function (): void {
        Route::get('/widget', fn () => Blade::render('<head>@mightyHead</head><mighty:widgets.card />'));
        get('/widget')->assertContent('<head><link rel="stylesheet" href="/a.css">'."\n".'<script type="module">run()</script></head><article>ok</article>');
        app()->forgetScopedInstances();
        Route::get('/empty', fn () => Blade::render('<head>@mightyHead</head>'));
        get('/empty')->assertContent('<head></head>');
    });

    test('missing directive only warns in development HTML', function (): void {
        Route::get('/widget', fn () => Blade::render('<mighty:widgets.card />'));
        get('/widget')->assertSee('@mightyHead')->assertSee('README.md#mightyhead');
        $head = app(DocumentHead::class);
        $json = response()->json(['ok' => true]);
        $head->finish($json);
        expect($json->getContent())->toBe('{"ok":true}');
        $stream = response()->stream(fn () => print ('body'), 200, ['Content-Type' => 'text/html']);
        $head->finish($stream);
        expect($stream->getContent())->toBeFalse();
        app()->detectEnvironment(fn () => 'production');
        get('/widget')->assertContent('<article>ok</article>');
    });
});
