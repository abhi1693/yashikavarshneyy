// Checks that the page, its scroll timings and the recorded studio agree.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { itemAt, itemPart, SERIES } from "./src/timing.ts";

const here = new URL("./", import.meta.url);
const read = (path) => readFileSync(new URL(path, here), "utf8");
const page = read("src/pages/index.astro");
const sections = page.split("<section ").slice(1).map((html) => ({ id: html.match(/id="(\w+)"/)[1], html }));
const count = (text, pattern) => (text.match(pattern) ?? []).length;

test("every project scrolls through all of its work", () => {
  assert.equal(sections.length, 10);
  sections.forEach(({ id, html }, stop) => {
    const buttons = count(html, /<button /g);
    assert.equal(buttons, SERIES[stop] ?? 0, `${id} has a scroll step for each button`);
    if (buttons) assert.equal(count(html.split('class="notes">')[1].split("</div>")[0], /<p[ >]/g), buttons, `${id} has a note for each button`);
  });
  for (const [stop, items] of Object.entries(SERIES))
    for (let n = 0; n < items; n++) assert.equal(itemAt(Number(stop), itemPart(Number(stop), n)), n);
});

test("the recording covers every frame, item and idle loop", () => {
  const files = new Set(readdirSync(new URL("public/flight/", here)));
  const has = (name) => assert.ok(files.has(name), `${name} is recorded`);
  for (let frame = 0; frame <= 9 * 28; frame++) has(`${frame}.webp`);
  const boxes = JSON.parse(read("public/flight/loops.json"));
  sections.forEach(({ id }, stop) => {
    has(`her-${stop * 28}.webp`);
    has(`loop-${stop * 28}.webm`);
    assert.equal(boxes[stop * 28]?.length, 4);
    for (let clip = 1; clip < (SERIES[stop] ?? 0); clip++) for (let frame = 1; frame <= 14; frame++) has(`${id}${clip}-${frame}.webp`);
  });
  assert.equal(boxes.lens?.length, 2);
  has("title.webp");
});

test("artwork used by the page exists", () => {
  for (const [, name] of page.matchAll(/"(work\/[\w-]+\.webp)"/g)) assert.ok(existsSync(new URL("public/" + name, here)), name);
});

test("the sharing picture is a 1200x630 JPEG", () => {
  const file = readFileSync(new URL("public/share.jpg", here));
  let at = 2;
  while (file[at + 1] < 0xc0 || file[at + 1] > 0xc3) at += 2 + file.readUInt16BE(at + 2);
  assert.deepEqual([file.readUInt16BE(at + 7), file.readUInt16BE(at + 5)], [1200, 630]);
  assert.ok(file.length < 300_000);
});

test("no employer work is shown", () => {
  for (const file of readdirSync(new URL("src/", here), { recursive: true }))
    if (/\.\w+$/.test(file)) assert.doesNotMatch(read("src/" + file), /easemytrip|easymail|\bemt|\bqms\b/i, file);
});
