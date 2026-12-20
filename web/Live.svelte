<script lang="ts">
  import type { Snippet } from "svelte";
  import { PanelLeft, Pin, PinOff, Pause, Play } from "@lucide/svelte";
  import { api } from "./api";
  type Item = {
    id: string;
    title: string;
    revision: number;
    agent_name?: string;
    agent_id?: string;
    session?: string;
    session_name?: string;
  };
  type Feed = {
    items: Item[];
    agents: { id: string; name: string }[];
    sessions: { id: string; name: string; agent_id: string }[];
  };
  let {
    children,
    tick,
    status,
    paused = $bindable(),
    attempt,
    display,
    clear,
    current,
  }: {
    children: Snippet;
    tick: number;
    status: string;
    paused: boolean;
    attempt: (work: () => Promise<void>) => Promise<void>;
    display: (id: string, revision: number) => void;
    clear: () => void;
    current?: Item & { session_id?: string };
  } = $props();
  const params = new URLSearchParams(location.search);
  let agent = $state(params.get("agent") || ""),
    session = $state(params.get("session") || ""),
    pin = $state(params.get("artifact") || "");
  let expanded = $state(innerWidth >= 950),
    feed = $state.raw<Feed>({ items: [], sessions: [], agents: [] });
  let groups = $derived(
    Object.values(
      feed.items.reduce((groups: Record<string, Item[]>, item) => {
        const key = item.session || item.agent_id || "browser";
        (groups[key] ??= []).push(item);
        return groups;
      }, {}),
    ),
  );
  function select(nextAgent = "", nextSession = "", nextPin = "") {
    if (agent === nextAgent && session === nextSession && pin === nextPin) {
      paused = false;
      return;
    }
    clear();
    agent = nextAgent;
    session = nextSession;
    pin = nextPin;
    const q = new URLSearchParams();
    if (agent) q.set("agent", agent);
    if (session) q.set("session", session);
    if (pin) q.set("artifact", pin);
    history.replaceState({}, "", q.size ? "/live?" + q : "/live");
  }
  $effect(() => {
    const query = new URLSearchParams();
    if (agent) query.set("agent", agent);
    if (session) query.set("session", session);
    const artifact = pin;
    const skip = paused;
    void tick;
    let stale = false;
    attempt(async () => {
      const [items, pinned] = await Promise.all([
        api("/api/live?" + query),
        artifact
          ? api("/api/live?artifact=" + encodeURIComponent(artifact))
          : null,
      ]);
      if (stale) return;
      feed = items;
      const latest = (pinned || items).items[0];
      if (!skip && latest) display(latest.id, latest.revision);
    });
    return () => {
      stale = true;
    };
  });
</script>

<div class="filters">
  <button
    aria-label="Recent artifacts"
    aria-expanded={expanded}
    class={{ active: expanded }}
    onclick={() => (expanded = !expanded)}
  >
    <PanelLeft />
  </button>
  <select
    aria-label="Agent"
    value={agent}
    onchange={(e) => select(e.currentTarget.value)}
  >
    <option value="">All agents</option>
    {#each feed.agents as a}<option value={a.id}>{a.name}</option>{/each}
  </select>
  <select
    aria-label="Session"
    value={session}
    onchange={(e) => select(agent, e.currentTarget.value)}
  >
    <option value="">All sessions</option>
    {#each feed.sessions.filter((s) => !agent || s.agent_id === agent) as s}<option
        value={s.id}
      >
        {s.name}{!agent
          ? " · " + feed.agents.find((a) => a.id === s.agent_id)?.name
          : ""}
      </option>{/each}
  </select>
  <small class="push">{status}</small>
  <button
    disabled={!current && !pin}
    class={{ active: !!pin }}
    onclick={() => (pin ? select() : select("", "", current?.id))}
  >
    {#if pin}<PinOff />Unpin{:else}<Pin />Pin{/if}
  </button>
  <button onclick={() => (paused = !paused)}>
    {#if paused}<Play />Resume{:else}<Pause />Pause{/if}
  </button>
</div>
<div class="workspace">
  {#if expanded}<aside aria-label="Recent artifacts">
      <small>RECENT</small>
      {#each groups as group}
        <div class="heading">
          {group[0].agent_name || "Browser"}{#if group[0].session_name}<span>
              / {group[0].session_name}
            </span>{/if}
        </div>
        {#each group as item}
          <button
            aria-label={"Pin " + item.title}
            class={{ active: current?.id === item.id }}
            onclick={() => {
              select("", "", item.id);
              if (innerWidth < 760) expanded = false;
            }}
          >
            {item.title}<small class="push">v{item.revision}</small>
          </button>
        {/each}
      {:else}<p>No recent artifacts</p>{/each}
    </aside>{/if}
  <div class="document">
    {@render children()}
    {#if current}<small class="credit">
        {current.agent_name ||
          "Browser"}{#if current.session_name || current.session_id}
          / {current.session_name || current.session_id}{/if}
      </small>{/if}
  </div>
</div>

<style>
  .filters,
  .workspace {
    display: flex;
    gap: 14px;
  }
  .filters {
    align-items: center;
    gap: 6px;
    border-bottom: 1px solid var(--border);
    padding-bottom: 10px;
    margin-bottom: 14px;
    flex-wrap: wrap;
  }
  select {
    max-width: min(27vw, 300px);
    padding: 6px;
    font-size: 13px;
  }
  select:hover {
    color: var(--blue);
  }
  aside {
    flex: 0 0 230px;
    border-right: 1px solid var(--border);
    padding: 8px 14px 8px 0;
    max-height: calc(100dvh - 168px);
    overflow: auto;
  }
  aside > small {
    letter-spacing: 0.1em;
    font-size: 11px;
  }
  .heading {
    font-size: 13px;
    font-weight: 550;
    margin: 22px 0 6px;
    overflow-wrap: anywhere;
  }
  .heading span {
    color: var(--muted);
    font-weight: 400;
  }
  aside button {
    width: 100%;
    text-align: left;
    padding: 8px;
    overflow-wrap: anywhere;
  }
  aside button small {
    font-size: 10px;
  }
  .document {
    flex: 1;
    min-width: 0;
  }
  .document :global(.stage) {
    height: calc(100dvh - 244px);
    min-height: 280px;
  }
  .credit {
    display: block;
    padding: 8px 0;
    overflow-wrap: anywhere;
  }
  @media (max-width: 760px) {
    .filters small {
      order: 5;
    }
    .filters select {
      max-width: 38vw;
    }
    .workspace {
      display: block;
    }
    aside {
      max-height: 30vh;
      border: 0;
      border-bottom: 1px solid var(--border);
      margin-bottom: 12px;
    }
    .document :global(.stage) {
      height: calc(100dvh - 360px);
    }
  }
</style>
