<?php

declare(strict_types=1);

return [
    'url' => env('MIGHTY_URL', 'http://127.0.0.1:13715'),
    'host' => env('MIGHTY_HOST', ''),
    'asset_origin' => env('MIGHTY_ASSET_ORIGIN', ''),
    'runtime' => env('MIGHTY_RUNTIME', 'node'),
    'image_route' => env('MIGHTY_IMAGE_ROUTE', true),
];
