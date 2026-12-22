use laravel::http::client;
use laravel::testing::prelude::*;
use mighty_laravel as mighty;
use serde_json::json;

const ENDPOINT: &str = "https://renderer.test/render";

fn create() -> Application {
    Application::configure()
        .for_testing(env!("CARGO_MANIFEST_DIR"))
        .with_env("MIGHTY_URL", ENDPOINT)
        .with_env("MIGHTY_TOKEN", "test-token")
        .with_providers(|providers| {
            providers.add(mighty::MightyServiceProvider);
        })
        .with_routing(|routing, _| {
            routing.web(|route| {
                route.get("/", async || {
                    mighty::share("locale", "en")?;
                    mighty::share("locale", "ja")?;
                    mighty::render("posts/index", data! { page => 2 }).await
                });
                route.get("/about", async || mighty::render("about", ()).await);
            });
        })
        .create()
}

#[laravel::test(app = create)]
async fn renders_html_and_scopes_shared_data_to_the_request(app: Application) {
    let http = client::fake().with(
        ENDPOINT,
        json!({"status": 200, "content": "<h1>Posts</h1>"}),
    );

    app.get("/")
        .await
        .assert_ok()
        .assert_header_contains("content-type", "text/html")
        .assert_see_html("<h1>Posts</h1>");
    app.get("/about").await.assert_ok();

    http.assert_sent_count(2);
    http.assert_sent(|request| {
        request.method() == "POST"
            && request.has_header("authorization", "Bearer test-token")
            && request.data()
                == json!({
                    "component": "posts/index", "props": {"page": 2},
                    "context": {"locale": "ja"}, "partial": false
                })
    });
    http.assert_sent(|request| {
        request.data()
            == json!({
                "component": "about", "props": {}, "context": {}, "partial": false
            })
    });
}

#[laravel::test(app = create)]
async fn preserves_render_status_and_handles_missing_pages_as_text(app: Application) {
    let _http = client::fake().with(
        ENDPOINT,
        client::sequence()
            .push(json!({"status": 404, "content": "Page <x> not found"}))
            .push(json!({"status": 500, "content": "<h1>Overlay</h1>"})),
    );

    app.get("/")
        .await
        .assert_status(404)
        .assert_header_contains("content-type", "text/plain");
    app.get("/")
        .await
        .assert_status(500)
        .assert_see_html("<h1>Overlay</h1>");
}

#[laravel::test(app = create)]
async fn keeps_head_assets_in_first_seen_order(_app: Application) {
    let http = client::fake().with(
        ENDPOINT,
        client::sequence()
            .push(json!({
                "status": 200, "content": "<p>A</p>",
                "head": ["<style></style>", "<script></script>"]
            }))
            .push(json!({
                "status": 200, "content": "<p>B</p>",
                "head": ["<script></script>", "<link>"]
            })),
    );

    let first = mighty::partial("a", ()).await.unwrap();
    let second = mighty::partial("b", ()).await.unwrap();

    assert_eq!(first.content, "<p>A</p>");
    assert_eq!(
        mighty::render_head(&[&first, &second]),
        "<style></style><script></script><link>"
    );
    http.assert_sent(|request| request.data()["partial"] == true);
}

#[laravel::test(app = create)]
async fn transport_errors_are_not_render_results(_app: Application) {
    let _http = client::fake().with(
        ENDPOINT,
        client::sequence()
            .push(
                client::response()
                    .status(401)
                    .json(json!({"status": 200, "content": "not a page"})),
            )
            .push("invalid JSON")
            .push(client::failed_connection()),
    );

    assert!(mighty::render("index", ()).await.is_err());
    assert!(mighty::partial("index", ()).await.is_err());
    assert!(mighty::render("index", ()).await.is_err());
}
