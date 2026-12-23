package main

import (
	"context"
	"log"
	"os"

	"app/database/migrations"
	"app/models"
	"app/routes"

	mighty "github.com/gomighty/mighty/adapters/laravel-go"
	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/console"
	"go.laravel.com/db"
	"go.laravel.com/db/sqlite"
	"go.laravel.com/web"
)

func options() laravel.Options {
	return laravel.Options{
		Packages:   []laravel.Package{mighty.Package{}},
		Drivers:    []db.Driver{sqlite.Driver},
		Migrations: migrations.All,
		Routes:     laravel.Routes{Web: routes.Web, Health: "/up"},
		Middleware: func(m *laravel.Middleware, _ *config.Config) {
			if os.Getenv("MIGHTY_BACKEND") != "" {
				m.Proxies = []string{"127.0.0.1"}
			}
			m.Web.Prepend(web.MiddlewareFunc(func(r *web.Request, next web.Next) *web.Response {
				return next(r).WithHeader("Cache-Control", "private, no-store")
			}))
			m.Web.Append(auth.Session[models.User]{})
		},
	}
}

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}

func run() error {
	if err := os.MkdirAll("storage", 0700); err != nil {
		return err
	}
	app, err := laravel.New(options())
	if err != nil {
		return err
	}
	defer app.Close()

	ctx := context.Background()
	// Apply pending migrations when Mighty starts a local server.
	if app.Config().App.Env == config.Local && os.Getenv("MIGHTY_BACKEND") != "" {
		if err := app.Call(ctx, console.New(nil, os.Stdout, os.Stderr), "migrate"); err != nil {
			return err
		}
	}
	return app.Run(ctx)
}
