use std::process::ExitCode;

use laravel::foundation::ApplicationBuilder;
use laravel::prelude::*;
use laravel::validation::PasswordRule;
use laravel::{db, model};

mod auth;
mod routes;
mod settings;
mod tasks;
#[cfg(test)]
mod tests;

db::migrations!(fn migrations = "database/migrations");

fn main() -> ExitCode {
    configure().run()
}

fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_providers(|providers| {
            providers.add(mighty::MightyServiceProvider);
        })
        .with_migrations(migrations())
        .booted(async |_| {
            let app = &laravel::config().app;
            std::fs::create_dir_all(app.storage_path(""))?;
            if app.env.is_local() && std::env::var_os("MIGHTY_BACKEND").is_some() {
                db::migrate().await?;
            }
            Ok(())
        })
        .with_services(|app| {
            app.instance(PasswordRule::min(12));
        })
        .with_auth(|guards, _| {
            guards.session::<model::Users<auth::User>>();
        })
        .with_middleware(|middleware, _| {
            if std::env::var_os("MIGHTY_BACKEND").is_some() {
                middleware.trust_proxies(["127.0.0.1"]);
            }
            middleware.web(|web| {
                web.append(routes::web::share);
            });
        })
        .with_routing(|routing, _| {
            routing.web(routes::web::routes);
        })
}
