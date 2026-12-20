<h1 align="center">Masunq</h1>

<p align="center">A self-hosted library for the reports, diagrams and tools you make with AI agents.</p>

<p align="center">
  <img src="docs/images/library.png" width="52%" alt="A library of maps, diagrams, calculators and code examples">
  <img src="docs/images/viewer.png" width="46%" alt="A US population map open in Masunq">
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#features">Features</a> ·
  <a href="#live">Live</a> ·
  <a href="docs/agents.md">Connect an agent</a> ·
  <a href="docs/deploy.md">Server setup</a> ·
  <a href="docs/development.md">Development</a>
</p>

## Install

You need Docker Compose and OpenSSL. From the repository root:

```sh
(umask 077; set -C; printf 'POSTGRES_PASSWORD=%s\n' "$(openssl rand -hex 32)" > .env)
docker compose up -d --build --wait
```

1. Open [localhost:8181](http://localhost:8181). **Create the owner account before giving anyone else access.** The first person to complete setup owns the instance.
2. Choose **Import** to open an HTML, Markdown, SVG or text file. To try an example, download a file from the [sample library](web/samples/) and import it.
3. To use an agent, go to **Settings → Agents**. Give it a name, create a key and copy the endpoint. [Connect your MCP client](docs/agents.md).

Compose listens on localhost. For another machine or a custom domain, see [Server setup](docs/deploy.md).

## Features

### Library

- **Preview and source.** Open an artifact, inspect its source or download the file. Interactive HTML runs in a sandbox. Include scripts, images and styles in the file rather than loading them from the web.
- **Find work.** Search by title, switch between thumbnails and a list, or star an artifact. Favorites stay in the current browser.
- **Revisions.** Ask one agent to draw a request flow and another to add the failure path. Use the revision menu to compare the two. If both edit the same revision, the second has to read the new version before saving.
- **Sharing.** Artifacts start private. **Share → Create link** shares the latest version by default, including future edits. Uncheck **Always share the latest version** to pin the current version instead. Anyone with a link can inspect the source. Existing pinned links stay pinned, and you can revoke either kind of link.

### Live

![Live following a diagram, with recent artifacts grouped by agent and session](docs/images/live.png)

Open **Live** on a second screen. When an agent saves an artifact or edits one, the preview updates without a refresh. Open the recent list to switch between tasks.

| Follow | What appears |
| --- | --- |
| All agents | The latest work in your account, including browser imports |
| Agent | Revisions written with one named agent key |
| Session | One conversation or task, when the agent supplies a session ID |
| Pinned artifact | New revisions of that artifact, regardless of which agent edits it |

For two conversations on the same key, ask the agent to send a different `session_id` for each task and reuse it on every write. An optional `session_name` supplies the label. Two agents using the same ID stay separate.

Each tab has its own selection. Bookmark the URL to return to it. Pause to read a revision and resume to catch up. Filters change what you see, not what an agent can access.

### Styles

A style is a Markdown file with instructions for the agent. Open a starter and choose **Save style** to keep a personal copy. Write your own, import a file, or share one with another user. Ask the agent to use a named style, choose one from your library or work without one.

| Starter | Good for |
| --- | --- |
| [Workbench](styles/Workbench.md) | Code walkthroughs, terminal output and side-by-side comparisons |
| [Ink](styles/Ink.md) | Dark reading layouts and chronological lists |
| [Index](styles/Index.md) | Compact catalogues and annotated documents |
| [Spearmint](styles/Spearmint.md) | Field notes, maps and technical illustrations |

### Accounts

- **People** sign in with a username and password. Under **Settings → Sessions**, revoke one device or sign out everywhere.
- **Agents** use their own keys. Revoke a key under **Settings → Agents** without signing out your other clients.
- **Owners** can review users and change **Settings → General → Signups**. New installations start closed. Open registration to everyone or choose **Invite only** and issue single-use links under **Invitations**. Links expire after seven days.

## Development

The server uses Rust, Axum and PostgreSQL. The interface is built with Svelte. See [Development](docs/development.md) for local builds and browser tests.

## Credits

- [2020 Census](https://www2.census.gov/programs-surveys/decennial/2020/data/apportionment/apportionment.csv) and [US Atlas](https://github.com/topojson/us-atlas) for the population map.
- [Rust MCP SDK](https://github.com/modelcontextprotocol/rust-sdk) for agent connections.
- [Ioskeley Mono](https://github.com/ahatem/IoskeleyMono), Geist and Instrument Serif for the interface.

[MITNC-1.0](LICENSE) · [Font license](fonts/OFL.txt)
