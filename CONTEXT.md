# Mighty

Mighty lets a backend of any language render Astro pages on demand, the way Inertia.js lets a backend drive a JavaScript SPA. This glossary fixes the words the packages, docs, and issues use for that.

## Language

**Adapter**:
The integration between one backend framework (Hono, Laravel) and Mighty. An adapter turns a backend request into a render request and returns the result as a backend response.
_Avoid_: Integration, plugin, driver

**Astro integration**:
An extension that adds features to Astro, such as support for interactive React components.
_Avoid_: Adapter, Mighty integration

**Page**:
An `.astro` file in the project's pages directory that Astro routes at a fixed path. `_`-prefixed files and dynamic routes (`[slug].astro`) are not pages: the backend owns routing, and props replace route params.
_Avoid_: Component, view, template

**On-demand page**:
A page Astro renders at request time in production. It can receive props, and its components can read shared context.
_Avoid_: Dynamic page

**Prerendered page**:
A page Astro renders to HTML at build time so an adapter can serve it without a running renderer. The page cannot receive props or read shared context. The deployment determines whether the HTML file is publicly accessible.
_Avoid_: Static page

**Page name**:
The path of a page relative to the pages directory, without the `.astro` extension: `posts/index` names `posts/index.astro`, and `posts` names only `posts.astro`.
_Avoid_: Component name, component path

**Build metadata**:
The information an adapter needs from a production build, including its page registry and the path of its image endpoint.

**Page registry**:
The complete set of pages in a build, keyed by page name. Each entry identifies an on-demand page or points to the HTML file for a prerendered page.
_Avoid_: Page manifest, page map

**Render request**:
The unit of work an adapter hands to Mighty: which page to render, with which props and shared context, and whether to render it as a partial.
_Avoid_: Render call, page request

**Partial**:
An on-demand page rendered as a fragment with separate head assets for the surrounding HTML document.
_Avoid_: Partial page, component

**Head asset**:
A style or script Mighty supplies for a document’s head that several partials can share.

**Shared context**:
Per-request data the backend exposes to every Astro component in a render, outside of props. Auth user, session flashes, and CSRF tokens are typical.
_Avoid_: Globals, shared props, locals

**Sidecar**:
A renderer, such as a Cloudflare Worker, that runs separately from the backend and handles render requests from an adapter.
_Avoid_: Render server, bridge, daemon
