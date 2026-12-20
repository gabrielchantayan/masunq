import { chromium } from "../web/node_modules/playwright/index.mjs";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import EmbeddedPostgres from "embedded-postgres";
import assert from "node:assert/strict";
const dir = await mkdtemp(process.cwd() + "/.pg-"),
  password = randomUUID(),
  key = randomUUID();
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
      MASUNQ_ADMIN_KEY: key,
      REGISTRATION_MODE: "closed",
      DATABASE_URL: `postgres://postgres:${password}@localhost/postgres?host=${encodeURIComponent(dir)}`,
    },
  });
  const url = String((await once(app.stdout, "data"))[0]).trim();
  browser = await chromium.launch();
  const p = await browser.newPage({
    permissions: ["clipboard-read", "clipboard-write"],
  });
  p.setDefaultTimeout(4000);
  await p.goto(url);
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.getByPlaceholder("Access key").fill(key);
  await click("Sign in");
  await click("Connections");
  await p.getByLabel("Signups").selectOption("invite-only");
  await click("New invitation");
  await click("Copy link");
  await p.getByText("Copied", { exact: true }).waitFor();
  const link = await p.evaluate(() => navigator.clipboard.readText());
  assert(link.startsWith(url + "/#invite="));
  const guest = await browser.newPage();
  guest.setDefaultTimeout(4000);
  await guest.goto(link);
  await guest.getByText("Create workspace", { exact: true }).click();
  await guest.getByRole("button", { name: "Library" }).waitFor();
  await guest.getByLabel("Connections").click();
  await guest.getByLabel("Agent name").waitFor();
  assert.equal(await guest.getByLabel("Signups").count(), 0);
  console.log(
    "owner sign-in, policy, invitation link, guest signup, owner controls hidden: passed",
  );
} finally {
  await browser?.close();
  app?.kill();
  await db.stop();
  await rm(dir, { recursive: true, force: true });
}
