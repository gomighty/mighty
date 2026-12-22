<?php

namespace Mighty;

use Illuminate\Http\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\HtmlString;

final class Renderer
{
    private array $context = [];

    private array $assets = [];

    public function share(array $context): void
    {
        $this->context = array_replace($this->context, $context);
    }

    public function render(string $page, array $props = []): Response
    {
        $result = $this->request($page, $props, false);

        return response($result['content'], $result['status'], [
            'Content-Type' => $result['status'] === 404 ? 'text/plain; charset=UTF-8' : 'text/html; charset=UTF-8',
        ]);
    }

    public function partial(string $page, array $props = []): HtmlString
    {
        $result = $this->request($page, $props, true);
        abort_unless($result['status'] === 200, $result['status']);

        foreach ($result['head'] as $tag) {
            $this->assets[$tag] = $tag;
        }

        return new HtmlString($result['content']);
    }

    public function head(): HtmlString
    {
        return new HtmlString(implode('', $this->assets));
    }

    private function request(string $page, array $props, bool $partial): array
    {
        $client = Http::acceptJson()->withoutRedirecting();

        if (filled($token = config('mighty.token'))) {
            $client->withToken($token);
        }

        return $client->post(config('mighty.url'), [
            'component' => $page,
            'props' => (object) $props,
            'context' => (object) $this->context,
            'partial' => $partial,
        ])->throwUnlessStatus(200)->json();
    }
}
