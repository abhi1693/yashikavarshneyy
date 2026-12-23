export function player(canvas: HTMLCanvasElement, reduced: MediaQueryList) {
  const device = navigator as Navigator & {
    connection?: { saveData: boolean };
    deviceMemory?: number;
  };
  if (
    canvas.dataset.film !== "yes" ||
    device.connection?.saveData ||
    !canvas.getContext("2d")
  )
    return () => {};
  const poster = document.querySelector<HTMLImageElement>("#portrait")!;
  const ctx = canvas.getContext("2d")!;
  const cache = new Map<number, HTMLImageElement>();
  const pending = new Set<number>();
  const small = innerWidth <= 1280 || (device.deviceMemory ?? 8) <= 4;
  const limit = small ? 6 : 10;
  let alpha = false,
    direction = 1;
  let count = 0,
    current = 0,
    target = 0,
    offset = 0,
    narrow = false,
    scheduled = false,
    failed = false;
  function fallback() {
    poster.hidden = false;
    canvas.hidden = true;
  }
  function fail() {
    failed = true;
    fallback();
  }
  function schedule() {
    if (!scheduled && !failed && !reduced.matches && count) {
      scheduled = true;
      requestAnimationFrame(draw);
    }
  }
  function load(i: number) {
    if (
      i < 0 ||
      i >= count ||
      cache.has(i) ||
      pending.has(i) ||
      pending.size >= 4
    )
      return;
    const img = new Image();
    pending.add(i);
    img.src =
      import.meta.env.BASE_URL +
      "portrait-film/" +
      (small ? "compact" : "full") +
      "/" +
      i +
      ".webp";
    img
      .decode()
      .then(() => {
        pending.delete(i);
        cache.set(i, img);
        if (cache.size > limit) {
          const farthest = [...cache.keys()].sort(
            (a, b) => Math.abs(b - current) - Math.abs(a - current),
          )[0];
          cache.delete(farthest);
        }
        schedule();
      })
      .catch(fail);
  }
  function draw() {
    scheduled = false;
    if (failed || reduced.matches) return;
    const delta = target - current;
    if (delta) direction = Math.sign(delta);
    current = Math.abs(delta) < 0.03 ? target : current + delta * 0.24;
    const i = Math.floor(current),
      j = Math.ceil(current);
    load(i);
    load(j);
    for (let k = 1; k <= 3; k++) load((direction > 0 ? j : i) + direction * k);
    const a = cache.get(i),
      b = cache.get(j);
    if (a && b) {
      const scale = Math.min(devicePixelRatio, small ? 1 : 2);
      const w = Math.round(innerWidth * scale),
        h = Math.round(innerHeight * scale);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ratio = a.width / a.height;
      // On phones, open at the poster's size and settle above the copy.
      const openingHeight = Math.min(h * 1.53, w * 2.8) / 2.4;
      const closingHeight = Math.max(h * 0.4 - 76 * scale, h * 0.23);
      const height = narrow
        ? openingHeight + (closingHeight - openingHeight) * offset
        : Math.min(h * 0.9, w * 0.66);
      const width = height * ratio;
      const x = (w - width) / 2 + (narrow ? 0 : w * (0.042 + 0.19 * offset));
      const y = narrow ? 76 * scale : h - height;
      ctx.clearRect(0, 0, w, h);
      // Interpolate premultiplied alpha too, so a moving edge never doubles in opacity.
      const mix = current - i;
      ctx.globalAlpha = 1 - mix;
      ctx.drawImage(a, x, y, width, height);
      if (mix) {
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = mix;
        ctx.drawImage(b, x, y, width, height);
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.globalAlpha = 1;
      const edge =
        narrow && current < count * 0.75
          ? "linear-gradient(black " +
            (y + 0.84 * height) / scale +
            "px,transparent " +
            (y + height) / scale +
            "px)"
          : "none";
      canvas.style.maskImage = alpha
        ? edge
        : "linear-gradient(to right,transparent " +
          x / scale +
          "px,black " +
          (x + width * 0.22) / scale +
          "px,black 86%,transparent)";
      canvas.dataset.frame = String(i);
      canvas.hidden = false;
      poster.hidden = true;
    }
    if (current !== target) schedule();
  }
  let requested = false,
    latest = 0;
  return (progress: number, turn: number, mobile: boolean) => {
    if (reduced.matches || failed) {
      fallback();
      return;
    }
    offset = turn;
    narrow = mobile;
    if (!requested) {
      requested = true;
      fetch(import.meta.env.BASE_URL + "portrait-film/index.json")
        .then((r) => r.json())
        .then((data) => {
          if (!Number.isInteger(data.count) || data.count < 1) return fail();
          alpha = data.alpha;
          count = data.count;
          target = latest * (count - 1);
          schedule();
        })
        .catch(fail);
    }
    latest = progress;
    target = progress * (count - 1);
    schedule();
  };
}
