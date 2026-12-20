import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { once } from "node:events";
import EmbeddedPostgres from "embedded-postgres";
const dir = await mkdtemp(`${process.cwd()}/.pg-`),
  password = randomUUID();
const db = new EmbeddedPostgres({
  databaseDir: `${dir}/data`,
  password,
  user: "postgres",
  postgresFlags: ["-c", "listen_addresses=", "-k", dir],
  onLog() {},
});
let server;
const setup_token = randomUUID();
try {
  await db.initialise();
  await db.start();
  server = spawn("../target/debug/masunq", [], {
    stdio: ["ignore", "pipe", "inherit"],
    env: {
      ...process.env,
      DATABASE_URL: `postgres://postgres:${password}@localhost/postgres?host=${encodeURIComponent(dir)}`,
      BIND: "127.0.0.1:0",
      MASUNQ_SETUP_TOKEN: setup_token,
      REGISTRATION_MODE: undefined,
    },
  });
  const url = String(
    await Promise.race([
      once(server.stdout, "data").then(([b]) => b),
      once(server, "exit").then(() => {
        throw Error("Rust server exited before listening");
      }),
    ]),
  ).trim();
  const request = (path, auth, data, method = data ? "POST" : "GET") =>
    fetch(url + path, {
      method,
      headers: {
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
        ...(method !== "GET" && path !== "/mcp" && { "X-Masunq": "1" }),
        ...auth,
      },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(10000),
    });
  const status = async (response, expected) => {
    const r = await response;
    assert.equal(r.status, expected, r.url);
  };
  const remove = (path, auth) => request(path, auth, undefined, "DELETE");
  async function session(path, data) {
    const r = await request(path, null, data);
    assert.equal(r.status, path === "/api/login" ? 200 : 201, path);
    const cookie = r.headers.get("set-cookie");
    assert.match(cookie, /;\s*HttpOnly\b/i);
    assert.match(cookie, /;\s*SameSite=Strict\b/i);
    const auth = { Cookie: cookie.split(";")[0] };
    const me = await (await request("/api/me", auth)).json();
    assert.ok(me.id);
    assert.deepEqual(await r.json(), { id: me.id });
    return auth;
  }
  const setup = { username: "owner", password: randomUUID(), setup_token };
  const state = async () => {
    const r = await request("/api/auth");
    assert.equal(r.status, 200, r.url);
    return r.json();
  };
  const initial = await state();
  assert.equal(typeof initial.setup, "boolean");
  assert.equal(initial.mode, "closed");
  await status(
    request("/api/setup", null, { ...setup, setup_token: randomUUID() }),
    403,
  );
  const owner = await session("/api/setup", setup);
  await status(request("/api/setup", null, setup), 409);
  const policy = (mode) => request("/api/admin", owner, { mode });
  const alice = { username: "a._-1", password: "é".repeat(6) };
  const bob = { username: "Bob", password: randomUUID() };
  const signup = (data) => request("/api/users", null, data);
  await status(signup(alice), 403);
  await status(policy("invite-only"), 204);
  assert.deepEqual(await state(), {
    setup: !initial.setup,
    mode: "invite-only",
  });
  await status(signup(alice), 403);
  const invite = await (await request("/api/admin/invites", owner, {})).json();
  const browserA = await session("/api/users", { ...alice, ...invite });
  await status(signup({ ...bob, ...invite }), 403);
  await status(request("/api/admin", browserA, { mode: "open" }), 403);
  await status(policy("open"), 204);
  for (const username of ["ab", "x".repeat(41), "naïve", "a b"])
    await status(signup({ ...bob, username }), 400);
  for (const password of ["x".repeat(11), "é".repeat(129)])
    await status(signup({ ...bob, password }), 400);
  const browserB = await session("/api/users", bob);
  const issue = async (auth, name) => {
    const r = await request("/api/agents", auth, { name });
    assert.equal(r.status, 200);
    const { id, token } = await r.json();
    assert(id && token);
    return { id, headers: { Authorization: `Bearer ${token}` } };
  };
  const a = await issue(browserA, "Alice"),
    b = await issue(browserB, "Bob");
  const list = { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} };
  await status(request("/mcp", { Authorization: "Bearer bad" }, list), 401);
  await status(request("/mcp", browserA, list), 401);
  await status(request("/api/tools", a.headers, list), 401);
  await status(request("/api/me", a.headers), 401);
  await status(request("/api/agents", a.headers, { name: "child" }), 401);
  await status(
    request(
      "/api/agents",
      { ...browserA, Origin: "https://other.invalid" },
      { name: "cross" },
    ),
    403,
  );
  await status(
    fetch(url + "/api/agents/" + a.id, { method: "DELETE", headers: browserA }),
    403,
  );
  async function rpc(user, method, params = {}) {
    const r = await request(
      user.headers ? "/mcp" : "/api/tools",
      user.headers ?? user,
      {
        jsonrpc: "2.0",
        id: 1,
        method,
        params,
      },
    );
    const raw = await r.text();
    assert.equal(r.status, 200, raw);
    const { result, error } = JSON.parse(raw);
    assert(!error, JSON.stringify(error));
    return result;
  }
  await rpc(a, "initialize", {
    protocolVersion: "2025-03-26",
    clientInfo: { name: "smoke", version: "1" },
    capabilities: {},
  });
  const tools = await rpc(a, "tools/list");
  assert(tools.tools.some((t) => t.name === "create_artifact"));
  const call = async (user, name, args = {}) => {
    const r = await rpc(user, "tools/call", { name, arguments: args });
    if (r.isError) throw Error(r.content[0].text);
    return JSON.parse(r.content[0].text);
  };
  const agent = await issue(browserA, "Notebook");
  await status(remove(`/api/agents/${agent.id}`, browserB), 404);
  assert.deepEqual(await call(agent, "list_styles"), []);
  await status(remove(`/api/agents/${agent.id}`, browserA), 204);
  await status(request("/mcp", agent.headers, list), 401);
  const events = async (auth) => {
    const r = await request("/api/events", auth);
    assert.equal(r.status, 200);
    return r.body.pipeThrough(new TextDecoderStream());
  };
  async function firstEvent(stream) {
    let text = "";
    for await (const chunk of stream) {
      text += chunk;
      const match = text.match(/^data: (.+)\r?\n\r?\n/m);
      if (match) return match[1];
    }
    assert.fail("SSE disconnected");
  }
  const streamA = await events(browserA),
    streamB = await events(browserB);
  const doc = { title: "Private", body: "<h1>Hello</h1>" };
  const { id } = await call(a, "create_artifact", doc);
  assert.equal(await firstEvent(streamA), id);
  assert.equal((await call(browserA, "get_artifact", { id })).body, doc.body);
  await assert.rejects(call(browserB, "get_artifact", { id }), /not found/i);
  assert.equal((await call(a, "get_artifact", { id })).body, doc.body);
  assert.equal(
    (await call(a, "search_artifacts", { query: "priv" }))[0].id,
    id,
  );
  assert.deepEqual(await call(b, "search_artifacts", {}), []);
  await assert.rejects(call(b, "get_artifact", { id }), /not found/i);
  assert.equal((await request(`/api/artifacts/${id}`, browserB)).status, 404);
  assert.equal(
    (await (await request(`/api/artifacts/${id}`, browserA)).json()).body,
    doc.body,
  );
  const own = await call(b, "create_artifact", { ...doc, title: "Bob" });
  assert.equal(await firstEvent(streamB), own.id);
  const edit = { ...doc, id, revision: 1, body: "Revised" };
  assert.equal((await call(a, "update_artifact", edit)).revision, 2);
  await assert.rejects(call(a, "update_artifact", edit), /conflict/i);
  assert.equal(
    (await call(a, "get_artifact", { id, revision: 1 })).body,
    doc.body,
  );
  assert.deepEqual(await call(a, "list_revisions", { id }), [2, 1]);
  assert.deepEqual(await call(a, "list_styles"), []);
  const starters = await (await request("/api/starters", browserA)).json();
  assert.deepEqual(
    starters.map((s) => s.name),
    ["Workbench", "Index", "Ink", "Spearmint"],
  );
  for (const starter of starters) await call(a, "save_style", starter);
  assert.equal((await call(a, "list_styles")).length, 4);
  assert.deepEqual(await call(b, "list_styles"), []);
  const style = await call(a, "save_style", { name: "Ink", markdown: "# Ink" });
  assert.equal((await call(a, "get_style", style)).markdown, "# Ink");
  await assert.rejects(call(b, "get_style", style), /not found/i);
  const share = await request(`/api/snapshots/${id}`, browserA, {
    revision: 2,
  });
  assert.equal(share.status, 200);
  const { link } = await share.json();
  const path = "/api/public/" + link;
  assert.equal((await (await fetch(url + path)).json()).body, "Revised");
  await status(remove(path, browserB), 404);
  await status(remove(path, browserA), 204);
  await status(fetch(url + path), 404);

  const login = () => session("/api/login", { ...bob, remember: true });
  const expired = (auth) => status(request("/api/me", auth), 401);
  const second = await login();
  const sessions = await (await request("/api/sessions", browserB)).json();
  assert.equal(sessions.length, 2);
  for (const s of sessions) {
    assert(s.id && s.created && s.expires && "device" in s);
    assert.equal(typeof s.current, "boolean");
  }
  assert.equal(sessions.filter((s) => s.current).length, 1);
  const other = `/api/sessions/${sessions.find((s) => !s.current).id}`;
  await status(remove(other, browserA), 404);
  await status(request("/api/me", second), 200);
  await status(remove(other, browserB), 204);
  await expired(second);
  const third = await login();
  await status(request("/api/logout", third, { all: false }), 204);
  await expired(third);
  await status(request("/api/me", browserB), 200);
  const fourth = await login();
  await status(request("/api/logout", browserB, { all: true }), 204);
  await expired(fourth);
  await expired(browserB);
  const current = await login(),
    sibling = await login();
  const replacement = randomUUID();
  await status(
    request("/api/password", current, {
      current: bob.password,
      password: replacement,
    }),
    204,
  );
  await expired(current);
  await expired(sibling);
  await status(request("/api/login", null, bob), 401);
  await session("/api/login", { ...bob, password: replacement });
  await status(request("/api/me", browserA), 200);
  console.log(
    "MCP→Postgres→HTTP, revision conflict, history and isolation passed",
  );
} finally {
  if (server?.kill()) await once(server, "exit");
  await db.stop();
  await rm(dir, { recursive: true, force: true });
}
