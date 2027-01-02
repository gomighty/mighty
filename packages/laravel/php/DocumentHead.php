<?php

declare(strict_types=1);

namespace Mighty\Laravel;

use Illuminate\Http\Response as LaravelResponse;
use Symfony\Component\HttpFoundation\Response;

/**
 * @phpstan-import-type Head from Sidecar as Assets
 * @phpstan-import-type Element from Sidecar
 */
final class DocumentHead
{
    /** @var non-empty-string|null */
    private ?string $marker = null;

    /** @var array<string,true> */
    private array $tags = [];

    public function marker(): string
    {
        return $this->marker ??= '<!--mighty-'.bin2hex(random_bytes(16)).'-->';
    }

    /** @param Assets $assets */
    public function collect(array $assets): void
    {
        foreach ($assets['styles'] as $style) {
            $this->tags[$this->tag(isset($style['props']['href']) ? 'link' : 'style', $style)] = true;
        }
        foreach ($assets['scripts'] as $script) {
            $this->tags[$this->tag('script', $script)] = true;
        }
    }

    /** @param Element $element */
    private function tag(string $tag, array $element): string
    {
        $attrs = '';
        foreach ($element['props'] as $name => $value) {
            $attrs .= ' '.$name.'="'.e($value).'"';
        }
        $open = "<$tag$attrs>";

        return $tag === 'link' ? $open : $open.$element['children']."</$tag>";
    }

    public function finish(Response $response): void
    {
        if (($this->marker === null && ! $this->tags) ||
            ! str_starts_with((string) $response->headers->get('Content-Type'), 'text/html')) {
            return;
        }
        $html = $response->getContent();
        if ($html === false) {
            return;
        }

        if ($this->marker !== null && str_contains($html, $this->marker)) {
            [$before, $after] = explode($this->marker, $html, 2);
            $html = $before.implode("\n", array_keys($this->tags)).str_replace($this->marker, '', $after);
        } elseif ($this->tags && ! app()->isProduction()) {
            $html .= '<!-- Add @mightyHead inside <head> for Astro styles and scripts. https://github.com/gomighty/mighty/blob/main/packages/laravel/README.md#mightyhead -->';
        } else {
            return;
        }

        $original = $response instanceof LaravelResponse ? $response->original : null;
        $response->setContent($html);
        if ($response instanceof LaravelResponse) {
            $response->original = $original;
        }
        $response->headers->remove('Content-Length');
    }
}
