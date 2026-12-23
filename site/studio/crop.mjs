// Prepares artwork from ../source/media for the page. Post screenshots are
// cropped to the artwork only: their headers name an employer.
// A larger original in ../source/work, such as rewind.png, is used instead.
import { existsSync, readdirSync } from "node:fs";
import sharp from "sharp";
const from = "../source/media/", files = readdirSync(from);
const better = "../source/work/", originals = existsSync(better) ? readdirSync(better) : [];
const art = {
  icons: ["0ff327f7", 22, 273, 392, 492], rewind: ["e65e7518", 22, 306, 260, 398], "rewind-2": ["e65e7518", 285, 306, 128, 129], "rewind-3": ["e65e7518", 285, 440, 128, 129],
  valentine: ["97c0fc5e", 40, 350, 246, 274], "valentine-2": ["97c0fc5e", 296, 343, 113, 284],
  order: ["b35ec295", 22, 274, 392, 494], sip: ["ba35b402", 78, 267, 278, 498], together: ["cf591a82", 22, 291, 392, 386],
  planner: ["c5c7e297", 130, 224, 300, 430], grooming: ["3a0bc706", 18, 307, 326, 347],
  certified: ["56a07116"], figma: ["883916a0"], framer: ["0ada1c3b"], google: ["4368d422"],
  hanoi: ["38a2b662"], bangkok: ["042208e3"], bali: ["ed315e5d"], almaty: ["b94cb4a8"],
};
await Promise.all(Object.entries(art).map(async ([name, [id, left, top, width, height]]) => {
  let image = sharp(from + files.find((f) => f.startsWith(id) && f.endsWith(".webp")));
  if (!width) ({ width, height } = await image.metadata());
  else image = image.extract({ left, top, width, height });
  const original = originals.find((f) => f.replace(/\.\w+$/, "") === name);
  const wide = original ? 1600 : width * (left === undefined ? 2 : 3);
  if (original) image = sharp(better + original);
  image = image.resize(wide, Math.round((wide * height) / width), { fit: "cover", position: "top", kernel: "lanczos3" });
  // Enlarged screenshots get a light sharpen to recover edges.
  if (!original) image = image.sharpen({ sigma: 1.6, m1: 0.4, m2: 1.6 });
  await image.webp({ quality: 88 }).toFile(`public/work/${name}.webp`);
}));
