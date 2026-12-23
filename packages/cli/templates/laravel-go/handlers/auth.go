package handlers

import (
	"app/models"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/model"
	"go.laravel.com/rate"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"
)

func newPassword(field *string) rule.FieldRules {
	return rule.Field(field, rule.Required, rule.Min(12), hash.Password, rule.Confirmed)
}

func Register(r *web.Request) *web.Response {
	var form struct {
		Name     string `json:"name"`
		Email    string `json:"email" transform:"lowercase"`
		Password string `json:"password"`
	}
	if err := r.ValidateInto(&form,
		rule.Field(&form.Name, rule.Required, rule.Max(80)),
		rule.Field(&form.Email, rule.Required, rule.Email, rule.Max(255)),
		newPassword(&form.Password),
	); err != nil {
		return formError("/register", err)
	}

	password, err := hash.Make(r, form.Password)
	if err != nil {
		return web.Fail(err)
	}
	user := models.User{Name: form.Name, Email: form.Email, Password: password}
	if err := model.Create(r, &user); err != nil {
		if db.IsUniqueViolation(err) {
			return web.Redirect("/register").WithError("email", "This email is already registered.").WithInput()
		}
		return web.Fail(err)
	}
	if err := auth.Login(r, &user, false); err != nil {
		return web.Fail(err)
	}
	return web.Redirect("/dashboard")
}

func Login(r *web.Request) *web.Response {
	var form struct {
		Email    string `json:"email" transform:"lowercase"`
		Password string `json:"password"`
	}
	if err := r.ValidateInto(&form,
		rule.Field(&form.Email, rule.Required, rule.Email, rule.Max(255)),
		rule.Field(&form.Password, rule.Required, hash.Password),
	); err != nil {
		return formError("/login", err)
	}
	if err := auth.AttemptThrottled(r, form.Email, form.Password, false, rate.PerMinute(5)); err != nil {
		return formError("/login", err)
	}
	return web.Redirect("/dashboard")
}

func Logout(r *web.Request) *web.Response {
	if err := auth.Logout(r); err != nil {
		return web.Fail(err)
	}
	return web.Redirect("/")
}

func UpdateProfile(r *web.Request) *web.Response {
	var form struct {
		Name string `json:"name"`
	}
	if err := r.ValidateInto(&form, rule.Field(&form.Name, rule.Required, rule.Max(80))); err != nil {
		return formError("/settings", err)
	}
	if err := model.Update(r, r.User[models.User](), db.Values{"name": form.Name}); err != nil {
		return web.Fail(err)
	}
	return web.Redirect("/settings").With("status", "Profile updated.")
}

func UpdatePassword(r *web.Request) *web.Response {
	var form struct {
		CurrentPassword string `json:"current_password"`
		Password        string `json:"password"`
	}
	if err := r.ValidateInto(&form,
		rule.Field(&form.CurrentPassword, rule.Required, auth.CurrentPassword),
		newPassword(&form.Password),
	); err != nil {
		return formError("/settings", err)
	}
	if err := auth.UpdatePassword(r, form.Password); err != nil {
		return web.Fail(err)
	}
	return web.Redirect("/settings").With("status", "Password updated.")
}
