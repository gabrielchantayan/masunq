<script lang="ts">
  import { onMount } from "svelte";
  import { Monitor, Sun, Moon } from "@lucide/svelte";
  import { api, checkPassword, type Profile } from "./api";
  type Theme = "system" | "light" | "dark";
  let {
    me,
    theme,
    ontheme,
    copy,
    saved,
    update,
    attempt,
  }: {
    me: Profile;
    theme: Theme;
    ontheme: (value: Theme) => void;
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
  type User = Pick<Profile, "id" | "username" | "display_name" | "admin">;
  const personal = ["Account", "Appearance", "Security", "Sessions", "Agents"];
  const admin = ["General", "Users", "Invitations"];
  const themes = [
    { value: "system", icon: Monitor },
    { value: "light", icon: Sun },
    { value: "dark", icon: Moon },
  ] as const;
  const path = location.pathname.replace(/\/$/, "");
  let sections = $derived(me.admin ? [...personal, ...admin] : personal);
  let section = $derived(
    sections.find((s) => path === "/settings/" + s.toLowerCase()) ?? "Account",
  );
  let users = $state<User[]>([]);
  let username = $state("");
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
    if (section === "Sessions") sessions = await api("/api/sessions");
    if (section === "Agents") agents = await api("/api/agents");
    if (section === "Users") users = await api("/api/admin/users");
    if (section === "General" || section === "Invitations") settings = await api("/api/admin");
  }
  onMount(() => {
    username = me.username;
    display_name = me.display_name;
    email = me.email ?? "";
    avatar = me.avatar;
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
  async function profile() {
    if ([...avatar].length > 8) throw Error("Avatar must be 8 characters or fewer");
    const fields = {
      username: username.toLowerCase(),
      display_name: display_name.trim(),
      email: email || null,
      avatar,
    };
    await api("/api/me", fields);
    username = fields.username;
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

<svelte:head><title>{section} · Settings · masunq</title></svelte:head>
<h1>Settings</h1>
<div class="settings">
  <nav aria-label="Settings">
    {#each sections as item}
      {#if item === "General"}<small>Administration</small>{/if}
      <a
        href={"/settings/" + item.toLowerCase()}
        aria-current={section === item ? "page" : undefined}
      >
        {item}
      </a>
    {/each}
  </nav>
  <div class="content">
    <h2>{section}</h2>
    {#if section === "Account"}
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
        <label for="username">Username</label>
        <input
          id="username"
          required
          autocomplete="username"
          pattern={"[A-Za-z0-9_.\\-]{3,40}"}
          title="3–40 letters (A–Z), numbers, underscores, periods or hyphens"
          bind:value={username}
        />
        <label for="display-name">Display name</label>
        <input id="display-name" required maxlength="80" bind:value={display_name} />
        <label for="email">Email</label>
        <input id="email" type="email" autocomplete="email" bind:value={email} />
        <label for="avatar">Avatar</label>
        <input id="avatar" placeholder="Emoji or initials" bind:value={avatar} />
        <div class="row">
          <button class="primary" disabled={!display_name.trim()}>Save profile</button>
          <button type="button" class="push" onclick={() => attempt(() => logout(false))}>
            Sign out
          </button>
        </div>
      </form>
    {:else if section === "Appearance"}
      <div class="row" role="group" aria-label="Theme">
        {#each themes as { value: choice, icon: Icon }}
          <button
            class={{ active: theme === choice }}
            aria-pressed={theme === choice}
            onclick={() => ontheme(choice)}
          >
            <Icon />{choice[0].toUpperCase() + choice.slice(1)}
          </button>
        {/each}
      </div>
    {:else if section === "Security"}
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
          placeholder="8–256 bytes"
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
    {:else if section === "Sessions"}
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
      <button onclick={() => attempt(() => logout(true))}>Sign out everywhere</button>
    {:else if section === "Agents"}
      <code>{location.origin}/mcp</code>
      <button onclick={() => attempt(() => copy(location.origin + "/mcp"))}> Copy endpoint </button>
      {#each agents as agent}
        <div class="row">
          <div>
            <strong>{agent.name}</strong><br /><small>
              {agent.last_used ? new Date(agent.last_used).toLocaleString() : "Not used"}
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
        <p>Copy this key now. It won’t be shown again.</p>
        <code>{secret}</code>
        <div class="row">
          <button class="primary" onclick={() => attempt(() => copy(secret))}>
            Copy agent key
          </button><button onclick={() => (secret = "")}>Done</button>
        </div>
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
    {:else if section === "General" && settings}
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
    {:else if section === "Users"}
      {#each users as user (user.id)}
        <div class="row">
          <div><strong>{user.display_name}</strong><br /><small>@{user.username}</small></div>
          <small class="push">{user.admin ? "Owner" : "Member"}</small>
        </div>
      {/each}
    {:else if section === "Invitations" && settings}
      {#if settings.mode === "invite-only"}
        <div class="row">
          <button
            class="primary"
            disabled={pending}
            onclick={() => attempt(() => save("/api/admin/invites", {}))}
          >
            New invitation
          </button><small>Expires in 7 days</small>
        </div>
        {#each settings.invites as id}<div class="row">
            <small>{id.slice(0, 8)}</small><button
              class="push"
              onclick={() => attempt(() => copy(location.origin + "/#invite=" + id))}
            >
              Copy link
            </button><button
              disabled={pending}
              onclick={() => attempt(() => save("/api/admin/invites/" + id, undefined, "DELETE"))}
            >
              Cancel
            </button>
          </div>{/each}
      {:else}
        <p>Set <a href="/settings/general">Signups</a> to Invite only to create invitations.</p>
      {/if}
    {/if}
  </div>
</div>

<style>
  .settings {
    display: grid;
    grid-template-columns: 180px minmax(0, 560px);
    gap: 6vw;
    margin-top: 36px;
  }
  nav {
    flex-direction: column;
    align-items: stretch;
    gap: 3px;
  }
  nav small {
    padding: 22px 12px 6px;
  }
  nav a {
    color: var(--muted);
    text-decoration: none;
    border-radius: 7px;
    padding: 10px 12px;
  }
  nav a:hover,
  nav a[aria-current] {
    color: var(--fg);
    background: var(--surface);
  }
  h2 {
    padding-bottom: 16px;
    border-bottom: 1px solid var(--border);
    margin-bottom: 22px;
  }
  .content {
    overflow-wrap: anywhere;
  }
  .row {
    margin: 16px 0;
  }
  [aria-pressed="true"] :global(svg) {
    color: var(--blue);
  }
  input,
  select {
    border: 1px solid var(--border);
    padding: 10px;
    border-radius: 6px;
  }
  input {
    flex: 1;
    width: 100%;
  }
  form input {
    margin: 6px 0 18px;
  }
  button {
    white-space: nowrap;
  }
  @media (max-width: 760px) {
    .settings {
      display: block;
      margin-top: 20px;
    }
    nav {
      flex-flow: row wrap;
      margin-bottom: 28px;
    }
    nav a {
      padding: 9px;
    }
    nav small {
      width: 100%;
      padding: 10px 9px 0;
    }
  }
</style>
