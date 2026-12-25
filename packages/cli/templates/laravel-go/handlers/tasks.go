package handlers

import (
	"app/models"

	mighty "github.com/gomighty/mighty/adapters/laravel-go"
	"go.laravel.com/db"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"
)

type task struct {
	ID        int64  `json:"id"`
	Title     string `json:"title"`
	Completed bool   `json:"completed"`
}

func tasks(r *web.Request) *db.Query {
	return db.Table("tasks").WhereEq("user_id", r.User[models.User]().ID)
}

func Dashboard(r *web.Request) *web.Response {
	items, err := tasks(r).Select("id", "title", "completed").OrderByDesc("id").Get[task](r)
	if err != nil {
		return web.Fail(err)
	}
	return render(r, "dashboard", mighty.Props{"tasks": items})
}

func CreateTask(r *web.Request) *web.Response {
	var form struct {
		Title string `json:"title"`
	}
	if err := r.ValidateInto(&form, rule.Field(&form.Title, rule.Required, rule.Max(120))); err != nil {
		return formError("/dashboard", err)
	}
	if err := db.Table("tasks").Insert(r, db.Values{
		"user_id": r.User[models.User]().ID,
		"title":   form.Title,
	}); err != nil {
		return web.Fail(err)
	}
	return web.Redirect("/dashboard")
}

func ToggleTask(r *web.Request) *web.Response {
	return taskResult(tasks(r).WhereEq("id", r.PathValue("id")).Update(r, db.Values{
		"completed": db.Raw("NOT completed"),
	}))
}

func DeleteTask(r *web.Request) *web.Response {
	return taskResult(tasks(r).WhereEq("id", r.PathValue("id")).Delete(r))
}

func taskResult(changed int64, err error) *web.Response {
	if err != nil {
		return web.Fail(err)
	}
	if changed == 0 {
		return web.Abort(404)
	}
	return web.Redirect("/dashboard")
}
