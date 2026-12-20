<script lang="ts">
  import { onMount } from "svelte";
  import { api } from "./api";
  let {
    me,
    copy,
    attempt,
  }: {
    me: string;
    copy: (s: string) => Promise<void>;
    attempt: (cb: () => Promise<void>) => Promise<void>;
  } = $props();
  type Agent = { name: string; id: string; last_used: string | null };
  type Policy = { mode: string; users: number; invites: string[] };
  let agents = $state<Agent[]>([]),
    settings = $state<Policy>(),
    name = $state(""),
    secret = $state(""),
    pending = $state(false);
  async function refresh() {
    agents = await api("/api/agents");
    if ((await api("/api/me")).admin) settings = await api("/api/admin");
  }
  onMount(() => {
    attempt(refresh);
  });
  async function save(path: string, data?: object, method = "POST") {
    pending = true;
    try {
      const result = await api(path, data, method);
      if (result?.token) {
        secret = result.token;
        name = "";
      }
      await refresh();
    } finally {
      pending = false;
    }
  }
</script>

<h2>Connections</h2>
<code>{location.origin}/mcp</code>
<button onclick={() => attempt(() => copy(location.origin + "/mcp"))}>
  Copy endpoint
</button>
{#each agents as agent}
  <div class="row">
    <div>
      <strong>{agent.name}</strong><br /><small>
        {agent.last_used
          ? new Date(agent.last_used).toLocaleString()
          : "Not used"}
      </small>
    </div>
    <button
      class="push"
      disabled={pending}
      onclick={() => {
        secret = "";
        attempt(() => save("/api/agents/" + agent.id, undefined, "DELETE"));
      }}
    >
      Revoke
    </button>
  </div>
{/each}
{#if secret}
  <p>Copy this key before closing.</p>
  <code>{secret}</code><button
    class="primary"
    onclick={() => attempt(() => copy(secret))}
  >
    Copy agent key
  </button><button onclick={() => (secret = "")}>Done</button>
{:else}
  <div class="row">
    <input
      bind:value={name}
      maxlength="80"
      placeholder="Agent name"
      aria-label="Agent name"
    /><button
      class="primary"
      disabled={pending || !name.trim()}
      onclick={() => attempt(() => save("/api/agents", { name }))}
    >
      Create key
    </button>
  </div>
{/if}
{#if settings}
  <hr />
  <h3>Administration</h3>
  <div class="row">
    <label for="mode">Signups</label><select
      id="mode"
      class="push"
      disabled={pending}
      value={settings.mode}
      onchange={(e) => {
        const mode = e.currentTarget.value;
        e.currentTarget.value = settings!.mode;
        attempt(() => save("/api/admin", { mode }));
      }}
    >
      <option value="closed">Closed</option><option value="invite-only">
        Invite only
      </option><option value="open">Open</option>
    </select>
  </div>
  {#if settings.mode === "invite-only"}<button
      class="primary"
      disabled={pending}
      onclick={() => attempt(() => save("/api/admin/invites", {}))}
    >
      New invitation
    </button><small> · 7 days</small>
    {#each settings.invites as id}<div class="row">
        <code>{id.slice(0, 8)}</code><button
          onclick={() =>
            attempt(() => copy(location.origin + "/#invite=" + id))}
        >
          Copy link
        </button><button
          onclick={() =>
            attempt(() =>
              save("/api/admin/invites/" + id, undefined, "DELETE"),
            )}
        >
          Cancel
        </button>
      </div>{/each}{/if}
{/if}
<hr />
<h3>Account</h3>
<p>Save your access key before signing out.</p>
<button onclick={() => attempt(() => copy(localStorage.masunq))}>
  Copy access key
</button><button onclick={() => attempt(() => copy(me))}>Copy user ID</button>
<button
  onclick={() => {
    localStorage.removeItem("masunq");
    location.assign("/");
  }}
>
  Sign out
</button>

<style>
  input,
  select {
    border: 1px solid var(--border);
    padding: 9px;
    border-radius: 6px;
  }
  input {
    flex: 1;
  }
  button {
    white-space: nowrap;
  }
  code {
    overflow-wrap: anywhere;
  }
  h3 {
    font-weight: 500;
  }
</style>
