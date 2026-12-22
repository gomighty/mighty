package main

import (
	"os"

	"app/routes"

	mighty "github.com/gomighty/mighty/adapters/laravel-go"
	laravel "go.laravel.com"
	"go.laravel.com/config"
)

func main() {
	laravel.Run(laravel.Options{
		Packages: []laravel.Package{mighty.Package{}},
		Routes:   laravel.Routes{Web: routes.Web, Health: "/up"},
		Middleware: func(m *laravel.Middleware, _ *config.Config) {
			if os.Getenv("MIGHTY_BACKEND") != "" {
				m.Proxies = []string{"127.0.0.1"}
			}
		},
	})
}
