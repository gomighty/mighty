## MDX

Put a blank line after a component's opening tag and before its closing tag (`<FileTree>`, `<Fragment slot>`, `<Aside>`, and so on).
Without it, oxfmt treats the contents as JSX and collapses the Markdown, which breaks components such as `<FileTree>` that expect a list.

```mdx
<Aside>

Markdown content.

</Aside>
```

After changing MDX, run `pnpm build:docs` from the repository root to confirm the site still builds.
