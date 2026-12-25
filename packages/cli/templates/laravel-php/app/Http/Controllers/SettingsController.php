<?php

namespace App\Http\Controllers;

use App\Rules\BcryptPassword;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class SettingsController
{
    public function profile(Request $request): RedirectResponse
    {
        $request->user()->update($request->validate([
            'name' => ['required', 'string', 'max:80'],
        ]));

        return redirect('/settings')->with('status', 'Your name has been updated.');
    }

    public function password(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'current_password' => ['bail', 'required', 'string', new BcryptPassword, 'current_password'],
            'password' => ['bail', 'required', 'string', 'min:12', new BcryptPassword, 'confirmed'],
        ]);

        $request->user()->update(['password' => Hash::make($data['password'])]);
        $request->session()->regenerate(true);

        return redirect('/settings')->with('status', 'Your password has been changed.');
    }
}
