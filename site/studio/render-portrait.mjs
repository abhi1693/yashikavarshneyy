// Usage: node studio/render-portrait.mjs [frame numbers]
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const out = process.env.OUT || "../source/renders-portrait";
const files = {
  "/portrait.js": ["studio/portrait.js", "text/javascript"],
  "/portrait.webp": ["public/portrait.webp", "image/webp"],
};
const picked = process.argv.slice(2).map(Number);
const frames = picked.length ? picked : Array.from({ length: 240 }, (_, i) => i);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
  await Promise.all(
    Array.from({ length: Math.min(4, frames.length) }, async (_, worker, all = Math.min(4, frames.length)) => {
      const page = await browser.newPage();
      await page.route("http://studio.localhost/**", (route) => {
        const file = files[new URL(route.request().url()).pathname];
        return file
          ? route.fulfill({ body: readFileSync(file[0]), contentType: file[1] })
          : route.fulfill({ body: "<!doctype html>", contentType: "text/html" });
      });
      await page.goto("http://studio.localhost/");
      await page.evaluate(async () => {
        window.draw = await (await import("/portrait.js")).studio();
      });
      for (let i = worker; i < frames.length; i += all) {
        const data = await page.evaluate((t) => window.draw(t), (frames[i] * 10) / 239);
        writeFileSync(`${out}/${frames[i]}.png`, Buffer.from(data, "base64"));
      }
    }),
  );
} finally {
  await browser.close();
}
