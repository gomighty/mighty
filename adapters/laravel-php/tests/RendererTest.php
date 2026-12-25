<?php

namespace Mighty\Tests;

use Illuminate\Http\Client\Request;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\Blade;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use Mighty\MightyServiceProvider;
use Mighty\Renderer;
use Orchestra\Testbench\TestCase;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

final class RendererTest extends TestCase
{
    protected function getPackageProviders($app): array
    {
        return [MightyServiceProvider::class];
    }

    public function test_page_renders_through_a_laravel_route(): void
    {
        config(['mighty.url' => 'https://renderer.test/render', 'mighty.token' => 'secret']);
        Http::fake(['renderer.test/*' => Http::response(['status' => 200, 'content' => '<p>Jane</p>'])]);

        Route::get('/profile', function (Renderer $renderer) {
            $renderer->share(['user' => null, 'locale' => 'en']);
            mighty()->share(['user' => ['id' => 1]]);

            return mighty('users/profile', ['name' => 'Jane']);
        });

        $this->get('/profile')->assertOk()->assertHeader('Content-Type', 'text/html; charset=UTF-8')
            ->assertContent('<p>Jane</p>');

        Http::assertSent(fn (Request $request) => $request->method() === 'POST'
            && $request->url() === 'https://renderer.test/render'
            && $request->hasHeader('Authorization', 'Bearer secret')
            && json_decode($request->body(), true) === [
                'component' => 'users/profile',
                'props' => ['name' => 'Jane'],
                'context' => ['user' => ['id' => 1], 'locale' => 'en'],
                'partial' => false,
            ]);
    }

    public function test_page_status_is_distinct_from_transport_status(): void
    {
        Http::fakeSequence()
            ->push(['status' => 404, 'content' => 'Page missing not found'])
            ->push(['status' => 500, 'content' => '<html>Overlay</html>'])
            ->pushStatus(401);

        $this->assertSame(404, mighty('missing')->status());
        $overlay = mighty('error');
        $this->assertSame(500, $overlay->status());
        $this->assertSame('<html>Overlay</html>', $overlay->getContent());

        $this->expectException(RequestException::class);
        mighty('index');
    }

    public function test_blade_partials_share_head_assets_and_context_only_within_a_request(): void
    {
        config(['mighty.token' => null]);
        Http::fakeSequence()
            ->push(['status' => 200, 'content' => '<b>A</b>', 'head' => ['<style>a</style>']])
            ->push(['status' => 200, 'content' => '<i>B</i>', 'head' => ['<style>a</style>', '<script>b</script>']])
            ->push(['status' => 200, 'content' => 'Next page']);

        mighty()->share(['id' => 1]);
        $first = mighty()->partial('a');
        $second = mighty()->partial('b');
        $this->assertSame(
            '<style>a</style><script>b</script><b>A</b><i>B</i>',
            Blade::render('{{ mighty()->head() }}{{ $first }}{{ $second }}', compact('first', 'second'))
        );
        Http::assertSent(fn (Request $request) => $request['partial'] && $request['context']->id === 1);

        $this->app->forgetScopedInstances();
        $this->assertSame('', mighty()->head()->toHtml());
        mighty('index');
        Http::assertSent(fn (Request $request) => ! $request->hasHeader('Authorization')
            && $request->body() === '{"component":"index","props":{},"context":{},"partial":false}');
    }

    public function test_missing_partial_aborts_the_request(): void
    {
        Http::fakeSequence()->push(['status' => 404, 'content' => 'Page missing not found']);

        $this->expectException(NotFoundHttpException::class);
        mighty()->partial('missing');
    }
}
