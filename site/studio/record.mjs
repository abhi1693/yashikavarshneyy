// Records the live 3D studio as frames for browsers without WebGL.
// Run `npm run record`; it builds the capture version first. Needs ffmpeg.
// PART=frames or PART=loops records only that part.
import { chromium } from "playwright-core";
import { execFile } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { promisify } from "node:util";
import { extname, join } from "node:path";
import { ARRIVE, leave, itemPart, SERIES } from "../src/timing.ts";
const root = process.env.ROOT || ".capture", out = process.env.OUT || "public/flight", STEPS = 28, CLIP = 14;
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
mkdirSync(out, { recursive: true });
const rest = (stop, n) => stop + (stop in SERIES ? itemPart(stop, n) : 0.36);
// Clip N of an exhibit goes from its option N-1 to option N.
const ids = { 2: "icons", 3: "rewind", 4: "valentine", 5: "motion", 6: "ai", 7: "proof", 8: "travel" };
const clips = Object.entries(SERIES).flatMap(([stop, count]) => Array.from({ length: count - 1 }, (_, i) => [ids[stop], Number(stop), i + 1]));
const jobs = [], part = process.env.PART;
const IDLE = 8, FPS = Number(process.env.FPS || 15), boxes = {}, temp = mkdtempSync(join(tmpdir(), "studio-"));
if (part !== "loops") {
// A series is left on its last item, so the frames after it start afresh.
const cuts = [-1, ...Object.keys(SERIES).map((stop) => stop * STEPS), 9 * STEPS];
cuts.slice(1).forEach((last, i) => {
  for (let from = cuts[i] + 1; from <= last; from += 32) jobs.push({ from, to: Math.min(from + 31, last) });
});
for (const clip of clips) jobs.push({ clip });
}
// Her idle performance at every stop, on a transparent background.
if (part !== "frames") {
  for (let stop = 0; stop < 10; stop++) jobs.push({ loop: String(stop * STEPS), stop });
}
// ONLY is a pattern of loop names, clip names or first frames, to redo part of a recording.
if (process.env.ONLY) {
  const only = new RegExp(`^(${process.env.ONLY})$`);
  jobs.splice(0, jobs.length, ...jobs.filter(({ loop, clip, from }) => only.test(loop ? `loop-${loop}` : clip ? clip[0] + clip[2] : String(from))));
}
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
async function open() {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.route("**/*", (route) => {
    const path = new URL(route.request().url()).pathname.replace(/\/$/, "/index.html");
    try { return route.fulfill({ body: readFileSync(root + path), contentType: types[extname(path)] }); }
    catch { return route.fulfill({ status: 404, body: "" }); }
  });
  await page.goto("http://studio.localhost/");
  await page.waitForFunction(() => "capture" in window);
  const shoot = async (name, u, seconds, dt, box, layer) => {
    const data = await page.evaluate(async ([u, seconds, dt, box, layer]) => {
      const s = [...document.querySelectorAll("section")], i = Math.floor(u);
      const end = s[i + 1]?.offsetTop ?? document.documentElement.scrollHeight - innerHeight;
      scrollTo({ top: s[i].offsetTop + (end - s[i].offsetTop) * (u - i), behavior: "instant" });
      dispatchEvent(new Event("scroll"));
      await new Promise((done) => setTimeout(done));
      return window.capture(seconds, dt, box, layer);
    }, [u, seconds, dt, box, layer]);
    if (name) writeFileSync(name.includes("/") ? name : `${out}/${name}.webp`, Buffer.from(data, "base64"));
  };
  return { page, shoot };
}
try {
  await Promise.all(Array.from({ length: 10 }, async () => {
    for (let job; (job = jobs.shift()); ) {
      const { page, shoot } = await open();
      if (job.loop) {
        const { loop, stop } = job, dir = join(temp, loop), at = rest(stop, 0);
        mkdirSync(dir);
        for (let k = 0; k < 16; k++) await shoot("", at, 0, 0.07);
        const box = boxes[loop] = await page.evaluate(() => window.bounds());
        for (let k = 0; k < IDLE * FPS; k++) await shoot(`${dir}/${String(k).padStart(3, "0")}.webp`, at, k / FPS, 0.001, box, "her");
        copyFileSync(`${dir}/000.webp`, `${out}/her-${loop}.webp`);
        if (!stop) await shoot("title", at, 0, 0.001, undefined, "title");
        if (stop === 8) boxes.lens = await page.evaluate(() => window.lens());
        await promisify(execFile)("ffmpeg", ["-v", "error", "-y", "-framerate", String(FPS), "-i", `${dir}/%03d.webp`, "-vf", "scale=out_color_matrix=bt709:out_range=tv,lutyuv=y=val+2", "-c:v", "libvpx-vp9", "-crf", "26", "-b:v", "0", "-row-mt", "1", "-pix_fmt", "yuva420p", "-auto-alt-ref", "0", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-an", `${out}/loop-${loop}.webm`]);
      } else if (job.clip) {
        const [id, stop, n] = job.clip;
        for (let k = 0; k < 16; k++) await shoot("", rest(stop, n - 1), 0, 0.07);
        await shoot("", rest(stop, n), 0, 0.0001);
        for (let k = 1; k <= CLIP; k++) await shoot(`${id}${n}-${k}`, rest(stop, n), 0, 0.86 / CLIP, undefined, "back");
      } else {
        const at = (n) => {
          const i = Math.max(0, Math.ceil(n / STEPS) - 1), k = (n - i * STEPS) / STEPS;
          return i + leave(i) + (1 - leave(i) + ARRIVE) * k;
        };
        for (let k = 0; k < 16; k++) await shoot("", at(job.from), 0, 0.07);
        for (let n = job.from; n <= job.to; n++) await shoot(String(n), at(n), 0, 0.001, undefined, n % STEPS ? "all" : "back");
      }
      await page.close();
    }
  }));
  const known = existsSync(`${out}/loops.json`) ? JSON.parse(readFileSync(`${out}/loops.json`, "utf8")) : {};
  if (part !== "frames") writeFileSync(`${out}/loops.json`, JSON.stringify({ ...known, ...boxes }));
} finally {
  await browser.close();
  if (!process.env.KEEP) rmSync(temp, { recursive: true });
  else console.log(temp);
}
