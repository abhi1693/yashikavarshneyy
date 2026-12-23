import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, writeFileSync, existsSync } from "node:fs";
const portrait = process.argv.includes("--portrait");
const clip = portrait
  ? "../source/yashika-portrait.mp4"
  : "../source/yashika-3d.mp4";
const renders = portrait ? "../source/renders-portrait" : "../source/renders";
const alpha = portrait || process.argv.includes("--alpha");
const count = Number(
  execFileSync("ffprobe", [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-count_frames",
    "-show_entries",
    "stream=nb_read_frames",
    "-of",
    "csv=p=0",
    clip,
  ]),
);
if (!count || existsSync("public/portrait-film"))
  throw Error("Check source or move the previous public/portrait-film directory first");
if (
  alpha &&
  readdirSync(renders).filter((f) => f.endsWith(".png")).length !==
    count
)
  throw Error("Alpha sequence length differs from clip");
// Decode every presentation frame. Local renders have a corresponding lossless
// alpha master so there is no need to estimate hair and finger masks.
if (alpha)
  execFileSync("ffmpeg", [
    "-v",
    "error",
    "-i",
    clip,
    "-map",
    "0:v:0",
    "-fps_mode",
    "passthrough",
    "-f",
    "null",
    "-",
  ]);
for (const size of ["compact", "full"]) {
  const dir = "public/portrait-film/" + size;
  mkdirSync(dir, { recursive: true });
  execFileSync("ffmpeg", [
    "-v",
    "error",
    "-i",
    alpha ? renders + "/%d.png" : clip,
    "-map",
    "0:v:0",
    "-fps_mode",
    "passthrough",
    ...(size === "compact" ? ["-vf", "scale='min(1280,iw)':-2"] : []),
    "-c:v",
    "libwebp",
    "-quality",
    portrait ? "80" : "90",
    "-start_number",
    "0",
    dir + "/%d.webp",
  ]);
  if (readdirSync(dir).length !== count) throw Error("Frame count mismatch");
}
writeFileSync("public/portrait-film/index.json", JSON.stringify({ count, alpha }));
