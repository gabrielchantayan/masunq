# Masunq

A self-hosted library for the things your AI agents make. Save a report in one chat, revise it in another, and keep both versions.

<p>
  <img src="docs/images/library.png" width="52%" alt="Masunq’s dark library with six illustrated artifacts">
  <img src="docs/images/viewer.png" width="46%" alt="A topographic print open in the light artifact viewer">
</p>

## Run it locally

With Docker Compose and OpenSSL installed, run these commands from the repo folder:

```sh
(umask 077; set -C; printf 'POSTGRES_PASSWORD=%s\n' "$(openssl rand -hex 32)" > .env)
docker compose up -d --build --wait
```

Open [localhost:8181](http://localhost:8181) and create your owner account before giving anyone else access. Import a file or [connect an agent](docs/agents.md). Open **Live** to watch its edits appear.

[Server setup](docs/deploy.md) · [Starter styles](styles/) · [Development](docs/development.md) · [License](LICENSE)
