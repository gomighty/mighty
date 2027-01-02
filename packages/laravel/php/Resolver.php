<?php

declare(strict_types=1);

namespace Mighty\Laravel;

use Illuminate\Contracts\Support\Arrayable;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

final readonly class Resolver
{
    public function __construct(private Request $request) {}

    /**
     * @template Key of array-key
     *
     * @param  array<Key,mixed>  $values
     * @return array<Key,mixed>
     */
    public function resolve(array $values): array
    {
        return array_map($this->value(...), $values);
    }

    private function value(mixed $value): mixed
    {
        return match (true) {
            $value instanceof JsonResource => $value->toResponse($this->request)->getData(),
            is_object($value) && is_callable($value) => $this->value(app()->call($value)),
            $value instanceof Arrayable => $this->resolve($value->toArray()),
            is_array($value) => $this->resolve($value),
            default => $value,
        };
    }
}
