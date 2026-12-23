<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

final class BcryptPassword implements ValidationRule
{
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        // Bcrypt counts bytes, while Laravel's string limits count characters.
        if (strlen($value) > 72 || str_contains($value, "\0")) {
            $fail('The :attribute must contain at most 72 bytes and no null characters.');
        }
    }
}
