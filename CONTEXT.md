# Mighty

Mighty lets a backend of any language render Astro pages on demand, the way Inertia.js lets a backend drive a JavaScript SPA. This glossary fixes the words the packages, docs, and issues use for that.

## Language

**Adapter**:
The integration between one backend framework (Hono, Laravel) and Mighty. An adapter offers asset requests to Mighty, turns requests for pages into render requests and returns Mighty’s responses to the backend.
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
A page Astro renders to static HTML at build time. A render request for it carries no props, and its components cannot read shared context; asking for either is an error.
_Avoid_: Static page

**Page name**:
The path of a page relative to the pages directory, without the `.astro` extension: `posts/index` names `posts/index.astro`, and `posts` names only `posts.astro`.
_Avoid_: Component name, component path

**Render request**:
The unit of work an adapter hands to Mighty: which page to render, with which props and shared context, and whether to render it as a partial.
_Avoid_: Render call, page request

**Asset request**:
An HTTP request for a resource such as a stylesheet, a prerendered document or an image generated on demand. Mighty can serve the resource or leave the request to the backend.

**Partial**:
An on-demand page rendered as a fragment with separate head assets for the surrounding HTML document.
_Avoid_: Partial page, component

**Head asset**:
A style or script Mighty supplies for a document’s head that several partials can share.

**Image endpoint**:
Astro’s HTTP endpoint for serving an image variant on demand, such as a 100-pixel-wide WebP made from a PNG.

**Image service**:
The provider Astro uses to generate image URLs and transform images. A project can use different image services at build time and at request time.

**Shared context**:
Per-request data the backend exposes to every Astro component in a render, outside of props. Auth user, session flashes, and CSRF tokens are typical.
_Avoid_: Globals, shared props, locals

**Sidecar**:
A renderer, such as a Cloudflare Worker, that runs separately from the backend and handles render requests and asset requests from an adapter.
_Avoid_: Render server, bridge, daemon
