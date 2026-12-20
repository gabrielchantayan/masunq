import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const base = process.env.MASUNQ_TEST_URL || "http://127.0.0.1:18181";
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext();
  ctx.setDefaultTimeout(6500);
  const post = async (path, data) =>
    (
      await ctx.request.post(base + path, {
        headers: { "X-Masunq": "1" },
        data,
      })
    ).json();
  const credentials = { username: randomUUID(), password: randomUUID() };
  const user = await post("/api/users", credentials);
  assert(user.id);
  const a = await post("/api/agents", { name: "Editor" }),
    b = await post("/api/agents", { name: "Research" });
  async function write(key, title, session_id, edit = {}) {
    const response = await fetch(base + "/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key.token}`,
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: edit.id ? "update_artifact" : "create_artifact",
          arguments: {
            title,
            body: `<h1>${title}</h1>`,
            session_id,
            session_name: session_id,
            ...edit,
          },
        },
      }),
    });
    return JSON.parse((await response.json()).result.content[0].text);
  }
  const [doc, other] = await Promise.all([
    write(a, "Draft", "Analysis"),
    write(b, "Findings", "Analysis"),
  ]);
  assert.notEqual(doc.session, other.session);
  const first = await ctx.newPage(),
    second = await ctx.newPage();
  const see = (page, title) =>
    page.frameLocator(`iframe[title="${title}"]`).getByText(title).waitFor();
  for (const [filter, title] of [
    [`agent=${a.id}`, "Draft"],
    [`session=${other.session}`, "Findings"],
    [`artifact=${doc.id}`, "Draft"],
  ]) {
    const tab = await browser.newPage();
    tab.setDefaultTimeout(6500);
    const bookmark = `${base}/live?${filter}`;
    await tab.goto(bookmark);
    await tab.getByLabel("Username").fill(credentials.username);
    await tab
      .getByLabel("Password", { exact: true })
      .fill(credentials.password);
    await tab.getByRole("button", { name: "Sign in", exact: true }).click();
    await tab.getByText("Connected", { exact: true }).waitFor();
    assert.equal(tab.url(), bookmark);
    await see(tab, title);
    await tab.close();
  }
  await first.goto(`${base}/live?agent=${a.id}`);
  await second.goto(`${base}/live?session=${other.session}`);
  await see(first, "Draft");
  await see(second, "Findings");
  assert.equal(
    await first.getByLabel("Agent", { exact: true }).inputValue(),
    a.id,
  );
  assert.equal(
    await second.getByLabel("Session", { exact: true }).inputValue(),
    other.session,
  );
  await first.getByLabel("Session", { exact: true }).selectOption(doc.session);
  await first.getByRole("button", { name: "Recent artifacts" }).click();
  await first.getByRole("button", { name: "Recent artifacts" }).click();
  await write(a, "Other topic", "Review");
  await write(b, "Revision", "Analysis", { id: doc.id, revision: 1 });
  await see(second, "Revision");
  await see(first, "Draft");
  await first.reload();
  await see(first, "Draft");
  await first.getByRole("button", { name: "Pin", exact: true }).click();
  await see(first, "Revision");
  await first
    .getByRole("button", { name: "Pin Revision", exact: true })
    .click();
  await see(first, "Revision");
  assert.equal(new URL(first.url()).searchParams.get("artifact"), doc.id);
  await first.getByRole("button", { name: "Pause" }).click();
  await write(b, "Third", "Analysis", { id: doc.id, revision: 2 });
  await see(second, "Third");
  await see(first, "Revision");
  await first.getByRole("button", { name: "Resume" }).click();
  await see(first, "Third");
  await ctx.setOffline(true);
  await first.getByText("Reconnecting", { exact: true }).waitFor();
  await write(a, "Offline edit", "Analysis", { id: doc.id, revision: 3 });
  await ctx.setOffline(false);
  await first.getByText("Connected", { exact: true }).waitFor();
  await see(second, "Third");
  await see(first, "Offline edit");
  await first.setViewportSize({ width: 390, height: 840 });
  await first.reload();
  await see(first, "Offline edit");
  assert(
    await first.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  console.log(
    "Live: concurrent keys, duplicate names, filters, pin, pause, reload, mobile passed",
  );
} finally {
  await browser.close();
}
