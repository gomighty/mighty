package mighty_test

import (
	"reflect"
	"testing"

	mighty "github.com/gomighty/mighty/adapters/laravel-go"
	laravel "go.laravel.com"
	"go.laravel.com/config"
	"go.laravel.com/httpclienttest"
	"go.laravel.com/laraveltest"
	"go.laravel.com/routing"
	"go.laravel.com/web"
)

func application(t *testing.T) *laraveltest.Client {
	return laraveltest.New(t, laravel.Options{
		Packages: []laravel.Package{mighty.Package{}},
		Routes: laravel.Routes{Web: func(route *routing.Router, _ *config.Config) {
			route.Get("/profile", func(r *web.Request) *web.Response {
				r = mighty.Share(r, mighty.Props{"user": "Aki", "locale": "en"})
				r = mighty.Share(r, mighty.Props{"locale": "ja"})
				return mighty.Render(r, "users/show", mighty.Props{"tab": "posts"})
			})
			route.Get("/", func(r *web.Request) *web.Response {
				return mighty.Render(r, "index", nil)
			})
		}},
	}, laraveltest.Env(map[string]string{
		"MIGHTY_URL":   "https://example.test/render",
		"MIGHTY_TOKEN": "test-token",
	}))
}

func TestRender(t *testing.T) {
	app := application(t)
	sidecar := httpclienttest.New(app).Respond("https://example.test/render", httpclienttest.NewSequence(
		httpclienttest.JSON(mighty.Result{Status: 200, Content: "<h1>Profile</h1>"}),
		httpclienttest.JSON(mighty.Result{Status: 404, Content: "Page index not found"}),
		httpclienttest.JSON(mighty.Result{Status: 500, Content: "<p>Overlay</p>"}),
	))

	app.Get("/profile").AssertOK().AssertHeader("Content-Type", "text/html; charset=utf-8").AssertSeeHTML("<h1>Profile</h1>")
	app.Get("/").AssertNotFound().AssertHeader("Content-Type", "text/plain; charset=utf-8").AssertSee("Page index not found")
	app.Get("/").AssertInternalServerError().AssertSeeHTML("<p>Overlay</p>")

	sidecar.AssertSentCount(3)
	request := sidecar.Sent()[0]
	if request.Method != "POST" || !request.HasHeader("Authorization", "Bearer test-token") {
		t.Errorf("unexpected request: %v", request)
	}
	want := map[string]any{
		"component": "users/show",
		"props":     map[string]any{"tab": "posts"},
		"context":   map[string]any{"user": "Aki", "locale": "ja"},
	}
	if got := request.Data(); !reflect.DeepEqual(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
	if got := sidecar.Sent()[1].Data(); !reflect.DeepEqual(got, map[string]any{"component": "index"}) {
		t.Errorf("unexpected props or shared context on separate request: %v", got)
	}
}

func TestPartial(t *testing.T) {
	app := application(t)
	sidecar := httpclienttest.New(app).Respond("*", httpclienttest.JSON(mighty.Result{
		Status: 200, Content: "<aside>Details</aside>", Head: []string{"<style>a{}</style>", "<script></script>"},
	}))
	partial, err := mighty.Partial(app.Context(), "details", nil)
	if err != nil {
		t.Fatal(err)
	}
	if partial.Status != 200 || partial.Content != "<aside>Details</aside>" || sidecar.Sent()[0].Data()["partial"] != true {
		t.Fatalf("unexpected partial: %v", partial)
	}
	second := mighty.Result{Head: []string{"<style>a{}</style>", "<style>b{}</style>"}}
	if got := mighty.RenderHead(partial, second); got != "<style>a{}</style><script></script><style>b{}</style>" {
		t.Errorf("unexpected head: %s", got)
	}
}

func TestSidecarFailures(t *testing.T) {
	app := application(t)
	httpclienttest.New(app).Respond("*", httpclienttest.NewSequence(
		httpclienttest.Status(401),
		httpclienttest.FailedConnection(),
		httpclienttest.Text("not JSON"),
		httpclienttest.Text("{}"),
	))
	app.Get("/").AssertInternalServerError()
	for _, scenario := range []string{"connection error", "malformed JSON", "missing status"} {
		if _, err := mighty.Partial(app.Context(), "details", nil); err == nil {
			t.Errorf("expected an error for %s", scenario)
		}
	}
}
