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

Build the frontend with `cd web && npm ci && npm run check && npm run build`. From the repository root, set `DATABASE_URL` for PostgreSQL 17. Set `MASUNQ_SETUP_TOKEN` to a random secret (at least 32 printable ASCII characters) and run `cargo run --locked`. Open http://127.0.0.1:8181. Use the one-time secret to create the owner username and password. The token cannot sign in or reset an existing owner. Normal installations default to closed registration.

### Authentication

- Users sign in with a username and password. HTTP-only SameSite=Strict sessions last 12 hours, or 30 days with Remember me. Changing a password signs out all browsers. Email is optional and not used for recovery.
- Issue a named key per agent. Connect to `/mcp` with Streamable HTTP and a Bearer authorization header. Agent keys can invoke all eight workspace tools but cannot manage accounts, registration or public links. Revocation stops subsequent requests. Signing out or changing a password does not rotate agent keys.
- The browser uses `/api/tools` with a session. Non-GET `/api/` requests require `X-Masunq: 1`.
- Use loopback for HTTP. For remote access use a dedicated HTTPS hostname and set `MASUNQ_HOST`. See [deployment notes](docs/deploy.md).

### Sizipos demo

After building the web app, running `cargo build --locked`, and installing `db/` dependencies, run from the repo root:

```sh
systemd-run --user --unit=masunq-dev --same-dir -p KillMode=mixed node db/dev.mjs
```

This binds to loopback only. Use `~/.local/share/masunq-dev/setup-token` for first-time owner setup in a separate browser profile to change signup policy under Connections. Only the loopback dev launcher opens registration on first start. Later starts preserve the owner’s policy unless REGISTRATION_MODE is set. Compose and normal server installations start closed. PostgreSQL listens on a private Unix socket. Data survives shutdown in `~/.local/share/masunq-dev`. Stop with `systemctl --user stop masunq-dev`. On a client machine use `ssh -N -L 127.0.0.1:18181:127.0.0.1:18181 sizipos`. Visit `http://127.0.0.1:18181/?demo` to sign up with sample artifacts in a new browser. Open `/live` in the same browser for SSE updates. Public snapshot links only work for clients with server access. The browser test (`cd web && npx playwright install chromium --only-shell && npm test`) expects this local demo and creates a separate test account.