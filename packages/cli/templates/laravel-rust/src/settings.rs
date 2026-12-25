use laravel::auth::Auth;
use laravel::hash::Password;
use laravel::model::update;
use laravel::prelude::*;

use crate::auth::User;

#[laravel::input]
#[validate(authenticated)]
pub struct Profile {
    #[validate(required, max_length(80))]
    name: String,
}

pub async fn profile(
    Authenticated(mut user): Authenticated<User>,
    Valid(form): Valid<Profile>,
) -> laravel::Result<Redirect> {
    update!(user { name: form.name }).await?;
    Ok(Redirect::to("/settings").with("status", "Profile updated."))
}

#[laravel::input]
#[validate(authenticated)]
pub struct ChangePassword {
    #[validate(required, current_password)]
    current_password: Password,
    #[validate(required, password, confirmed)]
    password: Password,
}

pub async fn password(
    auth: Auth<User>,
    Valid(form): Valid<ChangePassword>,
) -> laravel::Result<Redirect> {
    auth.update_password(&form.password).await?;
    Ok(Redirect::to("/settings").with("status", "Password updated."))
}
