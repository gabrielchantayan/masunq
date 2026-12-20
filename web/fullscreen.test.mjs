import { chromium, webkit, devices } from "playwright";
import assert from "node:assert/strict";

const engine = process.env.WEBKIT ? webkit : chromium;
const browser = await engine.launch();
try {
  const page = await browser.newPage(devices["iPhone 13"]);
  page.setDefaultTimeout(3500);
  const url = "https://preview.test/s/example";
  await page.route(url, route => route.fulfill({ path: "dist/index.html" }));
  await page.route("**/api/public/example", route => route.fulfill({
    json: { title: "Example", body: '<input aria-label="Note">' },
  }));
  await page.goto(url);
  const note = page.frameLocator("iframe").getByLabel("Note");
  await note.fill("keep me");
  const enter = page.getByRole("button", { name: "Fullscreen", exact: true });
  const exit = page.getByRole("button", { name: "Exit fullscreen" });
  const stage = page.locator(".stage");
  if (engine === chromium) {
    await enter.tap();
    await page.waitForFunction(() => document.fullscreenElement === document.querySelector('.stage'));
    await page.evaluate(() => document.exitFullscreen());
  }
  for (const unavailable of [true, false]) {
    await stage.evaluate((el, missing) => {
      el.requestFullscreen = missing ? undefined : () => Promise.reject(new Error("Denied"));
    }, unavailable);
    await enter.tap();
    await exit.waitFor();
    for (const size of [{ width: 844, height: 390 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      assert.deepEqual(await stage.boundingBox(), { x: 0, y: 0, ...size });
    }
    if (unavailable) await exit.tap();
    else await page.keyboard.press("Escape");
    await exit.waitFor({ state: "hidden" });
    assert.equal(await note.inputValue(), "keep me");
    assert.equal(await page.locator(".toast").count(), 0);
    assert((await stage.boundingBox()).height < page.viewportSize().height);
  }
  console.log(engine.name(), "fullscreen, rotation, exit and retained preview state passed");
} finally {
  await browser.close();
}
