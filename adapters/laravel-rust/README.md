# Mighty for Laravel Rust

Render Astro pages from [Laravel Rust](https://laravel.com/rust/docs) 0.4 handlers. Requires Rust 1.99 or later.

From a Mighty checkout with dependencies installed, create a starter with `pnpm mighty new ../my-app --adapter laravel-rust`. The starter includes this crate as a local dependency named `mighty`.

For an existing application, copy this directory to `mighty/`, add `mighty = { package = "mighty-laravel", path = "mighty" }` under `[dependencies]`, and register `mighty::MightyServiceProvider` in the application's `with_providers` callback.

```rust
use laravel::prelude::*;

pub fn routes(route: &mut Router) {
    route.get("/", async || {
        mighty::share("backend", "Laravel Rust")?;
        mighty::render("index", data! { name => "Mighty" }).await
    });
}
```

The CLI supplies `MIGHTY_URL` and `MIGHTY_TOKEN` during development and preview. In production, set the full render endpoint in `MIGHTY_URL` and use the same secret `MIGHTY_TOKEN` on both servers.

Run `cargo test` in this directory to exercise the adapter through Laravel routes and Laravel's HTTP client fakes.
