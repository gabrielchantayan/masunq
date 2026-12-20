import { chromium } from "../web/node_modules/playwright/index.mjs";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import EmbeddedPostgres from "embedded-postgres";
import assert from "node:assert/strict";
const dir = await mkdtemp(process.cwd() + "/.pg-"),
  password = randomUUID();
const db = new EmbeddedPostgres({
  user: "postgres",
  password,
  databaseDir: dir + "/data",
  postgresFlags: ["-c", "listen_addresses=", "-k", dir],
  onLog() {},
});
let app, browser;
try {
  await db.initialise();
  await db.start();
  app = spawn("target/debug/masunq", [], {
    cwd: "..",
    env: {
      ...process.env,
      BIND: "127.0.0.1:0",
      REGISTRATION_MODE: "closed",
      DATABASE_URL: `postgres://postgres:${password}@localhost/postgres?host=${encodeURIComponent(dir)}`,
    },
  });
  const url = String((await once(app.stdout, "data"))[0]).trim();
  browser = await chromium.launch();
  const p = await browser.newPage({
    permissions: ["clipboard-read", "clipboard-write"],
  });
  p.setDefaultTimeout(6000);
  async function register(page, action, username = randomUUID()) {
    const secret = randomUUID().slice(0, 8);
    await page.getByRole("heading", { name: action }).waitFor();
    await page.getByLabel("Username").fill(username);
    await page.getByLabel("Password", { exact: true }).fill(secret);
    await page.getByLabel("Confirm password").fill(secret);
    await page.getByRole("button", { name: action, exact: true }).click();
  }
  await p.goto(url);
  await p.getByRole("heading", { name: "Set up owner" }).waitFor();
  assert.equal(
    await p
      .locator("button")
      .filter({ hasText: /Sign in|Create account/ })
      .count(),
    0,
  );
  assert.equal(await p.getByLabel("Setup token").count(), 0);
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const owner = randomUUID();
  await register(p, "Set up owner", owner);
  assert.equal(new URL(p.url()).hash, "");
  await click("Import");
  await p.locator("input[type=file]").setInputFiles({
    name: "Shared.html",
    mimeType: "text/html",
    buffer: Buffer.from("<p>Shared</p>"),
  });
  await click("Share");
  await click("Create link");
  const shared = await p.getByRole("link", { name: "View latest" }).getAttribute("href");
  await p.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
  });
  await click("Copy");
  assert.equal(await p.evaluate(() => {
    delete navigator.clipboard;
    return navigator.clipboard.readText();
  }), shared);
  await p.evaluate(() => {
    navigator.clipboard.writeText = async () => { throw new DOMException("Denied"); };
    document.execCommand = () => false;
  });
  const manual = p.waitForEvent("dialog");
  const copying = click("Copy");
  const dialog = await manual;
  assert.equal(dialog.defaultValue(), shared);
  await dialog.dismiss();
  await copying;
  await p.getByLabel("Always share the latest version").uncheck();
  await click("Create link");
  await p.getByRole("link", { name: "View v1" }).waitFor();
  const id = new URL(p.url()).pathname.split("/").at(-1);
  const update = await p.request.post(url + "/api/tools", {
    headers: { "X-Masunq": "1", Origin: url, Accept: "application/json, text/event-stream" },
    data: {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "update_artifact",
        arguments: { id, revision: 1, title: "Revised", body: "<p>Revised</p>" },
      },
    },
  });
  assert.equal(update.status(), 200);
  const { result } = await update.json();
  assert.equal(JSON.parse(result.content[0].text).revision, 2);
  await p.reload();
  const revision = p.getByLabel("Revision", { exact: true });
  await revision.selectOption("1");
  await p.getByText("Shared.html", { exact: true }).waitFor();
  await click("Share");
  await p.getByText("Shared.html · v1").waitFor();
  const createLink = p.getByRole("button", { name: "Create link" });
  assert(await createLink.isDisabled(), "Historical revisions must not create links");
  await p.getByText(/Switch to the latest version/).waitFor();
  await click("Close");
  await revision.selectOption("2");
  await p.getByText("Revised", { exact: true }).waitFor();
  await click("Share");
  assert(await createLink.isEnabled());
  assert(await p.getByLabel("Always share the latest version").isChecked());
  await p.reload();
  await click("Settings");
  const section = (name) => p.getByRole("link", { name, exact: true }).click();
  await section("Users");
  await p.getByText("@" + owner).waitFor();
  await section("General");
  const fresh = await browser.newPage();
  await fresh.goto(url);
  await fresh.evaluate(() =>
    localStorage.setItem("masunq", crypto.randomUUID()),
  );
  await fresh.reload();
  await fresh
    .getByRole("heading", { name: "Sign in" })
    .waitFor({ timeout: 2500 });
  assert.equal(
    await fresh.getByRole("button", { name: "Create account" }).count(),
    0,
  );
  await fresh.close();
  await p.getByLabel("Signups").selectOption("invite-only");
  await p.waitForFunction(
    () => document.querySelector("#mode")?.value === "invite-only",
  );
  await section("Invitations");
  await click("New invitation");
  await click("Copy link");
  await p.getByText("Copied", { exact: true }).waitFor();
  const link = await p.evaluate(() => navigator.clipboard.readText());
  assert(link.startsWith(url + "/#invite="));
  const guest = await browser.newPage();
  guest.setDefaultTimeout(6000);
  await guest.goto(link);
  await register(guest, "Create account");
  await guest.getByRole("button", { name: "Library" }).waitFor();
  await guest.getByRole("button", { name: "Settings" }).click();
  await guest.getByRole("link", { name: "Agents" }).click();
  assert.equal(await guest.getByRole("link", { name: "Users" }).count(), 0);
  await guest.getByLabel("Agent name").waitFor();
  assert.equal(await guest.getByLabel("Signups").count(), 0);
  const reused = await browser.newPage();
  reused.setDefaultTimeout(6000);
  await reused.goto(link);
  await register(reused, "Create account");
  await reused.getByText("Access denied or invalid invitation").waitFor();
  console.log(
    "owner setup, fresh sign-in, policy, invitation link, guest signup, owner controls hidden: passed",
  );
} finally {
  await browser?.close();
  app?.kill();
  await db.stop();
  await rm(dir, { recursive: true, force: true });
}
