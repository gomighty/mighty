<?php

declare(strict_types=1);

use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use Mighty\Laravel\Facades\Mighty;
use Mighty\Laravel\HandleMightyRequests;

use function Pest\Laravel\get;
use function Pest\Laravel\withoutExceptionHandling;

beforeEach(function (): void {
    Http::fake(['*' => Http::response(['content' => 'ok', 'status' => 200])]);
});

test('shared values resolve once without leaking across worker requests', function (): void {
    $calls = 0;
    Mighty::share(['locale' => 'en', 'user' => function (Request $request) use (&$calls) {
        return [$request->path(), ++$calls];
    }]);
    mighty()->share('locale', 'fr');
    mighty('about')->toResponse(request());
    expect($calls)->toBe(0);
    mighty('posts/index')->toResponse(request());
    Mighty::share('locale', fn () => 'de');
    mighty('posts/index')->toResponse(request());
    expect($calls)->toBe(1);
    app()->forgetScopedInstances();
    Mighty::render('posts/index')->toResponse(request());
    $requests = Http::recorded();
    expect($requests[0][0]->data()['context'])->toBe(['locale' => 'fr', 'user' => ['/', 1]]);
    expect($requests[1][0]->data()['context'])->toBe(['locale' => 'de', 'user' => ['/', 1]]);
    expect($requests[2][0]->body())->toContain('"context":{}', '"props":{}');
    expect($requests[2][0]->data())->not->toHaveKey('slots');
});

test('middleware shares only with rendered pages', function (): void {
    Route::middleware(SharePath::class)->group(function () {
        Route::get('/skip', fn () => redirect('/dashboard'));
        Route::get('/dashboard', fn () => mighty('posts/index', ['path' => 'prop']));
    });
    withoutExceptionHandling();
    get('/skip')->assertRedirect('/dashboard');
    Http::assertNothingSent();
    get('/dashboard')->assertOk();
    $data = Http::recorded()[0][0]->data();
    expect($data['context'])->toBe(['path' => 'dashboard']);
    expect($data['props'])->toBe(['path' => 'prop']);
});

test('lazy injected props and nested lists', function (): void {
    $action = new class
    {
        public int $calls = 0;

        /** @return array{string,list<int>} */
        public function __invoke(Request $request): array
        {
            $this->calls++;

            return [$request->path(), [1, 2]];
        }
    };
    $response = mighty('posts/index', ['value' => collect(['items' => fn () => $action]), 'callable' => [Mighty::class, 'render'], 'string' => 'time']);
    expect($action->calls)->toBe(0);
    $response->toResponse(request());
    expect($action->calls)->toBe(1);
    expect(Http::recorded()[0][0]->data()['props'])->toBe(['value' => ['items' => ['/', [1, 2]]], 'callable' => [Mighty::class, 'render'], 'string' => 'time']);
});

test('resources preserve pagination wrapping and hidden attributes', function (): void {
    $user = new class extends Model
    {
        protected $hidden = ['password'];
    };
    $user->forceFill(['id' => 1, 'password' => 'secret']);
    $resource = new JsonResource($user);
    $paginator = new LengthAwarePaginator([$user], 3, 1, 1);
    Mighty::share('user', $resource->additional(['extra' => true]));
    mighty('posts/index', ['users' => fn () => JsonResource::collection($paginator), 'model' => $user])->toResponse(request());
    $sent = Http::recorded()[0][0];
    expect($sent->body())->not->toContain('secret');
    expect(data_get($sent->data(), 'context.user'))->toBe(['data' => ['id' => 1], 'extra' => true]);
    expect(data_get($sent->data(), 'props.users.data'))->toBe([['id' => 1]]);
    expect(data_get($sent->data(), 'props.users.meta.total'))->toBe(3);
    expect(data_get($sent->data(), 'props.users.links.next'))->not->toBeEmpty();
    expect(data_get($sent->data(), 'props.model'))->toBe(['id' => 1]);
});

test('encoding errors propagate', function (): void {
    expect(fn () => mighty('posts/index', ['invalid' => INF])->toResponse(request()))->toThrow(JsonException::class);
});

final class SharePath extends HandleMightyRequests
{
    public function share(Request $request): array
    {
        return ['path' => fn () => $request->is('skip') ? throw new LogicException('Unexpected resolution') : $request->path()];
    }
}
