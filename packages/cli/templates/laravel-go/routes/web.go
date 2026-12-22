package routes

import (
	mighty "github.com/gomighty/mighty/adapters/laravel-go"
	"go.laravel.com/config"
	"go.laravel.com/routing"
	"go.laravel.com/web"
)

func Web(route *routing.Router, _ *config.Config) {
	route.Get("/", func(r *web.Request) *web.Response {
		r = mighty.Share(r, mighty.Props{"backend": "Laravel Go"})
		return mighty.Render(r, "index", mighty.Props{"name": "Mighty"})
	})
}
