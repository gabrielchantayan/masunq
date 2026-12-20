import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const username = randomUUID(),
  password = randomUUID();
const base = process.env.MASUNQ_TEST_URL || "http://127.0.0.1:18181";
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (r.headers().authorization || r.url().endsWith("/mcp"))
      errors.push("Unexpected browser credentials or MCP request");
    if (
      r.url().includes("/api/") &&
      r.method() !== "GET" &&
      r.headers()["x-masunq"] !== "1"
    )
      errors.push("Missing X-Masunq");
  });
  await page.goto(base + "/?demo");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const mark=page.locator('.brand svg');
  assert.equal((await mark.boundingBox()).width,22);
  assert(await mark.evaluate(el=>getComputedStyle(el).color===getComputedStyle(el.parentElement).color));
  await checkFooter(page);
  await click("Create account");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(randomUUID());
  await click("Create account");
  await page.getByText("Passwords do not match").waitFor();
  await page.getByLabel("Confirm password").fill(password);
  await page.getByLabel("Remember me").check();
  await click("Create account");
  await page.locator("article").first().waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem("masunq")), null);
  assert(
    (await page.context().cookies()).some((c) => c.httpOnly && c.expires > 0),
  );
  await click("Settings");
  const section = name=>page.getByRole('link',{name,exact:true}).click();
  await page.waitForURL('**/settings');
  await section('Appearance');await click('Light');
  await page.reload();await page.locator('.shell.light').waitFor();
  await click('System');await click('Dark');await section('Account');
  await page.getByLabel("Display name").fill("Test User");
  await page.getByLabel("Avatar").fill("TU");
  await page.getByLabel("Email").fill(`${username}@example.org`);
  await click("Save profile");
  await page.getByText("Profile saved").waitFor();
  await click("Sign out");
  async function login(p, secret) {
    await p.getByRole("heading",{name:"Sign in"}).waitFor();
    await p.getByLabel("Username").fill(username);
    await p.getByLabel("Password", { exact: true }).fill(secret);
    await p.getByRole("button", { name: "Sign in", exact: true }).click();
    await p.getByRole('button',{name:'Settings'}).waitFor();
  }
  await login(page, password);
  const other = await browser.newPage();
  other.setDefaultTimeout(6000);
  await other.goto(base + "/");
  await login(other, password);
  await click("Settings");
  assert.equal(await page.getByLabel("Display name").inputValue(), "Test User");
  assert.equal(await page.getByLabel("Avatar").inputValue(), "TU");
  assert.equal(
    await page.getByLabel("Email").inputValue(),
    `${username}@example.org`,
  );
  await section('Sessions');
  await page.getByText('This device',{exact:true}).waitFor();
  await click("Revoke session");
  await page.getByText("Revoke session").waitFor({ state: "hidden" });
  assert.equal((await other.request.get(base + "/api/me")).status(), 401);
  await other.close();
  await section("Agents");
  await page.getByLabel("Agent name").fill("Studio");
  await click("Create key");
  await page.getByText("Copy agent key").waitFor();
  await click("Done");
  await click("Revoke");
  await page.getByText("Studio", { exact: true }).waitFor({ state: "hidden" });
  await page.getByLabel("Agent name").fill("External");
  const created = page.waitForResponse(
    (r) => r.url().endsWith("/api/agents") && r.request().method() === "POST",
  );
  await click("Create key");
  const { token } = await (await created).json();
  assert(token);
  await click("Styles");
  await click("Spearmint");
  assert.match(await page.locator("textarea").inputValue(), /#c2c9ab/);
  await click("Styles");
  await click("Workbench");
  await page.locator("textarea").fill("# Revised instructions");
  await click("Save style");
  await page.getByText("Style saved").waitFor();
  await page.reload();
  await click("Styles");
  await click("Workbench");
  assert.equal(
    await page.locator("textarea").inputValue(),
    "# Revised instructions",
  );
  await click("Library");
  await click("Import");
  await page.locator("input[type=file]").setInputFiles({
    name: "Test.html",
    mimeType: "text/html",
    buffer: Buffer.from('<h1>Local</h1><a href="#part">Jump</a><p id="part">Part</p>'),
  });
  await page
    .frameLocator('iframe[title="Test.html"]')
    .getByText("Local")
    .waitFor();
  assert.equal(
    await page.locator("iframe").getAttribute("sandbox"),
    "allow-scripts",
  );
  async function checkFooter(view) {
    assert.equal(await view.locator(".stage footer").count(), 0);
    const link = view.locator(".shell > main + footer").getByRole("link", {
      name: "masunq on github", exact: true,
    });
    assert(await link.isVisible());
    assert.equal(await link.evaluate((a) =>
      a.parentElement.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom,
    ), 8);
    assert.equal(await link.getAttribute("href"), "https://github.com/gabrielchantayan/masunq");
    assert.equal(await link.getAttribute("target"), "_blank");
  }
  await checkFooter(page);
  const preview = page.frameLocator("iframe");
  const parentURL = page.url();
  await preview.getByText("Jump").click();
  await preview.locator("#part:target").waitFor();
  assert.equal(page.url(), parentURL);
  await click("Source");
  await page.getByText("<h1>Local</h1>").waitFor();
  await click("Preview");
  await click("Library");
  await page.getByText("Test.html", { exact: true }).waitFor();
  await page.screenshot({ path: "dist/library.png" });
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 820 });
    if (width === 390) await page.screenshot({ path: "dist/mobile.png" });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await click("Live");
  await page.getByText("Connected", { exact: true }).waitFor();
  await page.locator('.viewer strong').filter({hasText:'Test.html'}).waitFor();
  await click("Share");
  const create = async (title) => {
    const r = await fetch(base + "/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 8,
        method: "tools/call",
        params: {
          name: "create_artifact",
          arguments: { title, body: "<h1>From agent</h1>" },
        },
      }),
    });
    return JSON.parse((await r.json()).result.content[0].text).id;
  };
  assert(await create("External update"));
  await page
    .frameLocator('iframe[title="External update"]')
    .getByText("From agent")
    .waitFor();
  await page.getByRole("dialog").getByText("Test.html · v1").waitFor();
  await click("Create link");
  const url = await page.locator('a[href*="/s/"]').first().getAttribute("href");
  const guest = await browser.newPage();
  await guest.goto(url);
  await guest
    .frameLocator("iframe")
    .getByText("Local")
    .waitFor({ timeout: 4000 });
  await checkFooter(guest);
  await guest.getByRole("link", { name: "masunq", exact: true }).click();
  await guest.waitForURL(base + "/");
  await guest.getByRole("heading", { name: "Sign in" }).waitFor();
  await checkFooter(guest);
  await guest.goto(url);
  await click("Revoke");
  await page
    .getByRole("button", { name: "Revoke" })
    .waitFor({ state: "hidden" });
  await guest.reload();
  await guest.getByText("Link unavailable").waitFor({ timeout: 4000 });
  await click("Close");
  await click("Library");
  await click("Favorite Test.html");
  await click("Styles");
  for (let i = 0; i < 50; i++) await create(`Newer ${i}`);
  await click("Library");
  await click("List");
  const old = page.getByText("Test.html", { exact: true });
  await click("Next");
  await old.waitFor();
  await click("Previous");
  await old.waitFor({ state: "hidden" });
  await click("Favorites");
  await old.waitFor();
  await click("All artifacts");
  await old.waitFor({ state: "hidden" });
  await page.getByLabel("Search").fill("test.html");
  await old.waitFor();
  await click("Settings");
  await section("Agents");
  await click("Revoke");
  await page
    .getByText("External", { exact: true })
    .waitFor({ state: "hidden" });
  await section("Security");
  const next = randomUUID();
  await page.getByLabel("Current password").fill(password);
  await page.getByLabel("New password", { exact: true }).fill(next);
  await page.getByLabel("Confirm password").fill(next);
  await click("Change password");
  await login(page, next);
  await click("Settings");
  await section("Sessions");
  const second = await browser.newPage();
  second.setDefaultTimeout(6000);
  await second.goto(base + "/");
  await login(second, next);
  await click("Sign out everywhere");
  await page.getByRole("heading", { name: "Sign in" }).waitFor();
  await second.reload();
  await second.getByRole("heading", { name: "Sign in" }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Styles persisted, import, isolated preview, source and widths OK",
  );
} finally {
  await browser.close();
}
