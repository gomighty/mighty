# Mighty

Mighty lets a backend of any language render Astro pages on demand, the way Inertia.js lets a backend drive a JavaScript SPA. This glossary fixes the words the packages, docs, and issues use for that.

## Language

**Adapter**:
The integration between one backend framework (Hono, Laravel) and Mighty. An adapter turns a backend request into a render request and returns the result as a backend response.
_Avoid_: Integration, plugin, driver

**Astro integration**:
An extension of Astro that a project can use to render pages. For example, the React integration lets a page include interactive React components.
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

**Partial**:
An on-demand page rendered as a fragment for another HTML document. The adapter can place the partial’s head assets in the surrounding document.
_Avoid_: Partial page, component

**Head asset**:
A style or script Mighty supplies for a document’s head. Several partials in the same document can share a head asset.

**Shared context**:
Per-request data the backend exposes to every Astro component in a render, outside of props. Auth user, session flashes, and CSRF tokens are typical.
_Avoid_: Globals, shared props, locals

**Sidecar**:
A separate Node process that serves render requests over a local transport for adapters whose backend cannot run Astro in-process.
_Avoid_: Render server, bridge, daemon
