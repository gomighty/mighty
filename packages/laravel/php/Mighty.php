<?php

declare(strict_types=1);

namespace Mighty\Laravel;

use Illuminate\Contracts\Support\Htmlable;
use Illuminate\Http\Response;
use Mighty\Laravel\Exceptions\InvalidRenderRequestException;

final class Mighty
{
    public function __construct(private readonly Sidecar $sidecar, private readonly ?Build $build) {}

    /**
     * @param  array<string,mixed>  $props
     * @param  array<string,string|Htmlable>  $slots
     */
    public function render(string $page, array $props = [], array $slots = []): MightyResponse
    {
        return new MightyResponse(function () use ($page, $props, $slots): Response {
            $file = $this->build?->prerenderedFile($page);
            if ($file !== null) {
                if ($props !== [] || $slots !== []) {
                    throw new InvalidRenderRequestException("Prerendered page $page cannot receive props or slots.");
                }

                return new Response($this->build->read($file));
            }

            $result = $this->sidecar->render($page, $props, slots: array_map(e(...), $slots));

            return new Response($result['content'], $result['status']);
        });
    }
}
