# @gomighty/cli

Run `pnpm mighty new ../my-app` from the [Mighty checkout](../../README.md) to create an app. The generated package scripts run the same CLI for Hono and all three Laravel adapters.

Run `npm run dev` inside the app and open `/register` at the URL printed in the terminal. The [starter kits](../docs/src/content/docs/guides/hello-world/installation.mdx) include session authentication, account settings, a personal task dashboard and local migrations.

`dev` and `preview` try consecutive ports starting at `4321`, or the port set by `--port` or `PORT`. Use `npm run dev -- --port 3000 --strict-port` to require port 3000. Production `start` always uses the configured port.

To run the shared account tests against a disposable generated project, build it with `npm run build` and run `node packages/cli/e2e/run.mjs /path/to/project` from the checkout. This starts a local preview and creates test accounts.

See the [command reference](../docs/src/content/docs/guides/hello-world/cli.mdx) for project configuration and the [deployment guide](../docs/src/content/docs/guides/core-concepts/production-server.mdx) for Node.js and Cloudflare Workers.
