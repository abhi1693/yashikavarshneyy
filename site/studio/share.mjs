// Makes public/share.jpg, the picture shown when the site is shared, from the recorded first screen.
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
const url = (path, type) => `data:${type};base64,${readFileSync(path).toString("base64")}`;
const layer = (name) => url(`public/flight/${name}.webp`, "image/webp");
const [x, y, w, h] = JSON.parse(readFileSync("public/flight/loops.json", "utf8"))["0"];
const font = url("node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2", "font/woff2");
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  // The recording is 1920x1080, drawn here at 1200x675 with the extra height cut from the top and bottom.
  await page.setContent(`<style>
    @font-face { font-family: Figtree; src: url(${font}); font-weight: 300 900 }
    body { margin: 0; overflow: hidden; background: #171413; color: #f6ecdf; font: 500 27px/1.3 Figtree }
    #scene { position: absolute; top: -14px; width: 1920px; height: 1080px; zoom: .625 }
    img { position: absolute; left: 0; top: 0 }
    p { position: absolute; margin: 0; bottom: 52px }
    b { display: block; font-weight: 700; font-size: 34px; letter-spacing: -.02em }
    span { color: #cbbcad }
  </style>
  <div id="scene"><img src="${layer("0")}"><img src="${layer("title")}"><img src="${layer("her-0")}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"></div>
  <p style="left:60px"><b>Yashika Varshney</b><span>Product Designer</span></p>
  <p style="right:60px;text-align:right"><span>Enterprise UX<br>Design systems<br>Motion</span></p>`);
  await page.evaluate(() => Promise.all([document.fonts.load("500 27px Figtree"), ...[...document.images].map((image) => image.decode())]));
  await page.screenshot({ path: "public/share.jpg", type: "jpeg", quality: 88 });
} finally {
  await browser.close();
}
