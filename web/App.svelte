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
  import Auth from "./Auth.svelte";
  import Connections from "./Connections.svelte";
  import Live from "./Live.svelte";
  import Frame from "./Frame.svelte";
  import { type Profile, api, tool, subscribe } from "./api";
  import { examples } from "./examples";
  type Doc = {
    id: string;
    title: string;
    body: string;
    revision: number;
    agent_name?: string;
    session_name?: string;
    session_id?: string;
  };
  type Style = { id?: string; name: string; markdown: string; mine?: boolean };
  let mode = $state("loading"),
    me = $state<Profile>(),
    error = $state(""),
    notice = $state(""),
    search = $state(""),
    offset = $state(0),
    list = $state(false),
    favs = $state(false),
    tick = $state(0),
    panel = $state(""),
    source = $state(false),
    live = $state(false),
    paused = $state(false),
    status = $state("Connecting");
  type Theme = "system" | "light" | "dark";
  const preference = matchMedia("(prefers-color-scheme: light)");
  let theme = $state<Theme>(localStorage.theme || "dark"),
    systemLight = $state(preference.matches);
  let light = $derived(
    theme === "light" || (theme === "system" && systemLight),
  );
  function setTheme(value: Theme) {
    theme = value;
    localStorage.theme = value;
  }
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
    followLatest = $state(true),
    links = $state.raw<{ revision: number | null; link: string }[]>([]);
  const origin = location.origin,
    shared = location.pathname.startsWith("/s/"),
    controller = new AbortController();
  const key = () => `masunq-stars:${me!.id}`;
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
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Plain HTTP may lack the Clipboard API; permissions can also block it.
      const field = document.createElement("textarea");
      field.value = text;
      field.readOnly = true;
      field.style.cssText = "position:fixed;opacity:0";
      const previous = document.activeElement;
      document.body.append(field);
      try {
        field.select();
        if (!document.execCommand("copy")) throw Error("Copy blocked");
      } catch {
        window.prompt("Copy this text manually:", text);
        return;
      } finally {
        field.remove();
        if (previous instanceof HTMLElement) previous.focus();
      }
    }
    saved("Copied");
  }
  let viewRequest = 0,
    libraryRequest = 0,
    linkRequest = 0;
  function nav(next: string) {
    expanded = false;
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
  async function view(id: string, follow = false, revision?: number) {
    const request = ++viewRequest;
    const d = revision
      ? await tool("get_artifact", { id, revision })
      : await api("/api/artifacts/" + id);
    const revisions = await tool("list_revisions", { id });
    if (request !== viewRequest || (follow && paused)) return;
    current = d;
    versions = revisions;
    live = follow;
    source = false;
    mode = "viewer";
    if (!follow) history.replaceState({}, "", "/a/" + id);
  }
  function clearViewer() {
    ++viewRequest;
    current = undefined!;
    versions = [];
    paused = false;
    source = false;
  }
  function follow() {
    if (live) return;
    clearViewer();
    live = true;
    mode = "viewer";
    if (location.pathname !== "/live") history.replaceState({}, "", "/live");
  }
  function display(id: string, revision: number) {
    if (!paused && (current?.id !== id || current?.revision !== revision))
      attempt(() => view(id, true, revision));
  }
  async function load(demo = false) {
    me = await api("/api/me");
    if (!me) {
      mode = "signin";
      return;
    }
    if (location.hash)
      history.replaceState({}, "", location.pathname + location.search);
    mode = "loading";
    if (demo) {
      for (const { title, body } of [...examples].reverse())
        await attempt(() => tool("create_artifact", { title, body }));
    }
    stars = JSON.parse(localStorage.getItem(key()) || "[]");
    starter = await api("/api/starters");
    styles = await tool("list_styles");
    mode = "library";
    if (location.pathname.startsWith("/settings")) mode = "settings";
    else if (location.pathname === "/live") follow();
    else if (location.pathname.startsWith("/a/"))
      await view(location.pathname.slice(3));
  }
  let online = $state(navigator.onLine);
  $effect(() => {
    if (!me) return;
    if (!online) {
      status = "Reconnecting";
      return;
    }
    const stream = new AbortController();
    subscribe(
      stream.signal,
      () =>
        attempt(async () => {
          if (live) tick++;
          else if (mode === "library") await refresh();
        }),
      (s) => {
        status = s;
        if (s === "Connected") {
          tick++;
          if (mode === "library") attempt(refresh);
        }
      },
    );
    return () => stream.abort();
  });
  onMount(() => {
    const icon = document.createElement("link");
    icon.rel = "icon";
    const mark = document
      .querySelector(".brand svg")!
      .outerHTML.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ')
      .replace("currentColor", "#222");
    icon.href =
      "data:image/svg+xml," +
      encodeURIComponent(
        mark.replace(
          "</svg>",
          "<style>@media(prefers-color-scheme:dark){svg{fill:white}}</style></svg>",
        ),
      );
    document.head.append(icon);
    preference.addEventListener(
      "change",
      () => (systemLight = preference.matches),
      { signal: controller.signal },
    );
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
      await load();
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
    followLatest = true;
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
    await api("/api/snapshots/" + target.id, {
      revision: target.revision,
      follow_latest: followLatest,
    });
    await loadLinks(target);
  }
  async function revoke(link: string) {
    const target = snapshot;
    await api("/api/public/" + link, undefined, "DELETE");
    await loadLinks(target);
  }
  let expanded = $state(false);
  let fullscreenButton = $state<HTMLButtonElement>()!;
  async function fullscreen() {
    const target = stage;
    if (typeof target.requestFullscreen === "function") {
      try {
        await target.requestFullscreen();
        return;
      } catch {
        // Browser policy can deny fullscreen even when the API exists.
      }
    }
    if (target.isConnected) expanded = true;
  }
  function focusExit(button: HTMLButtonElement) {
    button.focus({ preventScroll: true });
  }
  function exitExpanded() {
    expanded = false;
    fullscreenButton.focus({ preventScroll: true });
  }
  function shortcut(e: KeyboardEvent) {
    if (e.key === "Escape") {
      if (expanded) return exitExpanded();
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

<svelte:window
  bind:online
  onkeydown={shortcut}
  onstorage={(e) => {
    if (e.key === "theme") theme = localStorage.theme || "dark";
    if (e.key === "masunq-auth" || e.key === "masunq" || e.key === null)
      location.reload();
  }}
/>
<div class={["shell", { light }]}>
  <header>
    <a class="brand" href="/">
      <svg
        width="22"
        height="22"
        viewBox="0 0 64 64"
        fill="currentColor"
        aria-hidden="true"
      >
        {#each [0, 45, 90, 135, 180, 225, 270, 315] as angle}
          <path
            transform={`rotate(${angle} 32 32)`}
            d="M31 24Q29 9 48 6Q32 -2 23 13Q21 17 23 21L26 26Z"
          />
        {/each}
      </svg>masunq
    </a>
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
        </button><button class={{ active: live }} onclick={follow}>
          <Radio />Live
        </button>
      </nav>{/if}
    <div class="row push">
      <button
        aria-label="Toggle theme"
        onclick={() => setTheme(light ? "dark" : "light")}
      >
        {#if light}<Moon />{:else}<Sun />{/if}
      </button>{#if me}<button
          aria-label="Settings"
          class={{ active: mode === "settings" }}
          onclick={() => location.assign("/settings")}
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
    {#if mode === "signin"}<Auth {load} {attempt} />
    {:else if mode === "settings" && me}
      <Connections
        {me}
        {copy}
        {attempt}
        {saved}
        {theme}
        ontheme={setTheme}
        update={(profile) => (me = profile)}
      />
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
    {:else if mode === "viewer"}
      {#snippet canvas()}
        <div class="row viewer">
          {#if !shared}<button aria-label="Back" onclick={() => nav("library")}>
              <ArrowLeft />
            </button>{/if}<strong>
            {current?.title || "Waiting for an artifact"}
          </strong>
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
            bind:this={fullscreenButton}
            onclick={fullscreen}
          >
            <Maximize />
          </button>
        </div>
        <div class={["stage", { expanded }]} bind:this={stage}>
          {#if expanded}
            <button class="exit-fullscreen" onclick={exitExpanded} {@attach focusExit}>
              <X />Exit fullscreen
            </button>
          {/if}
          {#if current}{#if source}<pre>{current.body}</pre>{:else}{#key current}<Frame
                  title={current.title}
                  body={current.body}
                />{/key}{/if}{/if}
        </div>
      {/snippet}
      {#if live}
        <Live
          {tick}
          {status}
          bind:paused
          {attempt}
          {display}
          {current}
          clear={clearViewer}
        >
          {@render canvas()}
        </Live>
      {:else}{@render canvas()}{/if}
    {/if}
  </main>
  <footer>
    <a
      href="https://github.com/gabrielchantayan/masunq"
      target="_blank"
      rel="noreferrer"
    >masunq on github</a>
  </footer>
  {#if panel}<div class="overlay">
      <div role="dialog" aria-label={panel}>
        <button class="close" aria-label="Close" onclick={() => (panel = "")}>
          <X />
        </button>
        <h2>Public links</h2>
        <strong>{snapshot.title} · v{snapshot.revision}</strong>
        <p>
          Anyone with a link can view the artifact and inspect its source.
          Latest links include future edits.
        </p>
        {#each links as l}<div class="row">
            <a href={origin + "/s/" + l.link} target="_blank" rel="noreferrer">
              {l.revision === null ? "View latest" : `View v${l.revision}`}
            </a><button
              onclick={() => attempt(() => copy(origin + "/s/" + l.link))}
            >
              Copy
            </button><button onclick={() => attempt(() => revoke(l.link))}>
              Revoke
            </button>
          </div>{/each}
        <label class="row">
          <input type="checkbox" bind:checked={followLatest} disabled={!snapshot.latest} />
          Always share the latest version
        </label>
        {#if !snapshot.latest}
          <p>Switch to the latest version to create a link.</p>
        {/if}
        <button
          class="primary"
          disabled={!snapshot.latest}
          onclick={() => attempt(publish)}
        >
          Create link
        </button>
      </div>
    </div>{/if}
</div>
