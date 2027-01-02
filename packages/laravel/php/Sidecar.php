<?php

declare(strict_types=1);

namespace Mighty\Laravel;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Factory;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\NestedRules;
use Illuminate\Validation\Rule;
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

        $validator = Validator::make($body, self::responseRules($status, $partial));
        if ($validator->fails()) {
            throw new SidecarProtocolException("Unexpected Mighty response (HTTP $status).");
        }

        if ($status !== 200) {
            $error = $validator->validated();
            $message = Arr::string($error, 'error.message');
            throw match ([$status, Arr::string($error, 'error.code')]) {
                [400, 'invalid_request'] => new InvalidRenderRequestException($message),
                [500, 'page_not_found'] => new PageNotFoundException($message),
                [500, 'render_failed'] => new RenderException($message),
                default => new SidecarProtocolException("Unexpected Mighty response (HTTP $status)."),
            };
        }

        /** @var ($partial is true ? Partial : Document) $body */
        return $body;
    }

    /** @return array<string, string|NestedRules> */
    private static function responseRules(int $status, bool $partial): array
    {
        if ($status !== 200) {
            return [
                'error.code' => 'required|string',
                'error.message' => 'present|string',
            ];
        }

        $rules = [
            'status' => $partial ? 'required|integer:strict|in:200' : 'required|integer:strict|in:200,500',
            'content' => 'present|string',
        ];
        if (! $partial) {
            return $rules;
        }

        return $rules + [
            'head' => 'required|array:styles,scripts|required_array_keys:styles,scripts',
            'head.*' => Rule::forEach(fn (mixed $items) => $items === [] ? 'present' : 'required|list'),
            'head.*.*' => 'required|array',
            'head.*.*.props' => Rule::forEach(fn (mixed $props) => [
                Rule::requiredIf($props !== []),
                'array',
                Rule::prohibitedIf(is_array($props) && array_filter(array_keys($props), 'is_int') !== []),
            ]),
            'head.*.*.props.*' => 'string',
            'head.*.*.children' => 'present|string',
        ];
    }
}
