// Cuts the green backdrop from ../source/poses/*.png into public/poses.
// NAME.png is a pose and NAME-blink.png the same pose with closed eyes.
import { mkdirSync, readdirSync } from "node:fs";
import sharp from "sharp";
const from = "../source/poses/", to = "public/poses/";
// The portrait is framed tighter than the poses, so her face sits higher in it.
const face = (file) => ({ left: 330, top: file.startsWith("portrait") ? 75 : file.startsWith("stool") ? 275 : file.startsWith("hello") ? 303 : 130, width: 330, height: 260 });
mkdirSync(to, { recursive: true });

async function cut(image) {
  const { data: d, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < d.length; i += 4) {
    const limit = Math.max(d[i], d[i + 2]);
    const green = Math.max(0, d[i + 1] - limit) / 255;
    // The excess green is the share of backdrop showing through this pixel.
    const alpha = Math.min(1, Math.max(0, 1.03 - green * 1.12));
    if (green > 0.012 && alpha > 0) {
      d[i] = Math.min(255, d[i] / alpha);
      d[i + 2] = Math.min(255, d[i + 2] / alpha);
      d[i + 1] = Math.min(limit / alpha, 255) * 0.92;
    }
    d[i + 3] = alpha < 0.05 ? 0 : alpha * 255;
  }
  // Near the outline, light bounced off the backdrop turns the warm rim green.
  const w = info.width, edge = (i) => {
    for (const r of [2, 5, 9]) for (const o of [r, -r, r * w, -r * w, r * w + r, r * w - r, -r * w + r, -r * w - r]) if ((d[i + o * 4 + 3] ?? 0) < 200) return true;
    return false;
  };
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] && edge(i)) d[i + 1] = Math.min(d[i + 1], d[i] * 0.58 + d[i + 2] * 0.42);
  return { d, info, raw: { width: info.width, height: info.height, channels: 4 } };
}

// Walking, her legs are 1.5 times as long as her upper body. The standing pictures vary and
// are all shorter, so lengthen the trousers between blazer and shoes until her soles reach FLOOR.
const FLOOR = 1492, HEM = 850;
function lengthen(d, { width, height }) {
  const row = width * 4, src = Buffer.from(d);
  let foot = height - 1;
  while (!src.subarray(foot * row, (foot + 1) * row).some((v, i) => i % 4 === 3 && v > 128)) foot--;
  const end = foot - 105, extra = FLOOR - foot, ease = 0.2;
  // Ease the stretch in and out so the outline has no kink.
  const weight = (t) => { const e = Math.min(1, t / ease, (1 - t) / ease); return e * e * (3 - 2 * e); };
  const rows = [];
  let y = HEM;
  for (let out = HEM; out < height; out++) {
    rows.push(y);
    const t = (y - HEM) / (end - HEM);
    y += t > 0 && t < 1 ? 1 / (1 + (extra / (end - HEM) / (1 - ease)) * weight(t)) : t >= 1 ? 1 : 1 / 1.001;
  }
  rows.forEach((from, i) => {
    const a = Math.min(height - 1, Math.floor(from)), b = Math.min(height - 1, a + 1), f = from - Math.floor(from);
    for (let x = 0; x < row; x++) d[(HEM + i) * row + x] = src[a * row + x] * (1 - f) + src[b * row + x] * f;
  });
}

await Promise.all(readdirSync(from).filter((f) => f.endsWith(".png") && !/^(reference|walk|think|invite|wave)\b|-act\.|-type/.test(f)).map(async (file) => {
  let image = sharp(from + file);
  // The portrait's extras were drawn over reference.png, which has a wider margin.
  if (file.startsWith("portrait")) image = sharp(await image.extract({ left: 45, top: 80, width: 990, height: 1760 }).resize(941, 1672, { fit: "fill" }).toBuffer());
  // Seated, she is drawn as tall as when standing, so bring her to scale on the same ground.
  if (/^(stool|hello)/.test(file)) image = sharp(await image.resize(810, 1439).extend({ left: 65, right: 66, ...(file.startsWith("stool") ? { top: 193, bottom: 40 } : { top: 221, bottom: 12 }), background: "#00ff00" }).toBuffer());
  const { d, raw } = await cut(image);
  if (/^(phone|point|laptop|tablet|proud|camera)\.png$/.test(file)) lengthen(d, raw);
  let out = sharp(d, { raw });
  if (file.includes("-blink")) out = out.extract(face(file));
  await out.webp({ quality: 88 }).toFile(to + file.replace(".png", ".webp"));
}));

// The walk is a row of six frames: find each one and centre it on her head.
const CELL = 440;
const { d, info, raw } = await cut(sharp(from + "walk.png"));
const solid = (x, y) => d[(y * info.width + x) * 4 + 3] > 60;
const spans = [];
for (let x = 0, open = -1; x <= info.width; x++) {
  let any = false;
  for (let y = 0; x < info.width && y < info.height && !any; y++) any = solid(x, y);
  if (any && open < 0) open = x;
  if (!any && open >= 0) { if (x - open > 60) spans.push([open, x]); open = -1; }
}
if (spans.length !== 6) throw Error(`Expected 6 walk frames, found ${spans.length}`);
const cells = await Promise.all(spans.map(async ([a, b], i) => {
  let sum = 0, count = 0;
  for (let y = 0; y < info.height * 0.2; y++) for (let x = a; x < b; x++) if (solid(x, y)) { sum += x; count++; }
  const left = Math.round(i * CELL + CELL / 2 - (sum / count - a));
  return { input: await sharp(d, { raw }).extract({ left: a, top: 0, width: b - a, height: info.height }).png().toBuffer(), left, top: 0 };
}));
await sharp({ create: { width: CELL * 6, height: info.height, channels: 4, background: "#0000" } }).composite(cells).webp({ quality: 90 }).toFile(to + "walk.webp");

// Her typing fingers: the same small area from two more pictures, side by side.
const hand = { left: 496, top: 464, width: 132, height: 106 };
const taps = await Promise.all([1, 2].map(async (n, i) => {
  const { d, raw } = await cut(sharp(`${from}laptop-type${n}.png`));
  return { input: await sharp(d, { raw }).extract(hand).png().toBuffer(), left: i * hand.width, top: 0 };
}));
await sharp({ create: { width: hand.width * 2, height: hand.height, channels: 4, background: "#0000" } }).composite(taps).webp({ quality: 94 }).toFile(to + "laptop-keys.webp");
