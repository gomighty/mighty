// Package mighty renders Astro pages from Laravel Go handlers.
package mighty

import (
	"context"
	"fmt"
	"maps"
	"net/http"
	"strings"

	laravel "go.laravel.com"
	"go.laravel.com/httpclient"
	"go.laravel.com/web"
)

// Package registers the Mighty sidecar with laravel.Options.Packages.
type Package struct{}

type renderer struct {
	url    string
	client *httpclient.Client
}

// Register reads the endpoint and optional bearer token from Laravel's environment.
func (Package) Register(app *laravel.Registrar) error {
	env := app.Env()
	client := httpclient.CheckRedirect(func(*http.Request, []*http.Request) error {
		// Keep render data and credentials at the configured endpoint.
		return http.ErrUseLastResponse
	})
	if token := env.String("MIGHTY_TOKEN"); token != "" {
		client = client.Token(token)
	}
	app.Services(renderer{
		url:    env.String("MIGHTY_URL", "http://127.0.0.1:4321/__mighty__/render"),
		client: client,
	})
	return nil
}

// Props holds JSON-serializable values for a page or its shared context.
type Props map[string]any

type sharedKey struct{}

// Share returns a request with additional context for all its renders. Later
// calls override earlier keys without changing the original request.
func Share(r *web.Request, values Props) *web.Request {
	merged := Props{}
	maps.Copy(merged, shared(r))
	maps.Copy(merged, values)
	return r.WithContext(context.WithValue(r.Context(), sharedKey{}, merged))
}

func shared(ctx context.Context) Props {
	values, _ := ctx.Value(sharedKey{}).(Props)
	return values
}

// Render returns HTML or a plain-text 404. Pass nil for pages that take no props.
func Render(ctx context.Context, page string, props Props) *web.Response {
	result, err := render(ctx, page, props, false)
	if err != nil {
		return web.Fail(err)
	}
	if result.Status == http.StatusNotFound {
		return web.Text(result.Content).WithStatus(result.Status)
	}
	return web.HTML(result.Content).WithStatus(result.Status)
}

// Result carries the rendered HTML and, for a partial, its ordered head assets.
type Result struct {
	Status  int      `json:"status"`
	Content string   `json:"content"`
	Head    []string `json:"head"`
}

// Partial renders an on-demand page as a fragment. A missing page has status 404.
func Partial(ctx context.Context, page string, props Props) (Result, error) {
	return render(ctx, page, props, true)
}

// RenderHead joins partials' head assets in document order, omitting duplicates.
func RenderHead(partials ...Result) string {
	var head strings.Builder
	seen := make(map[string]bool)
	for _, partial := range partials {
		for _, tag := range partial.Head {
			if !seen[tag] {
				seen[tag] = true
				head.WriteString(tag)
			}
		}
	}
	return head.String()
}

func render(ctx context.Context, page string, props Props, partial bool) (Result, error) {
	sidecar := laravel.ServicesOf[renderer](ctx)
	response, err := sidecar.client.JSON(struct {
		Page    string `json:"component"`
		Props   Props  `json:"props,omitempty"`
		Context Props  `json:"context,omitempty"`
		Partial bool   `json:"partial,omitzero"`
	}{page, props, shared(ctx), partial}).Post(ctx, sidecar.url)
	if err != nil {
		return Result{}, fmt.Errorf("mighty: rendering %q: %w", page, err)
	}
	if response.Status != http.StatusOK {
		return Result{}, fmt.Errorf("mighty: sidecar returned HTTP %d rendering %q", response.Status, page)
	}
	result, err := response.JSON[Result]()
	if err != nil {
		return Result{}, fmt.Errorf("mighty: decoding %q: %w", page, err)
	}
	switch result.Status {
	case 200, 404, 500:
		return result, nil
	default:
		return Result{}, fmt.Errorf("mighty: unexpected render status %d for %q", result.Status, page)
	}
}
