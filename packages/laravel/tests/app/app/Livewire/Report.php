<?php

declare(strict_types=1);

namespace App\Livewire;

use Livewire\Component;

final class Report extends Component
{
    public function render(): string
    {
        return '<div><mighty:widgets.card title="Live report" /></div>';
    }
}
