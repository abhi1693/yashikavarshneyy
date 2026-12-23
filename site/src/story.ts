import { itemAt, itemPart, SERIES } from "./timing";
const get = (selector: string) =>
  document.querySelector<HTMLElement>(selector)!;
const pressed = (el: Element, on: boolean) =>
  el.setAttribute("aria-pressed", String(on));
// Each set of options shows its own note; the 3D scene follows the pressed button.
for (const group of document.querySelectorAll(".options")) {
  const buttons = [...group.querySelectorAll("button")];
  const notes = [...group.nextElementSibling!.children] as HTMLElement[];
  buttons.forEach(
    (button, index) =>
      (button.onclick = () => {
        buttons.forEach((b) => pressed(b, b === button));
        notes.forEach((note, i) => (note.hidden = i !== index));
      }),
  );
}
for (const notes of document.querySelectorAll(".notes"))
  notes.setAttribute("aria-live", "polite");
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const mobile = matchMedia("(max-width:900px), (max-aspect-ratio:1/1)");
const root = document.documentElement;
const panels = Array.from(
  document.querySelectorAll<HTMLElement>("section>div"),
);
const clamp = (n: number) => Math.min(1, Math.max(0, n));
// Where each section begins in the shot; the last value is the end of the page.
const starts = [0, 0.2, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.85, 1];
const last = panels.length - 1;
function shotProgress() {
  const tops = panels.map((panel) => panel.parentElement!.offsetTop);
  tops.push(Math.max(tops[last] + 1, root.scrollHeight - innerHeight));
  let i = last;
  while (i > 0 && scrollY < tops[i] - 1) i--;
  const within = clamp((scrollY - tops[i]) / (tops[i + 1] - tops[i]));
  place = i + within;
  return starts[i] + within * (starts[i + 1] - starts[i]);
}
let world: import("./world").World | undefined;
const saving = (navigator as Navigator & { connection?: { saveData: boolean } })
  .connection?.saveData;
// The copy and still portrait are readable before, or without, the 3D studio.
if (!saving)
  import("./world")
    .then(({ createWorld }) =>
      createWorld(
        get("canvas") as HTMLCanvasElement,
        import.meta.env.BASE_URL,
        reduce,
      ),
    )
    .catch(async (error) => {
      if (mobile.matches) throw error;
      const { createFlight } = await import("./flight");
      return createFlight(get("canvas") as HTMLCanvasElement, reduce);
    })
    .then((created) => {
      world = created;
      update();
    })
    .catch((error) => {
      console.warn("Showing the still portrait instead.", error);
      root.classList.remove("in-3d");
      update();
    });
let place = 0;
// Scrolling through some sections goes through their options in turn.
const series = Object.keys(SERIES).map((key) => ({
  stop: Number(key),
  now: 0,
  buttons: [...panels[Number(key)].querySelectorAll<HTMLElement>(".options button")],
}));
// Choosing one of those options moves the page to its place in the scroll.
for (const { stop, buttons } of series)
  buttons.forEach((button, n) =>
    button.addEventListener("click", (event) => {
      if (!event.isTrusted) return;
      const top = panels[stop].parentElement!.offsetTop;
      const length = panels[stop + 1].parentElement!.offsetTop - top;
      scrollTo({ top: top + length * itemPart(stop, n), behavior: "instant" });
    }),
  );
function update() {
  const progress = shotProgress();
  const narrow =
    mobile.matches && (innerHeight > 600 || innerWidth < innerHeight);
  const still = reduce.matches;
  const turn = still
    ? Number(progress >= 0.2)
    : clamp((progress - 0.12) / 0.095);
  const zoom = still || narrow ? turn : clamp((progress - 0.09) / 0.85);
  const css = root.style;
  // Paper sections use ink; the first and last use ivory on charcoal.
  root.classList.toggle("on-paper", place >= 1.86 && place < 8.95);
  root.classList.toggle("opening", place < 0.85);
  css.setProperty("--title", String(1 - turn));
  css.setProperty(
    "--shade",
    String(narrow ? 1 - turn : 1 - turn * 0.7),
  );
  css.setProperty(
    "--question",
    String(still ? 1 : clamp((progress - 0.225) * 24)),
  );
  css.setProperty("--left", narrow ? "50%" : 53 + turn * 21 + "%");
  const startSize = narrow
    ? Math.min(innerHeight * 1.53, innerWidth * 2.8)
    : Math.min(innerHeight * 2.3, innerWidth * 1.35);
  const endSize = narrow
    ? Math.max(90, innerHeight * 0.4 - 78)
    : innerHeight * 0.85;
  css.setProperty(
    "--size",
    startSize + (endSize - startSize) * Math.sqrt(zoom) + "px",
  );
  css.setProperty(
    "--top",
    (narrow ? 16 - turn * (16 - (76 / innerHeight) * 100) : 21 - turn * 9) +
      "svh",
  );
  panels.forEach((panel, i) => {
    const since = progress - starts[i];
    const until = starts[i + 1] - progress;
    const visible = since >= -0.0001 && (until > 0.0001 || i === last);
    panel.style.setProperty(
      "--visible",
      String(visible ? (still || i === last ? 1 : clamp(until * 95 + 0.25)) : 0),
    );
    panel.style.visibility = visible ? "visible" : "hidden";
    if (!visible) return;
    const overflow = Math.max(
      0,
      panel.offsetHeight +
        parseFloat(getComputedStyle(panel).top) +
        20 -
        innerHeight,
    );
    panel.style.setProperty("--shift", -overflow * clamp(since / ((starts[i + 1] - starts[i]) * 0.6)) + "px");
  });
  for (const item of series) {
    if (Math.floor(place) !== item.stop) continue;
    const n = itemAt(item.stop, place - item.stop);
    if (n !== item.now) item.buttons[(item.now = n)].click();
  }
  world?.scroll(place, narrow);
}
function measure() {
  const halves = panels.map((panel) => panel.offsetHeight / 2);
  panels.forEach((panel, i) => panel.style.setProperty("--half", halves[i] + "px"));
  update();
}
const resize = new ResizeObserver(measure);
panels.forEach((panel) => resize.observe(panel));
addEventListener("scroll", update, { passive: true });
addEventListener("resize", update);
reduce.addEventListener("change", update);
measure();
// Show the page once its text has its real size, or shortly after on a slow connection.
void Promise.race([
  document.fonts.load("1em Figtree").catch(() => {}),
  new Promise((done) => setTimeout(done, 600)),
]).then(() => {
  measure();
  root.classList.remove("starting");
});

// Continue through the exercises when tabbing past the active panel.
addEventListener("keydown", (event) => {
  if (event.key !== "Tab" || event.ctrlKey || event.metaKey || event.altKey)
    return;
  const i = panels.findIndex((panel) => panel.contains(document.activeElement));
  if (i < 0) return;
  const controls = panels[i].querySelectorAll("a,button");
  const step = event.shiftKey ? -1 : 1;
  if (
    document.activeElement !==
    controls[event.shiftKey ? 0 : controls.length - 1]
  )
    return;
  for (let j = i + step; panels[j]; j += step) {
    const next = panels[j].querySelectorAll<HTMLElement>("a,button");
    if (!next.length) continue;
    event.preventDefault();
    scrollTo({ top: panels[j].parentElement!.offsetTop, behavior: "instant" });
    update();
    next[event.shiftKey ? next.length - 1 : 0].focus({ preventScroll: true });
    break;
  }
});
