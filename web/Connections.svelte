<script lang="ts">
  import { onMount } from "svelte";
  import { api, checkPassword, type Profile } from "./api";
  let {
    me,
    copy,
    saved,
    update,
    attempt,
  }: {
    me: Profile;
    saved: (message: string) => void;
    update: (profile: Profile) => void;
    copy: (s: string) => Promise<void>;
    attempt: (cb: () => Promise<void>) => Promise<void>;
  } = $props();
  type Session = {
    id: string;
    current: boolean;
    created: string;
    expires: string;
    device: string;
  };
  let sessions = $state<Session[]>([]);
  let display_name = $state(""),
    email = $state(""),
    avatar = $state(""),
    current = $state(""),
    password = $state(""),
    confirm = $state("");
  type Agent = { name: string; id: string; last_used: string | null };
  type Policy = { mode: string; users: number; invites: string[] };
  let agents = $state<Agent[]>([]),
    settings = $state<Policy>(),
    name = $state(""),
    secret = $state(""),
    pending = $state(false);
  async function refresh() {
    agents = await api("/api/agents");
    if (me.admin) settings = await api("/api/admin");
  }
  onMount(() => {
    display_name = me.display_name;
    email = me.email ?? "";
    avatar = me.avatar;
    attempt(refresh);
    attempt(async () => {
      sessions = await api("/api/sessions");
    });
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
  async function profile() {
    if ([...avatar].length > 8)
      throw Error("Avatar must be 8 characters or fewer");
    const fields = {
      display_name: display_name.trim(),
      email: email || null,
      avatar,
    };
    await api("/api/me", fields);
    update({ ...me, ...fields });
    saved("Profile saved");
  }
  function signedOut() {
    localStorage.setItem("masunq-auth", String(Date.now()));
    location.replace("/");
  }
  async function changePassword() {
    checkPassword(password, confirm);
    await api("/api/password", { current, password });
    signedOut();
  }
  async function logout(all: boolean) {
    await api("/api/logout", { all });
    signedOut();
  }
  async function revoke(id: string) {
    await api("/api/sessions/" + id, undefined, "DELETE");
    sessions = sessions.filter((s) => s.id !== id);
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
<div class="row">
  <strong>{me.avatar} {me.username}</strong><button
    class="push"
    onclick={() => attempt(() => copy(me.id))}
  >
    Copy user ID
  </button>
</div>
<form
  onsubmit={(e) => {
    e.preventDefault();
    attempt(profile);
  }}
>
  <label for="display-name">Display name</label>
  <input id="display-name" required maxlength="80" bind:value={display_name} />
  <label for="email">Email</label>
  <input id="email" type="email" autocomplete="email" bind:value={email} />
  <label for="avatar">Avatar</label>
  <input id="avatar" placeholder="Emoji or initials" bind:value={avatar} />
  <button class="primary" disabled={!display_name.trim()}>Save profile</button>
</form>
<hr />
<h3>Active sessions</h3>
{#each sessions as session}
  <div class="row">
    <div>
      <strong>{session.current ? "This device" : session.device}</strong><br />
      <small>
        {new Date(session.created).toLocaleString()}<br />Expires {new Date(
          session.expires,
        ).toLocaleString()}
      </small>
    </div>
    {#if !session.current}<button
        class="push"
        onclick={() => attempt(() => revoke(session.id))}
      >
        Revoke session
      </button>{/if}
  </div>
{/each}
<button onclick={() => attempt(() => logout(false))}>Sign out</button>
<button onclick={() => attempt(() => logout(true))}>Sign out everywhere</button>
<hr />
<h3>Password</h3>
<form
  onsubmit={(e) => {
    e.preventDefault();
    attempt(changePassword);
  }}
>
  <label for="current">Current password</label>
  <input
    id="current"
    required
    type="password"
    autocomplete="current-password"
    bind:value={current}
  />
  <label for="password">New password</label>
  <input
    id="password"
    required
    type="password"
    autocomplete="new-password"
    placeholder="12–256 bytes"
    bind:value={password}
  />
  <label for="confirm">Confirm password</label>
  <input
    id="confirm"
    required
    type="password"
    autocomplete="new-password"
    bind:value={confirm}
  />
  <p>Changing your password signs you out everywhere.</p>
  <button class="primary">Change password</button>
</form>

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
  form input {
    width: 100%;
    margin: 6px 0 12px;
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
