<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Route;

Route::get('/document', fn () => mighty('gallery'));
Route::get('/widgets', fn () => view('widgets'));
Route::get('/protected', function () {
    abort_unless(request()->header('X-Member') === 'yes', 403);

    return mighty('offline');
});
