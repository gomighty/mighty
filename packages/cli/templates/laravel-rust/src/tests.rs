use laravel::http::client;
use laravel::model::create;
use laravel::testing::prelude::*;

use crate::auth::User;

fn create_app() -> Application {
    crate::configure()
        .for_testing(env!("CARGO_MANIFEST_DIR"))
        .with_envs([
            ("DB_CONNECTION", "sqlite"),
            ("DATABASE_URL", "sqlite::memory:"),
            ("SESSION_DRIVER", "database"),
            ("CACHE_STORE", "database"),
        ])
        .refresh_database()
        .create()
}

#[laravel::test(app = create_app)]
async fn registration_starts_a_private_session(app: Application) {
    let renderer = client::fake().with("*", json!({"status": 200, "content": "<h1>Tasks</h1>"}));
    app.get("/dashboard").await.assert_redirect_to("/login");

    let signup = app
        .post("/register")
        .form([
            ("name", "Ada"),
            ("email", "Ada@example.test"),
            ("password", "test-only-password"),
            ("password_confirmation", "test-only-password"),
        ])
        .await;
    signup
        .assert_authenticated()
        .assert_redirect_to("/dashboard");
    app.get("/dashboard")
        .with_cookies_from(&signup)
        .await
        .assert_ok()
        .assert_header_contains("cache-control", "no-store");
    renderer.assert_sent(|request| {
        let data = request.data();
        data["component"] == "dashboard"
            && data["props"]["tasks"] == json!([])
            && data["context"]["user"] == json!({"name": "Ada", "email": "ada@example.test"})
    });

    app.post("/logout")
        .with_cookies_from(&signup)
        .await
        .assert_guest();
    app.get("/dashboard")
        .with_cookies_from(&signup)
        .await
        .assert_redirect_to("/login");
}

#[laravel::test(app = create_app)]
async fn tasks_belong_to_their_creator(app: Application) -> laravel::Result<()> {
    let owner = create!(User {
        name: "Ada",
        email: "ada@example.test",
        password: "test-only-password"
    })
    .await?;
    let other = create!(User {
        name: "Jo",
        email: "jo@example.test",
        password: "test-only-password"
    })
    .await?;
    app.post("/tasks")
        .acting_as(&owner)
        .form([("title", "Send the invitation")])
        .await
        .assert_redirect_to("/dashboard");
    let id = laravel::db::query!("SELECT id FROM tasks")
        .scalar::<u64>()
        .await?
        .unwrap();

    for action in ["toggle", "delete"] {
        app.post(format!("/tasks/{id}/{action}"))
            .acting_as(&other)
            .await
            .assert_not_found();
    }
    app.post(format!("/tasks/{id}/toggle"))
        .acting_as(&owner)
        .await
        .assert_redirect_to("/dashboard");
    app.post(format!("/tasks/{id}/delete"))
        .acting_as(&owner)
        .await
        .assert_redirect_to("/dashboard");
    Ok(())
}
