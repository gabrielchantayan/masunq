<script lang="ts">
  import { onMount } from "svelte";
  import { api, checkPassword } from "./api";
  let {
    load,
    attempt,
  }: {
    load: (demo: boolean) => Promise<void>;
    attempt: (work: () => Promise<void>) => Promise<void>;
  } = $props();
  const fragment = new URLSearchParams(location.hash.slice(1));
  let policy = $state<{
    setup: boolean;
    mode: "open" | "closed" | "invite-only";
  }>();
  let setup_token = $state(fragment.get("setup") || ""),
    invite = $state(fragment.get("invite") || ""),
    username = $state(""),
    email = $state(""),
    password = $state(""),
    confirm = $state(""),
    remember = $state(false),
    pending = $state(false);
  const labels = {
    login: "Sign in",
    users: "Create account",
    setup: "Set up owner",
  };
  let action = $state<keyof typeof labels>("login");
  onMount(() => {
    if (setup_token || invite)
      history.replaceState({}, "", location.pathname + location.search);
    attempt(async () => {
      policy = await api("/api/auth");
      if (setup_token && policy?.setup) action = "setup";
      else if (invite && policy?.mode !== "closed") action = "users";
    });
  });
  function choose(next: typeof action) {
    action = next;
    password = confirm = "";
  }
  async function submit() {
    pending = true;
    try {
      const credentials = { username, password, remember };
      if (action === "login") await api("/api/login", credentials);
      else {
        checkPassword(password, confirm);
        const account = { ...credentials, email: email || undefined };
        if (action === "setup")
          await api("/api/setup", { ...account, setup_token });
        else
          await api("/api/users", { ...account, invite: invite || undefined });
      }
      localStorage.setItem("masunq-auth", String(Date.now()));
      const demo = action === "users" && location.search === "?demo";
      history.replaceState({}, "", location.pathname);
      await load(demo);
    } finally {
      pending = false;
    }
  }
</script>

<section class="login">
  <h1>{labels[action]}</h1>
  <form
    onsubmit={(e) => {
      e.preventDefault();
      if (!pending) attempt(submit);
    }}
  >
    {#if action === "setup"}
      <label for="token">Setup token</label>
      <input
        id="token"
        required
        type="password"
        autocomplete="off"
        bind:value={setup_token}
      />
    {:else if action === "users" && policy?.mode === "invite-only"}
      <label for="invite">Invitation</label>
      <input id="invite" required autocomplete="off" bind:value={invite} />
    {/if}
    <label for="username">Username</label>
    <input
      id="username"
      autocomplete="username"
      required
      pattern={"[A-Za-z0-9_.\\-]{3,40}"}
      title="3–40 letters (A–Z), numbers, underscores, periods or hyphens"
      bind:value={username}
    />
    {#if action !== "login"}
      <label for="email">Email (optional)</label>
      <input id="email" type="email" autocomplete="email" bind:value={email} />
    {/if}
    <label for="password">Password</label>
    <input
      id="password"
      required
      type="password"
      autocomplete={action === "login" ? "current-password" : "new-password"}
      placeholder={action === "login" ? "" : "12–256 bytes"}
      bind:value={password}
    />
    {#if action !== "login"}
      <label for="confirm">Confirm password</label>
      <input
        id="confirm"
        required
        type="password"
        autocomplete="new-password"
        bind:value={confirm}
      />
    {/if}
    <label><input type="checkbox" bind:checked={remember} /> Remember me</label>
    <button class="primary" disabled={pending}>{labels[action]}</button>
  </form>
  <div class="row">
    {#if action !== "login"}<button
        disabled={pending}
        onclick={() => choose("login")}
      >
        Sign in
      </button>{/if}
    {#if policy && policy.mode !== "closed" && action !== "users"}<button
        disabled={pending}
        onclick={() => choose("users")}
      >
        Create account
      </button>{/if}
    {#if policy?.setup && action !== "setup"}<button
        disabled={pending}
        onclick={() => choose("setup")}
      >
        Set up owner
      </button>{/if}
  </div>
</section>

<style>
  form {
    margin: 20px 0 8px;
  }
  input {
    margin: 6px 0 14px;
    padding: 10px;
  }
  input[type="checkbox"] {
    width: auto;
    margin: 0;
  }
  .primary {
    margin-top: 18px;
    width: 100%;
  }
  .row {
    flex-wrap: wrap;
    justify-content: center;
  }
</style>
