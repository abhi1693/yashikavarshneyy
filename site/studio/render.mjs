import { chromium } from "playwright-core";
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
const server = createServer((req, res) => {
  const file = {
    "/": "./studio/scene.js",
    "/three.module.js": "./node_modules/three/build/three.module.js",
    "/three.core.js": "./node_modules/three/build/three.core.js",
  }[req.url];
  if (!file) return res.writeHead(404).end();
  res.setHeader("content-type", "text/javascript");
  res.end(readFileSync(file));
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  page.on("pageerror", console.error);
  await page.goto("http://127.0.0.1:" + server.address().port);
  const frames = process.argv.slice(2).map(Number);
  await page.evaluate(async (width) => {
    window.draw = (await import("/")).studio(width);
  }, 1920);
  mkdirSync("../source/renders", { recursive: true });
  for (const n of frames.length
    ? frames
    : Array.from({ length: 240 }, (_, i) => i)) {
    const data = await page.evaluate((t) => window.draw(t), (n * 10) / 239);
    writeFileSync(
      "../source/renders/" + n + ".png",
      Buffer.from(data.split(",")[1], "base64"),
    );
    if (n % 24 === 0) console.log(n, new Date());
  }
} finally {
  await browser.close();
  server.close();
}
