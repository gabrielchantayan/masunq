import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const requests = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.context().setOffline(true);
  for (const name of ["Ink", "Index", "Workbench", "Spearmint"]) {
    const doc = await readFile(`../styles/${name}.md`, "utf8");
    assert(
      !/https?:\/\/|@import|\bReference:/i.test(doc),
      `${name} must stand alone`,
    );
    const part = (lang) => {
      const text = doc.split("```" + lang + "\n")[1]?.split("```")[0];
      assert(text, `${name}: missing ${lang}`);
      return text;
    };
    await page.setContent(
      `<!doctype html><meta charset=utf-8><style>${part("css")}</style>${part("html")}`,
    );
    for (const width of [390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        `${name}: overflow at ${width}`,
      );
      const main = await page.locator("main").boundingBox();
      assert(main?.height > 0, `${name}: missing example`);
      if (name === "Ink" && width === 1440) assert.equal(main.width, 585);
      if (name === "Index" && width === 1440)
        assert.equal(
          (await page.locator("main p").first().boundingBox()).x,
          251,
        );
      if (name === "Spearmint")
        assert.equal(await page.locator("path").count(), 57);
      if (name === "Workbench" && width === 1440)
        assert.equal(
          await page.locator("aside").evaluate((el) => el.offsetWidth),
          216,
        );
    }
    console.log(`${name}: offline, 390 / 768 / 1024 / 1440`);
  }
  assert.deepEqual(requests, []);
} finally {
  await browser.close();
}
