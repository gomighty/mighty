<?php

use Illuminate\Encryption\Encrypter;
use Illuminate\Filesystem\Filesystem;
use Symfony\Component\Console\Input\ArrayInput;

require __DIR__.'/../vendor/autoload.php';

$files = new Filesystem;

foreach ([
    'bootstrap/cache',
    'resources/views',
    'storage/framework/cache/data',
    'storage/framework/sessions',
    'storage/framework/views',
    'storage/logs',
] as $directory) {
    $files->ensureDirectoryExists($directory);
}

if (getenv('COMPOSER_DEV_MODE') === '1' && ! $files->exists('.env')) {
    $key = 'base64:'.base64_encode(Encrypter::generateKey('AES-256-CBC'));
    $files->put('.env', str_replace('APP_KEY=', 'APP_KEY='.$key, $files->get('.env.example')));

    if (! $files->exists('database/database.sqlite') && ! getenv('DB_DATABASE') && ! getenv('DB_URL')) {
        touch('database/database.sqlite');
        $app = require __DIR__.'/app.php';
        exit($app->handleCommand(new ArrayInput(['command' => 'migrate', '--database' => 'sqlite'])));
    }
}
