use laravel::db;
use laravel::prelude::*;
use serde::Serialize;

use crate::auth::User;

#[derive(db::FromRow, Serialize)]
struct Task {
    id: u64,
    title: String,
    completed: bool,
}

#[laravel::auth::page(home)]
pub async fn dashboard(user: Authenticated<User>) -> laravel::Result<Response> {
    let tasks = db::query!(
        "SELECT id, title, completed FROM tasks WHERE user_id = {user.id} ORDER BY id DESC"
    )
    .select_as::<Task>()
    .await?;
    mighty::render("dashboard", data! { tasks }).await
}

#[laravel::input]
#[validate(authenticated)]
pub struct NewTask {
    #[validate(required, max_length(120))]
    title: String,
}

pub async fn create(
    user: Authenticated<User>,
    Valid(form): Valid<NewTask>,
) -> laravel::Result<Redirect> {
    db::query!("INSERT INTO tasks (user_id, title) VALUES ({user.id}, {form.title})")
        .insert()
        .await?;
    Ok(Redirect::to("/dashboard"))
}

pub async fn toggle(
    user: Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Redirect> {
    let changed = db::query!(
        "UPDATE tasks SET completed = NOT completed WHERE id = {id} AND user_id = {user.id}"
    )
    .update()
    .await?;
    if changed == 0 {
        laravel::abort!(404);
    }
    Ok(Redirect::to("/dashboard"))
}

pub async fn delete(
    user: Authenticated<User>,
    Params(id): Params<u64>,
) -> laravel::Result<Redirect> {
    let deleted = db::query!("DELETE FROM tasks WHERE id = {id} AND user_id = {user.id}")
        .delete()
        .await?;
    if deleted == 0 {
        laravel::abort!(404);
    }
    Ok(Redirect::to("/dashboard"))
}
