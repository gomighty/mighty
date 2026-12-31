<?php

declare(strict_types=1);

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Factory;
use Illuminate\Http\Client\Pool;
use Illuminate\Http\Client\Response;
use Mighty\Laravel\Exceptions\InvalidRenderRequestException;
use Mighty\Laravel\Exceptions\PageNotFoundException;
use Mighty\Laravel\Exceptions\RenderException;
use Mighty\Laravel\Exceptions\SidecarProtocolException;
use Mighty\Laravel\Exceptions\SidecarUnavailableException;
use Mighty\Laravel\Sidecar;

const SIDECAR_URL = 'http://127.0.0.1:13715';

beforeAll(function () use (&$process): void {
    $process = SidecarProcess::start('development');
});

afterAll(function () use (&$process): void {
    $process?->stop();
});

function sidecarClient(): Sidecar
{
    return new Sidecar(new Factory, SIDECAR_URL);
}

test('document and request local context', function (): void {
    $client = sidecarClient();
    $document = $client->render('posts/index', ['posts' => [[1, 2]]], ['locale' => 'fr'], ['header' => '<b>News</b>']);
    expect($document['status'])->toBe(200);
    expect($document['content'])->toStartWith('<!DOCTYPE html>')
        ->toContain('[[1,2]]', 'fr', '<b>News</b>');
    expect($document)->not->toHaveKey('head');
    expect($client->render('posts/index')['content'])->toContain('>{}</span>');
});

test('concurrent requests keep their own context', function (): void {
    $url = SIDECAR_URL.'/__mighty__/render';
    $results = (new Factory)->pool(fn (Pool $pool) => [
        $pool->as('first')->post($url, ['page' => 'posts/index', 'context' => ['user' => 'first-user']]),
        $pool->as('second')->post($url, ['page' => 'posts/index', 'context' => ['user' => 'second-user']]),
    ]);
    foreach (['first', 'second'] as $key) {
        $result = $results[$key];
        if ($result instanceof Throwable) {
            throw $result;
        }
        expect($result)->toBeInstanceOf(Response::class);
        $content = $result->json('content');
        expect($content)->toBeString();
        expect($content)->toContain($key.'-user');
    }
});

test('fragment with head and slots', function (): void {
    $result = sidecarClient()->render('widgets/card', slots: ['header' => '<b>News</b>', 'default' => '<em>Today</em>'], partial: true);
    expect($result['content'])->not->toContain('<html');
    expect($result['content'])->toContain('<b>News</b>', '<em>Today</em>');
    expect($result['head']['styles'][0]['children'])->toContain('teal');
    expect($result['head']['scripts'][0]['props']['type'])->toBe('module');
    expect($result['head']['scripts'][0]['props']['src'])->toEndWith('/@vite/client');
    expect($result['head']['scripts'][0]['children'])->toBe('');
});

test('prerender omits slots and rejects runtime input', function (): void {
    $client = sidecarClient();
    expect($client->render('about')['content'])->toContain('About');
    $overlay = $client->render('about', ['bad' => true]);
    expect($overlay['status'])->toBe(500);
    expect($overlay['content'])->toContain('new ErrorOverlay');
    expect(fn () => $client->render('about', partial: true))->toThrow(RenderException::class);
});

test('missing document', function (): void {
    expect(fn () => sidecarClient()->render('posts'))->toThrow(PageNotFoundException::class);
});

test('missing partial', function (): void {
    expect(fn () => sidecarClient()->render('missing', partial: true))->toThrow(PageNotFoundException::class);
});

test('malformed input', function (): void {
    foreach ([
        '{',
        '{"page":"about","props":[]}',
        '{"page":"about","context":null}',
        '{"page":"about","slots":{"header":3}}',
        '{"page":"about","partial":"false"}',
    ] as $body) {
        $response = (new Factory)->withBody($body)->post(SIDECAR_URL.'/__mighty__/render');
        expect($response->status())->toBe(400);
        expect($response->json('error.code'))->toBe('invalid_request');
    }
    expect(fn () => sidecarClient()->render(''))->toThrow(InvalidRenderRequestException::class);
});

test('protocol errors', function (int $status, string $body): void {
    $http = (new Factory)->fake(fn () => Factory::response($body, $status));
    expect(fn () => (new Sidecar($http, SIDECAR_URL))->render('about'))->toThrow(SidecarProtocolException::class);
})->with([
    [404, '{"error":{"code":"page_not_found","message":"wrong endpoint"}}'],
    [200, 'invalid'],
    [200, '{}'],
    [200, '{"status":"200","content":"ok"}'],
    [200, '{"status":200,"content":null}'],
    [500, '{"error":{"code":"render_failed","message":123}}'],
    [502, '{}'],
]);

test('malformed partial responses are protocol errors', function (string $body): void {
    $http = (new Factory)->fake(fn () => Factory::response($body));
    expect(fn () => (new Sidecar($http, SIDECAR_URL))->render('widgets/card', partial: true))
        ->toThrow(SidecarProtocolException::class);
})->with([
    'overlay' => '{"status":500,"content":"error","head":{"styles":[],"scripts":[]}}',
    'invalid head' => '{"status":200,"content":"","head":"bad"}',
    'missing scripts' => '{"status":200,"content":"","head":{"styles":[]}}',
    'blank list' => '{"status":200,"content":"","head":{"styles":"","scripts":[]}}',
    'non-list styles' => '{"status":200,"content":"","head":{"styles":{"a":{"props":{},"children":""}},"scripts":[]}}',
    'missing children' => '{"status":200,"content":"","head":{"styles":[],"scripts":[{"props":{}}]}}',
    'blank props' => '{"status":200,"content":"","head":{"styles":[],"scripts":[{"props":"","children":""}]}}',
    'unnamed attribute' => '{"status":200,"content":"","head":{"styles":[],"scripts":[{"props":["module"],"children":""}]}}',
    'invalid attribute' => '{"status":200,"content":"","head":{"styles":[{"props":{"href":3},"children":""}],"scripts":[]}}',
]);

test('partial responses preserve empty HTML, assets and attributes', function (): void {
    $body = ['status' => 200, 'content' => '', 'head' => ['styles' => [], 'scripts' => [['props' => [], 'children' => '']]]];
    $http = (new Factory)->fake(fn () => Factory::response($body));
    expect((new Sidecar($http, SIDECAR_URL))->render('widgets/card', partial: true))->toBe($body);
});

test('unavailable', function (): void {
    $client = new Sidecar(new Factory, 'http://127.0.0.1:1');
    try {
        $client->render('about');
    } catch (SidecarUnavailableException $error) {
        expect($error->getPrevious())->toBeInstanceOf(ConnectionException::class);
        throw $error;
    }
})->throws(SidecarUnavailableException::class, 'mighty:dev');
