//! Render Astro pages and partials from Laravel Rust handlers.

use std::collections::HashSet;

use laravel::config::{Config, Env};
use laravel::context;
use laravel::foundation::ServiceProvider;
use laravel::http::client::{Client, reqwest::redirect::Policy};
use laravel::http::{Response, StatusCode};
use laravel::view::{Html, IntoViewData, ViewData};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

/// Register this provider in the application's `with_providers` callback.
pub struct MightyServiceProvider;

impl ServiceProvider for MightyServiceProvider {
    fn config(&self, config: &mut Config, env: &Env) {
        config.set(Renderer {
            url: env
                .get("MIGHTY_URL")
                .unwrap_or_else(|| "http://127.0.0.1:4321/__mighty__/render".to_owned()),
            token: env.get("MIGHTY_TOKEN"),
            http: Client::new().configure_transport(|transport| transport.redirect(Policy::none())),
        });
    }
}

struct Renderer {
    url: String,
    token: Option<String>,
    http: Client,
}

const SHARED: &str = "mighty.context";

fn shared() -> Map<String, Value> {
    context::get_hidden(SHARED).unwrap_or_default()
}

/// Share a value with subsequent renders in this request, keeping it out of Laravel's logs.
pub fn share(name: &str, value: impl Serialize) -> laravel::Result<()> {
    let mut data = shared();
    data.insert(name.to_owned(), serde_json::to_value(value)?);
    context::add_hidden(SHARED, data);
    Ok(())
}

/// Render a page using Laravel's `data!`, a serializable struct, or `()` for no props.
pub async fn render(component: &str, props: impl IntoViewData) -> laravel::Result<Response> {
    let page = request(component, props, false).await?;
    let response = match page.status {
        404 => Response::new(page.content),
        _ => Response::new(Html::raw(page.content)),
    };
    Ok(response.with_status(StatusCode::from_u16(page.status)?))
}

/// A rendered fragment, or a missing page with status 404 and no head assets.
#[derive(Debug, Deserialize)]
pub struct Partial {
    pub status: u16,
    pub content: String,
    #[serde(default)]
    pub head: Vec<String>,
}

/// Render an on-demand page as a fragment for a surrounding HTML document.
pub async fn partial(component: &str, props: impl IntoViewData) -> laravel::Result<Partial> {
    request(component, props, true).await
}

/// Keep the first occurrence of each head asset in document order.
pub fn render_head(partials: &[&Partial]) -> String {
    let mut seen = HashSet::new();
    partials
        .iter()
        .flat_map(|part| &part.head)
        .filter(|tag| seen.insert(*tag))
        .map(String::as_str)
        .collect()
}

#[derive(Serialize)]
struct RenderRequest<'a> {
    component: &'a str,
    props: ViewData,
    context: Map<String, Value>,
    partial: bool,
}

async fn request(
    component: &str,
    props: impl IntoViewData,
    partial: bool,
) -> laravel::Result<Partial> {
    let config = laravel::config();
    let renderer = config.section::<Renderer>();
    let mut post = renderer.http.post(&renderer.url);
    if let Some(token) = &renderer.token {
        post = post.token(token);
    }

    let response = post
        .json(RenderRequest {
            component,
            props: props.into_view_data(),
            context: shared(),
            partial,
        })
        .await?;
    if response.status() != StatusCode::OK {
        return Err(laravel::Error::msg(format!(
            "Mighty returned HTTP {} rendering {component}",
            response.status()
        )));
    }
    Ok(response.json()?)
}
