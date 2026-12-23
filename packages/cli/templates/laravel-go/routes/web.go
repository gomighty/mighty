package routes

import (
	"app/handlers"

	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/routing"
)

func Web(route *routing.Router, _ *config.Config) {
	route.Middleware(auth.RedirectIfAuthenticated{}).Group(func(route *routing.Router) {
		route.Get("/", handlers.Page("index"))
		route.Get("/login", handlers.Page("login")).Name("login")
		route.Post("/login", handlers.Login)
		route.Get("/register", handlers.Page("register"))
		route.Post("/register", handlers.Register)
	})

	route.Middleware(auth.Authenticate{}).Group(func(route *routing.Router) {
		route.Post("/logout", handlers.Logout)
		route.Get("/dashboard", handlers.Dashboard).Name("dashboard")
		route.Post("/tasks", handlers.CreateTask)
		route.Post("/tasks/{id}/toggle", handlers.ToggleTask).Where("id", routing.Number)
		route.Post("/tasks/{id}/delete", handlers.DeleteTask).Where("id", routing.Number)
		route.Get("/settings", handlers.Page("settings"))
		route.Post("/settings/profile", handlers.UpdateProfile)
		route.Post("/settings/password", handlers.UpdatePassword)
	})
}
