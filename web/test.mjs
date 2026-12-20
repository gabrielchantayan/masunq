import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:18181/?demo");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Connections");
  await page.getByLabel("Agent name").fill("Studio");
  await click("Create key");
  await page.getByText("Copy agent key").waitFor();
  await click("Done");
  await click("Revoke");
  await page.getByText("Studio", { exact: true }).waitFor({ state: "hidden" });
  await click("Close");
  await click("Styles");
  await click("Spearmint");
  assert.match(await page.locator("textarea").inputValue(), /#c2c9ab/);
  await click("Styles");
  await click("Workbench");
  await page.locator("textarea").fill("# Revised instructions");
  await click("Save style");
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
    buffer: Buffer.from("<h1>Local</h1>"),
  });
  await page
    .frameLocator('iframe[title="Test.html"]')
    .getByText("Local")
    .waitFor();
  assert.equal(
    await page.locator("iframe").getAttribute("sandbox"),
    "allow-scripts",
  );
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
  await page.getByText("Test.html", { exact: true }).waitFor();
  await click("Share");
  const create = (title) =>
    page.evaluate(async (title) => {
      const r = await fetch("/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          Authorization: `Bearer ${localStorage.masunq}`,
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
    }, title);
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
  assert.deepEqual(errors, []);
  console.log(
    "Styles persisted, import, isolated preview, source and widths OK",
  );
} finally {
  await browser.close();
}
