<?php

declare(strict_types=1);

namespace Mighty\Laravel;

use Illuminate\Contracts\Support\Htmlable;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Mighty\Laravel\Exceptions\InvalidRenderRequestException;

/**
 * @phpstan-import-type Document from Sidecar
 * @phpstan-import-type Partial from Sidecar
 */
final class Mighty
{
    /** @var array<string,mixed> */
    private array $pending = [];

    /** @var array<string,mixed> */
    private array $context = [];

    public function __construct(private readonly Sidecar $sidecar, private readonly ?Build $build) {}

    /** @param string|array<string,mixed> $key */
    public function share(string|array $key, mixed $value = null): void
    {
        $this->pending = array_replace($this->pending, is_array($key) ? $key : [$key => $value]);
    }

    /**
     * @param  array<string,mixed>  $props
     * @param  array<string,string|Htmlable>  $slots
     */
    public function render(string $page, array $props = [], array $slots = []): MightyResponse
    {
        return new MightyResponse(function (Request $request) use ($page, $props, $slots): Response {
            $file = $this->build?->prerenderedFile($page);
            if ($file !== null) {
                if ($props !== [] || $slots !== []) {
                    throw new InvalidRenderRequestException("Prerendered page $page cannot receive props or slots.");
                }

                return new Response($this->build->read($file));
            }

            $result = $this->request($request, $page, $props, $slots, false);

            return new Response($result['content'], $result['status']);
        });
    }

    /**
     * @param  array<string,mixed>  $props
     * @param  array<string,string|Htmlable>  $slots
     */
    public function partial(string $page, array $props = [], array $slots = []): MightyPartial
    {
        return new MightyPartial(function () use ($page, $props, $slots): string {
            if ($this->build?->prerenderedFile($page) !== null) {
                throw new InvalidRenderRequestException("Prerendered page $page cannot be rendered as a partial.");
            }
            $result = $this->request(request(), $page, $props, $slots, true);
            app(DocumentHead::class)->collect($result['head']);

            return $result['content'];
        });
    }

    /**
     * @param  array<string,mixed>  $props
     * @param  array<string,string|Htmlable>  $slots
     * @return ($partial is true ? Partial : Document)
     */
    private function request(Request $request, string $page, array $props, array $slots, bool $partial): array
    {
        $resolver = new Resolver($request);
        $this->context = array_replace($this->context, $resolver->resolve($this->pending));
        $this->pending = [];

        return $this->sidecar->render($page, $resolver->resolve($props), $this->context, array_map(e(...), $slots), $partial);
    }
}
