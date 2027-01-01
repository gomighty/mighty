<?php

declare(strict_types=1);

use Illuminate\Foundation\Testing\TestCase;

require __DIR__.'/SidecarProcess.php';

SidecarProcess::command('build')->mustRun();

pest()->extend(TestCase::class)->in('Feature', 'Browser');
pest()->browser()->timeout(10000);
