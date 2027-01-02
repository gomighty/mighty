# Mighty for Laravel

## mightyHead

Add `@mightyHead` once inside the document’s `<head>` when embedding Astro partials in Blade.

```blade
<head>
    @mightyHead
</head>
<body>
    <mighty:widgets.card title="Revenue" />
</body>
```

Mighty fills this position with the partials’ styles and scripts after Laravel renders the buffered HTML response. Several widgets can share the same assets. A missing directive leaves widgets without those assets and adds a diagnostic HTML comment outside production.
