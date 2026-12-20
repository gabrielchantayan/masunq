# Run Masunq with Docker Compose

Compose publishes Masunq only on `127.0.0.1:8181`. PostgreSQL 17 has no host port. Keep this instance private; it does not provide TLS.

From the repository root, create `.env` once with Docker Compose v2 and OpenSSL available:

```sh
(umask 077; set -eC
  printf 'POSTGRES_PASSWORD=%s\n' "$(openssl rand -hex 32)" > .env
)
docker compose config --quiet
docker compose up --build --wait
docker compose ps
```

Open <http://localhost:8181> and create the owner account **before exposing the instance**. The first successful setup owns the instance. Use Settings for signup policy, invitations and agent keys. Keep the database password URL-safe because Compose embeds it in `DATABASE_URL`. Changing `.env` does not reset the password of an existing database.

Leave `REGISTRATION_MODE` unset in both `.env` and your shell for admin UI control. A new database starts closed. Setting `open`, `invite-only`, or `closed` overwrites the stored mode at each startup. Removing the override preserves the last stored mode.

`MASUNQ_HOST` defaults to `localhost`. If needed, set only the hostname, without a scheme, port or path. This does not change the loopback port mapping.

### Network boundary

For remote access use an HTTPS reverse proxy with a dedicated hostname. Set `MASUNQ_HOST` to that hostname, preserve Host including any nonstandard port, disable buffering on `/api/events`, and limit request rates for signups and login. A non-loopback hostname enables Secure cookies. Keep registration closed or invite-only for private installations. The preview uses a sandboxed iframe. Do not use this build as an unrestricted public host for untrusted active content.

For an additional HTTP hostname on a trusted LAN only, set `MASUNQ_LAN_HOST=studio.home` and preserve that exact Host at the proxy (default HTTP port). Leave it unset to disable LAN access. Use a different name from `MASUNQ_HOST`. Restrict the LAN route to your private network: HTTP exposes passwords and session cookies to anyone who can intercept traffic. The public HTTPS hostname still uses Secure cookies.

Run `docker compose down` to stop. The `pgdata` volume survives; `down -v` deletes it. Start again with `docker compose up --build --wait`.
