use std::collections::HashMap;

use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::http::{Next, middleware};
use laravel::prelude::*;

use crate::{auth, settings, tasks};

pub fn routes(route: &mut Router) {
    route.middleware(RedirectIfAuthenticated).group(|route| {
        route.get("/", async || mighty::render("index", ()).await);
        route.get("/register", async || mighty::render("register", ()).await);
        route.post("/register", auth::register);
        route.get("/login", auth::show_login);
        route.post("/login", auth::login);
    });

    route.middleware(Authenticate).group(|route| {
        route.post("/logout", auth::logout);
        route.get("/dashboard", tasks::dashboard);
        route.post("/tasks", tasks::create);
        route.post("/tasks/{id}/toggle", tasks::toggle);
        route.post("/tasks/{id}/delete", tasks::delete);
        route.get("/settings", async || mighty::render("settings", ()).await);
        route.post("/settings/profile", settings::profile);
        route.post("/settings/password", settings::password);
    });
}

#[middleware]
pub async fn share(request: Request, next: Next) -> laravel::Result<Response> {
    if request.method() == "GET" || request.method() == "HEAD" {
        let session = request.session()?;
        let user = request.user::<auth::User>().await?;
        mighty::share("backend", "Laravel Rust")?;
        mighty::share(
            "user",
            user.map(|user| data! { name => user.name, email => user.email }),
        )?;
        mighty::share("csrf", session.token())?;
        if let Some(status) = session.get::<String>("status") {
            mighty::share("status", status)?;
        }
        if let Some(messages) = session.get::<HashMap<String, Vec<String>>>("errors.default") {
            let errors: HashMap<_, _> = messages
                .into_iter()
                .filter_map(|(field, messages)| {
                    messages.into_iter().next().map(|message| (field, message))
                })
                .collect();
            let old: HashMap<_, _> = ["name", "email", "title"]
                .into_iter()
                .filter_map(|key| session.old::<String>(key).map(|value| (key, value)))
                .collect();
            mighty::share("errors", errors)?;
            mighty::share("old", old)?;
        }
    }
    Ok(next
        .run(request)
        .await
        .with_header("cache-control", "private, no-store"))
}
