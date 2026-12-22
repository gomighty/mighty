<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    mighty()->share(['backend' => 'Laravel PHP']);

    return mighty('index', ['name' => 'Mighty']);
});
