<?php

declare(strict_types=1);

namespace Mighty\Laravel;

use JsonException;
use Mighty\Laravel\Exceptions\DeploymentException;
use Mighty\Laravel\Exceptions\PageNotFoundException;

/**
 * @phpstan-type Page array{kind:'onDemand'}|array{kind:'prerendered',file:string}
 * @phpstan-type Metadata array{base:string,serverEntry:string,pages:array<string,Page>}
 */
final class Build
{
    /** @var Metadata|null */
    private ?array $metadata = null;

    public function __construct(private readonly string $root) {}

    /** @return Metadata */
    public function metadata(): array
    {
        if ($this->metadata !== null) {
            return $this->metadata;
        }
        try {
            $metadata = json_decode($this->read('mighty/build.json'), true, flags: JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw new DeploymentException('Invalid Mighty build manifest. Run php artisan mighty:build.', previous: $e);
        }

        if (! is_array($metadata) || ! is_array($metadata['pages'] ?? null) || ! is_string($metadata['base'] ?? null) || ! is_string($metadata['serverEntry'] ?? null)) {
            throw new DeploymentException('Invalid Mighty build manifest. Run php artisan mighty:build.');
        }

        /** @var Metadata $metadata */
        return $this->metadata = $metadata;
    }

    public function prerenderedFile(string $page): ?string
    {
        $entry = $this->metadata()['pages'][$page] ?? throw new PageNotFoundException("Page $page not found");

        return $entry['kind'] === 'prerendered' ? $entry['file'] : null;
    }

    public function requireFile(string $file): string
    {
        $path = $this->root.'/'.$file;
        if (! is_file($path) || ! is_readable($path) || ! filesize($path)) {
            throw new DeploymentException("Cannot read $path. Run php artisan mighty:build or deploy the complete build.");
        }

        return $path;
    }

    public function read(string $file): string
    {
        $path = $this->requireFile($file);
        if (($contents = file_get_contents($path)) === false) {
            throw new DeploymentException("Cannot read $path. Run php artisan mighty:build or deploy the complete build.");
        }

        return $contents;
    }
}
