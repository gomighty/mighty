use laravel::prelude::*;

pub fn routes(route: &mut Router) {
    route.get("/", async || {
        mighty::share("backend", "Laravel Rust")?;
        mighty::render("index", data! { name => "Mighty" }).await
    });
}
