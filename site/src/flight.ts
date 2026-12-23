import { ARRIVE, leave, SERIES, shot } from "./timing";
import type { World } from "./world";

// Plays the recorded 3D studio where a browser cannot draw it live.
// Each move between stops has STEPS frames. At a stop, Yashika is a separate looping
// layer over the still scene, so changing the work or moving the pointer never disturbs her.
const STEPS = 28;
const CLIP = 14;
const VERSION = "?v=11"; // raise after re-recording
const IDS: Record<number, string> = { 2: "icons", 3: "rewind", 4: "valentine", 5: "motion", 6: "ai", 7: "proof", 8: "travel" };
const chosen = (id: string) =>
  Math.max(0, [...document.querySelectorAll(`#${id} .options button`)].findIndex((b) => b.getAttribute("aria-pressed") === "true"));
const clamp = (n: number) => Math.min(1, Math.max(0, n));
type Box = [x: number, y: number, w: number, h: number];

export async function createFlight(canvas: HTMLCanvasElement, reduced: MediaQueryList): Promise<World> {
  const ctx = canvas.getContext("2d")!;
  if (!ctx) throw Error("Canvas is unavailable");
  const base = import.meta.env.BASE_URL + "flight/";
  const cache = new Map<string, HTMLImageElement>();
  const pending = new Map<string, Promise<void>>();
  const boxes: Record<string, Box> & { lens?: [number, number] } =
    await fetch(base + "loops.json" + VERSION).then((r) => r.json()).catch(() => ({}));
  let target = 0, current = -1, running = false, shown = "", last = performance.now();
  // How far each stop's work has moved through its items. Clip N goes from item N-1 to item N.
  const at: Record<number, number> = {};

  const load = (name: string) => {
    if (cache.has(name) || pending.has(name)) return pending.get(name);
    const image = new Image();
    image.src = base + name + ".webp" + VERSION;
    const job = image.decode().then(() => {
      cache.set(name, image);
      // Keep memory bounded; dropped frames remain in the browser's disk cache.
      if (cache.size > 70) for (const key of cache.keys()) if (!key.startsWith("her-") && key !== "title") { cache.delete(key); break; }
      schedule();
    }).catch(() => {}).finally(() => pending.delete(name));
    pending.set(name, job);
    return job;
  };

  /* Her layer: a transparent video, or its first picture until that is ready */
  const video = document.createElement("video");
  Object.assign(video, { muted: true, loop: true, playsInline: true, preload: "auto" });
  let playing = "", clear: boolean | undefined;
  const probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const perform = (name: string) => {
    if (playing === name) return;
    playing = name;
    video.src = `${base}loop-${name}.webm${VERSION}`;
    video.play().catch(() => {});
  };
  /** Some browsers ignore transparency in video; those keep the still picture. */
  const transparent = () => {
    if (clear === undefined && video.readyState > 1) {
      const g = probe.getContext("2d", { willReadFrequently: true })!;
      g.drawImage(video, 0, 0, 4, 4, 0, 0, 1, 1);
      clear = g.getImageData(0, 0, 1, 1).data[3] < 40;
    }
    return clear && video.readyState > 1;
  };

  /* The pointer slides the layers against each other. */
  const pointer = { x: 0, y: 0 }, drift = { x: 0, y: 0 };
  addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    pointer.x = (event.clientX / innerWidth) * 2 - 1;
    pointer.y = (event.clientY / innerHeight) * 2 - 1;
    schedule();
  }, { passive: true });

  function draw(now: number) {
    running = false;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const still = reduced.matches;
    if (current < 0 || still) current = still ? Math.floor(target + 0.001) + 0.3 : target;
    // A jump across the page goes straight there instead of loading everything in between.
    if (Math.abs(target - current) > 1.4) current = target;
    current += (still ? 0 : target - current) * (1 - Math.exp(-dt * 7));
    if (!still && Math.abs(target - current) < 0.002) current = target;
    const { i, k } = shot(current);
    const frame = Math.round(Math.min(9, i + k) * STEPS), stop = frame / STEPS, resting = Number.isInteger(stop);
    let name = String(frame), moving = !still && current !== target, flash = 0;

    // Move the work at this stop towards the chosen item.
    if (resting && stop in SERIES) {
      const id = IDS[stop], goal = chosen(id), was = at[stop] ?? goal;
      const step = (dt / 0.85) * Math.max(1, Math.abs(goal - was));
      const now = (at[stop] = still ? goal : goal > was ? Math.min(goal, was + step) : Math.max(goal, was - step));
      if (now !== goal) moving = true;
      const clip = Math.ceil(now), part = Math.round((now - clip + 1) * CLIP);
      if (clip) name = part ? `${id}${clip}-${part}` : clip > 1 ? `${id}${clip - 1}-${CLIP}` : name;
      if (id === "travel" && goal > was) {
        const t = (now - clip + 1) * 0.85;
        flash = clamp((t - 0.02) / 0.08) * clamp((0.28 - t) / 0.1);
      }
      for (const n of [clip, clip + 1]) if (n > 0 && n < SERIES[stop]) for (let f = 1; f <= CLIP; f++) void load(`${id}${n}-${f}`);
    }
    for (const key in at) if (Number(key) !== stop) delete at[key];

    void load(name);
    const way = target >= current ? 1 : -1;
    for (let n = 1; n <= 10; n++) {
      const next = frame + n * way;
      if (next >= 0 && next <= 9 * STEPS) void load(String(next));
    }
    // While a frame decodes, keep the last one. Never show one from another stop on arrival.
    let image = cache.get(name);
    for (let n = 1; !image && !resting && shown && n < 12; n++) image = cache.get(String(frame - n * way)) ?? cache.get(String(frame + n * way));

    // Each stop's loop and still are made ready while she walks there.
    for (const near of [Math.floor(frame / STEPS), Math.ceil(frame / STEPS)]) void load(`her-${near * STEPS}`);
    if (frame < STEPS) void load("title");
    if (resting && !still) perform(String(frame));
    else if (playing) { playing = ""; video.pause(); }
    const moves = resting && !still && transparent();
    const figure = moves ? video : resting ? cache.get(`her-${frame}`) : undefined;

    // Pointer movement fades out before the stop is left, where the frames take over.
    drift.x += (pointer.x - drift.x) * (1 - Math.exp(-dt * 5));
    drift.y += (pointer.y - drift.y) * (1 - Math.exp(-dt * 5));
    const settling = Math.abs(pointer.x - drift.x) + Math.abs(pointer.y - drift.y) > 0.002;
    const part = current - i, home = frame === 0;
    const free = resting && k === 0 && !still ? clamp((leave(i) - part) / (home ? 0.25 : 0.08)) * (i ? clamp((part - ARRIVE) / 0.06) : 1) : 0;
    const dx = drift.x * free, dy = drift.y * free;

    const scale = Math.min(devicePixelRatio, 1.5);
    const w = Math.round(innerWidth * scale), h = Math.round(innerHeight * scale);
    const view = [name, w, h, figure ? (moves ? Math.floor(video.currentTime * 30) : 1) : 0, dx.toFixed(3), dy.toFixed(3), free.toFixed(2), flash.toFixed(2)].join();
    if (image && (!resting || figure) && (!home || cache.has("title")) && shown !== view) {
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      const fit = Math.max(w / 1920, h / 1080);
      // The work sits right of centre and the floor below it, so odd window shapes keep those sides.
      // The first two screens need more room above: for the header, then for her head.
      const keep = stop < 1 ? 0.28 + 0.16 * stop : Math.min(0.64, 0.44 + 0.2 * (stop - 1));
      const left = (w - 1920 * fit) * 0.72, top = (h - 1080 * fit) * keep;
      /** Draws part of the scene; `depth` is how far the pointer moves it, as a share of the width. */
      const layer = (source: CanvasImageSource, [x, y, bw, bh]: Box, depth: number, grow = 1) => {
        const cx = 960 + (x + bw / 2 - 960) * grow + dx * depth * 1920, cy = 540 + (y + bh / 2 - 540) * grow + dy * depth * 1080 * 0.6;
        ctx.drawImage(source, left + (cx - (bw * grow) / 2) * fit, top + (cy - (bh * grow) / 2) * fit, bw * grow * fit, bh * grow * fit);
      };
      const full: Box = [0, 0, 1920, 1080], deep = home ? 0.15 : 0.006;
      layer(image, full, deep, 1 + 2.1 * deep * free);
      if (home) {
        // A warm light follows the pointer behind her name.
        const cx = w * (0.5 + drift.x / 2), cy = h * (0.5 + drift.y / 2), r = w * 0.34;
        const light = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        for (let n = 0; n <= 8; n++) light.addColorStop(n / 8, `rgba(214,120,72,${0.42 * free * (1 - n / 8) ** 2})`);
        ctx.fillStyle = light;
        ctx.fillRect(0, 0, w, h);
        layer(cache.get("title")!, full, -0.036);
      }
      if (figure) layer(figure, boxes[name in boxes ? name : String(frame)], home ? 0.014 : -0.004);
      if (flash && boxes.lens) {
        const [x, y] = boxes.lens, cx = left + x * fit, cy = top + y * fit, r = 150 * fit;
        const light = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        light.addColorStop(0, `rgba(255,255,255,${flash})`);
        light.addColorStop(0.2, `rgba(255,255,255,${flash * 0.9})`);
        light.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = light;
        ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
      }
      shown = view;
      canvas.dataset.frame = name;
      canvas.dataset.ready = "";
    }
    canvas.dataset.loop = moves ? playing : "";
    canvas.dataset.stop = String(Math.round(current * 100) / 100);
    if (moving || playing || settling) schedule();
  }
  function schedule() {
    if (!running) { running = true; requestAnimationFrame(draw); }
  }
  await load("0");
  if (!cache.has("0") || !("0" in boxes)) throw Error("The recorded studio is missing");
  document.addEventListener("click", () => { last = performance.now(); setTimeout(schedule); });
  addEventListener("resize", schedule);
  reduced.addEventListener("change", schedule);
  return {
    scroll(u) {
      if (!running) last = performance.now() - 16;
      target = u;
      schedule();
    },
  };
}
