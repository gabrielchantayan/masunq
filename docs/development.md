# Local development

Release tags use `VERSION.HOTFIX` (for example, `2.1`). Increment the first number for a new version and reset the hotfix to zero. Cargo requires a third component, so use `2.1.0` internally for release `2.1`.

## Local smoke test (Linux x86-64, Node 22, Rust 1.88+)

```sh
cargo build --locked
cd db
npm ci
npm test
node http.test.mjs
node first-run.test.mjs
```

The HTTP tests start disposable PostgreSQL over a private socket. The first-run test verifies that concurrent setup requests can create only one owner.

## Run from source

Build the frontend with `cd web && npm ci && npm run check && npm run build`. From the repository root, set `DATABASE_URL` for PostgreSQL 17. Run `cargo run --locked` and open http://127.0.0.1:8181 to create the owner account. Keep the instance private until setup is complete. Normal installations default to closed registration.

### Authentication

- Users sign in with a username and password. HTTP-only SameSite=Strict sessions last 12 hours, or 30 days with Remember me. Changing a password signs out all browsers. Email is optional and not used for recovery.
- Issue a named key per agent. Connect to `/mcp` with Streamable HTTP and a Bearer authorization header. Agent keys can invoke all eight workspace tools but cannot manage accounts, registration or public links. Revocation stops subsequent requests. Signing out or changing a password does not rotate agent keys.
- The browser uses `/api/tools` with a session. Non-GET `/api/` requests require `X-Masunq: 1`.
- Use loopback for HTTP. For remote access use a dedicated HTTPS hostname and set `MASUNQ_HOST`. See [deployment notes](deploy.md).

### Local demo

After building the web app, running `cargo build --locked`, and installing `db/` dependencies, run from the repo root:

```sh
node db/dev.mjs
```

Open <http://127.0.0.1:18181> and create the owner account. The demo enables registration on the first start. Change it in Settings. PostgreSQL listens on a private Unix socket and keeps data in `~/.local/share/masunq-dev`. Stop the demo with Ctrl+C.

To try the examples, open `/?demo` in a private browser window and create a user while registration is open. Use `/live` to follow agent updates.

The browser test (`cd web && npx playwright install chromium --only-shell && npm test`) expects this local demo and creates a separate test account.

After building the web app, install Playwright’s Chromium shell (`cd web && npx playwright install chromium --only-shell`). Run `cd db && node admin.test.mjs` from the repository root for a disposable owner and invitation test. Run `node styles.test.mjs` from `web/` to check each Style’s HTML and CSS without a network.
