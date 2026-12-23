import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
const origin = process.env.PREVIEW_URL || "http://localhost:4356/";
try {
  const sizes = process.argv[2]
    ? [process.argv[2].split("x").map(Number)]
    : [[1440, 900], [390, 844], [320, 568], [768, 1024], [1280, 720]];
  for (const [width, height] of sizes) {
    const page = await browser.newPage({
      viewport: { width, height },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const errors = [],
      urls = new Set();
    page.on("request", (r) => urls.add(r.url()));
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto(origin);
    await page.evaluate(() => document.fonts.ready);
    // Scroll to a section, optionally part of the way through it.
    const go = async (id, part = 0.5) =>
      page.evaluate(async ([id, part]) => {
        const sections = [...document.querySelectorAll("section")];
        const i = sections.findIndex((s) => s.id === id);
        const end = document.documentElement.scrollHeight - innerHeight;
        const from = sections[i].offsetTop, to = sections[i + 1]?.offsetTop ?? end;
        scrollTo({ top: from + (to - from) * part, behavior: "instant" });
        await new Promise((done) => setTimeout(done, 80));
        const shown = [...document.querySelectorAll("section>div")].filter(
          (el) => getComputedStyle(el).visibility === "visible",
        );
        const { top, bottom } = shown[0].getBoundingClientRect();
        const blocked = [...shown[0].querySelectorAll("a,button")]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            if (hit?.localName === "astro-dev-toolbar") return false; // dev server only
            return !el.contains(hit);
          })
          .map((el) => el.textContent.trim());
        return {
          ids: shown.map((el) => el.parentElement.id).join(),
          top: Math.round(top), bottom: Math.round(bottom), blocked,
          header: Math.round(document.querySelector("header").getBoundingClientRect().bottom),
          scrollWidth: document.documentElement.scrollWidth,
        };
      }, [id, part]);
    for (const id of ["home", "about", "try", "patterns", "note", "hierarchy", "grouping", "motion", "process", "contact", "patterns", "home"])
      for (const part of [0, 0.7]) {
        const at = await go(id, part);
        console.log(width, id, part, `${at.top}-${at.bottom}/${height} header ${at.header}`, at.blocked.join("|"));
        assert.equal(at.ids, id);
        assert.equal(at.scrollWidth, width);
        if (part) {
          assert.deepEqual(at.blocked, []);
          assert.ok(at.bottom <= height, `${id} runs off the screen`);
        }
      }
    // The 3D studio takes over from the still portrait and follows the scroll.
    await page.locator("html.in-3d").waitFor({ state: "attached", timeout: 15000 });
    assert.ok(await page.locator("#world").isVisible());
    assert.ok(await page.locator("#portrait").isHidden());
    for (const [id, stop] of [["contact", 9], ["home", 0]]) {
      await go(id, 0.3);
      await page.waitForFunction(
        (stop) => Math.floor(Number(document.querySelector("#world").dataset.stop)) === stop,
        stop,
        { timeout: 12000 },
      );
    }
    await page.keyboard.press("Tab");
    assert.equal(
      await page.evaluate(() => document.activeElement.className),
      "brand",
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    const t = { timeout: 2500 };
    await go("try");
    await page.click("#sort", t);
    assert.match(await page.textContent("#queue>div:first-child"), /Dispatch/);
    await go("patterns");
    await page.click("[data-person=Dev]", t);
    await go("note");
    await page.click("#assign", t);
    assert.equal(await page.textContent("#status"), "Covered");
    await page.click("#assign", t);
    assert.equal(await page.textContent("#status"), "Open");
    await go("hierarchy");
    await page.locator("#guide").press("Enter", t);
    assert.equal(await page.getAttribute("#guide", "aria-pressed"), "true");
    await go("grouping");
    await page.getByText("Grouped", { exact: true }).click(t);
    assert.equal(await page.locator(".grouped strong").count(), 3);
    await go("motion");
    for (const mode of ["Instant", "With motion"]) {
      await page.getByText(mode, { exact: true }).click(t);
      await page.click("#send", t);
      assert.equal(await page.textContent("#motion output"), "Note tucked away");
      await page.click("#send", t);
    }
    await page.click("nav a:last-child");
    await page.click("#copy", { timeout: 1800 });
    assert.equal(
      "mailto:" + (await page.evaluate(() => navigator.clipboard.readText())),
      await page.getAttribute("#contact a", "href"),
    );
    assert.deepEqual(errors, []);
    for (const url of urls)
      assert.ok(url.startsWith(origin) && !url.includes("/media/"), url);
    await page.close();
  }
  // Without the 3D studio, the portrait and drawn exercises take its place.
  for (const mode of ["saveData", "noWebGL"]) {
    const page = await browser.newPage();
    const requests = [];
    page.on("request", (r) => requests.push(r.url()));
    await page.addInitScript((mode) => {
      if (mode === "saveData")
        Object.defineProperty(navigator, "connection", { value: { saveData: true } });
      else HTMLCanvasElement.prototype.getContext = () => null;
    }, mode);
    await page.goto(origin);
    await page.waitForTimeout(1500);
    assert.equal(await page.locator("html.in-3d").count(), 0);
    assert.ok(await page.locator("#portrait").isVisible());
    if (mode === "saveData") assert.ok(!requests.some((url) => /world/.test(url)));
    await page.close();
  }
} finally {
  await browser.close();
}
