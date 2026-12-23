// How scrolling maps to the shot, shared by the page, the scene and the recorder.
// Each stop holds still while the visitor reads, then moves on to the next.
export const ARRIVE = 0.16;
/** Stops where scrolling goes through several items, and how many. */
export const SERIES: Record<number, number> = { 2: 2, 3: 3, 4: 2, 5: 3, 6: 2, 7: 4, 8: 4 };
export const leave = (stop: number) => (stop in SERIES ? 0.78 : 0.56);
/** The stop being left and how far the move to the next one has got. */
export function shot(u: number) {
  const i = Math.max(0, Math.floor(u)), part = u - i;
  if (part >= leave(i)) return { i, k: Math.min(1, (part - leave(i)) / (1 - leave(i) + ARRIVE)) };
  if (part < ARRIVE && i > 0) return { i: i - 1, k: (part + 1 - leave(i - 1)) / (1 - leave(i - 1) + ARRIVE) };
  return { i, k: 0 };
}
const share = (stop: number) => (leave(stop) - ARRIVE) / SERIES[stop];
/** The item on show part-way through a series, and the middle of an item's turn. */
export const itemAt = (stop: number, part: number) => Math.min(SERIES[stop] - 1, Math.max(0, Math.floor((part - ARRIVE) / share(stop))));
export const itemPart = (stop: number, n: number) => ARRIVE + share(stop) * (n + 0.5);
