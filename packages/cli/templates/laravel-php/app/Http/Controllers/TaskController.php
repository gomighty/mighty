<?php

namespace App\Http\Controllers;

use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class TaskController
{
    public function index(Request $request): Response
    {
        return mighty('dashboard', [
            'tasks' => $request->user()->tasks()->latest('id')->get(['id', 'title', 'completed']),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $request->user()->tasks()->create($request->validate([
            'title' => ['required', 'string', 'max:120'],
        ]));

        return redirect('/dashboard');
    }

    public function toggle(Request $request, string $task): RedirectResponse
    {
        $updated = $request->user()->tasks()->whereKey($task)->update([
            'completed' => DB::raw('NOT completed'),
        ]);
        abort_unless($updated, 404);

        return redirect('/dashboard');
    }

    public function destroy(Request $request, string $task): RedirectResponse
    {
        $deleted = $request->user()->tasks()->whereKey($task)->delete();
        abort_unless($deleted, 404);

        return redirect('/dashboard');
    }
}
