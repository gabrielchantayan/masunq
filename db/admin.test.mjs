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
