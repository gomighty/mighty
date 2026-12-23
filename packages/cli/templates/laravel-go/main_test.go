package main

import (
	"net/url"
	"strings"
	"testing"

	mighty "github.com/gomighty/mighty/adapters/laravel-go"
	"go.laravel.com/httpclienttest"
	"go.laravel.com/laraveltest"
)

// Echo the render request so the tests can inspect what Astro receives.
func client(t *testing.T) *laraveltest.Client {
	app := laraveltest.New(t, options(), laraveltest.RefreshDatabase, laraveltest.Env(map[string]string{
		"DATABASE_URL":   "sqlite::memory:",
		"SESSION_DRIVER": "database",
		"CACHE_STORE":    "database",
	}))
	httpclienttest.New(app).Respond("*", httpclienttest.AnswerFunc(func(req *httpclienttest.Request) httpclienttest.Answer {
		return httpclienttest.JSON(mighty.Result{Status: 200, Content: string(req.Body)})
	}))
	return app
}

func signup(email string) url.Values {
	return url.Values{
		"name":                  {"  Aki "},
		"email":                 {email},
		"password":              {"first password"},
		"password_confirmation": {"first password"},
	}
}

func TestAccount(t *testing.T) {
	app := client(t)
	app.Get("/dashboard").AssertRedirect("/login").AssertJSONPath("context.user", nil)
	app.Get("/settings").AssertRedirect("/login")
	app.WithHeader("Sec-Fetch-Site", "cross-site").Post("/register", signup("aki@example.com")).AssertForbidden()
	user := map[string]string{"name": "Aki", "email": "aki@example.com"}
	app.Post("/register", signup("Aki@example.com")).AssertRedirect("/dashboard").
		AssertAuthenticated().AssertHeader("Cache-Control", "private, no-store").
		AssertJSONCount("props.tasks", 0).AssertJSONPath("context.user", user)
	app.Get("/login").AssertRedirect("/dashboard")
	app.Post("/settings/profile", url.Values{"name": {"Mai"}}).
		AssertRedirect("/settings").AssertJSONPath("context.user.name", "Mai")

	change := url.Values{
		"current_password":      {"wrong password"},
		"password":              {"second password"},
		"password_confirmation": {"second password"},
	}
	app.Post("/settings/password", change).AssertInvalid("current_password").
		AssertDontSee("wrong password").AssertDontSee("second password")
	change.Set("current_password", "first password")
	app.Post("/settings/password", change).AssertRedirect("/settings").
		AssertAuthenticated().AssertJSONPath("context.status", "Password updated.")
	app.Post("/logout", nil).AssertRedirect("/").AssertGuest()
	app.Post("/register", signup("aki@example.com")).AssertInvalid("email")
	credentials := url.Values{"email": {"Aki@example.com"}, "password": {"first password"}}
	app.Post("/login", credentials).AssertInvalid("email").AssertGuest()
	credentials.Set("password", "second password")
	app.Post("/login", credentials).AssertAuthenticated().AssertRedirect("/dashboard")
}

func TestLoginThrottle(t *testing.T) {
	app := client(t)
	form := url.Values{"email": {"aki@example.com"}, "password": {"wrong password"}}
	for range 5 {
		app.Post("/login", form).AssertInvalid("email")
	}
	app.Post("/login", form).AssertInvalidMessage("email", "Too many login attempts.")
}

func TestFormErrors(t *testing.T) {
	app := client(t)
	form := signup("aki@example.com")
	for _, password := range []string{"too short", strings.Repeat("あ", 25)} {
		form.Set("password", password)
		form.Set("password_confirmation", password)
		app.Post("/register", form).AssertInvalid("password").AssertRedirect("/register").
			AssertJSONPath("context.old.name", "Aki").AssertJSONMissingPath("context.old.password").
			AssertDontSee(password)
	}
	app.AssertDatabaseCount("users", 0)
}

func TestTasksBelongToTheirOwner(t *testing.T) {
	app := client(t)
	app.Post("/register", signup("aki@example.com")).AssertAuthenticated()
	app.Post("/tasks", url.Values{"title": {"  "}}).AssertInvalid("title")
	app.Post("/tasks", url.Values{"title": {"  Read  "}}).AssertJSONPath("props.tasks.0.title", "Read")
	app.Post("/tasks/1/toggle", nil).AssertJSONPath("props.tasks.0.completed", true)
	app.Post("/logout", nil).AssertGuest()
	app.Post("/register", signup("mai@example.com")).AssertJSONCount("props.tasks", 0)
	app.Post("/tasks/1/toggle", nil).AssertNotFound()
	app.Post("/tasks/1/delete", nil).AssertNotFound()
	app.Post("/tasks", url.Values{"title": {"Write"}}).AssertJSONCount("props.tasks", 1)
	app.Post("/tasks/2/delete", nil).AssertJSONCount("props.tasks", 0)
	app.AssertDatabaseCount("tasks", 1)
}
