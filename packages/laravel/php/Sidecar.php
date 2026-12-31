<?php

declare(strict_types=1);

namespace Mighty\Laravel;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Factory;
use JsonException;
use Mighty\Laravel\Exceptions\InvalidRenderRequestException;
use Mighty\Laravel\Exceptions\PageNotFoundException;
use Mighty\Laravel\Exceptions\RenderException;
use Mighty\Laravel\Exceptions\SidecarProtocolException;
use Mighty\Laravel\Exceptions\SidecarUnavailableException;

/**
 * @phpstan-type Element array{props: array<string,string>, children: string}
 * @phpstan-type Head array{styles:list<Element>, scripts:list<Element>}
 * @phpstan-type Document array{status:200|500, content:string}
 * @phpstan-type Partial array{status:200, content:string, head:Head}
 */
final readonly class Sidecar
{
    public function __construct(private Factory $http, private string $url) {}

    /**
     * @param  array<array-key,mixed>  $props
     * @param  array<array-key,mixed>  $context
     * @param  array<string,string>  $slots
     * @return ($partial is true ? Partial : Document)
     */
    public function render(string $page, array $props = [], array $context = [], array $slots = [], bool $partial = false): array
    {
        $payload = ['page' => $page, 'props' => (object) $props, 'context' => (object) $context, 'partial' => $partial];
        if ($slots !== []) {
            $payload['slots'] = (object) $slots;
        }

        try {
            $response = $this->http->withoutRedirecting()
                ->withBody(json_encode($payload, JSON_THROW_ON_ERROR))
                ->post($this->url.'/__mighty__/render');
        } catch (ConnectionException $e) {
            throw new SidecarUnavailableException("Cannot reach Mighty at {$this->url}. Restart mighty:dev or mighty:start and check the configured address.", previous: $e);
        }

        try {
            $body = json_decode($response->body(), true, flags: JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw new SidecarProtocolException('Invalid JSON from Mighty.', previous: $e);
        }

        $status = $response->status();
        if (! is_array($body)) {
            throw new SidecarProtocolException('Expected a JSON object from Mighty.');
        }
        if ($status === 200 && is_string($body['content'] ?? null) &&
            ($partial ? ($body['status'] ?? null) === 200 && isset($body['head']) : in_array($body['status'] ?? null, [200, 500], true))) {
            /**
             * SidecarTest checks the nested head elements against the packaged renderer.
             *
             * @var ($partial is true ? Partial : Document) $body
             */
            return $body;
        }

        $error = $body['error'] ?? null;
        if (is_array($error) && is_string($error['message'] ?? null)) {
            throw match ([$status, $error['code'] ?? null]) {
                [400, 'invalid_request'] => new InvalidRenderRequestException($error['message']),
                [500, 'page_not_found'] => new PageNotFoundException($error['message']),
                [500, 'render_failed'] => new RenderException($error['message']),
                default => new SidecarProtocolException("Unexpected Mighty response (HTTP $status)."),
            };
        }
        throw new SidecarProtocolException("Unexpected Mighty response (HTTP $status).");
    }
}
