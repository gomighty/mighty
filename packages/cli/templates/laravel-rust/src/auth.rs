use laravel::auth::{Auth, Authenticatable, RememberToken};
use laravel::hash::{Password, PasswordHash};
use laravel::model::{create, model};
use laravel::prelude::*;
use laravel::rate_limit::Limit;
use laravel::validation::invalid;

#[model]
#[derive(Authenticatable)]
pub struct User {
    pub id: u64,
    pub name: String,
    pub email: String,
    #[serde(skip)]
    pub password: PasswordHash,
    #[serde(skip)]
    pub remember_token: Option<RememberToken>,
}

#[laravel::input]
#[validate(anyone)]
pub struct Register {
    #[validate(required, max_length(80))]
    name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(254))]
    email: String,
    #[validate(required, password, confirmed)]
    password: Password,
}

pub async fn register(auth: Auth<User>, Valid(form): Valid<Register>) -> laravel::Result<Redirect> {
    let result = create!(User {
        name: form.name,
        email: form.email,
        password: &form.password,
    })
    .await;
    let user = match result {
        Ok(user) => user,
        Err(error) if laravel::db::is_unique_violation(&error) => {
            invalid!(email => "That email is already registered.");
        }
        Err(error) => return Err(error),
    };
    auth.login(&user).await?;
    Ok(Redirect::to("/dashboard"))
}

#[laravel::auth::page(login)]
pub async fn show_login() -> laravel::Result<Response> {
    mighty::render("login", ()).await
}

#[laravel::input]
#[validate(anyone)]
pub struct Login {
    #[transform(lowercase)]
    #[validate(required, email, max_length(254))]
    email: String,
    #[validate(required)]
    password: Password,
}

pub async fn login(auth: Auth<User>, Valid(form): Valid<Login>) -> laravel::Result<Redirect> {
    auth.attempt(&form.email, &form.password)
        .throttle(Limit::per_minute(5))
        .await?;
    Ok(Redirect::to("/dashboard"))
}

pub async fn logout(auth: Auth<User>) -> laravel::Result<Redirect> {
    auth.logout().await?;
    Ok(Redirect::to("/"))
}
