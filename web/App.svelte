<script lang="ts">
  import { onMount } from "svelte";
  import {
    Search,
    LayoutGrid,
    List,
    Plus,
    Star,
    ArrowLeft,
    Upload,
    Download,
    Radio,
    Settings2,
    Sun,
    Moon,
    X,
    Share2,
    Maximize,
    ArrowUpRight,
    Check,
    BookOpen,
    SwatchBook,
  } from "@lucide/svelte";
  import Frame from "./Frame.svelte";
  import { api, tool, subscribe } from "./api";
  import { examples } from "./examples";
  type Doc = { id: string; title: string; body: string; revision: number };
  type Style = { id?: string; name: string; markdown: string; mine?: boolean };
  let mode = $state("loading"),
    token = $state(""),
    invite = $state(""),
    me = $state(""),
    error = $state(""),
    notice = $state(""),
    search = $state(""),
    offset = $state(0),
    list = $state(false),
    favs = $state(false),
    light = $state(localStorage.theme === "light"),
    panel = $state(""),
    source = $state(false),
    live = $state(false),
    paused = $state(false),
    status = $state("Connecting"),
    busy = $state(false);
  let stars = $state<string[]>([]),
    files: HTMLInputElement,
    searchBox = $state<HTMLInputElement>()!,
    stage = $state<HTMLElement>()!;
  let docs = $state.raw<Doc[]>([]),
    current = $state.raw<Doc>()!,
    styles = $state.raw<Style[]>([]),
    starter = $state.raw<Style[]>([]),
    style = $state<Style>({ name: "", markdown: "" }),
    recipient = $state(""),
    versions = $state.raw<number[]>([]),
    snapshot = $state.raw<{
      id: string;
      title: string;
      revision: number;
      latest: boolean;
    }>()!,
    links = $state.raw<{ revision: number; link: string }[]>([]);
  const origin = location.origin,
    shared = location.pathname.startsWith("/s/"),
    controller = new AbortController();
  const key = () => `masunq-stars:${me}`;
  let choices = $derived([
    ...styles,
    ...starter.filter((s) => !styles.some((t) => t.name === s.name && t.mine)),
  ]);
  function favorites(enabled: boolean) {
    favs = enabled;
    offset = 0;
  }
  function star(id: string) {
    stars = stars.includes(id) ? stars.filter((s) => s !== id) : [...stars, id];
    localStorage.setItem(key(), JSON.stringify(stars));
  }
  async function attempt(work: () => Promise<void>) {
    error = "";
    try {
      await work();
    } catch (e) {
      error = (e as Error).message;
    }
  }
  function saved(text: string) {
    notice = text;
    setTimeout(() => {
      if (notice === text) notice = "";
    }, 2500);
  }
  async function copy(text: string) {
    await navigator.clipboard.writeText(text);
    saved("Copied");
  }
  let viewRequest = 0,
    libraryRequest = 0,
    linkRequest = 0;
  function nav(next: string) {
    ++viewRequest;
    offset = 0;
    mode = next;
    panel = "";
    error = "";
    live = false;
    paused = false;
    source = false;
    search = "";
    history.replaceState({}, "", "/");
  }
  $effect(() => {
    if (mode === "library") attempt(refresh);
  });
  async function refresh() {
    const request = ++libraryRequest;
    const rows = await tool("search_artifacts", {
      query: search,
      ids: favs ? stars : undefined,
      offset,
    });
    if (request !== libraryRequest || mode !== "library") return;
    const page = await Promise.all(
      rows.map(
        (r: Doc) =>
          docs.find((d) => d.id === r.id && d.revision === r.revision) ??
          api("/api/artifacts/" + r.id),
      ),
    );
    if (request === libraryRequest && mode === "library") docs = page;
  }
  async function view(id: string, follow = false) {
    const request = ++viewRequest;
    const d = await api("/api/artifacts/" + id);
    const revisions = await tool("list_revisions", { id });
    if (request !== viewRequest || (follow && paused)) return;
    current = d;
    versions = revisions;
    live = follow;
    source = false;
    mode = "viewer";
    history.replaceState({}, "", follow ? "/live" : "/a/" + id);
  }
  async function follow() {
    const request = ++viewRequest;
    paused = false;
    live = true;
    mode = "viewer";
    history.replaceState({}, "", "/live");
    const [latest] = await tool("search_artifacts");
    if (request === viewRequest && !paused && latest)
      await view(latest.id, true);
  }
  async function load() {
    me = (await api("/api/me")).id;
    stars = JSON.parse(localStorage.getItem(key()) || "[]");
    starter = await api("/api/starters");
    styles = await tool("list_styles");
    mode = "library";
    if (location.pathname === "/live") await follow();
    else if (location.pathname.startsWith("/a/"))
      await view(location.pathname.slice(3));
    subscribe(
      controller.signal,
      (id) =>
        attempt(async () => {
          if (live && !paused) await view(id, true);
          else if (mode === "library") await refresh();
        }),
      (s) => (status = s),
    );
  }
  async function join(demo = false) {
    busy = true;
    try {
      if (!token) {
        const user = await api("/api/users", invite ? { invite } : {});
        token = user.token;
      }
      localStorage.setItem("masunq", token.trim());
      if (demo) {
        for (const { title, body } of [...examples].reverse())
          await tool("create_artifact", { title, body });
      }
      await load();
    } finally {
      busy = false;
    }
  }
  onMount(() => {
    attempt(async () => {
      if (shared) {
        try {
          current = await api("/api/public/" + location.pathname.slice(3));
          mode = "viewer";
        } catch {
          mode = "missing";
        }
        return;
      }
      mode = "signin";
      if (localStorage.masunq) await load();
      else if (location.search === "?demo") await join(true);
    });
    return () => controller.abort();
  });
  async function edit(s: Style) {
    style = s.id
      ? { ...s, ...(await tool("get_style", { id: s.id })) }
      : { ...s };
    recipient = "";
    mode = "editor";
  }
  async function save() {
    await tool("save_style", { name: style.name, markdown: style.markdown });
    styles = await tool("list_styles");
    mode = "styles";
    saved("Style saved");
  }
  async function grant(enabled: boolean) {
    await api("/api/styles/" + style.id + "/share", { recipient, enabled });
    saved(enabled ? "Read access granted" : "Access revoked");
  }
  async function upload() {
    const f = files.files?.[0];
    if (!f) return;
    files.value = "";
    if (f.size > 1000000) throw Error("Maximum file size is 1 MB");
    const body = await f.text();
    if (mode === "styles") {
      await edit({ name: f.name.replace(/\.md$/i, ""), markdown: body });
      return;
    }
    const { id } = await tool("create_artifact", { title: f.name, body });
    await view(id);
  }
  async function sharing() {
    const { id, title, revision } = current;
    snapshot = { id, title, revision, latest: revision === versions[0] };
    links = [];
    panel = "share";
    await loadLinks(snapshot);
  }
  async function loadLinks(target: typeof snapshot) {
    if (snapshot !== target) return;
    const request = ++linkRequest;
    const rows = await api("/api/snapshots/" + target.id);
    if (request === linkRequest) links = rows;
  }
  async function publish() {
    const target = snapshot;
    await api("/api/snapshots/" + target.id, { revision: target.revision });
    await loadLinks(target);
  }
  async function revoke(link: string) {
    const target = snapshot;
    await api("/api/public/" + link, undefined, "DELETE");
    await loadLinks(target);
  }
  function shortcut(e: KeyboardEvent) {
    if (e.key === "Escape") {
      if (panel) panel = "";
      else if (me) nav("library");
    }
    if ((e.ctrlKey || e.metaKey) && e.key === "k" && searchBox) {
      e.preventDefault();
      searchBox.focus();
    }
  }
  function kind(body: string) {
    return body.trimStart().startsWith("<") ? "HTML" : "MD";
  }
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([current.body], { type: "text/plain" }),
    );
    a.download = current.title.includes(".")
      ? current.title
      : current.title + "." + kind(current.body).toLowerCase();
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
</script>

<svelte:window onkeydown={shortcut} />
<div class={["shell", { light }]}>
  <header>
    <div class="brand">
      <svg
        width="28"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        stroke="currentColor"
        stroke-width="2.3"
        aria-hidden="true"
      >
        <path
          d="M3 25V8l6-3 7 5 7-5 6 3v17l-6 3-7-5-7 5-6-3ZM9 5v23m14 0V5m-7 5v13"
        />
      </svg>masunq
    </div>
    {#if me}<nav>
        <button
          class={{ active: mode === "library" || (mode === "viewer" && !live) }}
          onclick={() => {
            nav("library");
            favs = false;
          }}
        >
          <BookOpen />Library
        </button><button
          class={{ active: mode === "styles" || mode === "editor" }}
          onclick={() => nav("styles")}
        >
          <SwatchBook />Styles
        </button><button
          class={{ active: live }}
          onclick={() => attempt(follow)}
        >
          <Radio />Live
        </button>
      </nav>{/if}
    <div class="row push">
      <button
        aria-label="Toggle theme"
        onclick={() => {
          light = !light;
          localStorage.theme = light ? "light" : "dark";
        }}
      >
        {#if light}<Moon />{:else}<Sun />{/if}
      </button>{#if me}<button
          aria-label="Connections"
          onclick={() => (panel = "settings")}
        >
          <Settings2 />
        </button>{/if}
    </div>
  </header>
  {#if error || notice}<button
      class="toast"
      onclick={() => {
        error = "";
        notice = "";
      }}
    >
      {error || notice}<X />
    </button>{/if}
  <input
    type="file"
    hidden
    bind:this={files}
    accept={mode === "styles" ? ".md" : ".html,.htm,.md,.svg,.txt"}
    onchange={() => attempt(upload)}
  />
  <main class={{ wide: mode === "viewer" }}>
    {#if mode === "signin"}<section class="login">
        <small>PERSONAL WORKSPACE</small>
        <h1>{busy ? "Opening library…" : "Welcome to Masunq"}</h1>
        {#if !busy}<p>
            Enter your access key, or leave it blank to create a workspace.
          </p>
          <input
            placeholder="Access key"
            type="password"
            bind:value={token}
          />{#if !token}<input
              placeholder="Invitation, if required"
              bind:value={invite}
            />{/if}<button
            class="primary"
            onclick={() => attempt(() => join())}
          >
            {token ? "Sign in" : "Create workspace"}
          </button>{/if}
      </section>
    {:else if mode === "missing"}<h1>Link unavailable</h1>
    {:else if mode === "library"}
      <div class="row title">
        <h1>Library</h1>
        <sup>{docs.length}</sup><button
          class="primary push"
          onclick={() => files.click()}
        >
          <Upload />Import
        </button>
      </div>
      <div class="row controls">
        <button class={{ active: !favs }} onclick={() => favorites(false)}>
          All artifacts
        </button><button
          class={{ active: favs }}
          onclick={() => favorites(true)}
        >
          <Star />Favorites
        </button><label class="push">
          <Search /><input
            placeholder="Search"
            aria-label="Search"
            bind:this={searchBox}
            oninput={() => (offset = 0)}
            bind:value={search}
          /><kbd>⌘ K</kbd>
        </label><button
          class={{ active: !list }}
          aria-label="Gallery"
          onclick={() => (list = false)}
        >
          <LayoutGrid />
        </button><button
          class={{ active: list }}
          aria-label="List"
          onclick={() => (list = true)}
        >
          <List />
        </button>
      </div>
      <div class={["grid", { list }]}>
        {#each docs as d (d.id)}<article>
            <button class="tile" onclick={() => attempt(() => view(d.id))}>
              {#if !list}<div class="thumb" inert>
                  <Frame title={d.title} body={d.body} small />
                </div>{/if}
              <div class="caption">
                <strong>{d.title}</strong><small>
                  {kind(d.body)} <span>/</span> v{d.revision}
                </small>
              </div>
            </button><button
              class={["star", { picked: stars.includes(d.id) }]}
              aria-label={"Favorite " + d.title}
              onclick={() => star(d.id)}
            >
              <Star fill={stars.includes(d.id) ? "currentColor" : "none"} />
            </button>
          </article>{:else}<p>
            {search || favs || offset
              ? "No matching artifacts."
              : "Import a file or connect an MCP agent to create your first artifact."}
          </p>{/each}
      </div>
      {#if offset || docs.length === 50}
        <div class="row">
          <button disabled={!offset} onclick={() => (offset -= 50)}>
            Previous
          </button>
          <button disabled={docs.length < 50} onclick={() => (offset += 50)}>
            Next
          </button>
        </div>
      {/if}
    {:else if mode === "styles"}<div class="row title">
        <h1>Styles</h1>
        <button class="push" onclick={() => files.click()}>
          <Upload />Import
        </button><button
          class="primary"
          onclick={() => edit({ name: "", markdown: "" })}
        >
          <Plus />New style
        </button>
      </div>

      {#each choices as s}<button
          class="styleRow"
          aria-label={s.name}
          onclick={() => attempt(() => edit(s))}
        >
          {s.name}<small class="push">
            {s.id ? (s.mine ? "Personal" : "Shared") : "Starter"}
          </small><ArrowUpRight />
        </button>{/each}
    {:else if mode === "editor"}<div class="row title">
        <input
          class="name"
          aria-label="Style name"
          bind:value={style.name}
          placeholder="Style name"
        /><button
          class="primary push"
          disabled={!style.name.trim() || !style.markdown}
          onclick={() => attempt(save)}
        >
          <Check />Save style
        </button>
      </div>
      <textarea aria-label="Instructions" bind:value={style.markdown}
      ></textarea>{#if style.mine}<div class="row controls">
          <input
            placeholder="Recipient user ID"
            bind:value={recipient}
          /><button onclick={() => attempt(() => grant(true))}>
            Share
          </button><button onclick={() => attempt(() => grant(false))}>
            Revoke
          </button>
        </div>{/if}
    {:else if mode === "viewer"}<div class="row viewer">
        {#if !shared}<button aria-label="Back" onclick={() => nav("library")}>
            <ArrowLeft />
          </button>{/if}<strong>
          {current?.title || "Waiting for an artifact"}
        </strong>
        {#if live}<small>{status}</small><button
            onclick={() => (paused ? attempt(follow) : (paused = true))}
          >
            {paused ? "Resume" : "Pause"}
          </button>{/if}
        {#if current && !shared}<select
            aria-label="Revision"
            value={current.revision}
            onchange={(e) => {
              const revision = Number(e.currentTarget.value);
              paused = true;
              attempt(async () => {
                const request = ++viewRequest;
                const doc = await tool("get_artifact", {
                  id: current.id,
                  revision,
                });
                if (request === viewRequest) current = doc;
              });
            }}
          >
            {#each versions as v}<option value={v}>v{v}</option>{/each}
          </select><button
            class={["push", { active: !source }]}
            onclick={() => (source = false)}
          >
            Preview
          </button><button
            class={{ active: source }}
            onclick={() => (source = true)}
          >
            Source
          </button><button aria-label="Download" onclick={download}>
            <Download />
          </button><button onclick={() => attempt(sharing)}>
            <Share2 />Share
          </button>{/if}<button
          aria-label="Fullscreen"
          onclick={() => attempt(() => stage.requestFullscreen())}
        >
          <Maximize />
        </button>
      </div>
      <div class="stage" bind:this={stage}>
        {#if current}{#if source}<pre>{current.body}</pre>{:else}{#key current}<Frame
                title={current.title}
                body={current.body}
              />{/key}{/if}{/if}
      </div>
    {/if}
  </main>
  {#if panel}<div class="overlay">
      <div role="dialog" aria-label={panel}>
        <button class="close" aria-label="Close" onclick={() => (panel = "")}>
          <X />
        </button>
        {#if panel === "settings"}<h2>Connections</h2>
          <code>{origin}/mcp</code>
          <p>
            Save your access key before signing out.
          </p>
          <button
            class="primary"
            onclick={() => attempt(() => copy(localStorage.masunq))}
          >
            Copy access key
          </button><button onclick={() => attempt(() => copy(me))}>
            Copy user ID
          </button>
          <hr />
          <button
            onclick={() => {
              localStorage.removeItem("masunq");
              location.assign("/");
            }}
          >
            Sign out
          </button>
        {:else}<h2>Public links</h2>
          <strong>{snapshot.title} · v{snapshot.revision}</strong>
          <p>
            Anyone with a link can view that snapshot and inspect its source.
            Future edits stay private.
          </p>
          {#each links as l}<div class="row">
              <a
                href={origin + "/s/" + l.link}
                target="_blank"
                rel="noreferrer"
              >
                View v{l.revision}
              </a><button
                onclick={() => attempt(() => copy(origin + "/s/" + l.link))}
              >
                Copy
              </button><button onclick={() => attempt(() => revoke(l.link))}>
                Revoke
              </button>
            </div>{/each}<button
            disabled={!snapshot.latest}
            class="primary"
            onclick={() => attempt(publish)}
          >
            Create link
          </button>{/if}
      </div>
    </div>{/if}
</div>
