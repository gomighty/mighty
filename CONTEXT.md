# Mighty

Mighty lets a backend of any language render Astro pages on demand, the way Inertia.js lets a backend drive a JavaScript SPA. This glossary fixes the words the packages, docs, and issues use for that.

## Language

**Adapter**:
The integration between one backend framework (Hono, Laravel) and Mighty. An adapter turns a backend request into a render request and returns the result as a backend response.
_Avoid_: Integration, plugin, driver

**Page**:
An `.astro` file in the project's pages directory that Astro routes at a fixed path, and that a render request can therefore name. Files Astro leaves out of routing (`_`-prefixed helpers), dynamic routes (`[slug].astro`), endpoints, and Markdown pages are not pages: the backend owns routing, and props replace route params.
_Avoid_: Component, view, template

**Prerendered page**:
A page Astro renders to static HTML at build time. A render request for it carries no props, and its components cannot read shared context; asking for either is an error, not something Mighty silently drops.
_Avoid_: Static page

**Page name**:
The dot-notation identifier of a page, relative to the pages directory: `posts.index` names `posts/index.astro`, and `posts` names only `posts.astro`. Dots separate directories, so a file whose own name contains a dot is not a page.
_Avoid_: Component name, component path

**Render request**:
The unit of work an adapter hands to Mighty: which page to render, with which props and shared context, and whether to render it as a partial.
_Avoid_: Render call, page request

**Shared context**:
Per-request data the backend exposes to every Astro component in a render, outside of props. Auth user, session flashes, and CSRF tokens are typical.
_Avoid_: Globals, shared props, locals

**Sidecar**:
A separate Node process that serves render requests over a local transport for adapters whose backend cannot run Astro in-process.
_Avoid_: Render server, bridge, daemon
