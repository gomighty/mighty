# Mighty for Laravel Go

Render Astro pages from [Laravel Go](https://laravel.com/go/docs) handlers. This module targets Go 1.27+ and Laravel Go v0.4.0.

The Mighty starter includes this module in `mighty/`. For an existing app, copy this directory there, then run these commands from the app root.

```sh
go mod edit -replace github.com/gomighty/mighty/adapters/laravel-go=./mighty
go get github.com/gomighty/mighty/adapters/laravel-go@v0.0.0
```

Import `mighty "github.com/gomighty/mighty/adapters/laravel-go"` in the files that use it. Register the [package](https://laravel.com/go/docs/packages) in your `laravel.Options`.

```go
Packages: []laravel.Package{mighty.Package{}},
```

In `routes/web.go`, give Laravel the public URL and Mighty the page name.

```go
route.Get("/profile", func(r *web.Request) *web.Response {
    r = mighty.Share(r, mighty.Props{"locale": "ja"})
    return mighty.Render(r, "users/show", mighty.Props{"name": "Aki"})
})
```

`Share` returns a request with additional shared context. Pass that request to `next` in middleware or use it for subsequent renders. Later calls override matching keys. Pass `nil` as props for a prerendered page.

For a fragment, call `card, err := mighty.Partial(r, "card", nil)`. Check `err` and `card.Status` before inserting `card.Content` as HTML. Use `mighty.RenderHead(card, sidebar)` in the surrounding document's head to include each asset once, in order.

The adapter reads `MIGHTY_URL` from Laravel's environment, defaulting to `http://127.0.0.1:4321/__mighty__/render`. The CLI supplies a matching `MIGHTY_TOKEN` for local development and preview. Configure the same secret on both services in production. Keep this endpoint private. The adapter preserves the page status and passes transport errors to Laravel through `web.Fail`.

Run `go test ./...` from the module directory to exercise Laravel routes and the render protocol with Laravel's [HTTP client fakes](https://laravel.com/go/docs/http-client#testing).
