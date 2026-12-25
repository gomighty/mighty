<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Rules\BcryptPassword;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AuthController
{
    public function register(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'email' => ['required', 'string', 'email', 'max:254'],
            'password' => ['bail', 'required', 'string', 'min:12', new BcryptPassword, 'confirmed'],
        ]);

        $user = User::createOrFirst(
            ['email' => Str::lower($data['email'])],
            ['name' => $data['name'], 'password' => Hash::make($data['password'])],
        );

        if (! $user->wasRecentlyCreated) {
            throw ValidationException::withMessages(['email' => 'This email is already registered.']);
        }

        Auth::login($user);

        return redirect('/dashboard');
    }

    public function login(Request $request): RedirectResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'string', 'email', 'max:254'],
            'password' => ['bail', 'required', 'string', new BcryptPassword],
        ]);

        $credentials['email'] = Str::lower($credentials['email']);
        $key = 'login:'.$credentials['email'].'|'.$request->ip();

        if (RateLimiter::tooManyAttempts($key, 5)) {
            throw ValidationException::withMessages(['email' => 'Too many sign-in attempts. Try again in a minute.']);
        }

        if (! Auth::attempt($credentials)) {
            RateLimiter::hit($key);

            throw ValidationException::withMessages(['email' => 'The email or password is incorrect.']);
        }

        RateLimiter::clear($key);

        return redirect('/dashboard');
    }

    public function logout(Request $request): RedirectResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect('/');
    }
}
