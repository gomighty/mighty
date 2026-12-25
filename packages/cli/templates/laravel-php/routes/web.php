<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\TaskController;
use Illuminate\Support\Facades\Route;

Route::middleware('guest')->group(function () {
    Route::get('/', fn () => mighty('index'));
    Route::get('/login', fn () => mighty('login'))->name('login');
    Route::get('/register', fn () => mighty('register'));
    Route::post('/login', [AuthController::class, 'login']);
    Route::post('/register', [AuthController::class, 'register']);
});

Route::middleware(['auth', 'auth.session'])->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);

    Route::get('/dashboard', [TaskController::class, 'index'])->name('dashboard');
    Route::post('/tasks', [TaskController::class, 'store']);
    Route::post('/tasks/{task}/toggle', [TaskController::class, 'toggle'])->whereNumber('task');
    Route::post('/tasks/{task}/delete', [TaskController::class, 'destroy'])->whereNumber('task');

    Route::get('/settings', fn () => mighty('settings'));
    Route::post('/settings/profile', [SettingsController::class, 'profile']);
    Route::post('/settings/password', [SettingsController::class, 'password']);
});
