<?php

declare(strict_types=1);

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Factory;
use Mighty\Laravel\Exceptions\InvalidRenderRequestException;
use Mighty\Laravel\Exceptions\PageNotFoundException;
use Mighty\Laravel\Exceptions\RenderException;
use Mighty\Laravel\Exceptions\SidecarProtocolException;
use Mighty\Laravel\Exceptions\SidecarUnavailableException;
use Mighty\Laravel\Sidecar;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Process\Process;

final class SidecarTest extends TestCase
{
    private const URL = 'http://127.0.0.1:13715';

    private static Process $process;

    private Sidecar $client;

    public static function setUpBeforeClass(): void
    {
        self::$process = new Process([getenv('MIGHTY_RUNTIME') ?: 'node', 'sidecar.mjs'], dirname(__DIR__).'/app');
        self::$process->start();
        if (! self::$process->waitUntil(fn (string $type, string $output) => str_contains($output, 'Listening'))) {
            self::fail(self::$process->getErrorOutput());
        }
    }

    public static function tearDownAfterClass(): void
    {
        self::$process->stop();
    }

    protected function setUp(): void
    {
        $this->client = new Sidecar(new Factory, self::URL);
    }

    public function test_document_and_request_local_context(): void
    {
        $document = $this->client->render('posts/index', ['posts' => [[1, 2]]], ['locale' => 'fr'], ['header' => '<b>News</b>']);
        self::assertSame(200, $document['status']);
        self::assertStringStartsWith('<!DOCTYPE html>', $document['content']);
        self::assertStringContainsString('[[1,2]]', $document['content']);
        self::assertStringContainsString('fr', $document['content']);
        self::assertStringContainsString('<b>News</b>', $document['content']);
        self::assertArrayNotHasKey('head', $document);
        self::assertStringContainsString('>{}</span>', $this->client->render('posts/index')['content']);
    }

    public function test_fragment_with_head_and_slots(): void
    {
        $result = $this->client->render('widgets/card', slots: ['header' => '<b>News</b>', 'default' => '<em>Today</em>'], partial: true);
        self::assertStringNotContainsString('<html', $result['content']);
        self::assertStringContainsString('<b>News</b>', $result['content']);
        self::assertStringContainsString('<em>Today</em>', $result['content']);
        self::assertStringContainsString('teal', $result['head']['styles'][0]['children']);
        self::assertSame('module', $result['head']['scripts'][0]['props']['type']);
        self::assertStringEndsWith('/@vite/client', $result['head']['scripts'][0]['props']['src']);
        self::assertSame('', $result['head']['scripts'][0]['children']);
    }

    public function test_prerender_omits_slots_and_rejects_runtime_input(): void
    {
        self::assertStringContainsString('About', $this->client->render('about')['content']);
        $overlay = $this->client->render('about', ['bad' => true]);
        self::assertSame(500, $overlay['status']);
        self::assertStringContainsString('new ErrorOverlay', $overlay['content']);
        $this->expectException(RenderException::class);
        $this->client->render('about', partial: true);
    }

    public function test_missing_document(): void
    {
        $this->expectException(PageNotFoundException::class);
        $this->client->render('posts');
    }

    public function test_missing_partial(): void
    {
        $this->expectException(PageNotFoundException::class);
        $this->client->render('missing', partial: true);
    }

    public function test_malformed_input(): void
    {
        foreach (['{', '{"page":"about","props":[]}', '{"page":"about","slots":{"header":3}}'] as $body) {
            $response = (new Factory)->withBody($body)->post(self::URL.'/__mighty__/render');
            self::assertSame(400, $response->status());
            self::assertSame('invalid_request', $response->json('error.code'));
        }
        $this->expectException(InvalidRenderRequestException::class);
        $this->client->render('');
    }

    /** @return iterable<array{int,string}> */
    public static function protocolErrors(): iterable
    {
        yield [404, '{"error":{"code":"page_not_found","message":"wrong endpoint"}}'];
        yield [200, 'invalid'];
        yield [200, '{}'];
        yield [502, '{}'];
    }

    #[DataProvider('protocolErrors')]
    public function test_protocol_errors(int $status, string $body): void
    {
        $http = (new Factory)->fake(fn () => Factory::response($body, $status));
        $this->expectException(SidecarProtocolException::class);
        (new Sidecar($http, self::URL))->render('about');
    }

    public function test_unavailable(): void
    {
        try {
            (new Sidecar(new Factory, 'http://127.0.0.1:1'))->render('about');
            self::fail('Expected unavailable sidecar');
        } catch (SidecarUnavailableException $e) {
            self::assertInstanceOf(ConnectionException::class, $e->getPrevious());
            self::assertStringContainsString('mighty:dev', $e->getMessage());
        }
    }
}
