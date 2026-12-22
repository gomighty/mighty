use std::process::ExitCode;

use laravel::prelude::*;

mod routes;

fn main() -> ExitCode {
    Application::configure()
        .with_providers(|providers| {
            providers.add(mighty::MightyServiceProvider);
        })
        .with_middleware(|middleware, _| {
            if std::env::var_os("MIGHTY_BACKEND").is_some() {
                middleware.trust_proxies(["127.0.0.1"]);
            }
        })
        .with_routing(|routing, _| {
            routing.web(routes::web::routes);
        })
        .run()
}
