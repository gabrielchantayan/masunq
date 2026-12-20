# Masunq

[Docker Compose setup](docs/deploy.md) · [Starter Styles](styles)

Development backend: Rust, Axum, rmcp Streamable HTTP and PostgreSQL. Not ready for public deployment. MITNC-1.0 applies to original code; see fonts/OFL.txt for Ioskeley Mono.

## Local smoke test (Linux x86-64, Node 22, Rust 1.88+)

```sh
cargo build --locked
cd db
npm ci
npm test
node http.test.mjs
```

The last command starts disposable PostgreSQL over a private socket, runs the Rust server on an ephemeral loopback port, exercises two accounts and shuts both down.

## Local development

Use a dedicated empty PostgreSQL 17 database. Set DATABASE_URL in the environment. The server initializes its tables on startup. For initial signup only, run `REGISTRATION_MODE=open cargo run --locked`, then POST `{}` as JSON to `http://127.0.0.1:8181/api/users`. Save the returned bearer token privately; it is the sole credential for this account. Restart with `REGISTRATION_MODE=closed`. The mode persists if omitted and defaults to closed on new databases. For `invite-only`, an operator can `INSERT INTO invitations DEFAULT VALUES RETURNING token;` and the recipient posts `{"invite":"<uuid>"}` instead.

Create a named key in Connections for each agent. Only its digest is stored. Revoking it blocks subsequent MCP requests, not operations already in flight. An agent key can use all eight tools as its owner, but cannot manage signups, agent credentials or public links.

Connect a Streamable HTTP MCP client to `http://127.0.0.1:8181/mcp` with `Authorization: Bearer <token>`. Use the same header on GET `/api/artifacts/{id}` and `/api/events` (SSE artifact IDs, no replay). GET `/api/starters` returns bundled Markdown; pass one object to `save_style` to import into your account. Keep this server on loopback; it has no TLS, user management UI, or production abuse controls. The Svelte client uses the same MCP endpoint as agents. Build from `web/` with `npm ci && npm run check && npm run build` and run the server from the repo root. Use the sliders icon for connection details. Access keys are saved in browser local storage for development. Only preview trusted content on this development instance. A sandboxed iframe is not a separate preview origin.

### Sizipos demo

After building the web app, running `cargo build --locked`, and installing `db/` dependencies, run from the repo root:

```sh
systemd-run --user --unit=masunq-dev --same-dir -p KillMode=mixed node db/dev.mjs
```

This binds to loopback only. Sign in with the generated `~/.local/share/masunq-dev/admin-key` in a separate browser profile to change signup policy under Connections. Only the loopback dev launcher opens registration on first start. Later starts preserve the owner’s policy unless REGISTRATION_MODE is set. Compose and normal server installations start closed. PostgreSQL listens on a private Unix socket. Data survives shutdown in `~/.local/share/masunq-dev`. Stop with `systemctl --user stop masunq-dev`. On a client machine use `ssh -N -L 127.0.0.1:18181:127.0.0.1:18181 sizipos`. Visit `http://127.0.0.1:18181/?demo` to create a private sample workspace in a new browser. Open `/live` in the same browser for SSE updates. Public snapshot links only work for clients with server access. The browser test (`cd web && npx playwright install chromium --only-shell && npm test`) expects this local demo and creates a separate test account.
