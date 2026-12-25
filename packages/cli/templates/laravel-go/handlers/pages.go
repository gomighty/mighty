package handlers

import (
	"errors"

	"app/models"

	mighty "github.com/gomighty/mighty/adapters/laravel-go"
	"go.laravel.com/web"
)

func Page(name string) web.Handler {
	return func(r *web.Request) *web.Response {
		return render(r, name, nil)
	}
}

func render(r *web.Request, page string, props mighty.Props) *web.Response {
	session := r.Session()
	shared := mighty.Props{
		"backend": "Laravel Go",
		"csrf":    session.Token(),
		"user":    nil,
	}
	if user := r.User[models.User](); user != nil {
		shared["user"] = mighty.Props{"name": user.Name, "email": user.Email}
	}
	if status, ok := session.Value[string]("status"); ok {
		shared["status"] = status
	}
	if invalid := session.Errors(""); len(invalid) > 0 {
		messages := map[string]string{}
		for field, reasons := range invalid.All() {
			messages[field] = reasons[0]
		}
		shared["errors"] = messages

		old := map[string]string{}
		for _, field := range []string{"name", "email", "title"} {
			if value, ok := session.OldInput(field); ok {
				old[field], _ = value.(string)
			}
		}
		shared["old"] = old
	}
	return mighty.Render(mighty.Share(r, shared), page, props)
}

func formError(path string, err error) *web.Response {
	if invalid, ok := errors.AsType[*web.InputError](err); ok {
		return web.Redirect(path).WithErrors(invalid).WithInput()
	}
	return web.Fail(err)
}
