## Quality

Check your work using the verification suite below.

```sh
vp run check   # Build core + hono, then format, lint, and type-check (including `.astro` files)
vp test        # Run tests (run `vp run build` first)
vp run build   # Build @gomighty/core and @gomighty/hono
```

`vp check` alone skips the `.astro` type checks and the builds that fixtures need; use `vp run check`.
CI also runs ESLint on `.astro` files: `vp exec eslint "**/*.astro"` (after `vp run build` and `vp run --filter @gomighty/docs sync`).

## Agent skills

### Issue tracker

Issues and specs are tracked in GitHub Issues. See `docs/agents/issue-tracker.md`.

### Triage labels

Triage uses the five default canonical labels. See `docs/agents/triage-labels.md`.

### Domain docs

Domain documentation uses the single-context layout. See `docs/agents/domain.md`.
