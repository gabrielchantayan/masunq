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
const admin = randomUUID();
try {
  await db.initialise();
  await db.start();
  server = spawn("../target/debug/masunq", [], {
    stdio: ["ignore", "pipe", "inherit"],
    env: {
      ...process.env,
      DATABASE_URL: `postgres://postgres:${password}@localhost/postgres?host=${encodeURIComponent(dir)}`,
      BIND: "127.0.0.1:0",
      MASUNQ_ADMIN_KEY: admin,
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
  const request = (path, token, data) =>
    fetch(url + path, {
      method: data ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
  const signup = async () => {
    const r = await request("/api/users", "", {});
    assert.equal(r.status, 201);
    return r.json();
  };
  const policy = async (mode) => request("/api/admin", admin, { mode });
  assert.equal((await request("/api/users", "", {})).status, 403);
  assert.equal((await policy("invite-only")).status, 204);
  const invite = await (await request("/api/admin/invites", admin, {})).json();
  assert.equal((await request("/api/users", "", invite)).status, 201);
  assert.equal((await request("/api/users", "", invite)).status, 403);
  assert.equal((await policy("open")).status, 204);
  const a = await signup(),
    b = await signup();
  assert.equal((await request("/mcp", "bad", {})).status, 401);
  async function rpc(user, method, params = {}) {
    const r = await request("/mcp", user.token, {
      jsonrpc: "2.0",
      id: 1,
      method,
      params,
    });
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
  console.log(tools.tools.map((t) => t.name));
  const call = async (user, name, args = {}) => {
    const r = await rpc(user, "tools/call", { name, arguments: args });
    if (r.isError) throw Error(r.content[0].text);
    return JSON.parse(r.content[0].text);
  };
  assert.equal(
    (await request("/api/admin", a.token, { mode: "closed" })).status,
    403,
  );
  const agent = await (
    await request("/api/agents", a.token, { name: "Notebook" })
  ).json();
  assert.equal((await request("/api/me", agent.token)).status, 401);
  assert.equal(
    (await request("/api/agents", agent.token, { name: "child" })).status,
    401,
  );
  assert.deepEqual(await call(agent, "list_styles"), []);
  const drop = (key) =>
    fetch(`${url}/api/agents/${agent.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${key}` },
    });
  assert.equal((await drop(b.token)).status, 404);
  assert.equal((await drop(a.token)).status, 204);
  assert.equal((await request("/mcp", agent.token, {})).status, 401);
  const events = await request("/api/events", a.token);
  const reader = events.body.getReader();
  const doc = { title: "Private", body: "<h1>Hello</h1>" };
  const { id } = await call(a, "create_artifact", doc);
  const frame = await reader.read();
  assert.equal(new TextDecoder().decode(frame.value).trim(), `data: ${id}`);
  await reader.cancel();
  assert.equal((await call(a, "get_artifact", { id })).body, doc.body);
  assert.equal(
    (await call(a, "search_artifacts", { query: "priv" }))[0].id,
    id,
  );
  assert.deepEqual(await call(b, "search_artifacts", {}), []);
  await assert.rejects(call(b, "get_artifact", { id }), /not found/i);
  assert.equal((await request(`/api/artifacts/${id}`, b.token)).status, 404);
  assert.equal(
    (await (await request(`/api/artifacts/${id}`, a.token)).json()).body,
    doc.body,
  );
  const edit = { ...doc, id, revision: 1, body: "Revised" };
  assert.equal((await call(a, "update_artifact", edit)).revision, 2);
  await assert.rejects(call(a, "update_artifact", edit), /conflict/i);
  assert.equal(
    (await call(a, "get_artifact", { id, revision: 1 })).body,
    doc.body,
  );
  assert.deepEqual(await call(a, "list_revisions", { id }), [2, 1]);
  assert.deepEqual(await call(a, "list_styles"), []);
  const starters = await (await request("/api/starters", a.token)).json();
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
  const share = await request(`/api/snapshots/${id}`, a.token, { revision: 2 });
  assert.equal(share.status, 200);
  const { link } = await share.json();
  const path = "/api/public/" + link;
  assert.equal((await (await fetch(url + path)).json()).body, "Revised");
  assert.equal(
    (
      await fetch(url + path, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${b.token}` },
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await fetch(url + path, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${a.token}` },
      })
    ).status,
    204,
  );
  assert.equal((await fetch(url + path)).status, 404);
  console.log(
    "MCP→Postgres→HTTP, revision conflict, history and isolation passed",
  );
} finally {
  server?.kill();
  await db.stop();
  await rm(dir, { recursive: true, force: true });
}
